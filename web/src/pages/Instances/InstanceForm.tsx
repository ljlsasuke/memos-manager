import { createSignal, Show, untrack } from 'solid-js'

import type { FormValues, InstanceView, SystemInfo } from '@/types'

import { instancesApi } from '@/api/instances'
import DirPicker from '@/components/DirPicker'
import { dirOf } from '@/lib/paths'
import * as f from '@/styles/form.css'
import * as s from '@/styles/settings.css'
import * as u from '@/styles/ui.css'

interface Props {
  initial: InstanceView | null
  system: SystemInfo | null
  onClose: () => void
  onSaved: () => void
  onError: (message: string) => void
}

export default function InstanceForm(props: Props) {
  // 只在这里取一次初值：untrack 后传给 createSignal 的是普通对象 →
  // 得到的是普通信号，用户输入不会被 props.system 的轮询刷新覆盖（否则端口会在 3 秒后跳回默认值）
  const [values, setValues] = createSignal<FormValues>(
    untrack(() => ({
      name: props.initial?.name ?? '',
      noArgs: props.initial?.noArgs ?? false,
      // 新建时先用默认值占位，随后异步向后端请求真实推荐端口（会跳过已登记/已占用端口）
      port: props.initial?.noArgs
        ? (props.system?.defaultPort ?? 8081)
        : (props.initial?.effectivePort ?? (props.system?.defaultPort ?? 8081) + 1),
      dataDir: props.initial?.effectiveDataDir ?? '',
      autoStart: props.initial?.autoStart ?? false,
    })),
  )
  const [saving, setSaving] = createSignal(false)
  const [browsing, setBrowsing] = createSignal(false)
  const [browseDir, setBrowseDir] = createSignal('')

  // 新建实例：打开表单时即请求一次空闲端口推荐（后端会排除已登记端口）。
  // 编辑实例不请求，保持用户已配置的端口。
  if (!props.initial && !untrack(() => values()).noArgs) {
    void instancesApi
      .freePort((props.system?.defaultPort ?? 8081) + 1)
      .then((result) => {
        // 用户可能已经手动改过端口，只在仍等于初始占位值时覆盖
        setValues((prev) =>
          prev.port === (props.system?.defaultPort ?? 8081) + 1 ? { ...prev, port: result.port } : prev,
        )
        return undefined
      })
      .catch(() => {
        /* 推荐失败保持占位值，用户仍可手填或点「找空闲端口」 */
      })
  }

  const patch = (next: Partial<FormValues>) => setValues((prev) => ({ ...prev, ...next }))
  const set = <K extends keyof FormValues>(key: K, value: FormValues[K]) =>
    patch({ [key]: value } as Partial<FormValues>)

  const pickFreePort = async () => {
    try {
      const result = await instancesApi.freePort(values().port || 8081)
      set('port', result.port)
    } catch (err) {
      props.onError((err as Error).message)
    }
  }

  const submit = async () => {
    setSaving(true)
    try {
      if (props.initial) await instancesApi.update(props.initial.id, values())
      else await instancesApi.create(values())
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
      <form
        class={f.dialog}
        role="dialog"
        aria-modal="true"
        aria-label={props.initial ? `编辑「${props.initial.name}」` : '新建实例'}
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <h3 class={f.dialogTitle}>{props.initial ? `编辑「${props.initial.name}」` : '新建实例'}</h3>

        <label class={f.field}>
          <span class={f.fieldLabel}>名称</span>
          <input
            autofocus
            value={values().name}
            onInput={(e) => set('name', e.currentTarget.value)}
            placeholder="例如：工作笔记"
          />
        </label>

        <label class={f.checkbox}>
          <input
            type="checkbox"
            class={f.checkboxInput}
            checked={values().noArgs}
            onChange={(e) => set('noArgs', e.currentTarget.checked)}
          />
          <span class={f.checkboxLabel}>
            无参数启动（等价于双击 memos.exe）
            <small class={f.checkboxHint}>
              端口固定 {props.system?.defaultPort ?? 8081}，数据目录由 memos 默认逻辑决定
            </small>
          </span>
        </label>

        <label class={f.field}>
          <span class={f.fieldLabel}>端口</span>
          <div class={u.row}>
            <input
              type="number"
              min={1024}
              max={65535}
              disabled={values().noArgs}
              value={values().noArgs ? (props.system?.defaultPort ?? 8081) : values().port}
              onInput={(e) => set('port', Number(e.currentTarget.value))}
            />
            <button
              type="button"
              class={u.btn.ghost}
              disabled={values().noArgs}
              onClick={() => void pickFreePort()}
            >
              找空闲端口
            </button>
          </div>
        </label>

        <label class={f.field}>
          <span class={f.fieldLabel}>数据目录</span>
          <div class={s.filedRow}>
            <input
              class={[u.mono, s.grow]}
              disabled={values().noArgs}
              value={values().noArgs ? (props.system?.defaultDataDir ?? '') : values().dataDir}
              onInput={(e) => set('dataDir', e.currentTarget.value)}
            />
            <button
              type="button"
              class={u.btn.ghost}
              disabled={values().noArgs}
              onClick={() => {
                if (!browsing()) {
                  setBrowseDir(dirOf(values().dataDir))
                }
                setBrowsing((v) => !v)
              }}
            >
              {browsing() ? '收起' : '浏览'}
            </button>
          </div>
          <small class={f.fieldHint}>
            每个实例必须独立目录；目录里已有 memos_prod.db 时会自动接管那份数据
          </small>
        </label>

        <Show when={browsing() && !values().noArgs}>
          <DirPicker
            dir={browseDir()}
            mode="dir"
            onSelectDir={(dir) => {
              // 单击树节点即把它作为当前数据目录（输入框同步更新），仍可继续展开子目录
              setBrowseDir(dir)
              set('dataDir', dir)
            }}
            onPick={(picked) => {
              set('dataDir', picked)
              setBrowsing(false)
            }}
            onError={(message) => props.onError(message)}
          />
        </Show>

        <label class={f.checkbox}>
          <input
            type="checkbox"
            class={f.checkboxInput}
            checked={values().autoStart}
            onChange={(e) => set('autoStart', e.currentTarget.checked)}
          />
          <span class={f.checkboxLabel}>
            管理器启动时自动拉起
            <small class={f.checkboxHint}>只是本管理器重启时自动启动，不等同于开机自启</small>
          </span>
        </label>

        <div class={f.dialogActions}>
          <button type="button" class={u.btn.ghost} onClick={() => props.onClose()}>
            取消
          </button>
          <button type="submit" class={u.btn.primary} disabled={saving()}>
            {saving() ? '保存中…' : '保存'}
          </button>
        </div>
      </form>
    </div>
  )
}
