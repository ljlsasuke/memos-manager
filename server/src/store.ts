import { existsSync } from 'node:fs'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'

import type { Instance, ManagerState } from './types'

import { MEMOS_DEFAULT_PORT, STATE_FILE, defaultDataDir, detectMemosExe } from './config'

async function readState(file = STATE_FILE): Promise<ManagerState | null> {
  if (!existsSync(file)) return null
  try {
    const raw = JSON.parse(await readFile(file, 'utf8')) as Partial<ManagerState>
    if (!Array.isArray(raw.instances)) return null
    // 旧格式（每实例带 exe）不兼容：只取仍有效的字段，全局路径缺失时重新探测
    return {
      version: 2,
      memosExe: typeof raw.memosExe === 'string' ? raw.memosExe : detectMemosExe(),
      // 旧状态文件无此字段：按用户偏好默认关闭限流（已存在字段则尊重历史值）
      rateLimitDisabled: raw.rateLimitDisabled === undefined ? true : Boolean(raw.rateLimitDisabled),
      instances: raw.instances.map((i) => {
        const { id, name, dataDir, port, noArgs, autoStart, createdAt } = i as Partial<Instance>
        return {
          id: id ?? crypto.randomUUID(),
          name: name ?? '实例',
          dataDir: dataDir ?? defaultDataDir(),
          port: port ?? MEMOS_DEFAULT_PORT,
          noArgs: Boolean(noArgs),
          autoStart: Boolean(autoStart),
          createdAt: createdAt ?? new Date().toISOString(),
        }
      }),
    }
  } catch (err) {
    // 状态文件损坏：备份后重新开始，避免整个管理器起不来
    await rename(file, `${file}.broken-${Date.now()}`).catch(() => {})
    console.error('instances.json 解析失败，已备份并重建：', err)
    return null
  }
}

export async function saveState(state: ManagerState, file = STATE_FILE): Promise<void> {
  await mkdir(dirname(file), { recursive: true })
  const tmp = `${file}.${process.pid}.tmp`
  await writeFile(tmp, JSON.stringify(state, null, 2), 'utf8')
  await rename(tmp, file)
}

/** 首次启动时的默认实例：语义就是「双击 memos.exe，不带任何参数」 */
export function seedDefaultInstance(): Instance {
  return {
    id: crypto.randomUUID(),
    name: '默认实例',
    dataDir: defaultDataDir(),
    port: MEMOS_DEFAULT_PORT,
    noArgs: true,
    autoStart: false,
    createdAt: new Date().toISOString(),
  }
}

export async function loadState(file = STATE_FILE): Promise<ManagerState> {
  const existing = await readState(file)
  if (existing) return existing
  const seeded: ManagerState = {
    version: 2,
    memosExe: detectMemosExe(),
    rateLimitDisabled: true,
    instances: [seedDefaultInstance()],
  }
  await saveState(seeded, file)
  return seeded
}
