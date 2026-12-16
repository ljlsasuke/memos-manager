import { Show } from 'solid-js'

import * as c from '@/pages/Import/Import.css'
import { flomoImportStore as store } from '@/stores/flomoImport'
import * as u from '@/styles/ui.css'

const label = () => {
  const job = store.job()
  if (!job) return '正在提交导入…'
  if (job.total === 0) return '导入中'
  return `导入中 ${Math.min(100, Math.round((job.processed / job.total) * 100))}%`
}

/** 导入进行中且弹窗收起时，吸附在页面右侧中间的胶囊：显示进度，点击重新展开弹窗 */
export default function ImportDock() {
  return (
    <Show when={store.isActive() && !store.expanded()}>
      <button type="button" class={c.dock} onClick={() => store.expand()} title="展开导入进度">
        <span class={u.spinner} aria-hidden="true" />
        <span>{label()}</span>
      </button>
    </Show>
  )
}
