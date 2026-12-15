import { createMemo, createSignal, For, onCleanup, onSettled, Show } from 'solid-js'

import type { FlomoJob, FlomoPreview, InstanceView, SystemInfo } from '@/types'

import { flomoApi } from '@/api/flomo'
import { instancesApi } from '@/api/instances'
import { systemApi } from '@/api/system'
import Icon from '@/components/Icon'
import * as c from '@/pages/Import/Import.css'
import InstanceForm from '@/pages/Instances/InstanceForm'
import * as p from '@/styles/placeholder.css'
import * as s from '@/styles/settings.css'
import * as u from '@/styles/ui.css'

const JOB_POLL_MS = 500

const STATUS_TEXT: Record<FlomoJob['status'], string> = {
  running: '导入中',
  done: '已完成',
  failed: '失败',
  cancelled: '已取消',
}

export default function ImportPage() {
  const [system, setSystem] = createSignal<SystemInfo | null>(null)
  const [instances, setInstances] = createSignal<InstanceView[]>([])
  const [selectedId, setSelectedId] = createSignal('')
  const [preview, setPreview] = createSignal<FlomoPreview | null>(null)
  const [uploading, setUploading] = createSignal(false)
  const [hasToken, setHasToken] = createSignal(false)
  const [token, setToken] = createSignal('')
  const [rememberToken, setRememberToken] = createSignal(true)
  const [skipDuplicates, setSkipDuplicates] = createSignal(true)
  const [timezoneOffset, setTimezoneOffset] = createSignal(-new Date().getTimezoneOffset())
  const [starting, setStarting] = createSignal(false)
  const [job, setJob] = createSignal<FlomoJob | null>(null)
  const [error, setError] = createSignal<string | null>(null)
  const [showForm, setShowForm] = createSignal(false)

  let disposed = false
  onCleanup(() => {
    disposed = true
  })

  const selectedInstance = createMemo(() => instances().find((i) => i.id === selectedId()))

  const checkToken = (id: string) => {
    if (!id) {
      setHasToken(false)
      return
    }
    void flomoApi
      .tokenStatus(id)
      .then((res) => setHasToken(res.hasToken))
      .catch(() => setHasToken(false))
  }

  const loadInstanceInfo = async (preferId?: string) => {
    const [list, sys] = await Promise.all([instancesApi.list(), systemApi.system()])
    setSystem(sys)
    setInstances(list)
    const current = preferId ?? selectedId()
    let nextId = ''
    if (current && list.some((i) => i.id === current)) {
      nextId = current
    } else if (!current && list.length) {
      nextId = (list.find((i) => i.healthy) ?? list[0]!).id
    }
    if (nextId) {
      setSelectedId(nextId)
      checkToken(nextId)
    }
  }

  onSettled(() => {
    void loadInstanceInfo().catch((err: Error) => setError(err.message))
  })

  const selectInstance = (id: string) => {
    setSelectedId(id)
    setToken('')
    setHasToken(false)
    checkToken(id)
  }

  const onFile = async (file: File) => {
    setError(null)
    setJob(null)
    setPreview(null)
    setUploading(true)
    try {
      const result = await flomoApi.uploadPreview(file)
      setPreview(result)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setUploading(false)
    }
  }

  const pollJob = async (jobId: string) => {
    while (!disposed) {
      const current = await flomoApi.job(jobId)
      if (disposed) return
      setJob(current)
      if (current.status !== 'running') {
        if (current.created > 0) {
          void loadInstanceInfo(selectedId()).catch(() => undefined)
        }
        return
      }
      await new Promise((resolve) => setTimeout(resolve, JOB_POLL_MS))
    }
  }

  const start = async () => {
    const currentPreview = preview()
    const inst = selectedInstance()
    if (!currentPreview || !inst) return
    const rawToken = token().trim()
    if (!rawToken && !hasToken()) {
      setError('请先填写 Memos Access Token')
      return
    }
    setError(null)
    setJob(null)
    setStarting(true)
    try {
      const { jobId } = await flomoApi.startImport({
        sessionId: currentPreview.sessionId,
        instanceId: inst.id,
        ...(rawToken ? { token: rawToken } : {}),
        rememberToken: rememberToken(),
        timezoneOffsetMinutes: timezoneOffset(),
        skipDuplicates: skipDuplicates(),
      })
      if (rawToken && rememberToken()) setHasToken(true)
      await pollJob(jobId)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setStarting(false)
    }
  }

  const cancel = async () => {
    const current = job()
    if (!current || current.status !== 'running') return
    try {
      await flomoApi.cancelJob(current.id)
    } catch (err) {
      setError((err as Error).message)
    }
  }

  const onSavedNewInstance = () => {
    setShowForm(false)
    void instancesApi
      .list()
      .then((list) => {
        setInstances(list)
        const newest = list.at(-1)
        if (newest) selectInstance(newest.id)
      })
      .catch((err: Error) => setError(err.message))
  }

  const percent = () => {
    const current = job()
    if (!current || current.total === 0) return 0
    return Math.min(100, Math.round((current.processed / current.total) * 100))
  }

  return (
    <div class={p.page}>
      <div class={p.head}>
        <h2 class={p.title}>数据导入</h2>
        <p class={p.lead}>
          上传 flomo 导出的 ZIP 压缩包，本地解析后导入到指定 Memos 实例，保留原始时间、标签、图片与语音。
        </p>
      </div>

      <Show when={error()}>
        {(message) => (
          <div class={u.bannerError} role="alert">
            {message()}
            <button type="button" class={u.bannerDismiss} onClick={() => setError(null)} aria-label="关闭">
              <Icon name="close" size={12} />
            </button>
          </div>
        )}
      </Show>

      <section class={c.card}>
        <h3 class={c.cardTitle}>1. 选择 flomo 导出文件</h3>
        <div class={c.uploadRow}>
          <input
            type="file"
            accept=".zip,application/zip"
            disabled={uploading() || starting()}
            onChange={(e) => {
              const file = e.currentTarget.files?.[0]
              e.currentTarget.value = ''
              if (file) void onFile(file)
            }}
          />
          <span class={s.hint}>
            {uploading() ? '正在解析导出文件…' : '只在本机服务端解析，不会把笔记发送到外部服务'}
          </span>
        </div>

        <Show when={preview()}>
          {(pv) => (
            <>
              <div class={c.summaryGrid}>
                <div class={c.stat}>
                  <p class={c.statLabel}>笔记数量</p>
                  <p class={c.statValue}>
                    {pv().summary.total} 条
                    {pv().summary.skipped > 0 ? `（忽略 ${pv().summary.skipped} 条异常）` : ''}
                  </p>
                </div>
                <div class={c.stat}>
                  <p class={c.statLabel}>时间范围</p>
                  <p class={[c.statValue, u.mono]}>
                    {pv().summary.earliest?.slice(0, 10) ?? '-'} ~ {pv().summary.latest?.slice(0, 10) ?? '-'}
                  </p>
                </div>
                <div class={c.stat}>
                  <p class={c.statLabel}>图片</p>
                  <p class={c.statValue}>
                    {pv().summary.imageCount} 张（{pv().summary.withImages} 条笔记）
                  </p>
                </div>
                <div class={c.stat}>
                  <p class={c.statLabel}>语音</p>
                  <p class={c.statValue}>
                    {pv().summary.audioCount} 段（{pv().summary.withAudio} 条笔记）
                  </p>
                </div>
                <div class={c.stat}>
                  <p class={c.statLabel}>缺失附件</p>
                  <p class={c.statValue}>{pv().summary.missingMedia} 个</p>
                </div>
              </div>

              <Show when={pv().summary.tags.length > 0}>
                <div class={u.row}>
                  <span class={s.hint}>标签：</span>
                  <For each={pv().summary.tags}>{(tag) => <span class={u.badge}>#{tag}</span>}</For>
                </div>
              </Show>

              <Show when={pv().warnings.length > 0}>
                <div class={u.bannerWarn}>
                  <span>
                    有 {pv().warnings.length} 条解析警告：{pv().warnings[0]}
                    {pv().warnings.length > 1 ? ' …' : ''}
                  </span>
                </div>
              </Show>

              <Show when={pv().notes.length > 0}>
                <div class={c.noteList}>
                  <For each={pv().notes}>
                    {(note) => (
                      <div class={c.noteItem}>
                        <div class={c.noteMeta}>
                          <span class={u.mono}>{note.timestamp}</span>
                          <Show when={note.imageCount > 0}>
                            <span>图片 {note.imageCount}</span>
                          </Show>
                          <Show when={note.audioCount > 0}>
                            <span>
                              语音 {note.audioCount}
                              {note.hasTranscript ? ' · 有转写' : ''}
                            </span>
                          </Show>
                          <For each={note.tags}>{(tag) => <span class={u.badge}>#{tag}</span>}</For>
                        </div>
                        <div class={c.noteText}>{note.preview}</div>
                      </div>
                    )}
                  </For>
                </div>
                <Show when={pv().summary.total > pv().notes.length}>
                  <p class={c.hint}>仅预览前 {pv().notes.length} 条，导入时会处理全部笔记。</p>
                </Show>
              </Show>
            </>
          )}
        </Show>
      </section>

      <Show when={preview()}>
        <section class={c.card}>
          <h3 class={c.cardTitle}>2. 选择目标 Memos 实例</h3>

          <div class={c.targetRow}>
            <select
              class={c.select}
              value={selectedId()}
              disabled={starting()}
              onChange={(e) => selectInstance(e.currentTarget.value)}
            >
              <option value="">请选择实例</option>
              <For each={instances()}>
                {(inst) => (
                  <option value={inst.id}>
                    {inst.name}（{inst.healthy ? '运行中' : '未运行'} · :{inst.effectivePort}）
                  </option>
                )}
              </For>
            </select>
            <button type="button" class={u.btn.ghost} disabled={starting()} onClick={() => setShowForm(true)}>
              新建实例
            </button>
            <Show when={selectedInstance()}>
              {(inst) => (
                <a class={[u.btn.ghost, u.linkBtn]} href={inst().url} target="_blank" rel="noreferrer">
                  打开 Memos
                </a>
              )}
            </Show>
          </div>

          <Show when={selectedInstance()}>
            {(inst) => (
              <p class={c.hint}>
                {inst().healthy ? '' : '该实例当前未运行，开始导入时会自动启动。'}
                全新实例请先在 Memos 中完成初始化并创建 Access Token，再回到这里粘贴。
              </p>
            )}
          </Show>

          <div class={c.fieldRow}>
            <span class={c.fieldLabel}>Memos Access Token</span>
            <div class={s.filedRow}>
              <input
                id="flomo-token"
                aria-label="Memos Access Token"
                type="password"
                autocomplete="off"
                class={[u.mono, s.grow]}
                value={token()}
                disabled={starting()}
                placeholder={
                  hasToken() ? '已保存令牌，留空继续使用已保存的' : '在 Memos 设置 → 访问令牌 中创建后粘贴'
                }
                onInput={(e) => setToken(e.currentTarget.value)}
              />
              <Show when={hasToken()}>
                <span class={u.badge}>已保存令牌</span>
              </Show>
            </div>
            <label class={c.checkLabel}>
              <input
                type="checkbox"
                checked={rememberToken()}
                disabled={starting()}
                onChange={(e) => setRememberToken(e.currentTarget.checked)}
              />
              在本机保存这个实例的令牌
            </label>
          </div>

          <div class={c.fieldRow}>
            <span class={c.fieldLabel}>时区偏移（分钟，相对 UTC；东八区为 480）</span>
            <input
              id="flomo-tz"
              aria-label="时区偏移（分钟，相对 UTC）"
              type="number"
              class={c.numInput}
              value={timezoneOffset()}
              disabled={starting()}
              onInput={(e) => setTimezoneOffset(Number(e.currentTarget.value) || 0)}
            />
          </div>

          <div class={c.checks}>
            <label class={c.checkLabel}>
              <input
                type="checkbox"
                checked={skipDuplicates()}
                disabled={starting()}
                onChange={(e) => setSkipDuplicates(e.currentTarget.checked)}
              />
              跳过以前已导入的笔记（按内容指纹去重）
            </label>
          </div>

          <div class={c.actions}>
            <button
              type="button"
              class={u.btn.primary}
              disabled={starting() || !preview() || !selectedInstance()}
              onClick={() => void start()}
            >
              {starting() ? '导入中…' : '开始导入'}
            </button>
            <Show when={job()?.status === 'running'}>
              <button type="button" class={u.btn.ghost} onClick={() => void cancel()}>
                取消导入
              </button>
            </Show>
          </div>
        </section>
      </Show>

      <Show when={starting() || job()}>
        <section class={c.card}>
          <h3 class={c.cardTitle}>3. 导入进度</h3>
          <Show when={job()} fallback={<p class={c.hint}>正在提交导入任务…</p>}>
            {(j) => (
              <>
                <div class={c.jobStats}>
                  <span>状态：{STATUS_TEXT[j().status]}</span>
                  <span>
                    进度：{j().processed} / {j().total}（{percent()}%）
                  </span>
                  <span>成功：{j().created}</span>
                  <span>跳过：{j().skipped}</span>
                  <span>失败：{j().failed}</span>
                </div>
                <div class={c.progressTrack}>
                  <div class={c.progressBar} style={{ width: `${percent()}%` }} />
                </div>
                <Show when={j().errors.length > 0}>
                  <ul class={c.errorList}>
                    <For each={j().errors}>
                      {(item) => (
                        <li>
                          {item.index >= 0 ? `#${item.index + 1} ${item.timestamp}：` : ''}
                          {item.message}
                        </li>
                      )}
                    </For>
                  </ul>
                </Show>
              </>
            )}
          </Show>
        </section>
      </Show>

      <Show when={showForm()}>
        <InstanceForm
          initial={null}
          system={system()}
          onClose={() => setShowForm(false)}
          onSaved={onSavedNewInstance}
          onError={(message) => setError(message)}
        />
      </Show>
    </div>
  )
}
