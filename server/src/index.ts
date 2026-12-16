import { RPCHandler } from '@orpc/server/fetch'
import { existsSync } from 'node:fs'
import { join, resolve, sep } from 'node:path'

import { HOME, MANAGER_HOST, MANAGER_PORT, findWebDist } from './config'
import { createRpcRouter } from './rpc'
import { createService } from './service'

const webDist = findWebDist()
const service = await createService(webDist)
const rpcHandler = new RPCHandler(createRpcRouter(service))
const MAX_FLOMO_UPLOAD_BYTES = 500 * 1024 * 1024

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  })
}

async function handleStatic(pathname: string): Promise<Response> {
  if (!webDist) {
    return new Response(
      '前端产物未找到。请先执行 `bun run build`（生成 web/dist），或设置 MEMOS_MANAGER_WEB 指向前端产物目录。\n' +
        '开发模式下请直接访问 Vite：http://127.0.0.1:5173',
      { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8' } },
    )
  }
  const rel = decodeURIComponent(pathname).replace(/^\/+/, '') || 'index.html'
  const target = resolve(webDist, rel)
  if (target !== webDist && !target.startsWith(webDist + sep) && !target.startsWith(webDist + '/')) {
    return json({ error: '非法路径' }, 400)
  }
  const file = Bun.file(target)
  if (await file.exists()) {
    const isHtml = target.endsWith('.html')
    return new Response(file, {
      headers: isHtml ? { 'cache-control': 'no-cache' } : { 'cache-control': 'public, max-age=31536000' },
    })
  }
  // SPA 回退
  const index = Bun.file(join(webDist, 'index.html'))
  if (await index.exists()) return new Response(index, { headers: { 'cache-control': 'no-cache' } })
  return json({ error: 'not found' }, 404)
}

function corsHeaders(origin: string | null): Record<string, string> {
  if (!origin) return {}
  // 只放行本机开发源，生产走同源或反向代理
  if (!/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(origin)) return {}
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS',
    'access-control-allow-headers': 'content-type',
    'access-control-max-age': '600',
  }
}

const server = Bun.serve({
  port: MANAGER_PORT,
  hostname: MANAGER_HOST,
  idleTimeout: 60,
  // Bun 默认请求体上限约 128MB，上传 flomo 导出压缩包需要放宽（略大于路由侧的 500MB 限制）
  maxRequestBodySize: MAX_FLOMO_UPLOAD_BYTES + 10 * 1024 * 1024,
  async fetch(req) {
    const url = new URL(req.url)
    const origin = req.headers.get('origin')

    if (req.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(origin) })
    }

    let res: Response
    try {
      if (url.pathname === '/healthz') {
        res = new Response('manager ok')
      } else if (url.pathname === '/api/import/flomo/preview' && req.method === 'POST') {
        const form = await req.formData()
        const file = form.get('file')
        if (!(file instanceof File)) {
          res = json({ error: '请选择 flomo 导出的 ZIP 文件' }, 400)
        } else if (file.size > MAX_FLOMO_UPLOAD_BYTES) {
          res = json({ error: '文件过大，最多支持 500MB 的导出压缩包' }, 413)
        } else {
          const preview = service.flomo.createPreview(new Uint8Array(await file.arrayBuffer()), file.name)
          res = json(preview)
        }
      } else if (url.pathname.startsWith('/rpc')) {
        const { matched, response } = await rpcHandler.handle(req, { prefix: '/rpc', context: {} })
        res = matched ? response : json({ error: '未知接口' }, 404)
      } else {
        res = await handleStatic(url.pathname)
      }
    } catch (err) {
      console.error('[api]', err)
      res = json({ error: (err as Error).message || '内部错误' }, 500)
    }

    for (const [k, v] of Object.entries(corsHeaders(origin))) res.headers.set(k, v)
    return res
  },
})

console.log(`Memos Manager 已启动  →  http://${MANAGER_HOST}:${server.port}`)
console.log(`  状态目录: ${HOME}`)
console.log(`  memos:   ${service.state().memosExe || '(未配置，请在界面「设置」里指定)'}`)
console.log(`  前端产物: ${webDist ?? '(未构建，开发模式请用 vite)'}`)

await service.adoptOrphans()
if (service.state().memosExe && existsSync(service.state().memosExe)) {
  await service.autoStart()
} else if (service.state().instances.some((i) => i.autoStart)) {
  console.warn('  未配置 memos.exe，跳过 autoStart')
}
