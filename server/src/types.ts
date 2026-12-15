import type { Instance } from '@memos-manager/shared'

export type {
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
  instances: Instance[]
}
