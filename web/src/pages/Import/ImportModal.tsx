import { createEffect, createSignal, For, Show } from 'solid-js'

import type { FlomoJob } from '@/types'

import Button from '@/components/Button'
import Icon from '@/components/Icon'
import Modal from '@/components/Modal'
import * as c from '@/pages/Import/Import.css'
import InstanceForm from '@/pages/Instances/InstanceForm'
import { appStore } from '@/stores/app'
import {
  cancelFlomoImport,
  flomoImportStore as store,
  selectFlomoInstance,
  startFlomoImport,
} from '@/stores/flomoImport'
import { toast } from '@/stores/toast'
import * as s from '@/styles/settings.css'
import * as u from '@/styles/ui.css'

const STATUS_TEXT: Record<FlomoJob['status'], string> = {
  running: '导入中',
  done: '已完成',
  failed: '失败',
  cancelled: '已取消',
}

const percentOf = (job: FlomoJob | null) => {
  if (!job || job.total === 0) return 0
  return Math.min(100, Math.round((job.processed / job.total) * 100))
}

const fmtDuration = (ms: number) => {
  const totalSec = Math.round(ms / 1000)
  const min = Math.floor(totalSec / 60)
  const sec = totalSec % 60
  return min > 0 ? `${min} 分 ${sec} 秒` : `${sec} 秒`
}

const hasEta = (job: FlomoJob | null) => {
  const eta = job?.etaMs
  return eta != null && eta > 0
}

const job = () => store.job()
const running = () => job()?.status === 'running'
const finished = () => job() !== null && !running()

const phase = () => {
  if (store.uploading()) return 'parsing'
  if (store.preview()) return 'review'
  if (store.isActive()) return 'progress'
  return 'idle'
}

const title = () => {
  switch (phase()) {
    case 'parsing':
      return '解析导出文件'
    case 'review':
      return '确认导入'
    case 'progress': {
      const status = job()?.status
      if (status === 'done') return '导入完成'
      if (status === 'failed') return '导入失败'
      if (status === 'cancelled') return '已取消导入'
      return '导入进度'
    }
    default:
      return ''
  }
}

const onBackdrop = () => {
  if (phase() === 'review' || finished() || store.error() !== null) store.discard()
}

const selectedInstance = () => appStore.instances().find((i) => i.id === store.selectedId())

const renderFooter = () => {
  if (phase() === 'review') {
    return (
      <>
        <button type="button" class={u.btn.ghost} disabled={store.starting()} onClick={() => store.discard()}>
          取消
        </button>
        <Button
          loading={store.starting()}
          disabled={
            !store.preview() || !selectedInstance() || (store.checkingToken() && !store.token().trim())
          }
          onClick={() => void startFlomoImport()}
        >
          开始导入
        </Button>
      </>
    )
  }
  if (phase() === 'progress') {
    return (
      <>
        <Show when={running()}>
          <button
            type="button"
            class={u.btn.ghost}
            disabled={store.cancelling()}
            onClick={() => void cancelFlomoImport()}
          >
            {store.cancelling() ? '取消中…' : '取消导入'}
          </button>
        </Show>
        <Show when={finished() || store.error() !== null}>
          <button type="button" class={u.btn.ghost} onClick={() => store.discard()}>
            关闭
          </button>
        </Show>
        <Show when={running() || (job() === null && store.isActive())}>
          <button type="button" class={u.btn.ghost} onClick={() => store.collapse()}>
            收起
          </button>
        </Show>
      </>
    )
  }
  return undefined
}

/** 导入向导弹窗：解析 → 预览确认 → 进度/结果。状态都在 flomoImport store 里，可随时收起为右侧胶囊 */
export default function ImportModal() {
  const [showForm, setShowForm] = createSignal(false)

  // 预览出现后，实例列表变化时确保默认选中一个实例
  createEffect(
    () => {
      if (!store.expanded() || !store.preview() || store.selectedId() || running()) return
      const list = appStore.instances()
      return (list.find((item) => item.healthy) ?? list[0])?.id
    },
    (id) => {
      if (id) selectFlomoInstance(id)
    },
  )

  const onSavedNewInstance = () => {
    setShowForm(false)
    void appStore
      .refresh()
      .then(() => {
        const newest = appStore.instances().at(-1)
        if (newest) selectFlomoInstance(newest.id)
        return undefined
      })
      .catch((err: Error) => toast.error(err.message))
  }

  return (
    <>
      <Modal
        open={store.expanded() && phase() !== 'idle'}
        title={title()}
        label="导入 flomo 数据"
        size="lg"
        onDismiss={onBackdrop}
        footer={renderFooter()}
      >
        <Show when={store.error()}>
          {(message) => (
            <div class={u.bannerError} role="alert">
              {message()}
              <button
                type="button"
                class={u.bannerDismiss}
                onClick={() => store.clearError()}
                aria-label="关闭"
              >
                <Icon name="close" size={12} />
              </button>
            </div>
          )}
        </Show>

        <Show when={phase() === 'parsing'}>
          <div class={c.parsing}>
            <span class={u.spinner} aria-hidden="true" />
            <span>正在解析 ZIP 文件…</span>
          </div>
        </Show>

        <Show when={phase() === 'review'}>
          <Show when={store.preview()}>
            {(pv) => (
              <div class={c.reviewBody}>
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
                      {pv().summary.earliest?.slice(0, 10) ?? '-'} ~{' '}
                      {pv().summary.latest?.slice(0, 10) ?? '-'}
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
                  <div class={c.tagSection}>
                    <span class={c.tagLabel}>标签：</span>
                    <div class={c.tagList}>
                      <For each={pv().summary.tags}>{(tag) => <span class={u.badge}>#{tag}</span>}</For>
                    </div>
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
              </div>
            )}
          </Show>

          <div class={c.reviewBody}>
            <h4 class={c.cardTitle}>目标实例与导入选项</h4>
            <div class={c.targetRow}>
              <select
                class={c.select}
                value={store.selectedId()}
                disabled={store.starting()}
                onChange={(e) => selectFlomoInstance(e.currentTarget.value)}
              >
                <option value="">{appStore.loading() ? '实例加载中…' : '请选择实例'}</option>
                <For each={appStore.instances()}>
                  {(inst) => (
                    <option value={inst.id}>
                      {inst.name}（{inst.healthy ? '运行中' : '未运行'} · :{inst.port}）
                    </option>
                  )}
                </For>
              </select>
              <button
                type="button"
                class={u.btn.ghost}
                disabled={store.starting()}
                onClick={() => setShowForm(true)}
              >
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
                  value={store.token()}
                  disabled={store.starting()}
                  placeholder={
                    store.hasToken()
                      ? '已保存令牌，留空继续使用已保存的'
                      : '在 Memos 设置 → 访问令牌 中创建后粘贴'
                  }
                  onInput={(e) => store.setToken(e.currentTarget.value)}
                />
                <Show when={store.checkingToken()}>
                  <span class={u.badge}>查询令牌中…</span>
                </Show>
                <Show when={store.hasToken()}>
                  <span class={u.badge}>已保存令牌</span>
                </Show>
              </div>
              <label class={c.checkLabel}>
                <input
                  type="checkbox"
                  checked={store.rememberToken()}
                  disabled={store.starting()}
                  onChange={(e) => store.setRememberToken(e.currentTarget.checked)}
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
                value={store.timezoneOffset()}
                disabled={store.starting()}
                onInput={(e) => store.setTimezoneOffset(Number(e.currentTarget.value) || 0)}
              />
            </div>

            <div class={c.checks}>
              <label class={c.checkLabel}>
                <input
                  type="checkbox"
                  checked={store.skipDuplicates()}
                  disabled={store.starting()}
                  onChange={(e) => store.setSkipDuplicates(e.currentTarget.checked)}
                />
                跳过以前已导入的笔记（按内容指纹去重）
              </label>
            </div>

            <p class={c.hint}>
              已知限制：flomo 导出文件不含笔记 ID，笔记间的内部链接
              （v.flomoapp.com/mine/?memo_id=…）无法自动转换为 Memos 内部引用， 会以原始链接形式保留在正文中。
            </p>
          </div>
        </Show>

        <Show when={phase() === 'progress'}>
          <Show when={job()} fallback={<p class={c.hint}>正在提交导入任务…</p>}>
            {(j) => (
              <div class={c.reviewBody}>
                <div class={c.jobStats}>
                  <span>
                    状态：
                    {store.cancelling() && j().status === 'running' ? '取消中…' : STATUS_TEXT[j().status]}
                  </span>
                  <span>
                    进度：{j().processed} / {j().total}（{percentOf(j())}%）
                  </span>
                  <span>成功：{j().created}</span>
                  <span>跳过：{j().skipped}</span>
                  <span>失败：{j().failed}</span>
                </div>
                <Show when={j().status === 'running'}>
                  <div class={c.jobStats}>
                    <span>已用时间：{fmtDuration(j().elapsedMs)}</span>
                    <Show when={j().ratePerMinute != null}>
                      <span>速度：{Math.round(j().ratePerMinute!)} 条/分钟</span>
                    </Show>
                    <Show when={hasEta(store.job())}>
                      <span>预计剩余：{fmtDuration(store.job()?.etaMs ?? 0)}</span>
                    </Show>
                    <Show when={j().avgRequestMs != null}>
                      <span>平均请求：{Math.round(j().avgRequestMs!)}</span>
                    </Show>
                    <Show when={j().retryCount > 0}>
                      <span>重试：{j().retryCount} 次</span>
                    </Show>
                  </div>
                </Show>
                <div class={c.progressTrack}>
                  <div class={c.progressBar} style={{ width: `${percentOf(j())}%` }} />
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
              </div>
            )}
          </Show>
        </Show>
      </Modal>

      <Show when={showForm()}>
        <InstanceForm
          initial={null}
          system={appStore.system()}
          onClose={() => setShowForm(false)}
          onSaved={onSavedNewInstance}
          onError={(message) => toast.error(message)}
        />
      </Show>
    </>
  )
}
