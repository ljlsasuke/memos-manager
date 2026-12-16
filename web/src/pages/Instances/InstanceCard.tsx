import { createMemo, Show } from 'solid-js'

import type { InstanceView } from '@/types'

import Button from '@/components/Button'
import * as c from '@/pages/Instances/InstanceCard.css'
import * as u from '@/styles/ui.css'

const LABEL: Record<InstanceView['status'], string> = {
  running: '运行中',
  starting: '启动中',
  stopping: '停止中',
  stopped: '已停止',
  error: '异常',
}

interface Props {
  inst: InstanceView
  /** 本卡片正在执行操作：按钮转圈 */
  busy: boolean
  /** 有其它实例操作在途：禁用变更按钮，避免并发操作互相覆盖 */
  locked: boolean
  onStart: () => void
  onStop: () => void
  onLogs: () => void
  onEdit: () => void
  onDelete: () => void
}

export default function InstanceCard(props: Props) {
  const running = createMemo(() => props.inst.status === 'running')
  const pending = createMemo(() => props.inst.status === 'starting' || props.inst.status === 'stopping')
  /** 等待中 = 本组件正在发请求（busy），或后端正处于 starting/stopping 过渡态 */
  const waiting = createMemo(() => props.busy || pending())
  /** 变更按钮禁用 = 本卡片或其它实例有操作在途，或后端正处于过渡态 */
  const blocked = createMemo(() => props.locked || waiting())

  return (
    <article class={[c.card, { [c.cardRunning]: running() }]}>
      <header class={c.head}>
        <div class={c.title}>
          <span class={u.dotTone[props.inst.status]} aria-hidden="true" />
          <h2 class={c.titleText}>{props.inst.name}</h2>
          <Show when={props.inst.noArgs}>
            <span class={u.badge}>无参数</span>
          </Show>
          <Show when={props.inst.autoStart}>
            <span class={u.badgeGhost}>自启</span>
          </Show>
        </div>
        <span class={u.statusTone[props.inst.status]}>{LABEL[props.inst.status]}</span>
      </header>

      <dl class={c.meta}>
        <div class={c.metaItem}>
          <dt class={c.metaTerm}>地址</dt>
          <dd class={c.metaDesc}>
            <Show when={running()} fallback={<span class={u.muted}>{props.inst.url}</span>}>
              <a href={props.inst.url} target="_blank" rel="noreferrer">
                {props.inst.url}
              </a>
            </Show>
          </dd>
        </div>
        <div class={c.metaItem}>
          <dt class={c.metaTerm}>数据目录</dt>
          <dd class={c.metaDesc}>
            <span class={[u.mono, u.truncate]} title={props.inst.effectiveDataDir}>
              {props.inst.effectiveDataDir}
            </span>
          </dd>
        </div>
        <div class={c.metaItem}>
          <dt class={c.metaTerm}>版本</dt>
          <dd class={c.metaDesc}>
            <Show when={props.inst.version} fallback={<span class={u.muted}>—</span>}>
              {(v) => v()}
            </Show>
          </dd>
        </div>
        <div class={c.metaItem}>
          <dt class={c.metaTerm}>PID</dt>
          <dd class={c.metaDesc}>
            <Show when={props.inst.pid} fallback={<span class={u.muted}>—</span>}>
              {(pid) => (
                <>
                  {pid()}
                  <Show when={!props.inst.owned}>
                    <span class={u.badgeGhost}>外部</span>
                  </Show>
                </>
              )}
            </Show>
          </dd>
        </div>
      </dl>

      <Show when={props.inst.error}>{(msg) => <p class={c.error}>{msg()}</p>}</Show>
      <Show when={!running() && !props.inst.portFree}>
        <p class={c.warn}>端口 {props.inst.effectivePort} 被其他程序占用，启动会失败</p>
      </Show>

      <footer class={c.actions}>
        <Show
          when={running()}
          fallback={
            <Button loading={waiting()} disabled={blocked() && !waiting()} onClick={() => props.onStart()}>
              启动
            </Button>
          }
        >
          <Button
            variant="danger"
            loading={waiting()}
            disabled={blocked() && !waiting()}
            onClick={() => props.onStop()}
          >
            停止
          </Button>
        </Show>

        <a
          class={u.btn.ghost}
          href={running() ? props.inst.url : undefined}
          aria-disabled={running() ? undefined : 'true'}
          target="_blank"
          rel="noreferrer"
        >
          打开
        </a>
        <Button variant="ghost" disabled={props.busy} onClick={() => props.onLogs()}>
          日志
        </Button>
        <Button variant="ghost" disabled={props.busy} onClick={() => props.onEdit()}>
          编辑
        </Button>
        <Button variant="subtle" disabled={blocked() || running()} onClick={() => props.onDelete()}>
          删除
        </Button>
      </footer>
    </article>
  )
}
