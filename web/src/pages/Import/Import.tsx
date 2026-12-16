import { Show } from 'solid-js'

import * as c from '@/pages/Import/Import.css'
import { flomoImportStore as store } from '@/stores/flomoImport'
import * as p from '@/styles/placeholder.css'
import * as s from '@/styles/settings.css'
import * as u from '@/styles/ui.css'

const onFile = (file: File) => {
  void store.openFile(file)
}

const busy = () => store.uploading() || store.isActive()

export default function ImportPage() {
  return (
    <div class={p.page}>
      <div class={p.head}>
        <h2 class={p.title}>数据导入</h2>
        <p class={p.lead}>
          上传 flomo 导出的 ZIP 压缩包，本地解析后导入到指定 Memos 实例，保留原始时间、标签、图片与语音。
        </p>
      </div>

      <section class={c.card}>
        <h3 class={c.cardTitle}>选择 flomo 导出文件</h3>
        <div class={c.uploadRow}>
          <input
            type="file"
            accept=".zip,application/zip"
            disabled={busy()}
            onChange={(e) => {
              const file = e.currentTarget.files?.[0]
              e.currentTarget.value = ''
              if (file) onFile(file)
            }}
          />
          <span class={s.hint}>
            {store.uploading()
              ? '正在解析导出文件…'
              : busy()
                ? '导入进行中…'
                : '只在本机服务端解析，不会把笔记发送到外部服务'}
          </span>
          <Show when={busy() && !store.expanded()}>
            <button type="button" class={u.btn.ghost} onClick={() => store.expand()}>
              查看导入进度
            </button>
          </Show>
        </div>
      </section>
    </div>
  )
}
