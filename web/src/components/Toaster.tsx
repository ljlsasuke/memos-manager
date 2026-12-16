import { For, Show } from 'solid-js'

import Icon from '@/components/Icon'
import { toasts, type ToastItem } from '@/stores/toast'
import * as u from '@/styles/ui.css'

/** 全局通知容器：在 App 根层挂载一次，渲染所有活动 toast（Fluent 风格：白卡片 + SVG 状态图标 + 固定宽度） */
export default function Toaster() {
  return (
    <div class={u.toastStack} role="status" aria-live="polite">
      <For each={toasts()}>{(item) => <ToastRow item={item} />}</For>
    </div>
  )
}

function ToastRow(props: { item: ToastItem }) {
  const isError = props.item.kind === 'error'
  return (
    <div class={isError ? u.toastError : u.toastSuccess}>
      <Icon
        name={isError ? 'error' : 'check'}
        size={16}
        class={isError ? u.toastIconError : u.toastIconSuccess}
      />
      <span class={u.toastBody}>
        <span class={u.toastMessage}>{props.item.message}</span>
        <Show when={props.item.detail}>
          <span class={u.toastDetail}>{props.item.detail}</span>
        </Show>
      </span>
      <button type="button" class={u.toastDismiss} aria-label="关闭" onClick={() => props.item.dismiss()}>
        ✕
      </button>
    </div>
  )
}
