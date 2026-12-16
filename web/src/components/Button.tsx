import { Show, type Element } from 'solid-js'

import * as u from '@/styles/ui.css'

type Variant = 'primary' | 'danger' | 'ghost' | 'subtle'

const VARIANT_CLASS: Record<Variant, string> = {
  primary: u.btn.primary,
  danger: u.btn.danger,
  ghost: u.btn.ghost,
  subtle: u.btn.subtle,
}

interface Props {
  /** 视觉变体，默认 primary */
  variant?: Variant
  /** 等待中：转圈 + 禁用 */
  loading?: boolean
  /** 禁用（不转圈） */
  disabled?: boolean
  type?: 'button' | 'submit'
  /** 关联到其它位置的 <form id>（按钮不在表单内部时用来提交表单） */
  form?: string
  class?: string
  onClick?: () => void
  children?: Element
}

/** 通用按钮：所有 u.btn.* 的统一底座。传 loading 即得等待态（内联 spinner），不传与普通按钮一致。 */
export default function Button(props: Props) {
  return (
    <button
      type={props.type ?? 'button'}
      form={props.form}
      class={[VARIANT_CLASS[props.variant ?? 'primary'], props.class]}
      disabled={props.loading || props.disabled}
      onClick={() => props.onClick?.()}
    >
      <Show when={props.loading}>
        <span class={u.spinner} aria-hidden="true" />
      </Show>
      {props.children}
    </button>
  )
}
