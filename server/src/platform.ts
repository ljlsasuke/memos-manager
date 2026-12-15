import { spawnSync } from 'node:child_process'
import { createServer } from 'node:net'

/** 试监听探测端口是否空闲（不信配置文件，实际绑一下） */
export function isPortFree(port: number, host = '0.0.0.0'): Promise<boolean> {
  return new Promise((resolve) => {
    const srv = createServer()
    srv.once('error', () => resolve(false))
    srv.once('listening', () => srv.close(() => resolve(true)))
    try {
      srv.listen(port, host)
    } catch {
      resolve(false)
    }
  })
}

/** 从 from 开始找一个空闲端口 */
export async function findFreePort(from: number, host = '0.0.0.0'): Promise<number> {
  for (let p = Math.max(1, from); p <= 65535; p++) {
    if (await isPortFree(p, host)) return p
  }
  throw new Error('没有可用端口')
}

/** 反查监听某端口的进程 PID —— 用于认领「管理器重启后留下的孤儿实例」 */
export async function pidByPort(port: number): Promise<number | null> {
  if (process.platform === 'win32') {
    const r = spawnSync('netstat', ['-ano', '-p', 'TCP'], { encoding: 'utf8', windowsHide: true })
    if (r.status !== 0 || !r.stdout) return null
    for (const line of r.stdout.split(/\r?\n/)) {
      const cols = line.trim().split(/\s+/)
      // 协议 本地地址 外部地址 状态 PID
      if (cols.length < 5) continue
      const [proto, local, , state, pid] = cols
      if (proto?.toUpperCase() !== 'TCP') continue
      if (state !== 'LISTENING') continue
      if (!local?.endsWith(`:${port}`)) continue
      const n = Number(pid)
      if (Number.isInteger(n) && n > 0) return n
    }
    return null
  }

  for (const [cmd, args] of [
    ['lsof', ['-ti', `tcp:${port}`, '-sTCP:LISTEN']],
    ['ss', ['-ltnp']],
  ] as const) {
    const r = spawnSync(cmd, args, { encoding: 'utf8' })
    if (r.status !== 0 || !r.stdout) continue
    if (cmd === 'lsof') {
      const n = Number(r.stdout.trim().split(/\s+/)[0])
      if (Number.isInteger(n) && n > 0) return n
    } else {
      const m = new RegExp(`:${port}\\s.*pid=(\\d+)`).exec(r.stdout)
      if (m?.[1]) return Number(m[1])
    }
  }
  return null
}

export function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch (err) {
    return (err as NodeJS.ErrnoException).code === 'EPERM'
  }
}

/**
 * 结束进程。force=false 时先尝试「温和」方式：
 *   POSIX → SIGTERM（memos 有 signal.Notify(SIGTERM)，会优雅关闭）
 *   Windows → taskkill /PID（对无窗口控制台进程无效，预期会返回失败，由调用方降级到 force）
 */
export function killPid(pid: number, force: boolean): boolean {
  if (!isAlive(pid)) return true
  if (process.platform === 'win32') {
    const args = force ? ['/F', '/PID', String(pid)] : ['/PID', String(pid)]
    const r = spawnSync('taskkill', args, { windowsHide: true, stdio: 'ignore' })
    return r.status === 0
  }
  try {
    process.kill(pid, force ? 'SIGKILL' : 'SIGTERM')
    return true
  } catch {
    return false
  }
}

export async function waitPidGone(pid: number, timeoutMs: number): Promise<boolean> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (!isAlive(pid)) return true
    await Bun.sleep(100)
  }
  return !isAlive(pid)
}

export async function waitPortFree(port: number, timeoutMs: number): Promise<boolean> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (await isPortFree(port)) return true
    await Bun.sleep(150)
  }
  return isPortFree(port)
}
