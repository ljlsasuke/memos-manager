/** 一条被管理实例的记录，原样落到 instances.json */
export interface Instance {
  id: string
  name: string
  /** 显式数据目录（noArgs=true 时由 memos 自身默认值决定） */
  dataDir: string
  /** 显式端口（noArgs=true 时固定为 8081） */
  port: number
  /**
   * true = 完全不带参数启动，等价于双击 memos.exe：
   * 端口固定 8081，数据目录由 memos 自身逻辑决定（Windows = %ProgramData%\memos）
   */
  noArgs: boolean
  /** 管理器启动时自动拉起 */
  autoStart: boolean
  createdAt: string
}

/** 管理器全局配置 + 实例列表 */
export interface ManagerState {
  version: 2
  /** memos 可执行文件绝对路径，全局唯一，未配置时为空串 */
  memosExe: string
  instances: Instance[]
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
  /** 当前全局配置的可执行文件（只读展示） */
  exe: string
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
  /** 已配置的 memos 路径，未配置为空串 */
  memosExe: string
  /** 该路径当前是否存在 */
  memosExists: boolean
  /** 最近一次 --version 的结果（未配置/不可执行时为 null） */
  memosVersion: string | null
  defaultDataDir: string
  defaultPort: number
  webDist: string | null
}
