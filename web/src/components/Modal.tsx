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
  /** 底部操作区（固定在底部，正文滚动时不动）；省略时不渲染 */
  footer?: Element
  class?: string
  children?: Element
}

const SIZE_CLASS: Record<ModalSize, string> = m.size

/** 通用弹窗容器：遮罩 + 居中面板 + 可选标题 + 可滚动正文 + 可选固定底部操作区 */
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
          <div class={m.body}>{props.children}</div>
          <Show when={props.footer}>
            <div class={m.footer}>{props.footer}</div>
          </Show>
        </div>
      </div>
    </Show>
  )
}
