import type { DirListing, SystemInfo, VerifyResult } from '@/types'

import { orpc } from '@/api/orpc'

/** 管理器全局配置与运行环境 */
export interface SystemApi {
  /** 管理器、平台、memos 路径与版本等基本信息 */
  system(): Promise<SystemInfo>
  /** 保存 memos 可执行文件路径（服务端会先执行 --version 验证）；可同时更新实例限流开关 */
  updateConfig(memosExe: string, options?: { rateLimitDisabled?: boolean }): Promise<SystemInfo>
  /** 只验证不保存 */
  verifyExe(memosExe: string): Promise<VerifyResult>
  /** 目录浏览；dir 传空串时列出盘符（Windows）或根 */
  listDir(dir: string): Promise<DirListing>
}

/** 实现类不导出：外部只能拿到 singleton，避免有人 new 出第二份 */
class SystemApiClient implements SystemApi {
  system(): Promise<SystemInfo> {
    return orpc.system.get()
  }

  updateConfig(memosExe: string, options?: { rateLimitDisabled?: boolean }): Promise<SystemInfo> {
    return orpc.system.updateConfig({ memosExe, rateLimitDisabled: options?.rateLimitDisabled })
  }

  verifyExe(memosExe: string): Promise<VerifyResult> {
    return orpc.system.verifyExe({ memosExe })
  }

  listDir(dir: string): Promise<DirListing> {
    return orpc.fs.listDir({ dir })
  }
}

export const systemApi: SystemApi = new SystemApiClient()
