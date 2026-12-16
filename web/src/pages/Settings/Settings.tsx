import { createSignal, onSettled, Show } from 'solid-js'

import type { SystemInfo } from '@/types'

import { systemApi } from '@/api/system'
import DirPicker from '@/components/DirPicker'
import Icon from '@/components/Icon'
import { dirOf } from '@/lib/paths'
import * as c from '@/pages/Settings/Settings.css'
import { paths } from '@/router'
import * as f from '@/styles/form.css'
import * as p from '@/styles/placeholder.css'
import * as s from '@/styles/settings.css'
import * as u from '@/styles/ui.css'

export default function SettingsPage() {
  const [system, setSystem] = createSignal<SystemInfo | null>(null)
  const [path, setPath] = createSignal('')
  const [rateLimitDisabled, setRateLimitDisabled] = createSignal(false)
  const [rateLimitChanged, setRateLimitChanged] = createSignal(false)
  const [browseDir, setBrowseDir] = createSignal('')
  const [browsing, setBrowsing] = createSignal(true)
  const [check, setCheck] = createSignal<{ ok: boolean; text: string } | null>(null)
  const [loading, setLoading] = createSignal(true)
  const [saving, setSaving] = createSignal(false)
  const [error, setError] = createSignal<string | null>(null)
  const [notice, setNotice] = createSignal<string | null>(null)

  const applySystem = (sys: SystemInfo) => {
    setSystem(sys)
    setPath(sys.memosExe)
    setRateLimitDisabled(sys.rateLimitDisabled)
    setRateLimitChanged(false)
    setBrowseDir(dirOf(sys.memosExe))
  }

  const load = async () => {
    setLoading(true)
    try {
      applySystem(await systemApi.system())
      setError(null)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setLoading(false)
    }
  }

  onSettled(() => {
    void load()
  })

  const verify = async () => {
    setCheck(null)
    setError(null)
    try {
      const r = await systemApi.verifyExe(path())
      setCheck(
        r.ok
          ? { ok: true, text: `可用：memos ${r.version ?? ''}`.trim() }
          : { ok: false, text: r.error ?? '验证失败' },
      )
    } catch (err) {
      setCheck({ ok: false, text: (err as Error).message })
    }
  }

  const save = async () => {
    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      const sys = await systemApi.updateConfig(path(), { rateLimitDisabled: rateLimitDisabled() })
      applySystem(sys)
      setCheck(null)
      setNotice(
        rateLimitChanged() && sys.rateLimitDisabled !== rateLimitDisabled()
          ? '设置已保存'
          : rateLimitChanged()
            ? '设置已保存。限流开关已变更，重启实例后生效'
            : '设置已保存',
      )
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div class={p.page}>
      <div class={p.head}>
        <h2 class={p.title}>设置</h2>
        <p class={p.lead}>全局配置，对所有实例生效。</p>
      </div>

      <Show when={!loading()} fallback={<div class={c.card}>加载中…</div>}>
        <section class={c.card}>
          <h3 class={c.sectionTitle}>实例启动</h3>

          <label class={f.field}>
            <span class={f.fieldLabel}>memos 可执行文件</span>
            <div class={s.filedRow}>
              <input
                class={[u.mono, s.grow]}
                value={path()}
                onInput={(e) => {
                  setPath(e.currentTarget.value)
                  setCheck(null)
                  setNotice(null)
                }}
                placeholder="例如 D:\tools\memos\memos.exe"
              />
              <button type="button" class={u.btn.ghost} onClick={() => setBrowsing((v) => !v)}>
                {browsing() ? '收起' : '浏览'}
              </button>
              <button type="button" class={u.btn.ghost} onClick={() => void verify()}>
                验证
              </button>
            </div>
            <small class={f.fieldHint}>
              所有实例共用这一个可执行文件，只在启动时使用这里填写的路径，不再自动猜测。
            </small>
          </label>

          <Show when={check()}>
            {(res) => <div class={res().ok ? s.verifyOk : s.verifyBad}>{res().text}</div>}
          </Show>

          <Show when={browsing()}>
            <DirPicker
              dir={browseDir()}
              mode="file"
              onSelectDir={setBrowseDir}
              onPick={(picked) => {
                setPath(picked)
                setCheck(null)
                setNotice(null)
              }}
              onError={(message) => setError(message)}
            />
          </Show>

          <label class={f.checkbox}>
            <input
              type="checkbox"
              class={f.checkboxInput}
              checked={rateLimitDisabled()}
              onChange={(e) => {
                setRateLimitDisabled(e.currentTarget.checked)
                setRateLimitChanged(true)
              }}
            />
            <span class={f.checkboxLabel}>
              关闭实例 API 限流（--rate-limit=false）
              <small class={f.checkboxHint}>
                Memos 默认限制写入 120 条/分钟，批量导入会被限流拖慢（约 3 倍耗时）。
                实例只监听本机，无公网滥用风险，可安全关闭。仅对之后新启动的实例生效， 已运行的实例需重启。
              </small>
            </span>
          </label>

          <Show when={rateLimitChanged()}>
            <div class={s.verifyOk}>限流开关已修改，保存后需重启实例才会生效。</div>
          </Show>

          <div class={c.actions}>
            <a href={paths()} class={[u.btn.ghost, u.linkBtn]}>
              返回实例管理
            </a>
            <button type="button" class={u.btn.primary} disabled={saving()} onClick={() => void save()}>
              {saving() ? '保存中…' : '保存'}
            </button>
          </div>
        </section>
      </Show>

      <Show when={error()}>
        {(message) => (
          <div class={u.bannerError}>
            {message()}
            <button type="button" class={u.bannerDismiss} onClick={() => setError(null)} aria-label="关闭">
              <Icon name="close" size={12} />
            </button>
          </div>
        )}
      </Show>
      <Show when={notice()}>{(message) => <div class={u.bannerOk}>{message()}</div>}</Show>

      <Show when={system()}>
        {(sys) => (
          <p class={s.hint}>
            当前配置：{sys().memosExe || '未配置'}
            {sys().memosExists && sys().memosVersion ? `（memos ${sys().memosVersion}）` : ''}
          </p>
        )}
      </Show>
    </div>
  )
}
