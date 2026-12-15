import { createSignal, Show } from 'solid-js'

import type { SystemInfo } from '@/types'

import { systemApi } from '@/api/system'
import DirPicker from '@/components/DirPicker'
import { dirOf } from '@/lib/paths'
import * as f from '@/styles/form.css'
import * as s from '@/styles/settings.css'
import * as u from '@/styles/ui.css'

interface Props {
  system: SystemInfo | null
  onClose: () => void
  onSaved: () => void
  onError: (message: string) => void
}

export default function SettingsDialog(props: Props) {
  const [path, setPath] = createSignal(props.system?.memosExe ?? '')
  const [browseDir, setBrowseDir] = createSignal(dirOf(props.system?.memosExe ?? ''))
  const [browsing, setBrowsing] = createSignal(true)
  const [check, setCheck] = createSignal<{ ok: boolean; text: string } | null>(null)
  const [saving, setSaving] = createSignal(false)

  const verify = async () => {
    setCheck(null)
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
    try {
      await systemApi.updateConfig(path())
      props.onSaved()
      props.onClose()
    } catch (err) {
      props.onError((err as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      class={u.overlay}
      role="presentation"
      onMouseDown={(e) => {
        if (e.currentTarget === e.target) props.onClose()
      }}
    >
      <div class={f.dialog} role="dialog" aria-modal="true" aria-label="设置">
        <h3 class={f.dialogTitle}>设置</h3>

        <label class={f.field}>
          <span class={f.fieldLabel}>memos 可执行文件</span>
          <div class={s.filedRow}>
            <input
              class={[u.mono, s.grow]}
              value={path()}
              onInput={(e) => {
                setPath(e.currentTarget.value)
                setCheck(null)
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

        <Show when={check()}>{(c) => <div class={c().ok ? s.verifyOk : s.verifyBad}>{c().text}</div>}</Show>

        <Show when={browsing()}>
          <DirPicker
            dir={browseDir()}
            mode="file"
            onSelectDir={setBrowseDir}
            onPick={(picked) => {
              setPath(picked)
              setCheck(null)
            }}
            onError={(message) => props.onError(message)}
          />
        </Show>

        <div class={f.dialogActions}>
          <button type="button" class={u.btn.ghost} onClick={() => props.onClose()}>
            取消
          </button>
          <button type="button" class={u.btn.primary} disabled={saving()} onClick={() => void save()}>
            {saving() ? '保存中…' : '保存'}
          </button>
        </div>
      </div>
    </div>
  )
}
