import { existsSync, mkdirSync, readdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

import type { DataDirCheck, Instance, InstanceFields } from './types'

import { MEMOS_DEFAULT_PORT } from './config'
import { isInside, samePath } from './dirs'
import * as manager from './manager'

/** memos 在数据目录里创建的主数据库文件名，用来区分「已有 memos 数据」与「别的文件」 */
const MEMOS_DB_FILE = 'memos_prod.db'

/** 目录里是否已经写入过数据（目录不存在视为没有数据） */
function hasWrittenData(dir: string): boolean {
  try {
    return readdirSync(dir).length > 0
  } catch {
    return false
  }
}

/** 实例已有数据后锁目录的理由（保存与预检查共用同一文案） */
function lockedDirMessage(oldDir: string): string {
  return `数据目录已有写入的数据，不能再修改（原目录：${oldDir}）：导入去重记录、令牌与日志都绑定在该实例上，换目录会导致旧数据失联。如需更换数据目录请新建实例`
}

/** 检查目标目录当前状态（不创建、不改动任何文件） */
function inspectDataDir(dir: string): DataDirCheck {
  if (!existsSync(dirname(dir))) {
    return { ok: false, message: `数据目录的上级目录不存在：${dirname(dir)}` }
  }
  if (!existsSync(dir)) {
    return { ok: true, message: '目录不存在，保存时会自动创建' }
  }
  let entries: string[]
  try {
    entries = readdirSync(dir)
  } catch (err) {
    return { ok: false, message: `无法读取数据目录：${dir}（${(err as Error).message}）` }
  }
  if (entries.length === 0) return { ok: true, message: '目录为空，可直接使用' }
  if (entries.includes(MEMOS_DB_FILE)) {
    return { ok: true, message: '目录里已有 memos 数据，保存后会接管这份数据' }
  }
  return {
    ok: false,
    message: `数据目录已有其它文件，但不是 memos 数据目录（缺少 ${MEMOS_DB_FILE}）：${dir}。请选择空目录，或指向已有的 memos 数据目录`,
  }
}

/** 准备目标数据目录：不存在则创建；已存在时必须是空目录，或已有 memos 数据目录 */
function prepareDataDir(dir: string): { ok: true } | { ok: false; error: string } {
  const check = inspectDataDir(dir)
  if (!check.ok) return { ok: false, error: check.message }
  if (existsSync(dir)) return { ok: true }
  try {
    mkdirSync(dir, { recursive: true })
    return { ok: true }
  } catch (err) {
    return { ok: false, error: `无法创建数据目录：${dir}（${(err as Error).message}）` }
  }
}

/** 表单选完目录后的实时检查：不写入任何东西，只回答「这个目录能不能用」 */
export async function checkInstanceDataDir(
  rawInput: string,
  instanceId: string | null | undefined,
  all: Instance[],
): Promise<DataDirCheck> {
  const raw = String(rawInput ?? '').trim()
  if (!raw) return { ok: false, message: '请填写数据目录' }
  const dataDir = resolve(raw)
  const current = instanceId ? (all.find((i) => i.id === instanceId) ?? null) : null

  for (const other of all) {
    if (other.id === current?.id) continue
    if (samePath(other.dataDir, dataDir)) {
      return { ok: false, message: `数据目录已被实例「${other.name}」使用：${dataDir}` }
    }
    if (isInside(other.dataDir, dataDir) || isInside(dataDir, other.dataDir)) {
      return { ok: false, message: `数据目录不能与实例「${other.name}」的目录互相嵌套：${dataDir}` }
    }
  }

  if (current) {
    if (samePath(current.dataDir, dataDir)) return { ok: true, message: '' }
    if (hasWrittenData(current.dataDir)) {
      return { ok: false, message: lockedDirMessage(current.dataDir) }
    }
    const running = await manager.view(current)
    if (running.healthy) return { ok: false, message: '实例正在运行，请先停止后再修改数据目录' }
  }

  return inspectDataDir(dataDir)
}

/** 校验并归一化一条实例配置（创建时 current=null） */
export async function normalizeInstance(
  input: InstanceFields,
  current: Instance | null,
  all: Instance[],
): Promise<{ ok: true; value: Instance } | { ok: false; error: string }> {
  const name = String(input.name ?? current?.name ?? '').trim() || '新实例'
  const autoStart = input.autoStart ?? current?.autoStart ?? false

  const rawDataDir = String(input.dataDir ?? current?.dataDir ?? '').trim()
  if (!rawDataDir) return { ok: false, error: '请填写数据目录' }
  const port = Number(input.port ?? current?.port ?? MEMOS_DEFAULT_PORT)
  const dataDir = resolve(rawDataDir)
  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    return { ok: false, error: '端口必须是 1024–65535 之间的整数' }
  }
  if (!existsSync(dirname(dataDir))) {
    return { ok: false, error: `数据目录的上级目录不存在：${dirname(dataDir)}` }
  }

  const others = all.filter((i) => i.id !== current?.id)
  for (const other of others) {
    if (other.port === port) {
      return { ok: false, error: `端口 ${port} 已被实例「${other.name}」占用` }
    }
    if (samePath(other.dataDir, dataDir)) {
      return { ok: false, error: `数据目录已被实例「${other.name}」使用：${dataDir}` }
    }
    if (isInside(other.dataDir, dataDir) || isInside(dataDir, other.dataDir)) {
      return { ok: false, error: `数据目录不能与实例「${other.name}」的目录互相嵌套：${dataDir}` }
    }
  }

  if (current) {
    if (!samePath(current.dataDir, dataDir) && hasWrittenData(current.dataDir)) {
      return { ok: false, error: lockedDirMessage(current.dataDir) }
    }
    const running = await manager.view(current)
    if (running.healthy && (current.port !== port || !samePath(current.dataDir, dataDir))) {
      return { ok: false, error: '实例正在运行，请先停止后再修改端口或数据目录' }
    }
  }

  // 新建实例或更换数据目录时，准备目标目录：不存在则自动创建，非空目录必须是 memos 数据目录
  if (!current || !samePath(current.dataDir, dataDir)) {
    const prepared = prepareDataDir(dataDir)
    if (!prepared.ok) return prepared
  }

  return {
    ok: true,
    value: {
      id: current?.id ?? crypto.randomUUID(),
      name,
      port,
      dataDir,
      autoStart,
      createdAt: current?.createdAt ?? new Date().toISOString(),
    },
  }
}
