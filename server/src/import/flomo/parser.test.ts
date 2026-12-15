import { describe, expect, test } from 'bun:test'
import { strToU8, zipSync } from 'fflate'

import { parseFlomoHtml, parseFlomoZip, summarizeFlomo } from './parser'

const SAMPLE_HTML = `<!doctype html>
<html>
<head><meta charset="utf-8"><title>flomo 导出</title></head>
<body>
  <div class="memos">
    <div class="memo">
      <div class="time">2026-12-01 09:30:00</div>
      <div class="content">
        <p>今天试了 <strong>假数据</strong>，见 <a href="https://example.com/a">链接</a> #测试/导入</p>
        <p>第二行<br>换行</p>
        <ul>
          <li>第一项</li>
          <li>第二项<ol><li>子项</li></ol></li>
        </ul>
      </div>
      <div class="files"></div>
    </div>

    <div class="memo">
      <div class="time">2026-12-02 20:15:30</div>
      <div class="content"><p>带图片和语音 #灵感</p></div>
      <div class="files"><img src="file/img%201.png" alt="图"></div>
      <div class="audio-player">
        <audio controls><source src="file/voice_001.m4a" type="audio/mp4"></audio>
        <div class="audio-player__content">这是语音转文字<br>第二行</div>
      </div>
    </div>

    <div class="memo">
      <div class="time">2026-12-03 08:00:00</div>
      <div class="content"><p>图片丢了</p></div>
      <div class="files"><img src="file/missing.png"></div>
    </div>

    <div class="memo">
      <div class="time">不是时间</div>
      <div class="content"><p>这条会被跳过</p></div>
    </div>
  </div>
</body>
</html>`

const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4])
const AUDIO_BYTES = new Uint8Array([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x4d, 0x34, 0x41])

function sampleZip(extra: Record<string, Uint8Array> = {}): Uint8Array {
  return zipSync({
    'index.html': strToU8(SAMPLE_HTML),
    'file/img 1.png': PNG_BYTES,
    'file/voice_001.m4a': AUDIO_BYTES,
    ...extra,
  })
}

describe('flomo parser', () => {
  test('解析 HTML 正文、标签与嵌套列表', () => {
    const entries = new Set(['index.html', 'file/img 1.png', 'file/voice_001.m4a'])
    const { notes, skipped } = parseFlomoHtml(SAMPLE_HTML, 'index.html', entries)

    expect(skipped).toBe(1)
    expect(notes).toHaveLength(3)
    expect(notes[0]?.timestamp).toBe('2026-12-01 09:30:00')
    expect(notes[0]?.content).toBe(
      [
        '今天试了 **假数据**，见 [链接](https://example.com/a) #测试/导入',
        '第二行\n换行',
        '- 第一项\n- 第二项\n    1. 子项',
      ].join('\n\n'),
    )
    expect(notes[0]?.tags).toEqual(['测试/导入'])
  })

  test('解析图片和语音（含转写文字）为媒体列表', () => {
    const entries = new Set(['index.html', 'file/img 1.png', 'file/voice_001.m4a'])
    const { notes } = parseFlomoHtml(SAMPLE_HTML, 'index.html', entries)
    const media = notes[1]?.media ?? []

    expect(media).toHaveLength(2)
    expect(media[0]).toEqual({
      kind: 'audio',
      reference: 'file/voice_001.m4a',
      entry: 'file/voice_001.m4a',
      transcript: '这是语音转文字\n第二行',
      mime: 'audio/mp4',
    })
    expect(media[1]).toEqual({
      kind: 'image',
      reference: 'file/img%201.png',
      entry: 'file/img 1.png',
      mime: 'image/png',
    })
    expect(notes[1]?.tags).toEqual(['灵感'])
  })

  test('解析 zip：缺失附件产生警告但不影响其他笔记', () => {
    const result = parseFlomoZip(sampleZip())

    expect(result.notes).toHaveLength(3)
    expect(result.skipped).toBe(1)
    expect(result.warnings.some((w) => w.includes('file/missing.png'))).toBe(true)
    const missing = result.notes[2]?.media[0]
    expect(missing?.reference).toBe('file/missing.png')
    expect(missing?.entry).toBeUndefined()
  })

  test('预览统计包含媒体数量与时间范围', () => {
    const summary = summarizeFlomo(parseFlomoZip(sampleZip()))

    expect(summary).toEqual({
      total: 3,
      skipped: 1,
      withImages: 2,
      withAudio: 1,
      imageCount: 2,
      audioCount: 1,
      videoCount: 0,
      missingMedia: 1,
      tags: ['测试/导入', '灵感'],
      earliest: '2026-12-01 09:30:00',
      latest: '2026-12-03 08:00:00',
    })
  })

  test('拒绝路径穿越条目并忽略 __MACOSX', () => {
    const zip = sampleZip({
      '../evil.html': strToU8('<html></html>'),
      '__MACOSX/index.html': strToU8('<html></html>'),
    })
    const result = parseFlomoZip(zip)

    expect(result.entries).not.toContain('../evil.html')
    expect(result.entries.some((e) => e.startsWith('__MACOSX/'))).toBe(false)
    expect(result.warnings.some((w) => w.includes('../evil.html'))).toBe(true)
  })

  test('没有可用笔记时报错', () => {
    const zip = zipSync({ 'index.html': strToU8('<html><body>nothing</body></html>') })
    expect(() => parseFlomoZip(zip)).toThrow('未在压缩包中识别到有效的 flomo 笔记')
  })
})
