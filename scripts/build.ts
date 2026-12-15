#!/usr/bin/env bun
/** 构建前端；加 --compile 时顺便把后端打成单文件 exe */
import { join } from 'node:path'

const root = join(import.meta.dir, '..')

const web = Bun.spawnSync(['bun', 'run', 'build'], {
  cwd: join(root, 'web'),
  stdout: 'inherit',
  stderr: 'inherit',
})
if (web.exitCode !== 0) {
  console.error('✖ 前端构建失败')
  process.exit(web.exitCode ?? 1)
}
console.log('✔ 前端产物: web/dist')

if (process.argv.includes('--compile')) {
  const out = join(root, 'dist', 'memos-manager.exe')
  const bin = Bun.spawnSync(
    ['bun', 'build', '--compile', '--minify', '--outfile', out, 'server/src/index.ts'],
    { cwd: root, stdout: 'inherit', stderr: 'inherit' },
  )
  if (bin.exitCode !== 0) {
    console.error('✖ 后端打包失败')
    process.exit(bin.exitCode ?? 1)
  }
  console.log(`✔ 单文件后端: ${out}`)
  console.log('  部署时把 web/dist 放在 exe 同级的 web/dist，或设置 MEMOS_MANAGER_WEB')
}
