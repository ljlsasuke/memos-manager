import type { FlomoJob, FlomoPreview, Instance, InstanceView } from '@memos-manager/shared'

import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join } from 'node:path'

import type { MemosClient, MemosRequestInfo } from './memos-client'
import type { FlomoNote, FlomoParseResult } from './parser'

import { AppError } from '../../errors'
import { noteFingerprint } from './fingerprint'
import { importFlomoToMemos } from './importer'
import { MemosClient as DefaultMemosClient } from './memos-client'
import { parseFlomoZip, summarizeFlomo } from './parser'
import { FlomoStore } from './storage'

const SESSION_TTL_MS = 30 * 60_000
const JOB_TTL_MS = 30 * 60_000
const MAX_ERRORS = 100
const PREVIEW_NOTE_LIMIT = 30
const PREVIEW_CONTENT_LIMIT = 200
/** 运行中 job 的统计刷新与进度日志间隔 */
const STATS_LOG_INTERVAL_MS = 2_000

export interface FlomoImportDeps {
  homeDir: string
  findInstance(id: string): Instance | undefined
  viewInstance(inst: Instance): Promise<InstanceView>
  startInstance(id: string): Promise<InstanceView>
  createClient?: (options: {
    baseUrl: string
    token: string
    onRequestDone?: (info: MemosRequestInfo) => void
  }) => MemosClient
  now?: () => number
}

export interface FlomoStartInput {
  sessionId: string
  instanceId: string
  token?: string
  rememberToken?: boolean
  timezoneOffsetMinutes?: number
  skipDuplicates?: boolean
}

interface PreviewSession {
  id: string
  filename: string
  parsed: FlomoParseResult
  fingerprints: string[]
  expiresAt: number
}

/** FlomoJob 中由 computeStats 动态计算、不落盘不存储的字段 */
interface InternalJob extends Omit<
  FlomoJob,
  'elapsedMs' | 'requestCount' | 'retryCount' | 'avgRequestMs' | 'ratePerMinute' | 'etaMs' | 'logFile'
> {
  cancelled: boolean
  expiresAt: number
  /** 运行中统计的内部字段，不进公共契约 */
  stats: {
    requestCount: number
    retryCount: number
    totalRequestMs: number
    /** 429/5xx 重试等待总毫秒 */
    totalRetryDelayMs: number
  }
  /** JSONL 日志文件绝对路径；恢复的旧任务无日志 */
  logPath: string | null
}

function cleanToken(raw: string): string {
  return raw.replace(/^Bearer\s+/i, '').trim()
}

function contentPreview(markdown: string): string {
  const singleLine = markdown.replace(/\s+/g, ' ').trim()
  return singleLine.length > PREVIEW_CONTENT_LIMIT
    ? `${singleLine.slice(0, PREVIEW_CONTENT_LIMIT)}…`
    : singleLine
}

export class FlomoImportService {
  readonly store: FlomoStore
  private readonly deps: FlomoImportDeps
  private readonly sessions = new Map<string, PreviewSession>()
  private readonly jobs = new Map<string, InternalJob>()
  private readonly jobFile: string
  private readonly logDir: string

  constructor(deps: FlomoImportDeps) {
    this.deps = deps
    this.store = new FlomoStore(deps.homeDir)
    this.jobFile = join(deps.homeDir, 'flomo-job.json')
    this.logDir = join(deps.homeDir, 'logs')
    this.restoreLastJob()
  }

  /** 管理器重启后恢复最近一次任务快照；正在跑的任务标记为中断 */
  private restoreLastJob() {
    if (!existsSync(this.jobFile)) return
    try {
      const raw = JSON.parse(readFileSync(this.jobFile, 'utf8')) as Partial<FlomoJob>
      if (
        typeof raw.id !== 'string' ||
        typeof raw.instanceId !== 'string' ||
        typeof raw.startedAt !== 'string' ||
        typeof raw.status !== 'string'
      ) {
        return
      }
      if (
        raw.status !== 'running' &&
        raw.status !== 'done' &&
        raw.status !== 'failed' &&
        raw.status !== 'cancelled'
      ) {
        return
      }
      const now = this.now()
      const finishedAt = typeof raw.finishedAt === 'string' ? raw.finishedAt : null
      if (raw.status !== 'running' && finishedAt) {
        const finishedMs = Date.parse(finishedAt)
        if (!Number.isFinite(finishedMs) || now - finishedMs > JOB_TTL_MS) return
      }
      const job: InternalJob = {
        id: raw.id,
        instanceId: raw.instanceId,
        status: raw.status,
        total: Number(raw.total ?? 0),
        processed: Number(raw.processed ?? 0),
        created: Number(raw.created ?? 0),
        skipped: Number(raw.skipped ?? 0),
        failed: Number(raw.failed ?? 0),
        errors: Array.isArray(raw.errors) ? raw.errors.map((item) => ({ ...item })) : [],
        startedAt: raw.startedAt,
        finishedAt,
        cancelled: false,
        expiresAt: now + JOB_TTL_MS,
        stats: { requestCount: 0, retryCount: 0, totalRequestMs: 0, totalRetryDelayMs: 0 },
        logPath: null,
      }
      if (job.status === 'running') {
        job.status = 'failed'
        job.finishedAt = new Date(now).toISOString()
        if (job.errors.length < MAX_ERRORS) {
          job.errors.push({ index: -1, timestamp: '', message: '管理器重启，导入任务已中断' })
        }
        this.persistJob(job)
      }
      this.jobs.set(job.id, job)
    } catch {
      /* 损坏的旧快照直接忽略 */
    }
  }

  private persistJob(job: InternalJob): void {
    try {
      mkdirSync(dirname(this.jobFile), { recursive: true })
      const tmp = `${this.jobFile}.${process.pid}.tmp`
      writeFileSync(tmp, JSON.stringify(this.toPublicJob(job), null, 2), 'utf8')
      renameSync(tmp, this.jobFile)
    } catch {
      /* 快照写入失败不影响导入 */
    }
  }

  private now(): number {
    return this.deps.now?.() ?? Date.now()
  }

  private elapsedMs(job: InternalJob): number {
    const end = job.finishedAt ? Date.parse(job.finishedAt) : this.now()
    return Math.max(0, end - Date.parse(job.startedAt))
  }

  /** 计算 job 的公共统计字段（速率/平均请求耗时/ETA） */
  private computeStats(job: InternalJob): {
    elapsedMs: number
    requestCount: number
    retryCount: number
    avgRequestMs: number | null
    ratePerMinute: number | null
    etaMs: number | null
  } {
    const elapsedMs = this.elapsedMs(job)
    const remainingNotes = Math.max(0, job.total - job.processed)
    const doneNotes = job.processed
    const avgRequestMs = job.stats.requestCount > 0 ? job.stats.totalRequestMs / job.stats.requestCount : null
    const ratePerMinute = elapsedMs > 0 && doneNotes > 0 ? (doneNotes / elapsedMs) * 60_000 : null
    const etaMs =
      ratePerMinute && remainingNotes > 0
        ? (remainingNotes / ratePerMinute) * 60_000
        : remainingNotes === 0
          ? 0
          : null
    return {
      elapsedMs,
      requestCount: job.stats.requestCount,
      retryCount: job.stats.retryCount,
      avgRequestMs,
      ratePerMinute,
      etaMs,
    }
  }

  /** 追加一行 JSONL 导入日志；只含计数/耗时/错误，不含笔记正文（红线） */
  private appendJobLog(job: InternalJob, entry: Record<string, unknown>): void {
    if (!job.logPath) return
    try {
      mkdirSync(dirname(this.jobFile), { recursive: true })
      mkdirSync(dirname(job.logPath), { recursive: true })
      appendFileSync(
        job.logPath,
        `${JSON.stringify({ ts: new Date(this.now()).toISOString(), ...entry })}
`,
        'utf8',
      )
    } catch {
      /* 日志写入失败不影响导入 */
    }
  }

  private prune() {
    const now = this.now()
    for (const [id, session] of this.sessions) {
      if (session.expiresAt <= now) this.sessions.delete(id)
    }
    for (const [id, job] of this.jobs) {
      if (job.status !== 'running' && job.expiresAt <= now) this.jobs.delete(id)
    }
  }

  createPreview(data: Uint8Array, filename = 'flomo.zip'): FlomoPreview {
    this.prune()
    const parsed = parseFlomoZip(data)
    const fingerprints = parsed.notes.map((note) => noteFingerprint(note, parsed.files))
    const sessionId = crypto.randomUUID()
    const expiresAt = this.now() + SESSION_TTL_MS
    this.sessions.set(sessionId, { id: sessionId, filename, parsed, fingerprints, expiresAt })

    return {
      sessionId,
      filename,
      summary: summarizeFlomo(parsed),
      notes: parsed.notes.slice(0, PREVIEW_NOTE_LIMIT).map((note, index) => ({
        index,
        timestamp: note.timestamp,
        preview: contentPreview(note.content),
        tags: note.tags,
        imageCount: note.media.filter((m) => m.kind === 'image').length,
        audioCount: note.media.filter((m) => m.kind === 'audio').length,
        hasTranscript: note.media.some((m) => m.kind === 'audio' && Boolean(m.transcript?.trim())),
      })),
      warnings: parsed.warnings.slice(0, 50),
    }
  }

  async tokenStatus(instanceId: string): Promise<{ hasToken: boolean }> {
    if (!this.deps.findInstance(instanceId)) throw new AppError('实例不存在', 404)
    return { hasToken: await this.store.hasToken(instanceId) }
  }

  /**
   * 实例被删除时的清理入口：调用方只声明「该实例已删除」，
   * 具体清理哪些数据、怎么删（token / 去重账本 / 任务快照）由本模块与存储层实现。
   */
  async onInstanceRemoved(instanceId: string): Promise<void> {
    await this.store.forgetInstance(instanceId)
    this.forgetJob(instanceId)
  }

  /** 删除该实例的任务快照（内存 + 落盘），快照文件结构不外泄 */
  private forgetJob(instanceId: string): void {
    for (const [jobId, job] of this.jobs) {
      if (job.instanceId === instanceId) this.jobs.delete(jobId)
    }
    if (!existsSync(this.jobFile)) return
    try {
      const raw = JSON.parse(readFileSync(this.jobFile, 'utf8')) as { instanceId?: unknown }
      if (raw.instanceId === instanceId) rmSync(this.jobFile, { force: true })
    } catch {
      /* 损坏的旧快照直接忽略 */
    }
  }

  async startImport(input: FlomoStartInput): Promise<{ jobId: string }> {
    this.prune()
    const session = this.sessions.get(input.sessionId)
    if (!session) throw new AppError('预览会话已过期，请重新上传导出文件', 400)

    const instance = this.deps.findInstance(input.instanceId)
    if (!instance) throw new AppError('实例不存在', 404)

    const rawToken = input.token ? cleanToken(input.token) : ''
    const token = rawToken || (await this.store.getToken(instance.id))
    if (!token) throw new AppError('请先填写 Memos Access Token', 400)
    if (input.rememberToken && rawToken) {
      await this.store.setToken(instance.id, token)
    }

    let view = await this.deps.viewInstance(instance)
    if (!view.healthy) {
      view = await this.deps.startInstance(instance.id)
    }

    const skip = input.skipDuplicates !== false
    const skippedIndexes = new Set<number>()
    if (skip) {
      for (let i = 0; i < session.parsed.notes.length; i++) {
        if (await this.store.isImported(instance.id, session.fingerprints[i]!)) {
          skippedIndexes.add(i)
        }
      }
    }

    const entries: Array<{ note: FlomoNote; index: number; fingerprint: string }> = []
    session.parsed.notes.forEach((note, index) => {
      if (skippedIndexes.has(index)) return
      entries.push({ note, index, fingerprint: session.fingerprints[index]! })
    })

    const jobId = crypto.randomUUID()
    const job: InternalJob = {
      id: jobId,
      instanceId: instance.id,
      status: 'running',
      total: session.parsed.notes.length,
      processed: skippedIndexes.size,
      created: 0,
      skipped: skippedIndexes.size,
      failed: 0,
      errors: [],
      startedAt: new Date(this.now()).toISOString(),
      finishedAt: null,
      cancelled: false,
      expiresAt: 0,
      stats: { requestCount: 0, retryCount: 0, totalRequestMs: 0, totalRetryDelayMs: 0 },
      logPath: join(this.logDir, `flomo-${jobId}.jsonl`),
    }
    this.jobs.set(job.id, job)
    this.persistJob(job)

    if (entries.length === 0) {
      job.status = 'done'
      job.processed = job.total
      job.finishedAt = new Date(this.now()).toISOString()
      job.expiresAt = this.now() + JOB_TTL_MS
      this.persistJob(job)
      return { jobId: job.id }
    }

    const baseUrl = `http://127.0.0.1:${view.effectivePort}`
    void this.runJob(
      job,
      entries,
      instance.id,
      baseUrl,
      token,
      input.timezoneOffsetMinutes,
      session.parsed.files,
    )
    return { jobId: job.id }
  }

  private async runJob(
    job: InternalJob,
    entries: Array<{ note: FlomoNote; index: number; fingerprint: string }>,
    instanceId: string,
    baseUrl: string,
    token: string,
    timezoneOffsetMinutes: number | undefined,
    files: Map<string, Uint8Array>,
  ): Promise<void> {
    const makeClient = this.deps.createClient ?? ((options) => new DefaultMemosClient(options))
    const client = makeClient({
      baseUrl,
      token,
      onRequestDone: (info) => {
        job.stats.requestCount++
        job.stats.retryCount += info.attempts - 1
        job.stats.totalRequestMs += info.elapsedMs
        job.stats.totalRetryDelayMs += info.retryDelayMs
        this.appendJobLog(job, {
          event: 'request',
          path: info.path,
          elapsedMs: info.elapsedMs,
          attempts: info.attempts,
          retryDelayMs: info.retryDelayMs,
          error: info.error,
        })
      },
    })
    const infoByNote = new Map<FlomoNote, { index: number; fingerprint: string }>()
    for (const entry of entries) infoByNote.set(entry.note, entry)

    const pushError = (index: number, timestamp: string, message: string) => {
      if (job.errors.length >= MAX_ERRORS) return
      job.errors.push({ index, timestamp, message })
    }
    const logNote = (
      index: number,
      timestamp: string,
      status: 'created' | 'failed' | 'skipped-unknown',
      elapsedMs: number,
      attachmentsFailed: number,
    ) => {
      this.appendJobLog(job, { event: 'note', index, timestamp, status, elapsedMs, attachmentsFailed })
    }
    let lastStatsLogAt = this.now()

    try {
      await importFlomoToMemos(
        {
          notes: entries.map((entry) => entry.note),
          skipped: 0,
          warnings: [],
          entries: [],
          files,
        },
        {
          client,
          timezoneOffsetMinutes,
          shouldCancel: () => job.cancelled,
          onProgress: (done, total) => {
            job.processed = Math.min(job.total, job.skipped + done)
            job.processed = Math.max(job.processed, job.skipped)
            if (done === total) job.processed = job.total
            const now = this.now()
            if (now - lastStatsLogAt >= STATS_LOG_INTERVAL_MS) {
              lastStatsLogAt = now
              this.appendJobLog(job, {
                event: 'progress',
                processed: job.processed,
                total: job.total,
                requestCount: job.stats.requestCount,
                retryCount: job.stats.retryCount,
                elapsedMs: now - Date.parse(job.startedAt),
              })
            }
          },
          onNote: async (note, imported) => {
            const info = infoByNote.get(note)
            if (!info) return
            if (imported.memoName) {
              job.created++
              await this.store.recordImport(instanceId, info.fingerprint, imported.memoName)
            } else {
              job.failed++
            }
            const attachmentsFailed = imported.attachments.filter((a) => a.error).length
            logNote(
              info.index,
              note.timestamp,
              imported.memoName ? 'created' : 'failed',
              imported.elapsedMs ?? 0,
              attachmentsFailed,
            )
            for (const message of imported.errors) pushError(info.index, note.timestamp, message)
            for (const attachment of imported.attachments) {
              if (attachment.error) {
                pushError(info.index, note.timestamp, `${attachment.filename}：${attachment.error}`)
              }
            }
          },
        },
      )
      job.status = job.cancelled ? 'cancelled' : 'done'
      if (job.status === 'done') job.processed = job.total
    } catch (err) {
      job.status = 'failed'
      pushError(-1, '', (err as Error).message)
    } finally {
      job.finishedAt = new Date(this.now()).toISOString()
      job.expiresAt = this.now() + JOB_TTL_MS
      this.appendJobLog(job, { event: 'finish', status: job.status, elapsedMs: this.elapsedMs(job) })
      this.persistJob(job)
    }
  }

  private toPublicJob(job: InternalJob): FlomoJob {
    return {
      id: job.id,
      instanceId: job.instanceId,
      status: job.status,
      total: job.total,
      processed: job.processed,
      created: job.created,
      skipped: job.skipped,
      failed: job.failed,
      errors: job.errors.map((item) => ({ ...item })),
      startedAt: job.startedAt,
      finishedAt: job.finishedAt,
      ...this.computeStats(job),
      logFile: job.logPath ? job.logPath : null,
    }
  }

  job(id: string): FlomoJob {
    this.prune()
    const job = this.jobs.get(id)
    if (!job) throw new AppError('导入任务不存在或已过期', 404)
    return this.toPublicJob(job)
  }

  /** 最近一个运行中的任务，否则返回最近一次结束的任务（用于前端切路由/刷新后恢复状态） */
  currentJob(): FlomoJob | null {
    this.prune()
    const all = [...this.jobs.values()]
    const running = all
      .filter((job) => job.status === 'running')
      .toSorted((a, b) => b.startedAt.localeCompare(a.startedAt))[0]
    const latest = running ?? all.toSorted((a, b) => b.startedAt.localeCompare(a.startedAt))[0]
    return latest ? this.toPublicJob(latest) : null
  }

  cancelJob(id: string): { ok: true } {
    const job = this.jobs.get(id)
    if (!job) throw new AppError('导入任务不存在或已过期', 404)
    if (job.status !== 'running') throw new AppError('任务已结束', 409)
    job.cancelled = true
    return { ok: true }
  }
}
