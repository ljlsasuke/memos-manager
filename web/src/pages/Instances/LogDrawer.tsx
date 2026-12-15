import { createEffect, createSignal, onSettled } from 'solid-js'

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
  const [content, setContent] = createSignal('加载中…')
  const [logPath, setLogPath] = createSignal('')
  const [follow, setFollow] = createSignal(true)
  let pre: HTMLPreElement | undefined

  const load = async () => {
    try {
      const res = await instancesApi.logs(props.inst.id, 400)
      setContent(res.exists ? res.content || '(日志为空)' : '(该实例还没有启动过，暂无日志)')
      setLogPath(res.path)
    } catch (err) {
      setContent(`读取日志失败：${(err as Error).message}`)
    }
  }

  onSettled(() => {
    void load()
    const timer = window.setInterval(() => void load(), 2000)
    return () => window.clearInterval(timer)
  })

  // 计算段读取 content()；应用段（不追踪）负责滚动
  createEffect(
    () => content(),
    () => {
      if (follow() && pre) pre.scrollTop = pre.scrollHeight
    },
  )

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
            <p class={[d.headPath, u.mono, u.ellipsis]} title={logPath()}>
              {logPath()}
            </p>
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
          {content()}
        </pre>
      </aside>
    </div>
  )
}
