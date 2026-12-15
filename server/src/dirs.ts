import { readdirSync, statSync } from 'node:fs'
import { dirname, parse, resolve, sep } from 'node:path'

import type { DirListing } from './types'

import { AppError } from './errors'

/** 路径比较是否大小写敏感（Windows 不敏感，其他平台敏感） */
function pathForCompare(path: string): string {
  return process.platform === 'win32' ? path.toLowerCase() : path
}

/** child 是否等于 parent 或位于 parent 之内 */
export function isInside(parent: string, child: string): boolean {
  const p = pathForCompare(parent).replace(/[\\/]+$/, '')
  const c = pathForCompare(child)
  return c === p || c.startsWith(p + sep) || c.startsWith(p + '/') || c.startsWith(p + '\\')
}

/** 两个目录是否指向同一路径 */
export function samePath(a: string, b: string): boolean {
  return pathForCompare(a) === pathForCompare(b)
}

/** 目录浏览（给“选择数据目录 / memos.exe”用） */
export function listDir(raw: string): DirListing {
  const dir = raw ? resolve(raw) : ''

  if (!dir) {
    if (process.platform === 'win32') {
      const drives: string[] = []
      for (const letter of 'CDEFGHIJKLMNOPQRSTUVWXYZ') {
        const root = `${letter}:\\`
        try {
          if (statSync(root).isDirectory()) drives.push(root)
        } catch {
          /* 不存在的盘符 */
        }
      }
      return { dir: '', parent: null, dirs: drives, files: [] }
    }
    return { dir: '', parent: null, dirs: ['/'], files: [] }
  }

  const stat = statSync(dir)
  if (!stat.isDirectory()) throw new AppError(`不是目录：${dir}`)

  const entries = readdirSync(dir, { withFileTypes: true })
  const dirs = entries
    .filter((e) => e.isDirectory() && !e.name.startsWith('.'))
    .map((e) => e.name)
    .toSorted((a, b) => a.localeCompare(b))
  const files = entries
    .filter((e) => e.isFile() && (/\.exe$/i.test(e.name) || e.name === 'memos'))
    .map((e) => e.name)
    .toSorted((a, b) => a.localeCompare(b))

  const root = parse(dir).root
  const parent = dir === root ? null : dirname(dir)
  return { dir, parent, dirs, files }
}
