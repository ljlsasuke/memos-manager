import { createMemo, createSignal, For, onSettled, Show } from 'solid-js'

import type { InstanceView, SystemInfo } from '@/types'

import { instancesApi } from '@/api/instances'
import { systemApi } from '@/api/system'
import Icon from '@/components/Icon'
import SettingsDialog from '@/components/SettingsDialog'
import InstanceCard from '@/pages/Instances/InstanceCard'
import InstanceForm from '@/pages/Instances/InstanceForm'
import * as s from '@/pages/Instances/Instances.css'
import LogDrawer from '@/pages/Instances/LogDrawer'
import * as u from '@/styles/ui.css'

const POLL_MS = 3000

export default function Instances() {
  const [system, setSystem] = createSignal<SystemInfo | null>(null)
  const [instances, setInstances] = createSignal<InstanceView[]>([])
  const [busyId, setBusyId] = createSignal<string | null>(null)
  const [error, setError] = createSignal<string | null>(null)
  const [notice, setNotice] = createSignal<string | null>(null)
  const [formFor, setFormFor] = createSignal<InstanceView | 'new' | null>(null)
  const [logFor, setLogFor] = createSignal<InstanceView | null>(null)
  const [showSettings, setShowSettings] = createSignal(false)

  const runningCount = createMemo(() => instances().filter((i) => i.status === 'running').length)
  const needSetup = createMemo(() => {
    const sys = system()
    return !!sys && (!sys.memosExe || !sys.memosExists)
  })
  const setupHint = createMemo(() => {
    const sys = system()
    if (!sys) return ''
    return sys.memosExe ? `配置的 memos.exe 不存在：${sys.memosExe}` : '还没有配置 memos.exe，实例无法启动'
  })

  let noticeTimer: number | undefined
  const showNotice = (text: string) => {
    setNotice(text)
    window.clearTimeout(noticeTimer)
    noticeTimer = window.setTimeout(() => setNotice(null), 2500)
  }

  const refresh = async () => {
    try {
      const [sys, list] = await Promise.all([systemApi.system(), instancesApi.list()])
      setSystem(sys)
      setInstances(list)
      setError(null)
    } catch (err) {
      setError((err as Error).message)
    }
  }

  // 首次加载 + 轮询；返回的清理函数在组件销毁时执行
  onSettled(() => {
    void refresh()
    const timer = window.setInterval(() => void refresh(), POLL_MS)
    return () => {
      window.clearInterval(timer)
      window.clearTimeout(noticeTimer)
    }
  })

  const run = async (id: string, fn: () => Promise<unknown>, label: string) => {
    setBusyId(id)
    setError(null)
    try {
      await fn()
      showNotice(`${label}成功`)
      await refresh()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusyId(null)
    }
  }

  const onStart = (inst: InstanceView) =>
    run(inst.id, () => instancesApi.start(inst.id), `启动「${inst.name}」`)
  const onStop = (inst: InstanceView) =>
    run(inst.id, () => instancesApi.stop(inst.id), `停止「${inst.name}」`)

  const onDelete = (inst: InstanceView) => {
    const ok = window.confirm(
      `删除实例「${inst.name}」？\n\n只移除管理记录，数据目录 ${inst.effectiveDataDir} 不会被删除。`,
    )
    if (!ok) return
    return run(inst.id, () => instancesApi.remove(inst.id), `删除「${inst.name}」`)
  }

  return (
    <div class={s.page}>
      <header class={s.topbar}>
        <div>
          <p class={s.sub}>
            {runningCount()} / {instances().length} 个实例运行中
            <Show when={system()}>
              {(sys) => (
                <>
                  <span class={u.sep}>·</span>
                  <span class={u.mono}>
                    {sys().managerHost}:{sys().managerPort}
                  </span>
                  <span class={u.sep}>·</span>
                  <button
                    type="button"
                    class={[u.textLink, u.mono, u.ellipsisInline]}
                    title={sys().memosExe || '点击设置 memos.exe 的路径'}
                    onClick={() => setShowSettings(true)}
                  >
                    {sys().memosExe ? `memos ${sys().memosVersion ?? ''}`.trim() : '未配置 memos.exe'}
                  </button>
                </>
              )}
            </Show>
          </p>
        </div>
        <div class={u.row}>
          <button class={u.btn.ghost} onClick={() => void refresh()}>
            刷新
          </button>
          <button class={u.btn.primary} onClick={() => setFormFor('new')}>
            新建实例
          </button>
        </div>
      </header>

      <Show when={needSetup()}>
        <div class={u.bannerWarn} role="alert">
          {setupHint()}
          <button class={u.btn.ghost} onClick={() => setShowSettings(true)}>
            去设置
          </button>
        </div>
      </Show>

      <Show when={error()}>
        {(msg) => (
          <div class={u.bannerError} role="alert">
            {msg()}
            <button class={u.bannerDismiss} onClick={() => setError(null)} aria-label="关闭">
              <Icon name="close" size={12} />
            </button>
          </div>
        )}
      </Show>
      <Show when={notice()}>{(msg) => <div class={u.bannerOk}>{msg()}</div>}</Show>

      <main class={s.grid}>
        <For each={instances()} keyed={(i) => i.id}>
          {(inst) => (
            <InstanceCard
              inst={inst()}
              busy={busyId() === inst().id}
              onStart={() => void onStart(inst())}
              onStop={() => void onStop(inst())}
              onLogs={() => setLogFor(inst())}
              onEdit={() => setFormFor(inst())}
              onDelete={() => void onDelete(inst())}
            />
          )}
        </For>

        <Show when={instances().length === 0}>
          <div class={s.empty}>
            <h3 class={s.emptyTitle}>还没有任何实例</h3>
            <p class={s.emptyText}>点右上角「新建实例」，选一个数据目录和一个空闲端口即可。</p>
          </div>
        </Show>
      </main>

      <Show when={formFor()}>
        {(target) => (
          <InstanceForm
            initial={target() === 'new' ? null : (target() as InstanceView)}
            system={system()}
            onClose={() => setFormFor(null)}
            onSaved={() => {
              showNotice('已保存')
              void refresh()
            }}
            onError={(message) => setError(message)}
          />
        )}
      </Show>

      <Show when={logFor()}>{(inst) => <LogDrawer inst={inst()} onClose={() => setLogFor(null)} />}</Show>

      <Show when={showSettings()}>
        <SettingsDialog
          system={system()}
          onClose={() => setShowSettings(false)}
          onSaved={() => {
            showNotice('设置已保存')
            void refresh()
          }}
          onError={(message) => setError(message)}
        />
      </Show>
    </div>
  )
}
