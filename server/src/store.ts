import { existsSync } from 'node:fs'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'

import type { Instance } from './types'

import { MEMOS_DEFAULT_PORT, STATE_FILE, defaultDataDir, defaultExe } from './config'

interface StateFile {
  version: number
  instances: Instance[]
}

async function readState(): Promise<Instance[] | null> {
  if (!existsSync(STATE_FILE)) return null
  try {
    const parsed = JSON.parse(await readFile(STATE_FILE, 'utf8')) as StateFile
    return Array.isArray(parsed.instances) ? parsed.instances : []
  } catch (err) {
    // 状态文件损坏：备份后重新开始，避免整个管理器起不来
    await rename(STATE_FILE, `${STATE_FILE}.broken-${Date.now()}`).catch(() => {})
    console.error('instances.json 解析失败，已备份并重建：', err)
    return null
  }
}

export async function saveState(instances: Instance[]): Promise<void> {
  await mkdir(dirname(STATE_FILE), { recursive: true })
  const tmp = `${STATE_FILE}.${process.pid}.tmp`
  await writeFile(tmp, JSON.stringify({ version: 1, instances }, null, 2), 'utf8')
  await rename(tmp, STATE_FILE)
}

/** 首次启动时的默认实例：语义就是「双击 memos.exe，不带任何参数」 */
export function seedDefaultInstance(): Instance {
  return {
    id: crypto.randomUUID(),
    name: '默认实例',
    dataDir: defaultDataDir(),
    port: MEMOS_DEFAULT_PORT,
    exe: defaultExe(),
    noArgs: true,
    autoStart: false,
    createdAt: new Date().toISOString(),
  }
}

export async function loadState(): Promise<Instance[]> {
  const existing = await readState()
  if (existing !== null) return existing
  const seeded = [seedDefaultInstance()]
  await saveState(seeded)
  return seeded
}
