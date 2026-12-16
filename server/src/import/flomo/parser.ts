import { unzipSync } from 'fflate'
import { parseFragment, type DefaultTreeAdapterTypes } from 'parse5'

type ChildNode = DefaultTreeAdapterTypes.ChildNode
type Element = DefaultTreeAdapterTypes.Element
type ParentNode = DefaultTreeAdapterTypes.ParentNode

export type FlomoMediaKind = 'image' | 'audio' | 'video'

export interface FlomoMedia {
  kind: FlomoMediaKind
  /** HTML 里原始的 src/reference */
  reference: string
  /** 在 zip 中解析到的条目路径；找不到时为空 */
  entry?: string
  /** 语音转文字（仅 audio 有） */
  transcript?: string
  mime: string
}

export interface FlomoNote {
  /** flomo 本地时间，格式 YYYY-MM-DD HH:mm:ss */
  timestamp: string
  /** 转换后的 Markdown 正文（标签保留在正文中） */
  content: string
  tags: string[]
  media: FlomoMedia[]
}

export interface FlomoParseResult {
  notes: FlomoNote[]
  skipped: number
  warnings: string[]
  entries: string[]
  /** 解压后的文件内容（仅服务端内部使用，不直接返回给前端） */
  files: Map<string, Uint8Array>
}

export interface ParseFlomoOptions {
  maxEntries?: number
  maxTotalBytes?: number
  /** 允许覆盖测试用的大文本解码？先不暴露 */
}

const DEFAULT_MAX_ENTRIES = 5000
const DEFAULT_MAX_TOTAL_BYTES = 500 * 1024 * 1024

const MIME_TYPES: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  bmp: 'image/bmp',
  svg: 'image/svg+xml',
  avif: 'image/avif',
  heic: 'image/heic',
  m4a: 'audio/mp4',
  mp3: 'audio/mpeg',
  aac: 'audio/aac',
  ogg: 'audio/ogg',
  opus: 'audio/ogg',
  wav: 'audio/wav',
  flac: 'audio/flac',
  webm: 'video/webm',
  mp4: 'video/mp4',
}

export function mediaMime(path: string): string {
  const ext = path.split('.').at(-1)?.toLowerCase() ?? ''
  return MIME_TYPES[ext] ?? 'application/octet-stream'
}

function isElement(node: ChildNode): node is Element {
  return 'tagName' in node
}

function attribute(element: Element, name: string): string | undefined {
  return element.attrs.find((item) => item.name === name)?.value
}

function hasClass(element: Element, name: string): boolean {
  return (attribute(element, 'class') ?? '').split(/\s+/).includes(name)
}

function isDivWithClass(element: Element, name: string): boolean {
  return element.tagName === 'div' && hasClass(element, name)
}

function* descendants(parent: ParentNode): Generator<Element> {
  for (const child of parent.childNodes) {
    if (!isElement(child)) continue
    yield child
    yield* descendants(child)
  }
}

function findElement(parent: ParentNode, matches: (element: Element) => boolean): Element | undefined {
  for (const element of descendants(parent)) {
    if (matches(element)) return element
  }
  return undefined
}

function hasAncestor(element: Element, scope: Element, matches: (ancestor: Element) => boolean): boolean {
  for (
    let parent = element.parentNode;
    parent && parent !== scope && 'tagName' in parent;
    parent = parent.parentNode
  ) {
    if (matches(parent)) return true
  }
  return false
}

function textContent(node: ChildNode): string {
  if (!isElement(node)) return 'value' in node ? node.value : ''
  if (['script', 'style', 'template', 'iframe'].includes(node.tagName)) return ''
  return node.childNodes.map(textContent).join('')
}

/** 纯文本（保留 <br> 换行，不生成 Markdown 标记） */
function plainText(node: ChildNode): string {
  if (!isElement(node)) return 'value' in node ? node.value : ''
  if (node.tagName === 'br') return '\n'
  if (['script', 'style', 'template', 'iframe'].includes(node.tagName)) return ''
  return node.childNodes.map(plainText).join('')
}

function cleanText(text: string): string {
  return text
    .split('\n')
    .map((line) => line.replace(/[\t\u00a0\r ]+/g, ' ').trim())
    .join('\n')
    .trim()
}

function isBlankText(node: ChildNode): boolean {
  return !isElement(node) && 'value' in node && /^[\t\r\n ]*$/.test(node.value)
}

/** 内联元素 → Markdown 片段 */
function renderInline(node: ChildNode): string {
  if (!isElement(node)) return 'value' in node ? node.value : ''
  const tag = node.tagName.toLowerCase()
  if (tag === 'br') return '\n'
  if (['script', 'style', 'template', 'iframe', 'img', 'audio', 'video', 'source'].includes(tag)) {
    return ''
  }

  const inner = node.childNodes.map(renderInline).join('')
  if (!inner.trim()) return ''

  switch (tag) {
    case 'strong':
    case 'b':
      return `**${inner.trim()}**`
    case 'em':
    case 'i':
      return `*${inner.trim()}*`
    case 'del':
    case 's':
    case 'strike':
      return `~~${inner.trim()}~~`
    case 'code': {
      const value = inner.trim()
      return value.includes('`') ? `\`\` ${value} \`\`` : `\`${value}\``
    }
    case 'a': {
      const href = attribute(node, 'href')?.trim()
      const label = inner.trim()
      if (!href || !label || href === label) return label
      return `[${label}](${href})`
    }
    default:
      return inner
  }
}

function renderInlineChildren(parent: ParentNode): string {
  return parent.childNodes.map(renderInline).join('')
}

function isList(node: ChildNode): node is Element {
  return isElement(node) && (node.tagName === 'ul' || node.tagName === 'ol')
}

function renderList(list: Element, level = 0): string[] {
  const ordered = list.tagName === 'ol'
  const items = list.childNodes.filter((item): item is Element => isElement(item) && item.tagName === 'li')
  const lines: string[] = []
  items.forEach((item, index) => {
    const children = item.childNodes
    const text = children
      .filter((child) => !isList(child))
      .map((child) => renderInline(child))
      .join('')
    const indent = '    '.repeat(level)
    const marker = ordered ? `${index + 1}.` : '-'
    if (text.trim()) {
      const normalized = cleanText(text)
      lines.push(`${indent}${marker} ${normalized.replace(/\n/g, `\n${indent}    `)}`)
    }
    for (const child of children.filter(isList)) {
      lines.push(...renderList(child, level + 1))
    }
  })
  return lines
}

/** 块级元素 → Markdown 正文 */
function renderContent(content: Element): string {
  const blocks: string[] = []
  let inlineBuffer = ''

  const flushInline = () => {
    const text = cleanText(inlineBuffer)
    if (text) blocks.push(text)
    inlineBuffer = ''
  }

  const visit = (node: ChildNode) => {
    if (!isElement(node)) {
      if ('value' in node) inlineBuffer += node.value
      return
    }
    const tag = node.tagName.toLowerCase()
    if (tag === 'p' || tag === 'div') {
      flushInline()
      const childBlocks = node.childNodes.some(isList)
      if (childBlocks) {
        node.childNodes.forEach(visit)
      } else {
        const text = cleanText(renderInlineChildren(node))
        if (text) blocks.push(text)
      }
      return
    }
    if (tag === 'br') {
      inlineBuffer += '\n'
      return
    }
    if (tag === 'ul' || tag === 'ol') {
      flushInline()
      const lines = renderList(node)
      if (lines.length) blocks.push(lines.join('\n'))
      return
    }
    if (tag === 'blockquote') {
      flushInline()
      const inner = renderContent(node)
      if (inner) {
        blocks.push(
          inner
            .split('\n')
            .map((line) => (line ? `> ${line}` : '>'))
            .join('\n'),
        )
      }
      return
    }
    if (tag === 'pre') {
      flushInline()
      const code = textContent(node).replace(/\n$/, '')
      blocks.push(`\`\`\`\n${code}\n\`\`\``)
      return
    }
    if (/^h[1-6]$/.test(tag)) {
      flushInline()
      const level = Number(tag.slice(1))
      const text = cleanText(renderInlineChildren(node))
      if (text) blocks.push(`${'#'.repeat(level)} ${text}`)
      return
    }
    if (tag === 'hr') {
      flushInline()
      blocks.push('---')
      return
    }
    inlineBuffer += renderInline(node)
  }

  for (const child of content.childNodes) {
    if (isBlankText(child)) continue
    visit(child)
  }
  flushInline()
  return blocks.join('\n\n')
}

export function extractTags(markdown: string): string[] {
  const tags = new Set<string>()
  for (const match of markdown.matchAll(/(?:^|[\s(（])#([^\s#]+)/g)) {
    const raw = match[1]?.replace(/[，。,.!?！？;；、:：)）\]】]+$/g, '') ?? ''
    if (raw) tags.add(raw)
  }
  return [...tags]
}

/** flomo 导出的本地时间没有时区，只做格式校验，时区在导入阶段处理 */
function readTimestamp(raw: string): string | undefined {
  const value = raw.trim().replace('T', ' ')
  if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)) return
  const date = new Date(`${value.replace(' ', 'T')}Z`)
  if (!Number.isFinite(date.getTime())) return
  if (date.toISOString().slice(0, 19).replace('T', ' ') !== value) return
  return value
}

function archivePath(raw: string): string | undefined {
  const path = raw.replace(/\\/g, '/')
  if (/^(?:\/|[a-z][a-z\d+.-]*:)/i.test(path) || path.includes('\0')) return
  const segments: string[] = []
  for (const part of path.split('/')) {
    if (part === '..') {
      if (!segments.length) return
      segments.pop()
    } else if (part && part !== '.') {
      segments.push(part)
    }
  }
  return segments.join('/') || undefined
}

function resolveReference(
  sourceHtml: string,
  reference: string,
  entries: ReadonlySet<string>,
): string | undefined {
  const normalized = reference.replace(/\\/g, '/')
  if (/^(?:\/|[a-z][a-z\d+.-]*:)/i.test(normalized)) return
  const base = sourceHtml.split('/').slice(0, -1).join('/')
  const pathPart = normalized.split(/[?#]/, 1)[0] ?? ''
  let decoded = pathPart
  try {
    decoded = decodeURIComponent(pathPart)
  } catch {
    /* 保留原始 reference */
  }
  for (const candidate of new Set([decoded, normalized, pathPart])) {
    if (/^(?:\/|[a-z][a-z\d+.-]*:)/i.test(candidate.replace(/\\/g, '/'))) continue
    for (const path of [archivePath(base ? `${base}/${candidate}` : candidate), archivePath(candidate)]) {
      if (path && entries.has(path)) return path
    }
  }
  return undefined
}

function resolveMedia(
  reference: string,
  sourceHtml: string,
  entries: ReadonlySet<string>,
  warnings: string[],
): string | undefined {
  const entry = resolveReference(sourceHtml, reference, entries)
  if (!entry) warnings.push(`附件未在压缩包中找到：${reference}`)
  return entry
}

export function parseFlomoHtml(
  html: string,
  sourceHtml: string,
  entries: ReadonlySet<string>,
  warnings: string[] = [],
): { notes: FlomoNote[]; skipped: number; warnings: string[] } {
  const notes: FlomoNote[] = []
  let skipped = 0

  for (const memo of descendants(parseFragment(html))) {
    if (!isDivWithClass(memo, 'memo')) continue
    const content = findElement(memo, (el) => isDivWithClass(el, 'content'))
    const time = findElement(memo, (el) => isDivWithClass(el, 'time'))
    const timestamp = time ? readTimestamp(textContent(time)) : undefined
    if (!content || !timestamp) {
      skipped++
      continue
    }

    const media: FlomoMedia[] = []
    const seen = new Set<string>()
    const addMedia = (item: FlomoMedia) => {
      const key = `${item.kind}:${item.reference}:${item.transcript ?? ''}`
      if (seen.has(key)) return
      seen.add(key)
      media.push(item)
    }

    for (const player of descendants(memo)) {
      if (!isDivWithClass(player, 'audio-player')) continue
      const audioSource = findElement(
        player,
        (el) =>
          attribute(el, 'src') !== undefined &&
          (el.tagName === 'audio' ||
            (el.tagName === 'source' && hasAncestor(el, player, (ancestor) => ancestor.tagName === 'audio'))),
      )
      const reference = audioSource ? attribute(audioSource, 'src')?.trim() : undefined
      if (!reference) continue
      const transcriptEl = findElement(player, (el) => isDivWithClass(el, 'audio-player__content'))
      const entry = resolveMedia(reference, sourceHtml, entries, warnings)
      addMedia({
        kind: 'audio',
        reference,
        ...(entry ? { entry } : {}),
        transcript: transcriptEl ? cleanText(plainText(transcriptEl)) : '',
        mime: mediaMime(entry ?? reference),
      })
    }

    for (const image of descendants(memo)) {
      if (image.tagName !== 'img') continue
      if (hasAncestor(image, memo, (ancestor) => isDivWithClass(ancestor, 'audio-player'))) continue
      const reference = attribute(image, 'src')?.trim()
      if (!reference) continue
      const entry = resolveMedia(reference, sourceHtml, entries, warnings)
      addMedia({
        kind: 'image',
        reference,
        ...(entry ? { entry } : {}),
        mime: mediaMime(entry ?? reference),
      })
    }

    for (const video of descendants(memo)) {
      if (video.tagName !== 'video') continue
      const sourceEl = findElement(
        video,
        (el) => attribute(el, 'src') !== undefined && (el.tagName === 'video' || el.tagName === 'source'),
      )
      const reference = sourceEl ? attribute(sourceEl, 'src')?.trim() : undefined
      if (!reference) continue
      const entry = resolveMedia(reference, sourceHtml, entries, warnings)
      addMedia({
        kind: 'video',
        reference,
        ...(entry ? { entry } : {}),
        mime: mediaMime(entry ?? reference),
      })
    }

    const markdown = renderContent(content)
    notes.push({
      timestamp,
      content: markdown,
      tags: extractTags(markdown),
      media,
    })
  }

  return { notes, skipped, warnings }
}

/**
 * 解析 flomo 导出的 zip（也兼容直接把单个 HTML 当 zip 以外的情况需调用 parseFlomoHtml）。
 * 不发起任何网络请求，不创建浏览器 DOM。
 */
export function parseFlomoZip(data: Uint8Array, options: ParseFlomoOptions = {}): FlomoParseResult {
  const maxEntries = options.maxEntries ?? DEFAULT_MAX_ENTRIES
  const maxTotalBytes = options.maxTotalBytes ?? DEFAULT_MAX_TOTAL_BYTES
  const warnings: string[] = []

  let rawFiles: Record<string, Uint8Array>
  try {
    rawFiles = unzipSync(data)
  } catch {
    throw new Error('无法解压文件，请确认上传的是 flomo 导出的 ZIP 压缩包')
  }

  const files = new Map<string, Uint8Array>()
  let totalBytes = 0
  for (const [name, bytes] of Object.entries(rawFiles)) {
    if (name.endsWith('/')) continue
    const path = archivePath(name)
    if (!path) {
      warnings.push(`忽略可疑路径：${name}`)
      continue
    }
    if (path.startsWith('__MACOSX/')) continue
    if (files.has(path)) throw new Error(`ZIP 中存在重复路径：${path}`)
    totalBytes += bytes.length
    if (totalBytes > maxTotalBytes) {
      throw new Error(`压缩包解压后超过大小限制（${Math.round(maxTotalBytes / 1024 / 1024)}MB）`)
    }
    if (files.size >= maxEntries) throw new Error(`压缩包内文件数量超过限制（${maxEntries}）`)
    files.set(path, bytes)
  }

  const entries = new Set(files.keys())
  const htmlPaths = [...entries].filter((path) => /\.html?$/i.test(path)).toSorted()
  if (!htmlPaths.length) throw new Error('压缩包中没有找到 HTML 导出文件')

  const notes: FlomoNote[] = []
  let skipped = 0
  for (const htmlPath of htmlPaths) {
    const bytes = files.get(htmlPath)
    if (!bytes) continue
    let html: string
    try {
      html = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    } catch {
      throw new Error(`HTML 文件不是有效的 UTF-8 编码：${htmlPath}`)
    }
    const parsed = parseFlomoHtml(html, htmlPath, entries, warnings)
    notes.push(...parsed.notes)
    skipped += parsed.skipped
  }

  if (!notes.length) throw new Error('未在压缩包中识别到有效的 flomo 笔记')
  notes.sort((a, b) => a.timestamp.localeCompare(b.timestamp))

  return { notes, skipped, warnings, entries: [...entries].toSorted(), files }
}

export interface FlomoPreviewSummary {
  total: number
  skipped: number
  withImages: number
  withAudio: number
  imageCount: number
  audioCount: number
  videoCount: number
  missingMedia: number
  tags: string[]
  earliest: string | null
  latest: string | null
}

export function summarizeFlomo(result: FlomoParseResult, maxTags = 20): FlomoPreviewSummary {
  const tags = new Set<string>()
  let withImages = 0
  let withAudio = 0
  let imageCount = 0
  let audioCount = 0
  let videoCount = 0
  let missingMedia = 0

  for (const note of result.notes) {
    note.tags.forEach((tag) => tags.add(tag))
    if (note.media.some((m) => m.kind === 'image')) withImages++
    if (note.media.some((m) => m.kind === 'audio')) withAudio++
    for (const media of note.media) {
      if (!media.entry) missingMedia++
      if (media.kind === 'image') imageCount++
      else if (media.kind === 'audio') audioCount++
      else if (media.kind === 'video') videoCount++
    }
  }

  return {
    total: result.notes.length,
    skipped: result.skipped,
    withImages,
    withAudio,
    imageCount,
    audioCount,
    videoCount,
    missingMedia,
    tags: [...tags].slice(0, maxTags),
    earliest: result.notes[0]?.timestamp ?? null,
    latest: result.notes.at(-1)?.timestamp ?? null,
  }
}
