/** 一条被管理实例的记录，原样落到 instances.json */
export interface Instance {
  id: string
  name: string
  /** 显式数据目录（noArgs=true 时被 memos 默认值取代） */
  dataDir: string
  /** 显式端口（noArgs=true 时被 8081 取代） */
  port: number
  /** memos 可执行文件绝对路径 */
  exe: string
  /**
   * true = 完全不带参数启动，等价于双击 memos.exe：
   * 端口固定 8081，数据目录由 memos 自身逻辑决定（Windows = %ProgramData%\memos）
   */
  noArgs: boolean
  /** 管理器启动时自动拉起 */
  autoStart: boolean
  createdAt: string
}

export type Status = 'running' | 'starting' | 'stopping' | 'stopped' | 'error'

export interface InstanceView extends Instance {
  status: Status
  /** GET /healthz 是否通 */
  healthy: boolean
  pid: number | null
  /** 是否由本管理器拉起（false = 孤儿/外部启动，只能靠端口反查） */
  owned: boolean
  url: string
  effectivePort: number
  effectiveDataDir: string
  version: string | null
  lastStartedAt: string | null
  error: string | null
  /** 目标端口当前是否空闲（用于 UI 提前提示） */
  portFree: boolean
}

export interface SystemInfo {
  platform: NodeJS.Platform
  managerPort: number
  managerHost: string
  home: string
  defaultExe: string
  defaultDataDir: string
  defaultPort: number
  webDist: string | null
  memosExists: boolean
}
