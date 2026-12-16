import type { FlomoJob, FlomoPreview } from '@/types'

import { orpc } from '@/api/orpc'

const BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? ''

export interface FlomoStartInput {
  sessionId: string
  instanceId: string
  token?: string
  rememberToken?: boolean
  timezoneOffsetMinutes?: number
  skipDuplicates?: boolean
}

export interface FlomoApi {
  /** 上传导出 ZIP 并解析预览（multipart 上传，不走 oRPC） */
  uploadPreview(file: File): Promise<FlomoPreview>
  startImport(input: FlomoStartInput): Promise<{ jobId: string }>
  job(id: string): Promise<FlomoJob>
  currentJob(): Promise<FlomoJob | null>
  cancelJob(id: string): Promise<{ ok: true }>
  tokenStatus(instanceId: string): Promise<{ hasToken: boolean }>
}

async function errorMessage(res: Response): Promise<string> {
  const text = await res.text()
  if (text) {
    try {
      const data = JSON.parse(text) as { error?: unknown; message?: unknown }
      if (typeof data.error === 'string' && data.error) return data.error
      if (typeof data.message === 'string' && data.message) return data.message
    } catch {
      /* 非 JSON 文本 */
    }
    return text.length > 300 ? `${text.slice(0, 300)}…` : text
  }
  return res.statusText || `HTTP ${res.status}`
}

class FlomoApiClient implements FlomoApi {
  async uploadPreview(file: File): Promise<FlomoPreview> {
    const form = new FormData()
    form.append('file', file)
    const res = await fetch(`${BASE.replace(/\/+$/, '')}/api/import/flomo/preview`, {
      method: 'POST',
      body: form,
    })
    if (!res.ok) throw new Error(await errorMessage(res))
    return (await res.json()) as FlomoPreview
  }

  startImport(input: FlomoStartInput): Promise<{ jobId: string }> {
    return orpc.flomo.startImport(input)
  }

  job(id: string): Promise<FlomoJob> {
    return orpc.flomo.job({ id })
  }

  currentJob(): Promise<FlomoJob | null> {
    return orpc.flomo.currentJob()
  }

  cancelJob(id: string): Promise<{ ok: true }> {
    return orpc.flomo.cancelJob({ id })
  }

  tokenStatus(instanceId: string): Promise<{ hasToken: boolean }> {
    return orpc.flomo.tokenStatus({ instanceId })
  }
}

export const flomoApi: FlomoApi = new FlomoApiClient()
