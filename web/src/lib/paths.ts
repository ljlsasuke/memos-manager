/** 客户端路径拼装/截取（Windows 与 POSIX 都按字面处理，不做平台判断） */

export function joinPath(dir: string, name: string): string {
  if (!dir) return name
  if (dir.endsWith('\\') || dir.endsWith('/')) return dir + name
  return `${dir}${dir.includes('/') && !dir.includes('\\') ? '/' : '\\'}${name}`
}

/** 从完整路径取所在目录；拿不到返回空串（调用方据此列盘符） */
export function dirOf(path: string): string {
  const idx = Math.max(path.lastIndexOf('\\'), path.lastIndexOf('/'))
  if (idx < 0) return ''
  if (idx === 0) return path[0] // POSIX 根目录
  const head = path.slice(0, idx)
  // D:\file → 保留盘符根 D:\，而不是 D:
  if (/^[a-zA-Z]:$/.test(head)) return `${head}${path[idx]}`
  return head
}

export function fileName(path: string): string {
  const idx = Math.max(path.lastIndexOf('\\'), path.lastIndexOf('/'))
  return idx >= 0 ? path.slice(idx + 1) : path
}
