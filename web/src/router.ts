import { createRouter } from '@solidjs/router'

import ImportPage from '@/pages/Import/Import'
import Instances from '@/pages/Instances/Instances'
import Sync from '@/pages/Sync/Sync'

/** 路由表：负责 URL 匹配、渲染页面、`paths` 类型推导与链接的 data-active 状态 */
export const Router = createRouter({
  routes: [
    { path: '/', component: Instances },
    { path: '/import', component: ImportPage },
    { path: '/sync', component: Sync },
  ],
})

/** 类型化路径构造器：paths() → "/"，paths.import → "/import" */
export const { paths } = Router
