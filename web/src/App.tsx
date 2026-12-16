import type { JSX } from '@solidjs/web'

import { onCleanup, onSettled } from 'solid-js'

import Toaster from '@/components/Toaster'
import ImportDock from '@/pages/Import/ImportDock'
import ImportModal from '@/pages/Import/ImportModal'
import { paths } from '@/router'
import { startAppStore, stopAppStore } from '@/stores/app'
import { initFlomoStore } from '@/stores/flomoImport'
import * as l from '@/styles/layout.css'

interface Props {
  children?: JSX.Element
}

/** 应用外壳：品牌 + 顶部导航 + 页面容器（作为 Router 的 root 常驻） */
export default function App(props: Props) {
  onSettled(() => {
    startAppStore()
    initFlomoStore()
  })
  onCleanup(stopAppStore)

  return (
    <div class={l.shell}>
      <header class={l.header}>
        <div class={l.brand}>Memos Manager</div>
        <nav class={l.nav}>
          <a class={l.tab} href={paths()}>
            实例管理
          </a>
          <a class={l.tab} href={paths.import}>
            数据导入
          </a>
          <a class={l.tab} href={paths.sync}>
            数据同步
          </a>
          <a class={l.tab} href={paths.settings}>
            设置
          </a>
        </nav>
      </header>
      <main class={l.main}>{props.children}</main>
      <ImportDock />
      <ImportModal />
      <Toaster />
    </div>
  )
}
