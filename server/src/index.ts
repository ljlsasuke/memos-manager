import { existsSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, parse, resolve, sep } from 'node:path'

import type { Instance, ManagerState, SystemInfo } from './types'

import { HOME, MANAGER_HOST, MANAGER_PORT, MEMOS_DEFAULT_PORT, defaultDataDir, findWebDist } from './config'
import * as manager from './manager'
import * as plat from './platform'
import * as store from './store'

const webDist = findWebDist()
let state: ManagerState = await store.loadState()

manager.configure({ memosExe: state.memosExe })

const persist = () => store.saveState(state)

/** --version 结果缓存，避免每次 /api/system 都起一个进程 */
const versionCache = { path: '', version: null as string | null, at: 0 }

function memoVersion(exe: string): string | null {
  if (!exe || !existsSync(exe)) return null
  if (versionCache.path === exe && Date.now() - versionCache.at < 30_000) return versionCache.version
  const result = manager.verifyExe(exe)
  versionCache.path = exe
  versionCache.version = result.ok ? result.version : null
  versionCache.at = Date.now()
  return versionCache.version
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  })
}
function fail(message: string, status = 400): Response {
  return json({ error: message }, status)
}

async function readJson(req: Request): Promise<Record<string, unknown>> {
  const text = await req.text()
  if (!text.trim()) return {}
  try {
    const parsed = JSON.parse(text)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('bad')
    return parsed as Record<string, unknown>
  } catch {
    throw new Error('请求体不是合法的 JSON 对象')
  }
}

function isInside(parent: string, child: string): boolean {
  const p = parent.toLowerCase().replace(/[\\/]+$/, '')
  const c = child.toLowerCase()
  return c === p || c.startsWith(p + sep) || c.startsWith(p + '/') || c.startsWith(p + '\\')
}

function systemInfo(): SystemInfo {
  const exe = state.memosExe
  const exists = Boolean(exe) && existsSync(exe)
  return {
    platform: process.platform,
    managerPort: MANAGER_PORT,
    managerHost: MANAGER_HOST,
    home: HOME,
    memosExe: exe,
    memosExists: exists,
    memosVersion: exists ? memoVersion(exe) : null,
    defaultDataDir: defaultDataDir(),
    defaultPort: MEMOS_DEFAULT_PORT,
    webDist,
  }
}

/** 校验并归一化一条实例配置 */
async function normalize(
  input: Record<string, unknown>,
  current: Instance | null,
): Promise<{ ok: true; value: Instance } | { ok: false; error: string }> {
  const name = String(input.name ?? current?.name ?? '').trim() || '新实例'
  const noArgs = 'noArgs' in input ? Boolean(input.noArgs) : (current?.noArgs ?? false)
  const autoStart = 'autoStart' in input ? Boolean(input.autoStart) : (current?.autoStart ?? false)

  let port = Number(input.port ?? current?.port ?? MEMOS_DEFAULT_PORT)
  let dataDir = String(input.dataDir ?? current?.dataDir ?? '').trim()

  if (noArgs) {
    port = MEMOS_DEFAULT_PORT
    dataDir = defaultDataDir()
  } else {
    if (!Number.isInteger(port) || port < 1024 || port > 65535) {
      return { ok: false, error: '端口必须是 1024–65535 之间的整数' }
    }
    if (!dataDir) return { ok: false, error: '请填写数据目录' }
    dataDir = resolve(dataDir)
    if (!existsSync(dirname(dataDir))) {
      return { ok: false, error: `数据目录的上级目录不存在：${dirname(dataDir)}` }
    }
  }

  const others = state.instances.filter((i) => i.id !== current?.id)
  for (const other of others) {
    const eff = manager.effective(other)
    if (eff.port === port) {
      return { ok: false, error: `端口 ${port} 已被实例「${other.name}」占用` }
    }
    if (eff.dataDir.toLowerCase() === dataDir.toLowerCase()) {
      return { ok: false, error: `数据目录已被实例「${other.name}」使用：${dataDir}` }
    }
    if (isInside(eff.dataDir, dataDir) || isInside(dataDir, eff.dataDir)) {
      return { ok: false, error: `数据目录不能与实例「${other.name}」的目录互相嵌套：${dataDir}` }
    }
  }

  if (current) {
    const before = manager.effective(current)
    const after = { port, dataDir }
    const running = await manager.view(current)
    if (running.healthy && (before.port !== after.port || before.dataDir !== after.dataDir)) {
      return { ok: false, error: '实例正在运行，请先停止后再修改端口或数据目录' }
    }
  }

  return {
    ok: true,
    value: {
      id: current?.id ?? crypto.randomUUID(),
      name,
      port,
      dataDir,
      noArgs,
      autoStart,
      createdAt: current?.createdAt ?? new Date().toISOString(),
    },
  }
}

/** 目录浏览：给“设置 memos.exe”用（Windows 上浏览器拿不到本地路径，只能服务端列） */
function listDir(raw: string) {
  const dir = raw ? resolve(raw) : ''

  if (!dir) {
    if (process.platform === 'win32') {
      const drives: string[] = []
      for (const letter of 'CDEFGHIJKLMNOPQRSTUVWXYZ') {
        const root = `${letter}:\\`
        try {
          if (statSync(root).isDirectory()) drives.push(root)
        } catch {
          /* 不存在的盘符 */
        }
      }
      return { dir: '', parent: null as string | null, dirs: drives, files: [] as string[] }
    }
    return { dir: '', parent: null as string | null, dirs: ['/'], files: [] as string[] }
  }

  const stat = statSync(dir)
  if (!stat.isDirectory()) throw new Error(`不是目录：${dir}`)

  const entries = readdirSync(dir, { withFileTypes: true })
  const dirs = entries
    .filter((e) => e.isDirectory() && !e.name.startsWith('.'))
    .map((e) => e.name)
    .toSorted((a, b) => a.localeCompare(b))
  const files = entries
    .filter((e) => e.isFile() && (/\.exe$/i.test(e.name) || e.name === 'memos'))
    .map((e) => e.name)
    .toSorted((a, b) => a.localeCompare(b))

  const root = parse(dir).root
  const parent = dir === root ? null : dirname(dir)
  return { dir, parent, dirs, files }
}

async function handleApi(req: Request, url: URL): Promise<Response> {
  const segs = url.pathname.split('/').filter(Boolean) // ["api", ...]
  const method = req.method.toUpperCase()
  const [, resource, id, action] = segs

  if (resource === 'system' && method === 'GET') return json(systemInfo())

  if (resource === 'config' && method === 'PATCH') {
    const body = await readJson(req)
    const raw = String(body.memosExe ?? '').trim()
    if (!raw) {
      state = { ...state, memosExe: '' }
      manager.configure({ memosExe: '' })
      await persist()
      return json(systemInfo())
    }
    const exe = resolve(raw)
    const check = manager.verifyExe(exe)
    if (!check.ok) return fail(`这个路径不可用：${check.error}`)
    state = { ...state, memosExe: exe }
    manager.configure({ memosExe: exe })
    await persist()
    versionCache.path = exe
    versionCache.version = check.version
    versionCache.at = Date.now()
    return json(systemInfo())
  }

  if (resource === 'config' && id === 'verify' && method === 'POST') {
    const body = await readJson(req)
    const raw = String(body.memosExe ?? '').trim()
    if (!raw) return fail('请先填写路径')
    return json(manager.verifyExe(resolve(raw)))
  }

  if (resource === 'fs' && method === 'GET') {
    const dir = url.searchParams.get('dir') ?? ''
    try {
      return json(listDir(dir))
    } catch (err) {
      return fail((err as Error).message)
    }
  }

  if (resource === 'port' && id === 'free' && method === 'GET') {
    const from = Number(url.searchParams.get('from') ?? url.searchParams.get('start') ?? MEMOS_DEFAULT_PORT)
    try {
      const port = await plat.findFreePort(Number.isInteger(from) ? from : MEMOS_DEFAULT_PORT, '127.0.0.1')
      return json({ port })
    } catch (err) {
      return fail((err as Error).message)
    }
  }

  if (resource !== 'instances') return fail('未知接口', 404)

  if (!id) {
    if (method === 'GET') return json(await manager.listViews(state.instances))
    if (method === 'POST') {
      const body = await readJson(req)
      const result = await normalize(body, null)
      if (!result.ok) return fail(result.error)
      state = { ...state, instances: [...state.instances, result.value] }
      await persist()
      return json(await manager.view(result.value), 201)
    }
    return fail('不支持的方法', 405)
  }

  const target = state.instances.find((i) => i.id === id)
  if (!target) return fail('实例不存在', 404)

  if (action === 'start' && method === 'POST') {
    try {
      return json(await manager.start(target))
    } catch (err) {
      return json({ error: (err as Error).message }, 409)
    }
  }

  if (action === 'stop' && method === 'POST') {
    try {
      return json(await manager.stop(target))
    } catch (err) {
      return json({ error: (err as Error).message }, 409)
    }
  }

  if (action === 'logs' && method === 'GET') {
    const lines = Number(url.searchParams.get('lines') ?? 300)
    return json(await manager.tailLog(target.id, Number.isFinite(lines) ? lines : 300))
  }

  if (!action && method === 'PATCH') {
    const body = await readJson(req)
    const result = await normalize(body, target)
    if (!result.ok) return fail(result.error)
    state = { ...state, instances: state.instances.map((i) => (i.id === id ? result.value : i)) }
    await persist()
    return json(await manager.view(result.value))
  }

  if (!action && method === 'DELETE') {
    const view = await manager.view(target)
    if (view.healthy) return fail('实例正在运行，请先停止再删除', 409)
    const deleteData = url.searchParams.get('deleteData') === 'true'
    if (deleteData) {
      const dir = manager.effective(target).dataDir
      const guard = dir.length > 6 && !/^[a-zA-Z]:[\\/]?$/.test(dir) && !isInside(HOME, dir)
      if (!guard) return fail(`拒绝删除可疑路径：${dir}`, 400)
      const { rm } = await import('node:fs/promises')
      await rm(dir, { recursive: true, force: true }).catch(() => {})
    }
    state = { ...state, instances: state.instances.filter((i) => i.id !== id) }
    await persist()
    manager.forget(id)
    return json({ ok: true })
  }

  return fail('不支持的方法', 405)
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
    return fail('非法路径', 400)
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
  return fail('not found', 404)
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
      } else if (url.pathname.startsWith('/api/')) {
        res = await handleApi(req, url)
      } else {
        res = await handleStatic(url.pathname)
      }
    } catch (err) {
      console.error('[api]', err)
      res = fail((err as Error).message || '内部错误', 500)
    }

    for (const [k, v] of Object.entries(corsHeaders(origin))) res.headers.set(k, v)
    return res
  },
})

console.log(`Memos Manager 已启动  →  http://${MANAGER_HOST}:${server.port}`)
console.log(`  状态目录: ${HOME}`)
console.log(`  memos:   ${state.memosExe || '(未配置，请在界面「设置」里指定)'}`)
console.log(`  前端产物: ${webDist ?? '(未构建，开发模式请用 vite)'}`)

await manager.adoptOrphans(state.instances)
if (state.memosExe && existsSync(state.memosExe)) {
  await manager.autoStart(state.instances)
} else if (state.instances.some((i) => i.autoStart)) {
  console.warn('  未配置 memos.exe，跳过 autoStart')
}
