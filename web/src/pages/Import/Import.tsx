import Icon from '@/components/Icon'
import * as p from '@/styles/placeholder.css'

/** 数据导入（占位）：先把页面骨架搭起来，功能后续实现 */
export default function ImportPage() {
  return (
    <div class={p.page}>
      <div class={p.head}>
        <h2 class={p.title}>数据导入</h2>
        <p class={p.lead}>把 flomo 导出的数据导入到指定的 memos 实例，保留原有时间线。</p>
      </div>

      <div class={p.soon}>
        <Icon name="file" size={20} />
        <div>
          <h3 class={p.soonTitle}>功能还在建设中</h3>
          <p class={p.soonText}>计划中的流程：</p>
          <ol class={p.steps}>
            <li>选择目标实例（只列出已在运行或可启动的实例）</li>
            <li>上传 flomo 导出的 HTML / zip</li>
            <li>预览条数、时间跨度与标签，确认后写入</li>
            <li>按原时间写入并按内容去重，避免重复导入</li>
          </ol>
        </div>
      </div>
    </div>
  )
}
