export type Status = 'running' | 'starting' | 'stopping' | 'stopped' | 'error'

export interface InstanceView {
  id: string
  name: string
  dataDir: string
  port: number
  noArgs: boolean
  autoStart: boolean
  createdAt: string
  status: Status
  healthy: boolean
  pid: number | null
  owned: boolean
  url: string
  effectivePort: number
  effectiveDataDir: string
  /** 当前全局配置的 memos 可执行文件（只读展示） */
  exe: string
  version: string | null
  lastStartedAt: string | null
  error: string | null
  portFree: boolean
}

export interface SystemInfo {
  platform: string
  managerPort: number
  managerHost: string
  home: string
  memosExe: string
  memosExists: boolean
  memosVersion: string | null
  defaultDataDir: string
  defaultPort: number
  webDist: string | null
}

export interface FormValues {
  name: string
  noArgs: boolean
  port: number
  dataDir: string
  autoStart: boolean
}

export interface VerifyResult {
  ok: boolean
  version: string | null
  error: string | null
}

export interface DirListing {
  dir: string
  parent: string | null
  dirs: string[]
  files: string[]
}
