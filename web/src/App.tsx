import { createMemo, createSignal, For, onSettled, Show } from 'solid-js'

import type { InstanceView, SystemInfo } from './types'

import { api } from './api'
import InstanceCard from './components/InstanceCard'
import InstanceForm from './components/InstanceForm'
import LogDrawer from './components/LogDrawer'
import * as s from './styles/app.css'
import * as u from './styles/ui.css'

const POLL_MS = 3000

export default function App() {
  const [system, setSystem] = createSignal<SystemInfo | null>(null)
  const [instances, setInstances] = createSignal<InstanceView[]>([])
  const [busyId, setBusyId] = createSignal<string | null>(null)
  const [error, setError] = createSignal<string | null>(null)
  const [notice, setNotice] = createSignal<string | null>(null)
  const [formFor, setFormFor] = createSignal<InstanceView | 'new' | null>(null)
  const [logFor, setLogFor] = createSignal<InstanceView | null>(null)

  const runningCount = createMemo(() => instances().filter((i) => i.status === 'running').length)

  let noticeTimer: number | undefined
  const showNotice = (text: string) => {
    setNotice(text)
    window.clearTimeout(noticeTimer)
    noticeTimer = window.setTimeout(() => setNotice(null), 2500)
  }

  const refresh = async () => {
    try {
      const [sys, list] = await Promise.all([api.system(), api.list()])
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

  const onStart = (inst: InstanceView) => run(inst.id, () => api.start(inst.id), `启动「${inst.name}」`)
  const onStop = (inst: InstanceView) => run(inst.id, () => api.stop(inst.id), `停止「${inst.name}」`)

  const onDelete = (inst: InstanceView) => {
    const ok = window.confirm(
      `删除实例「${inst.name}」？\n\n只移除管理记录，数据目录 ${inst.effectiveDataDir} 不会被删除。`,
    )
    if (!ok) return
    return run(inst.id, () => api.remove(inst.id), `删除「${inst.name}」`)
  }

  return (
    <div class={s.app}>
      <header class={s.topbar}>
        <div>
          <h1 class={s.title}>Memos Manager</h1>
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
                  <span class={[u.mono, u.ellipsisInline]} title={sys().defaultExe}>
                    {sys().memosExists ? sys().defaultExe : '未找到 memos.exe'}
                  </span>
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

      <Show when={error()}>
        {(msg) => (
          <div class={u.bannerError} role="alert">
            {msg()}
            <button class={u.bannerDismiss} onClick={() => setError(null)}>
              ×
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
    </div>
  )
}
