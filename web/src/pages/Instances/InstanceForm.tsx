import { createEffect, createSignal, createUniqueId, Show, untrack } from 'solid-js'

import type { DataDirCheck, FormValues, InstanceView, SystemInfo } from '@/types'

import { instancesApi } from '@/api/instances'
import Button from '@/components/Button'
import DirPicker from '@/components/DirPicker'
import Modal from '@/components/Modal'
import * as m from '@/components/Modal.css'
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
      // 新建时先用默认值占位，随后异步向后端请求真实推荐端口（会跳过已登记/已占用端口）
      port: props.initial?.port ?? (props.system?.defaultPort ?? 8081) + 1,
      dataDir: props.initial?.dataDir ?? '',
      autoStart: props.initial?.autoStart ?? false,
    })),
  )
  const [saving, setSaving] = createSignal(false)
  const [browsing, setBrowsing] = createSignal(false)
  const [browseDir, setBrowseDir] = createSignal('')
  const [dirCheck, setDirCheck] = createSignal<DataDirCheck | null>(null)
  const [checkingDir, setCheckingDir] = createSignal(false)
  const formId = createUniqueId()
  const initialDataDir = untrack(() => props.initial?.dataDir ?? '')

  // 数据目录变化后（输入或选择目录）实时向后端查询合法性并给出提示
  createEffect(
    () => ({ dir: values().dataDir.trim(), id: props.initial?.id ?? null }),
    ({ dir, id }) => {
      if (!dir || (id && dir === initialDataDir)) {
        setDirCheck(null)
        setCheckingDir(false)
        return
      }
      setCheckingDir(true)
      let cancelled = false
      const timer = window.setTimeout(() => {
        void instancesApi
          .checkDataDir(dir, id)
          .then((res) => {
            if (!cancelled) {
              setDirCheck(res)
              setCheckingDir(false)
            }
            return undefined
          })
          .catch((err: Error) => {
            if (!cancelled) {
              setDirCheck({ ok: false, message: err.message })
              setCheckingDir(false)
            }
          })
      }, 250)
      return () => {
        cancelled = true
        window.clearTimeout(timer)
      }
    },
  )

  // 新建实例：打开表单时即请求一次空闲端口推荐（后端会排除已登记端口）。
  // 编辑实例不请求，保持用户已配置的端口。
  if (!props.initial) {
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
    <Modal
      open
      title={props.initial ? `编辑「${props.initial.name}」` : '新建实例'}
      size="md"
      onDismiss={() => props.onClose()}
      footer={
        <>
          <button type="button" class={u.btn.ghost} onClick={() => props.onClose()}>
            取消
          </button>
          <Button
            type="submit"
            form={formId}
            loading={saving()}
            disabled={!values().dataDir.trim() || dirCheck()?.ok === false}
          >
            保存
          </Button>
        </>
      }
    >
      <form
        id={formId}
        class={m.stack}
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <label class={f.field}>
          <span class={f.fieldLabel}>名称</span>
          <input
            autofocus
            value={values().name}
            onInput={(e) => set('name', e.currentTarget.value)}
            placeholder="例如：工作笔记"
          />
        </label>

        <label class={f.field}>
          <span class={f.fieldLabel}>端口</span>
          <div class={u.row}>
            <input
              type="number"
              min={1024}
              max={65535}
              value={values().port}
              onInput={(e) => set('port', Number(e.currentTarget.value))}
            />
            <button type="button" class={u.btn.ghost} onClick={() => void pickFreePort()}>
              找空闲端口
            </button>
          </div>
        </label>

        <label class={f.field}>
          <span class={f.fieldLabel}>数据目录</span>
          <div class={s.filedRow}>
            <input
              class={[u.mono, s.grow]}
              value={values().dataDir}
              onInput={(e) => set('dataDir', e.currentTarget.value)}
            />
            <button
              type="button"
              class={u.btn.ghost}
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
          <Show when={checkingDir()}>
            <small class={f.fieldHint}>正在检查数据目录…</small>
          </Show>
          <Show when={!checkingDir() && dirCheck()?.message}>
            <small class={dirCheck()!.ok ? s.verifyOk : s.verifyBad}>{dirCheck()!.message}</small>
          </Show>
          <small class={f.fieldHint}>
            每个实例必须独立目录；目录不存在时会在保存时自动创建；已有 memos_prod.db
            的目录会接管其数据，非空且没有 memos_prod.db
            的目录不会被接受；目录写入数据后将不能再修改，如需更换请新建实例
          </small>
        </label>

        <Show when={browsing()}>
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
      </form>
    </Modal>
  )
}
