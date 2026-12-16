import { existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

import type { Instance, InstanceFields } from './types'

import { MEMOS_DEFAULT_PORT } from './config'
import { isInside, samePath } from './dirs'
import * as manager from './manager'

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
    const running = await manager.view(current)
    if (running.healthy && (current.port !== port || !samePath(current.dataDir, dataDir))) {
      return { ok: false, error: '实例正在运行，请先停止后再修改端口或数据目录' }
    }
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
