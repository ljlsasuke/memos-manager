import { describe, expect, test } from 'bun:test'

import { dirOf, fileName, joinPath } from './paths'

describe('joinPath', () => {
  test('空目录直接返回名字', () => {
    expect(joinPath('', 'a')).toBe('a')
  })

  test('根据已有分隔符拼接', () => {
    expect(joinPath('D:\\data', 'work')).toBe('D:\\data\\work')
    expect(joinPath('D:\\', 'work')).toBe('D:\\work')
    expect(joinPath('/var/opt', 'memos')).toBe('/var/opt/memos')
    expect(joinPath('/var/opt/', 'memos')).toBe('/var/opt/memos')
  })

  test('混用分隔符时优先沿用反斜杠', () => {
    expect(joinPath('C:/foo\\bar', 'baz')).toBe('C:/foo\\bar\\baz')
  })
})

describe('dirOf', () => {
  test('取所在目录', () => {
    expect(dirOf('D:\\tools\\memos\\memos.exe')).toBe('D:\\tools\\memos')
    expect(dirOf('/usr/local/bin/memos')).toBe('/usr/local/bin')
  })

  test('盘符根与 POSIX 根保留完整根路径', () => {
    expect(dirOf('D:\\memos.exe')).toBe('D:\\')
    expect(dirOf('/memos')).toBe('/')
  })

  test('无分隔符返回空串（调用方据此列盘符/根）', () => {
    expect(dirOf('')).toBe('')
    expect(dirOf('memos.exe')).toBe('')
  })
})

describe('fileName', () => {
  test('取文件名', () => {
    expect(fileName('D:\\tools\\memos.exe')).toBe('memos.exe')
    expect(fileName('/usr/local/bin/memos')).toBe('memos')
    expect(fileName('memos')).toBe('memos')
  })
})
