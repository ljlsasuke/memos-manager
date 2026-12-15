import Icon from '@/components/Icon'
import * as p from '@/styles/placeholder.css'

/** 数据同步（占位）：把实例数据备份到云端，功能后续实现 */
export default function Sync() {
  return (
    <div class={p.page}>
      <div class={p.head}>
        <h2 class={p.title}>数据同步</h2>
        <p class={p.lead}>把实例的笔记数据同步到云端存储，用于备份与恢复。</p>
      </div>

      <div class={p.soon}>
        <Icon name="sync" size={20} />
        <div>
          <h3 class={p.soonTitle}>功能还在建设中</h3>
          <p class={p.soonText}>计划中的流程：</p>
          <ol class={p.steps}>
            <li>选择要备份的实例（备份的是它自己的数据目录）</li>
            <li>配置远端：S3 兼容对象存储 / WebDAV / 另一块磁盘</li>
            <li>设定策略：手动或定时、增量或全量、本地保留几份快照</li>
            <li>从快照恢复：列出云端备份，恢复到某个实例或新建实例</li>
          </ol>
          <p class={p.soonNote}>
            实现要点：WAL 模式下的 SQLite 不能直接拷贝文件，需要停机复制或
            <code class={p.inlineCode}>VACUUM INTO</code> 生成一致快照，否则备份可能是坏的。
          </p>
        </div>
      </div>
    </div>
  )
}
