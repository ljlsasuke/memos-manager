/** Memos 26.11.x REST API 的薄客户端（仅导入所需的创建 memo / 上传附件） */

export interface MemosClientOptions {
  /** 例如 http://127.0.0.1:8081 */
  baseUrl: string
  /** Memos Access Token（不需要 "Bearer " 前缀） */
  token: string
  fetch?: typeof fetch
  sleep?: (ms: number) => Promise<void>
  maxAttempts?: number
  baseDelayMs?: number
  /** 每个请求完成（成功或最终失败）时回调，用于耗时统计 */
  onRequestDone?: (info: MemosRequestInfo) => void
}

export interface MemosRequestInfo {
  path: string
  /** 耗时毫秒数（含重试等待的总和） */
  elapsedMs: number
  attempts: number
  /** 重试等待的总毫秒数 */
  retryDelayMs: number
  error?: string
}

export class MemosApiError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
    readonly retryable = false,
  ) {
    super(message)
    this.name = 'MemosApiError'
  }
}

export interface CreateMemoInput {
  content: string
  /** RFC3339，例如 2026-12-01T01:30:00Z */
  createTime?: string
  visibility?: string
}

export interface UploadAttachmentInput {
  filename: string
  type: string
  bytes: Uint8Array
  /** 关联的 memo 资源名，例如 memos/xxx */
  memo?: string
}

interface MemosResource {
  name?: unknown
}

export class MemosClient {
  private readonly baseUrl: string
  private readonly token: string
  private readonly fetchImpl: typeof fetch
  private readonly sleep: (ms: number) => Promise<void>
  private readonly maxAttempts: number
  private readonly baseDelayMs: number
  private readonly onRequestDone?: (info: MemosRequestInfo) => void

  constructor(options: MemosClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, '')
    this.token = options.token.replace(/^Bearer\s+/i, '').trim()
    this.fetchImpl = options.fetch ?? fetch
    this.sleep = options.sleep ?? ((ms) => Bun.sleep(ms))
    this.maxAttempts = options.maxAttempts ?? 4
    this.baseDelayMs = options.baseDelayMs ?? 300
    this.onRequestDone = options.onRequestDone
  }

  createMemo(input: CreateMemoInput): Promise<{ name: string }> {
    const body: Record<string, unknown> = {
      content: input.content,
      visibility: input.visibility ?? 'PRIVATE',
    }
    if (input.createTime) body.createTime = input.createTime
    return this.requestResource('/api/memos', body)
  }

  uploadAttachment(input: UploadAttachmentInput): Promise<{ name: string }> {
    const body: Record<string, unknown> = {
      filename: input.filename,
      type: input.type,
      content: Buffer.from(input.bytes).toString('base64'),
    }
    if (input.memo) body.memo = input.memo
    return this.requestResource('/api/attachments', body)
  }

  private async requestResource(path: string, body: unknown): Promise<{ name: string }> {
    if (!this.token) throw new MemosApiError('缺少 Memos Access Token', null, false)

    const startedAt = Date.now()
    let attempts = 0
    let retryDelayMs = 0
    let lastError: unknown
    for (let attempt = 1; attempt <= this.maxAttempts; attempt++) {
      attempts = attempt
      try {
        const res = await this.fetchImpl(`${this.baseUrl}${path}`, {
          method: 'POST',
          headers: {
            authorization: `Bearer ${this.token}`,
            'content-type': 'application/json',
          },
          body: JSON.stringify(body),
        })

        if (res.ok) {
          const data = (await res.json()) as MemosResource
          if (typeof data.name !== 'string' || !data.name) {
            throw new MemosApiError('Memos 返回了无法识别的响应（缺少 name）', res.status, false)
          }
          this.onRequestDone?.({
            path,
            elapsedMs: Date.now() - startedAt,
            attempts,
            retryDelayMs,
          })
          return { name: data.name }
        }

        const message = await readErrorMessage(res)
        const retryable = res.status === 429 || res.status >= 500
        const error = new MemosApiError(
          res.status === 401 || res.status === 403
            ? `Memos 鉴权失败（${res.status}）：${message}`
            : `Memos 请求失败（${res.status}）：${message}`,
          res.status,
          retryable,
        )
        if (!retryable || attempt === this.maxAttempts) throw error
        lastError = error
        const delay = this.retryDelay(attempt, res.headers.get('retry-after'))
        retryDelayMs += delay
        await this.sleep(delay)
      } catch (err) {
        if (err instanceof MemosApiError) {
          if (!err.retryable || attempt === this.maxAttempts) throw err
          lastError = err
        } else {
          const error = new MemosApiError(`无法连接 Memos：${(err as Error).message}`, null, true)
          if (attempt === this.maxAttempts) throw error
          lastError = error
        }
        const delay = this.retryDelay(attempt, null)
        retryDelayMs += delay
        await this.sleep(delay)
      }
    }
    this.onRequestDone?.({
      path,
      elapsedMs: Date.now() - startedAt,
      attempts,
      retryDelayMs,
      error: lastError instanceof Error ? lastError.message : undefined,
    })
    throw lastError instanceof Error ? lastError : new MemosApiError('Memos 请求失败', null, false)
  }

  private retryDelay(attempt: number, retryAfter: string | null): number {
    if (retryAfter) {
      const seconds = Number(retryAfter)
      if (Number.isFinite(seconds) && seconds >= 0) return Math.min(seconds * 1000, 30_000)
      const at = Date.parse(retryAfter)
      if (Number.isFinite(at)) return Math.min(Math.max(at - Date.now(), 0), 30_000)
    }
    return this.baseDelayMs * 2 ** (attempt - 1)
  }
}

async function readErrorMessage(res: Response): Promise<string> {
  let text = ''
  try {
    text = await res.text()
  } catch {
    return res.statusText || '未知错误'
  }
  if (!text) return res.statusText || '未知错误'
  try {
    const data = JSON.parse(text) as { message?: unknown; error?: unknown }
    if (typeof data.message === 'string' && data.message) return data.message
    if (typeof data.error === 'string' && data.error) return data.error
  } catch {
    /* 不是 JSON 就直接用文本 */
  }
  return text.length > 300 ? `${text.slice(0, 300)}…` : text
}
