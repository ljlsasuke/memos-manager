import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { closeSync, existsSync, mkdirSync, openSync, writeSync } from 'node:fs'
import { dirname, join } from 'node:path'

import type { Instance, InstanceView, Status } from './types'

import { LOG_DIR, MEMOS_DEFAULT_PORT, defaultDataDir } from './config'
import * as plat from './platform'
import * as store from './store'

const READY_TIMEOUT_MS = 25_000
const VERSION_TTL_MS = 15_000

/**
 * memos 可执行文件是全局唯一资源，不属于任何实例。
 * 由 index.ts 在启动时和 PATCH /api/config 之后注入，启动时只认这个值，不做任何路径猜测。
 */
let memosExe = ''

export function configure(next: { memosExe: string }): void {
  memosExe = next.memosExe
}

export function currentExe(): string {
  return memosExe
}

/** 执行 `memos --version`，确认这个路径确实是 memos 本体 */
export function verifyExe(candidate: string): { ok: boolean; version: string | null; error: string | null } {
  if (!candidate) return { ok: false, version: null, error: '路径为空' }
  if (!existsSync(candidate)) return { ok: false, version: null, error: `文件不存在：${candidate}` }

  const res = spawnSync(candidate, ['--version'], {
    encoding: 'utf8',
    timeout: 5000,
    windowsHide: true,
  })
  if (res.error) return { ok: false, version: null, error: `无法执行：${res.error.message}` }

  const out = `${res.stdout ?? ''}${res.stderr ?? ''}`.trim()
  if (res.status !== 0) return { ok: false, version: null, error: out || `退出码 ${res.status}` }

  const version = /(\d+\.\d+\.\d+)/.exec(out)?.[1] ?? out.split(/\r?\n/)[0] ?? null
  return { ok: true, version, error: null }
}

interface RuntimeState {
  child: ChildProcess | null
  startingAt: number | null
  stopping: boolean
  error: string | null
  version: string | null
  versionAt: number
}

const runtimes = new Map<string, RuntimeState>()

function rt(id: string): RuntimeState {
  let s = runtimes.get(id)
  if (!s) {
    s = { child: null, startingAt: null, stopping: false, error: null, version: null, versionAt: 0 }
    runtimes.set(id, s)
  }
  return s
}

/** noArgs 实例的真实端口/目录由 memos 默认值决定，不能用记录里的值 */
export function effective(inst: Instance): { port: number; dataDir: string } {
  return inst.noArgs
    ? { port: MEMOS_DEFAULT_PORT, dataDir: defaultDataDir() }
    : { port: inst.port, dataDir: inst.dataDir }
}

async function probeHealth(port: number): Promise<boolean> {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/healthz`, { signal: AbortSignal.timeout(900) })
    return res.ok
  } catch {
    return false
  }
}

async function probeProfile(port: number): Promise<{ version: string | null; needsSetup: boolean | null }> {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/instance/profile`, {
      signal: AbortSignal.timeout(1200),
    })
    if (!res.ok) return { version: null, needsSetup: null }
    const data = (await res.json()) as { version?: string; needsSetup?: boolean }
    return { version: data.version ?? null, needsSetup: data.needsSetup ?? null }
  } catch {
    return { version: null, needsSetup: null }
  }
}

async function waitReady(port: number, timeoutMs: number): Promise<boolean> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (await probeHealth(port)) return true
    await Bun.sleep(350)
  }
  return false
}

export async function view(inst: Instance): Promise<InstanceView> {
  const eff = effective(inst)
  const s = rt(inst.id)
  const healthy = await probeHealth(eff.port)

  let pid: number | null = null
  let owned = false
  if (s.child?.pid && plat.isAlive(s.child.pid)) {
    pid = s.child.pid
    owned = true
  } else if (healthy) {
    // 孤儿实例：管理器重启过，进程还在，只能靠端口反查
    pid = await plat.pidByPort(eff.port)
  }

  let status: Status = 'stopped'
  if (healthy) status = 'running'
  else if (s.stopping) status = 'stopping'
  else if (pid) status = 'starting'
  else if (s.error) status = 'error'

  let version = s.version
  if (healthy && (!version || Date.now() - s.versionAt > VERSION_TTL_MS)) {
    const p = await probeProfile(eff.port)
    version = p.version
    s.version = version
    s.versionAt = Date.now()
  }
  if (!healthy) version = null

  return {
    ...inst,
    status,
    healthy,
    pid,
    owned,
    url: `http://127.0.0.1:${eff.port}`,
    effectivePort: eff.port,
    effectiveDataDir: eff.dataDir,
    exe: memosExe,
    version,
    lastStartedAt: s.startingAt ? new Date(s.startingAt).toISOString() : null,
    error: healthy ? null : s.error,
    portFree: healthy ? false : await plat.isPortFree(eff.port),
  }
}

export async function listViews(instances: Instance[]): Promise<InstanceView[]> {
  return Promise.all(instances.map(view))
}

export async function start(inst: Instance): Promise<InstanceView> {
  const eff = effective(inst)
  const s = rt(inst.id)

  if (await probeHealth(eff.port)) {
    throw new Error(`端口 ${eff.port} 上已经有 memos 在运行，无需重复启动`)
  }
  if (!(await plat.isPortFree(eff.port, '127.0.0.1'))) {
    throw new Error(`端口 ${eff.port} 被其他程序占用，请换一个端口`)
  }
  if (!memosExe) {
    throw new Error('还没有配置 memos.exe 的路径，请先在「设置」里填写')
  }
  if (!existsSync(memosExe)) {
    throw new Error(`配置的 memos.exe 不存在：${memosExe}，请到「设置」里更新路径`)
  }

  const args = inst.noArgs ? [] : ['--port', String(eff.port), '--data', eff.dataDir]
  if (!inst.noArgs) mkdirSync(eff.dataDir, { recursive: true })
  mkdirSync(LOG_DIR, { recursive: true })

  const logPath = join(LOG_DIR, `${inst.id}.log`)
  const fd = openSync(logPath, 'a')
  try {
    writeSync(fd, `\n===== ${new Date().toISOString()} start ${memosExe} ${args.join(' ')} =====\n`)
  } catch {
    /* ignore */
  }

  let child: ChildProcess
  try {
    child = spawn(memosExe, args, {
      cwd: inst.noArgs ? dirname(memosExe) : eff.dataDir,
      stdio: ['ignore', fd, fd],
      windowsHide: true,
      detached: true, // 管理器退出/崩溃后实例仍继续跑
    })
  } finally {
    // 父进程的 fd 副本可以关掉，子进程已继承
    try {
      closeSync(fd)
    } catch {
      /* ignore */
    }
  }
  child.unref()

  s.child = child
  s.startingAt = Date.now()
  s.stopping = false
  s.error = null

  child.on('exit', (code, signal) => {
    if (s.child === child) {
      s.child = null
      if (code !== 0 && code !== null && !s.stopping) {
        s.error = `进程退出 code=${code}${signal ? ` signal=${signal}` : ''}，详见日志`
      }
    }
  })

  const ready = await waitReady(eff.port, READY_TIMEOUT_MS)
  if (!ready) {
    s.error = `启动超时：${READY_TIMEOUT_MS / 1000}s 内 /healthz 未就绪，详见日志`
    if (child.pid) {
      plat.killPid(child.pid, true)
      await plat.waitPidGone(child.pid, 5000)
    }
    if (s.child === child) s.child = null
    throw new Error(s.error)
  }

  return view(inst)
}

export async function stop(inst: Instance): Promise<InstanceView> {
  const eff = effective(inst)
  const s = rt(inst.id)

  let pid = s.child?.pid ?? null
  if (!pid) pid = await plat.pidByPort(eff.port)
  if (!pid) {
    s.child = null
    s.error = null
    return view(inst)
  }

  s.stopping = true
  try {
    // 先温和后强制：POSIX 下 SIGTERM 会被 memos 优雅处理；Windows 会失败并降级
    plat.killPid(pid, false)
    if (!(await plat.waitPidGone(pid, 1500))) {
      plat.killPid(pid, true)
      await plat.waitPidGone(pid, 6000)
    }
    await plat.waitPortFree(eff.port, 6000)
  } finally {
    s.stopping = false
  }

  if (s.child?.pid === pid) s.child = null
  if (await probeHealth(eff.port)) {
    s.error = `进程 ${pid} 已被结束，但端口 ${eff.port} 仍被占用`
  } else {
    s.error = null
  }
  return view(inst)
}

export async function adoptOrphans(instances: Instance[]): Promise<void> {
  for (const inst of instances) {
    const eff = effective(inst)
    if (await probeHealth(eff.port)) {
      const pid = await plat.pidByPort(eff.port)
      console.log(
        `↻ 发现已在运行的实例「${inst.name}」${eff.port}${pid ? ` (pid ${pid})` : ''}，接管为外部进程`,
      )
    }
  }
}

export async function autoStart(instances: Instance[]): Promise<void> {
  for (const inst of instances) {
    if (!inst.autoStart) continue
    try {
      await start(inst)
      console.log(`↻ 已自动启动「${inst.name}」`)
    } catch (err) {
      console.error(`✖ 自动启动「${inst.name}」失败：`, (err as Error).message)
    }
  }
}

export async function tailLog(
  id: string,
  lines = 300,
): Promise<{ path: string; content: string; exists: boolean }> {
  const path = join(LOG_DIR, `${id}.log`)
  if (!existsSync(path)) return { path, content: '', exists: false }
  const text = await Bun.file(path).text()
  const clipped = text.length > 400_000 ? text.slice(-400_000) : text
  const all = clipped.split(/\r?\n/)
  const wanted = all.slice(Math.max(0, all.length - Math.max(1, Math.min(lines, 5000))))
  return { path, content: wanted.join('\n'), exists: true }
}

export { store }

export function forget(id: string): void {
  runtimes.delete(id)
}
