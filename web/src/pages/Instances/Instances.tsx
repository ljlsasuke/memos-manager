import { createMemo, createSignal, For, onSettled, Show } from 'solid-js'

import type { InstanceView } from '@/types'

import { instancesApi } from '@/api/instances'
import Icon from '@/components/Icon'
import InstanceCard from '@/pages/Instances/InstanceCard'
import InstanceForm from '@/pages/Instances/InstanceForm'
import * as s from '@/pages/Instances/Instances.css'
import LogDrawer from '@/pages/Instances/LogDrawer'
import { paths } from '@/router'
import { appStore } from '@/stores/app'
import * as u from '@/styles/ui.css'

export default function Instances() {
  const [busyId, setBusyId] = createSignal<string | null>(null)
  const [error, setError] = createSignal<string | null>(null)
  const [notice, setNotice] = createSignal<string | null>(null)
  const [formFor, setFormFor] = createSignal<InstanceView | 'new' | null>(null)
  const [logFor, setLogFor] = createSignal<InstanceView | null>(null)

  const system = appStore.system
  const instances = appStore.instances
  const loading = appStore.loading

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
  const displayError = () => error() ?? appStore.error()
  const dismissError = () => {
    setError(null)
    appStore.clearError()
  }

  let noticeTimer: number | undefined
  const showNotice = (text: string) => {
    setNotice(text)
    window.clearTimeout(noticeTimer)
    noticeTimer = window.setTimeout(() => setNotice(null), 2500)
  }

  onSettled(() => {
    return () => window.clearTimeout(noticeTimer)
  })

  const run = async (id: string, fn: () => Promise<unknown>, label: string) => {
    setBusyId(id)
    setError(null)
    try {
      await fn()
      showNotice(`${label}成功`)
      await appStore.refresh()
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
                  <a
                    class={[u.textLink, u.mono, u.ellipsisInline]}
                    href={paths.settings}
                    title={sys().memosExe || '点击前往设置 memos.exe 的路径'}
                  >
                    {sys().memosExe ? `memos ${sys().memosVersion ?? ''}`.trim() : '未配置 memos.exe'}
                  </a>
                </>
              )}
            </Show>
          </p>
        </div>
        <div class={u.row}>
          <button class={u.btn.ghost} onClick={() => void appStore.refresh()}>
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
          <a class={[u.btn.ghost, u.linkBtn]} href={paths.settings}>
            去设置
          </a>
        </div>
      </Show>

      <Show when={displayError()}>
        {(msg) => (
          <div class={u.bannerError} role="alert">
            {msg()}
            <button class={u.bannerDismiss} onClick={dismissError} aria-label="关闭">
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

        <Show when={loading() && instances().length === 0}>
          <div class={s.empty}>
            <h3 class={s.emptyTitle}>正在加载实例…</h3>
            <p class={s.emptyText}>正在从管理器读取实例列表，请稍候。</p>
          </div>
        </Show>

        <Show when={!loading() && instances().length === 0}>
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
              void appStore.refresh()
            }}
            onError={(message) => setError(message)}
          />
        )}
      </Show>

      <Show when={logFor()}>{(inst) => <LogDrawer inst={inst()} onClose={() => setLogFor(null)} />}</Show>
    </div>
  )
}
