#!/usr/bin/env bun
import { strToU8, zipSync } from 'fflate'
/**
 * 生成合成的 flomo 导出测试 ZIP（不含任何真实个人数据）：
 *   - 500 条笔记
 *   - 80 个标签（保证每个标签至少被使用一次）
 *   - 100 张图片（程序生成的 PNG，分布在 95 条笔记中）
 *   - 无语音、无视频、无 flomo 内部链接
 *
 * 用法：在仓库根目录执行 bun server/scripts/generate-flomo-testdata.ts
 * 输出：<仓库根>/.test-data/flomo-testdata-500.zip（目录已 gitignore）
 * 放在 server/ 下是为了复用 server workspace 的 fflate 依赖，并用项目自身
 * 的 parser 做解析自检，确保与导入链路兼容。
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { deflateSync } from 'node:zlib'

import { parseFlomoZip, summarizeFlomo } from '../src/import/flomo/parser'

const NOTE_COUNT = 500
const TAG_COUNT = 80
const IMAGE_COUNT = 100
const SEED = 42

/** mulberry32：可复现的伪随机（同一 SEED 每次生成完全相同的 ZIP） */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const rand = mulberry32(SEED)
const randInt = (min: number, max: number) => min + Math.floor(rand() * (max - min + 1))
const pick = <T>(items: readonly T[]): T => items[Math.floor(rand() * items.length)]!

/* ---------- PNG 生成（零依赖：手写 IHDR/IDAT/IEND chunk） ---------- */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  return table
})()

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff
  for (const byte of bytes) c = CRC_TABLE[(c ^ byte) & 0xff]! ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  // chunk 结构：length(4) + type(4) + data + crc(4)
  const body = new Uint8Array(12 + data.length)
  new DataView(body.buffer).setUint32(0, data.length)
  const typeBytes = new TextEncoder().encode(type)
  body.set(typeBytes, 4)
  body.set(data, 8)
  const crcInput = new Uint8Array(4 + data.length)
  crcInput.set(typeBytes)
  crcInput.set(data, 4)
  new DataView(body.buffer).setUint32(8 + data.length, crc32(crcInput))
  return body
}

/** 生成一张 width×height 的 24 位 PNG：柔和底色 + 确定性噪点 + 竖条纹，便于肉眼区分 */
function generatePng(width: number, height: number, seq: number): Uint8Array {
  const r0 = (seq * 97 + 11) % 256
  const g0 = (seq * 57 + 83) % 256
  const b0 = (seq * 37 + 149) % 256
  const raw = new Uint8Array(height * (1 + width * 3))
  let offset = 0
  for (let y = 0; y < height; y++) {
    raw[offset++] = 0 // filter: none
    for (let x = 0; x < width; x++) {
      const noise = ((x * 31 + y * 17 + seq * 7) % 23) - 11
      const stripe = x % 16 === 0 ? 30 : 0
      raw[offset++] = Math.min(255, Math.max(0, r0 + noise + stripe))
      raw[offset++] = Math.min(255, Math.max(0, g0 + noise))
      raw[offset++] = Math.min(255, Math.max(0, b0 + noise))
    }
  }
  const ihdr = new Uint8Array(13)
  const view = new DataView(ihdr.buffer)
  view.setUint32(0, width)
  view.setUint32(4, height)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 2 // color type: RGB
  const signature = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  const idat = deflateSync(raw, { level: 6 })
  const parts = [
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', new Uint8Array(0)),
  ]
  const total = parts.reduce((sum, part) => sum + part.length, 0)
  const out = new Uint8Array(total)
  let written = 0
  for (const part of parts) {
    out.set(part, written)
    written += part.length
  }
  return out
}

/* ---------- 笔记内容模板 ---------- */

const TOPICS = [
  '上午的会议纪要',
  '读到一个有意思的观点',
  '今天踩了个坑',
  '散步时想到的',
  '值得记下来的对话',
  '一个待验证的猜想',
  '周末的计划',
  '随手记录的灵感',
]

const SENTENCES = [
  '把关键结论整理成了三句话，方便以后翻看。',
  '核心思路是先小步验证，再决定要不要投入。',
  '这里需要注意的是边界情况，之前就吃过亏。',
  '回头看这个决定依然是对的，记录一下当时的理由。',
  '细节比想象中多，先记个框架，之后补充。',
  '和同事讨论后达成共识：先做最小可用版本。',
]

/** 生成一条笔记的 content HTML（标签内联在正文中，符合 flomo 导出格式） */
function noteContentHtml(tags: string[], imageRefs: string[]): string {
  const lines: string[] = []
  lines.push(`${pick(TOPICS)}，${pick(SENTENCES)}`)
  if (rand() < 0.15) lines.push(`补充一句：${pick(SENTENCES)}`)
  if (rand() < 0.1) lines.push(`重点：<strong>${pick(SENTENCES)}</strong>`)
  if (rand() < 0.08) {
    lines.push('<ul>')
    for (let i = 0; i < 3; i++) lines.push(`<li>清单项 ${i + 1}：${pick(SENTENCES)}</li>`)
    lines.push('</ul>')
  }
  for (const tag of tags) lines.push(`#${tag}`)
  for (const ref of imageRefs) lines.push(`<img src="${ref}">`)
  return lines.join('<br>')
}

/* ---------- 时间戳：从 2024-01-01 起按随机步长递增 ---------- */

const pad = (n: number) => String(n).padStart(2, '0')

function formatTimestamp(date: Date): string {
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
  )
}

/* ---------- 组装 ---------- */

const tags: string[] = []
for (let i = 1; i <= TAG_COUNT; i++) tags.push(`标签${String(i).padStart(2, '0')}`)

const imageRefs: string[] = []
for (let i = 0; i < IMAGE_COUNT; i++) imageRefs.push(`images/img_${String(i).padStart(3, '0')}.png`)

// 图片分配：90 张各占一条独立笔记，剩余 10 张叠加到随机笔记（少数笔记带 2 张图）
// → 恰好 100 张图片分布在约 95 条笔记中，其余笔记为纯文本
const imageAssignments = new Map<number, string[]>() // noteIndex → 图片引用列表
{
  const usedNotes = new Set<number>()
  for (let i = 0; i < IMAGE_COUNT; i++) {
    let noteIndex: number
    if (i < 90) {
      do {
        noteIndex = randInt(0, NOTE_COUNT - 1)
      } while (usedNotes.has(noteIndex))
    } else {
      noteIndex = randInt(0, NOTE_COUNT - 1)
    }
    usedNotes.add(noteIndex)
    const list = imageAssignments.get(noteIndex) ?? []
    list.push(imageRefs[i]!)
    imageAssignments.set(noteIndex, list)
  }
}

const cursor = new Date('2024-01-01T08:00:00')
const memos: string[] = []
for (let i = 0; i < NOTE_COUNT; i++) {
  // 前 80 条各带一个专属标签，保证 80 个标签全覆盖；之后每条随机 1~3 个
  const noteTags =
    i < TAG_COUNT
      ? [tags[i]!, ...Array.from({ length: randInt(0, 2) }, () => pick(tags))]
      : Array.from({ length: randInt(1, 3) }, () => pick(tags))
  const noteImages = imageAssignments.get(i) ?? []
  const time = formatTimestamp(cursor)
  cursor.setMinutes(cursor.getMinutes() + randInt(20, 300))

  memos.push(
    `<div class="memo">` +
      `<div class="time">${time}</div>` +
      `<div class="content">${noteContentHtml(noteTags, noteImages)}</div>` +
      `</div>`,
  )
}

const html =
  `<!DOCTYPE html><html><head><meta charset="utf-8"><title>flomo 测试导出</title></head><body>` +
  memos.join('\n') +
  `</body></html>`

/* ---------- 打包 ZIP ---------- */

const files: Record<string, Uint8Array> = {
  'flomo.html': strToU8(html),
}
for (let i = 0; i < IMAGE_COUNT; i++) {
  files[imageRefs[i]!] = generatePng(64, 64, i)
}
const zip = zipSync(files, { level: 6 })

const repoRoot = resolve(import.meta.dir, '..', '..')
const outDir = join(repoRoot, '.test-data')
mkdirSync(outDir, { recursive: true })
const outFile = join(outDir, 'flomo-testdata-500.zip')
writeFileSync(outFile, zip)

/* ---------- 自检：用项目自身的 parser 解析一遍 ---------- */

const parsed = parseFlomoZip(new Uint8Array(zip))
const summary = summarizeFlomo(parsed)
console.log('✔ 已生成', outFile)
console.log(`  ZIP 大小: ${(zip.length / 1024 / 1024).toFixed(2)} MB，文件数: ${Object.keys(files).length}`)
console.log(
  `  解析自检: 笔记 ${summary.total} 条，跳过 ${summary.skipped}，含图笔记 ${summary.withImages}，` +
    `图片 ${summary.imageCount}，缺失媒体 ${summary.missingMedia}，标签 ${summary.tags.length}+ 个`,
)
console.log(`  时间范围: ${summary.earliest} ~ ${summary.latest}`)
if (summary.total !== NOTE_COUNT || summary.imageCount !== IMAGE_COUNT || summary.missingMedia !== 0) {
  console.error('✖ 自检结果与预期不符，请检查生成逻辑')
  process.exit(1)
}
console.log(`✔ 自检通过（${NOTE_COUNT} 条 / ${IMAGE_COUNT} 图 / 全部媒体可解析）`)
