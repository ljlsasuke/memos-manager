import { createMemo, createSignal, Errored, Loading, Show } from 'solid-js'

import type { SystemInfo } from '@/types'

import { systemApi } from '@/api/system'
import Button from '@/components/Button'
import DirPicker from '@/components/DirPicker'
import { dirOf } from '@/lib/paths'
import * as c from '@/pages/Settings/Settings.css'
import { paths } from '@/router'
import { toast } from '@/stores/toast'
import * as f from '@/styles/form.css'
import * as p from '@/styles/placeholder.css'
import * as s from '@/styles/settings.css'
import * as u from '@/styles/ui.css'

export default function SettingsPage() {
  const initial = createMemo(() => systemApi.system())

  return (
    <div class={p.page}>
      <div class={p.head}>
        <h2 class={p.title}>设置</h2>
        <p class={p.lead}>全局配置，对所有实例生效。</p>
      </div>

      <Loading fallback={<div class={c.card}>加载中…</div>}>
        <Errored
          fallback={(err, reset) => (
            <div class={c.card}>
              <p class={s.verifyBad}>加载设置失败：{(err() as Error).message}</p>
              <button type="button" class={u.btn.ghost} onClick={reset}>
                重试
              </button>
            </div>
          )}
        >
          <Show when={initial()} keyed>
            {renderSettingsForm}
          </Show>
        </Errored>
      </Loading>
    </div>
  )
}

function renderSettingsForm(initial: SystemInfo) {
  const [system, setSystem] = createSignal(initial)
  const [path, setPath] = createSignal(initial.memosExe)
  const [rateLimitDisabled, setRateLimitDisabled] = createSignal(initial.rateLimitDisabled)
  const rateLimitChanged = () => rateLimitDisabled() !== system().rateLimitDisabled
  const [browseDir, setBrowseDir] = createSignal(dirOf(initial.memosExe))
  const [browsing, setBrowsing] = createSignal(true)
  const [check, setCheck] = createSignal<{ ok: boolean; text: string } | null>(null)
  let verification = 0
  const [saving, setSaving] = createSignal(false)

  const changePath = (next: string) => {
    verification++
    setPath(next)
    setCheck(null)
  }

  const verify = async () => {
    const request = ++verification
    setCheck(null)
    try {
      const r = await systemApi.verifyExe(path())
      if (request !== verification) return
      setCheck(
        r.ok
          ? { ok: true, text: `可用：memos ${r.version ?? ''}`.trim() }
          : { ok: false, text: r.error ?? '验证失败' },
      )
    } catch (err) {
      if (request === verification) setCheck({ ok: false, text: (err as Error).message })
    }
  }

  const save = async () => {
    setSaving(true)
    try {
      const sys = await systemApi.updateConfig(path(), { rateLimitDisabled: rateLimitDisabled() })
      const rebootHint = sys.rateLimitDisabled !== system().rateLimitDisabled
      setSystem(sys)
      changePath(sys.memosExe)
      setRateLimitDisabled(sys.rateLimitDisabled)
      setBrowseDir(dirOf(sys.memosExe))
      toast.success(rebootHint ? '设置已保存。限流开关已变更，重启实例后生效' : '设置已保存')
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <section class={c.card}>
        <h3 class={c.sectionTitle}>实例启动</h3>

        <label class={f.field}>
          <span class={f.fieldLabel}>memos 可执行文件</span>
          <div class={s.filedRow}>
            <input
              class={[u.mono, s.grow]}
              value={path()}
              onInput={(e) => changePath(e.currentTarget.value)}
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
            onPick={changePath}
            onError={(message) => toast.error(message)}
          />
        </Show>

        <label class={f.checkbox}>
          <input
            type="checkbox"
            class={f.checkboxInput}
            checked={rateLimitDisabled()}
            onChange={(e) => setRateLimitDisabled(e.currentTarget.checked)}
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
          <Button loading={saving()} onClick={() => void save()}>
            保存
          </Button>
        </div>
      </section>

      <p class={s.hint}>
        当前配置：{system().memosExe || '未配置'}
        {system().memosExists && system().memosVersion ? `（memos ${system().memosVersion}）` : ''}
      </p>
    </>
  )
}
