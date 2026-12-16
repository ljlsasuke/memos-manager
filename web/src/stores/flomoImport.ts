import { createEffect, createSignal } from 'solid-js'

import type { FlomoJob, FlomoPreview } from '@/types'

import { flomoApi } from '@/api/flomo'
import { appStore } from '@/stores/app'
import { toast } from '@/stores/toast'

const JOB_POLL_MS = 500

const [preview, setPreview] = createSignal<FlomoPreview | null>(null)
const [uploading, setUploading] = createSignal(false)
const [selectedId, setSelectedId] = createSignal('')
const [hasToken, setHasToken] = createSignal(false)
const [token, setToken] = createSignal('')
const [rememberToken, setRememberToken] = createSignal(true)
const [skipDuplicates, setSkipDuplicates] = createSignal(true)
const [timezoneOffset, setTimezoneOffset] = createSignal(-new Date().getTimezoneOffset())
const [starting, setStarting] = createSignal(false)
/** 已发出取消请求、等后端确认的过渡态：按钮禁用 + 状态列显示「取消中」 */
const [cancelling, setCancelling] = createSignal(false)
const [job, setJob] = createSignal<FlomoJob | null>(null)
const [error, setError] = createSignal<string | null>(null)

let initialized = false
let pollGeneration = 0

function checkToken(id: string): void {
  if (!id) {
    setHasToken(false)
    return
  }
  void flomoApi
    .tokenStatus(id)
    .then((res) => {
      if (selectedId() === id) setHasToken(res.hasToken)
      return undefined
    })
    .catch(() => {
      if (selectedId() === id) setHasToken(false)
    })
}

export function selectFlomoInstance(id: string): void {
  setSelectedId(id)
  setToken('')
  setHasToken(false)
  checkToken(id)
}

const pollJob = async (jobId: string): Promise<void> => {
  const generation = ++pollGeneration
  while (true) {
    try {
      const current = await flomoApi.job(jobId)
      if (generation !== pollGeneration) return
      setJob(current)
      if (current.status !== 'running') {
        if (current.created > 0) void appStore.refresh()
        return
      }
    } catch (err) {
      if (generation !== pollGeneration) return
      setError((err as Error).message)
      // 轮询中断后 job 会停在最后一次快照（可能仍是 running），
      // 这里同步复位取消中状态，避免按钮永久禁用
      setCancelling(false)
      return
    }
    await new Promise((resolve) => setTimeout(resolve, JOB_POLL_MS))
  }
}

/** 恢复后端最近一次导入任务（切路由/刷新页面后重新接上状态） */
export function initFlomoStore(): void {
  if (initialized) return
  initialized = true
  void flomoApi
    .currentJob()
    .then((current) => {
      if (!current) return undefined
      setJob(current)
      if (current.instanceId) {
        setSelectedId(current.instanceId)
        checkToken(current.instanceId)
      }
      if (current.status === 'running') void pollJob(current.id)
      return undefined
    })
    .catch(() => undefined)
}

/** 目标实例默认选择：优先运行中，其次第一个 */
export function ensureDefaultFlomoInstance(): void {
  if (selectedId() || job()?.status === 'running') return
  const list = appStore.instances()
  if (!list.length) return
  selectFlomoInstance((list.find((item) => item.healthy) ?? list[0]!).id)
}

export const flomoImportStore = {
  preview,
  uploading,
  selectedId,
  hasToken,
  token,
  rememberToken,
  skipDuplicates,
  timezoneOffset,
  starting,
  cancelling,
  job,
  error,
  setToken,
  setRememberToken,
  setSkipDuplicates,
  setTimezoneOffset,
  clearError: () => setError(null),
  reportError: (message: string) => setError(message),
  init: initFlomoStore,
  ensureDefaultInstance: ensureDefaultFlomoInstance,
  selectInstance: selectFlomoInstance,
}

export async function uploadFlomoFile(file: File): Promise<void> {
  pollGeneration++
  setError(null)
  setCancelling(false)
  setJob(null)
  setPreview(null)
  setUploading(true)
  try {
    setPreview(await flomoApi.uploadPreview(file))
  } catch (err) {
    toast.error((err as Error).message)
  } finally {
    setUploading(false)
  }
}

export async function startFlomoImport(): Promise<void> {
  const currentPreview = preview()
  const inst = appStore.instances().find((item) => item.id === selectedId())
  if (!currentPreview || !inst) return
  const rawToken = token().trim()
  if (!rawToken && !hasToken()) {
    toast.error('请先填写 Memos Access Token')
    return
  }
  setError(null)
  setCancelling(false)
  setJob(null)
  setStarting(true)
  try {
    const { jobId } = await flomoApi.startImport({
      sessionId: currentPreview.sessionId,
      instanceId: inst.id,
      ...(rawToken ? { token: rawToken } : {}),
      rememberToken: rememberToken(),
      timezoneOffsetMinutes: timezoneOffset(),
      skipDuplicates: skipDuplicates(),
    })
    if (rawToken && rememberToken()) setHasToken(true)
    await pollJob(jobId)
  } catch (err) {
    toast.error((err as Error).message)
  } finally {
    setStarting(false)
  }
}

export async function cancelFlomoImport(): Promise<void> {
  const current = job()
  if (!current || current.status !== 'running') return
  setCancelling(true)
  try {
    await flomoApi.cancelJob(current.id)
    toast.success('已请求取消，正在停止当前笔记…')
    // cancelling 保持 true，等 job 状态离开 running（见下方 effect）再复位
  } catch (err) {
    toast.error((err as Error).message)
    setCancelling(false)
  }
}

// 任务结束（含被取消）后复位取消中状态，避免按钮永久禁用
createEffect(
  () => job()?.status,
  (status) => {
    if (status !== 'running') setCancelling(false)
  },
)
