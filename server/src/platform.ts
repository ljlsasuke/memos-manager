import { spawn } from 'node:child_process'
import { readlink } from 'node:fs/promises'
import { createServer } from 'node:net'

export interface CaptureResult {
  code: number | null
  output: string
  error: string | null
}

/** 异步执行命令并收集输出（避免 spawnSync 阻塞事件循环） */
export function runCapture(cmd: string, args: readonly string[], timeoutMs = 5000): Promise<CaptureResult> {
  return new Promise((resolve) => {
    let settled = false
    let output = ''
    const child = spawn(cmd, args, {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    })

    const finish = (result: CaptureResult) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(result)
    }

    const timer = setTimeout(() => {
      child.kill()
      finish({ code: null, output, error: `执行超时（${timeoutMs}ms）` })
    }, timeoutMs)

    child.stdout?.on('data', (chunk: Buffer) => {
      output += chunk.toString()
    })
    child.stderr?.on('data', (chunk: Buffer) => {
      output += chunk.toString()
    })
    child.on('error', (err) => {
      finish({ code: null, output, error: `无法执行：${err.message}` })
    })
    child.on('close', (code) => {
      finish({ code, output, error: null })
    })
  })
}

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

/** 从 from 开始找一个空闲端口；taken 中的端口视为占用（即使未监听） */
export async function findFreePort(from: number, host = '0.0.0.0', taken?: Set<number>): Promise<number> {
  for (let p = Math.max(1, from); p <= 65535; p++) {
    if (taken?.has(p)) continue
    if (await isPortFree(p, host)) return p
  }
  throw new Error('没有可用端口')
}

/** 反查监听某端口的进程 PID —— 用于认领「管理器重启后留下的孤儿实例」 */
export async function pidByPort(port: number): Promise<number | null> {
  if (process.platform === 'win32') {
    const r = await runCapture('netstat', ['-ano', '-p', 'TCP'], 5000)
    if (r.code !== 0 || !r.output) return null
    for (const line of r.output.split(/\r?\n/)) {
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
    const r = await runCapture(cmd, args, 3000)
    if (r.code !== 0 || !r.output) continue
    if (cmd === 'lsof') {
      const n = Number(r.output.trim().split(/\s+/)[0])
      if (Number.isInteger(n) && n > 0) return n
    } else {
      const m = new RegExp(`:${port}\\s.*pid=(\\d+)`).exec(r.output)
      if (m?.[1]) return Number(m[1])
    }
  }
  return null
}

/** 获取进程的可执行文件路径，用于校验端口上的进程到底是不是 memos */
export async function pidExe(pid: number): Promise<string | null> {
  if (process.platform === 'win32') {
    const r = await runCapture(
      'powershell',
      ['-NoProfile', '-Command', `(Get-Process -Id ${pid} -ErrorAction Stop).Path`],
      5000,
    )
    const out = r.output.trim()
    return r.code === 0 && out ? out : null
  }

  try {
    const link = await readlink(`/proc/${pid}/exe`)
    if (link) return link
  } catch {
    /* 没有 procfs（如 macOS）时退回 ps */
  }
  const r = await runCapture('ps', ['-p', String(pid), '-o', 'comm='], 3000)
  const out = r.output.trim()
  return r.code === 0 && out ? out : null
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
export async function killPid(pid: number, force: boolean): Promise<boolean> {
  if (!isAlive(pid)) return true
  if (process.platform === 'win32') {
    const args = force ? ['/F', '/PID', String(pid)] : ['/PID', String(pid)]
    const r = await runCapture('taskkill', args, 5000)
    return r.code === 0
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
