#!/usr/bin/env bun
/**
 * 一键启动前后端开发环境：
 *   server  → http://127.0.0.1:8099  (bun --watch)
 *   web     → http://127.0.0.1:5173  (vite，代理 /api → 8099)
 */
import { join } from 'node:path'

const root = join(import.meta.dir, '..')

const children = [
  Bun.spawn(['bun', '--watch', 'server/src/index.ts'], {
    cwd: root,
    stdout: 'inherit',
    stderr: 'inherit',
    env: { ...process.env },
  }),
  Bun.spawn(['bun', 'run', 'dev'], {
    cwd: join(root, 'web'),
    stdout: 'inherit',
    stderr: 'inherit',
    env: { ...process.env },
  }),
]

const shutdown = () => {
  for (const c of children) {
    try {
      c.kill()
    } catch {
      /* already gone */
    }
  }
  process.exit(0)
}

process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)

await Promise.all(children.map((c) => c.exited))
