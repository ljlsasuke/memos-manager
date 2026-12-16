import type { Instance } from '@memos-manager/shared'

export type {
  DataDirCheck,
  DirListing,
  FreePortResult,
  Instance,
  InstanceFields,
  InstanceView,
  LogsResult,
  OkResult,
  Status,
  SystemInfo,
  VerifyResult,
} from '@memos-manager/shared'

/** 管理器全局配置 + 实例列表 */
export interface ManagerState {
  version: 2
  /** memos 可执行文件绝对路径，全局唯一，未配置时为空串 */
  memosExe: string
  /** 启动实例时是否关闭 Memos 内置 API 限流（本机实例无滥用暴露面，关闭后批量导入不被 120/min 限制）；需重启实例生效 */
  rateLimitDisabled: boolean
  instances: Instance[]
}
