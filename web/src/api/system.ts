import type { DirListing, SystemInfo, VerifyResult } from '@/types'

import { request } from '@/api/client'

/** 管理器全局配置与运行环境 */
export interface SystemApi {
  /** 管理器、平台、memos 路径与版本等基本信息 */
  system(): Promise<SystemInfo>
  /** 保存 memos 可执行文件路径（服务端会先执行 --version 验证） */
  updateConfig(memosExe: string): Promise<SystemInfo>
  /** 只验证不保存 */
  verifyExe(memosExe: string): Promise<VerifyResult>
  /** 目录浏览；dir 传空串时列出盘符（Windows）或根 */
  listDir(dir: string): Promise<DirListing>
}

/** 实现类不导出：外部只能拿到 singleton，避免有人 new 出第二份 */
class SystemApiClient implements SystemApi {
  system(): Promise<SystemInfo> {
    return request<SystemInfo>('/api/system')
  }

  updateConfig(memosExe: string): Promise<SystemInfo> {
    return request<SystemInfo>('/api/config', {
      method: 'PATCH',
      body: JSON.stringify({ memosExe }),
    })
  }

  verifyExe(memosExe: string): Promise<VerifyResult> {
    return request<VerifyResult>('/api/config/verify', {
      method: 'POST',
      body: JSON.stringify({ memosExe }),
    })
  }

  listDir(dir: string): Promise<DirListing> {
    return request<DirListing>(`/api/fs?dir=${encodeURIComponent(dir)}`)
  }
}

export const systemApi: SystemApi = new SystemApiClient()
