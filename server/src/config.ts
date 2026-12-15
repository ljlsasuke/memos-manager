import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

/** 管理器自己的状态目录（instances.json / logs） */
export const HOME = resolve(process.env.MEMOS_MANAGER_HOME || join(homedir(), '.memos-manager'))
export const STATE_FILE = join(HOME, 'instances.json')
export const LOG_DIR = join(HOME, 'logs')

export const MANAGER_PORT = Number(process.env.MEMOS_MANAGER_PORT || 8099)
export const MANAGER_HOST = process.env.MEMOS_MANAGER_HOST || '127.0.0.1'

/** memos 自身的默认端口（源码 cmd/memos/main.go: viper.SetDefault("port", 8081)） */
export const MEMOS_DEFAULT_PORT = 8081

/** 逐个候选路径找 memos 可执行文件 */
export function defaultExe(): string {
  const candidates = [
    process.env.MEMOS_EXE,
    join(process.cwd(), 'memos.exe'),
    join(process.cwd(), '..', 'memos.exe'),
    join(dirname(process.execPath), 'memos.exe'),
    join(dirname(process.execPath), '..', 'memos.exe'),
    'D:/memo/memos.exe',
  ]
  for (const c of candidates) {
    if (c && existsSync(c)) return resolve(c)
  }
  return ''
}

/**
 * 复刻 memos 的默认数据目录逻辑（internal/profile/profile.go）：
 *   Windows → %ProgramData%\memos
 *   Linux   → /var/opt/memos（存在则用）否则当前目录
 */
export function defaultDataDir(): string {
  if (process.platform === 'win32') {
    return join(process.env.ProgramData || 'C:/ProgramData', 'memos')
  }
  return existsSync('/var/opt/memos') ? '/var/opt/memos' : process.cwd()
}

/** 前端静态产物可能的摆放位置（前后端分离：生产环境可以让 nginx 托管前端） */
export function findWebDist(): string | null {
  const candidates = [
    process.env.MEMOS_MANAGER_WEB,
    join(import.meta.dir, '..', '..', 'web', 'dist'),
    join(dirname(process.execPath), 'web', 'dist'),
    join(process.cwd(), 'web', 'dist'),
  ]
  for (const c of candidates) {
    if (c && existsSync(join(c, 'index.html'))) return resolve(c)
  }
  return null
}
