import type { Element } from 'solid-js'

import Button from '@/components/Button'
import * as c from '@/components/ConfirmDialog.css'
import * as u from '@/styles/ui.css'

interface Props {
  title: string
  /** 确认按钮文字，默认「确认」 */
  confirmLabel?: string
  /** 危险操作样式（红色确认按钮） */
  danger?: boolean
  /** 请求进行中：按钮禁用、禁止关闭 */
  busy?: boolean
  onConfirm: () => void
  onClose: () => void
  children?: Element
}

/** 通用确认弹窗：替代 window.confirm，支持在正文里放复选框等自定义内容 */
export default function ConfirmDialog(props: Props) {
  return (
    <div
      class={u.overlay}
      role="presentation"
      onMouseDown={(e) => {
        if (e.currentTarget === e.target && !props.busy) props.onClose()
      }}
    >
      <div class={c.dialog} role="dialog" aria-modal="true" aria-label={props.title}>
        <h3 class={c.title}>{props.title}</h3>
        {props.children}
        <div class={c.actions}>
          <button type="button" class={u.btn.ghost} disabled={props.busy} onClick={() => props.onClose()}>
            取消
          </button>
          <Button
            variant={props.danger ? 'danger' : 'primary'}
            loading={props.busy}
            onClick={() => props.onConfirm()}
          >
            {props.busy ? '处理中…' : (props.confirmLabel ?? '确认')}
          </Button>
        </div>
      </div>
    </div>
  )
}
