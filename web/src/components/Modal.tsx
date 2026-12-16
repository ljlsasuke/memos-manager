import type { Element } from 'solid-js'

import { Show } from 'solid-js'

import * as m from '@/components/Modal.css'
import * as u from '@/styles/ui.css'

export type ModalSize = 'sm' | 'md' | 'lg'

interface Props {
  /** 是否显示 */
  open: boolean
  /** 标题；省略时不渲染标题行 */
  title?: string
  /** 无障碍名称，默认取 title */
  label?: string
  size?: ModalSize
  /** 是否允许点击遮罩关闭，默认允许 */
  dismissable?: boolean
  /** 点击遮罩关闭时调用 */
  onDismiss?: () => void
  class?: string
  children?: Element
}

const SIZE_CLASS: Record<ModalSize, string> = m.size

/** 通用弹窗容器：遮罩 + 居中面板 + 可选标题；正文与底部按钮由调用方自行组合 */
export default function Modal(props: Props) {
  return (
    <Show when={props.open}>
      <div
        class={u.overlay}
        role="presentation"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget && props.dismissable !== false) props.onDismiss?.()
        }}
      >
        <div
          class={[m.dialog, SIZE_CLASS[props.size ?? 'md'], props.class]}
          role="dialog"
          aria-modal="true"
          aria-label={props.label ?? props.title}
        >
          <Show when={props.title}>
            <h3 class={m.title}>{props.title}</h3>
          </Show>
          {props.children}
        </div>
      </div>
    </Show>
  )
}
