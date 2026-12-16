import { createEffect, createMemo, createSignal, Errored, Loading, onSettled, refresh } from 'solid-js'

import type { InstanceView } from '@/types'

import { instancesApi } from '@/api/instances'
import * as d from '@/pages/Instances/LogDrawer.css'
import * as f from '@/styles/form.css'
import * as u from '@/styles/ui.css'

interface Props {
  inst: InstanceView
  onClose: () => void
}

export default function LogDrawer(props: Props) {
  // 异步 memo：首读挂起走 <Loading>，之后轮询 refetch 期间旧值保留，被取代的旧请求结果自动丢弃
  const logs = createMemo(() => instancesApi.logs(props.inst.id, 400))
  const logPath = createMemo(() => logs().path)
  const [follow, setFollow] = createSignal(true)
  let pre: HTMLPreElement | undefined

  onSettled(() => {
    const timer = window.setInterval(() => void refresh(logs), 2000)
    return () => window.clearInterval(timer)
  })

  // 计算段读取 logs()（挂起等首读，出错交给 error 处理）；应用段（不追踪）负责滚动
  createEffect(() => logs(), {
    effect: () => {
      if (follow() && pre) pre.scrollTop = pre.scrollHeight
    },
    error: () => {
      /* 错误文案由 <Errored> 展示；轮询成功后会自动恢复滚动 */
    },
  })

  return (
    <div
      class={u.overlay}
      role="presentation"
      onMouseDown={(e) => {
        if (e.currentTarget === e.target) props.onClose()
      }}
    >
      <aside class={d.drawer} role="dialog" aria-modal="true" aria-label={`${props.inst.name} 日志`}>
        <header class={d.head}>
          <div>
            <h3 class={d.headTitle}>{props.inst.name} · 日志</h3>
            <Loading fallback={<p class={[d.headPath, u.mono, u.ellipsis]}>加载中…</p>}>
              <Errored
                fallback={(err) => (
                  <p class={[d.headPath, u.mono, u.ellipsis]} title={(err() as Error).message}>
                    读取日志失败
                  </p>
                )}
              >
                <p class={[d.headPath, u.mono, u.ellipsis]} title={logPath()}>
                  {logPath()}
                </p>
              </Errored>
            </Loading>
          </div>
          <div class={u.row}>
            <label class={f.checkboxInline}>
              <input
                type="checkbox"
                class={f.checkboxInputInline}
                checked={follow()}
                onChange={(e) => setFollow(e.currentTarget.checked)}
              />
              <span class={f.checkboxLabel}>跟随</span>
            </label>
            <button class={u.btn.ghost} onClick={() => props.onClose()}>
              关闭
            </button>
          </div>
        </header>
        <pre
          class={d.log}
          ref={(el) => {
            pre = el
          }}
        >
          <Loading fallback="加载中…">
            <Errored fallback={(err) => `读取日志失败：${(err() as Error).message}`}>
              {logs().exists ? logs().content || '(日志为空)' : '(该实例还没有启动过，暂无日志)'}
            </Errored>
          </Loading>
        </pre>
      </aside>
    </div>
  )
}
