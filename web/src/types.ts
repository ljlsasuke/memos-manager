export type Status = 'running' | 'starting' | 'stopping' | 'stopped' | 'error'

export interface InstanceView {
  id: string
  name: string
  dataDir: string
  port: number
  exe: string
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
  defaultExe: string
  defaultDataDir: string
  defaultPort: number
  webDist: string | null
  memosExists: boolean
}

export interface FormValues {
  name: string
  noArgs: boolean
  port: number
  dataDir: string
  exe: string
  autoStart: boolean
}
