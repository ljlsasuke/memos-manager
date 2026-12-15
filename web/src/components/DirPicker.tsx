import { createEffect, createSignal, For, Show } from 'solid-js'

import type { DirListing } from '@/types'

import { systemApi } from '@/api/system'
import Icon from '@/components/Icon'
import { joinPath } from '@/lib/paths'
import * as p from '@/styles/dirPicker.css'
import * as s from '@/styles/settings.css'
import * as u from '@/styles/ui.css'

interface Props {
  /** 当前浏览目录（受控）。空串 = 盘符列表 / 根 */
  dir: string
  /** dir = 只能选目录；file = 只能选文件 */
  mode: 'dir' | 'file'
  onNavigate: (dir: string) => void
  onPick: (path: string) => void
  onError: (message: string) => void
  /** file 模式下的过滤，默认只列 .exe 或名为 memos 的文件 */
  fileFilter?: (name: string) => boolean
}

const defaultFileFilter = (name: string) => /\.exe$/i.test(name) || name === 'memos'

export default function DirPicker(props: Props) {
  const [listing, setListing] = createSignal<DirListing | null>(null)
  const [loading, setLoading] = createSignal(false)

  const load = async (dir: string) => {
    setLoading(true)
    try {
      setListing(await systemApi.listDir(dir))
    } catch (err) {
      setListing(null)
      props.onError((err as Error).message)
    } finally {
      setLoading(false)
    }
  }

  // dir 变化就重新拉列表；首次挂载时也会跑一次
  createEffect(
    () => props.dir,
    (dir) => {
      void load(dir)
    },
  )

  const files = (l: DirListing) => l.files.filter(props.fileFilter ?? defaultFileFilter)

  return (
    <div class={p.panel}>
      <div class={p.crumb}>
        {listing()?.dir || '此电脑'}
        {loading() ? ' · 加载中…' : ''}
      </div>

      <Show when={listing()}>
        {(l) => (
          <>
            <Show when={l().parent}>
              {(parent) => (
                <button class={p.item} onClick={() => props.onNavigate(parent())}>
                  <Icon name="arrow-up" size={12} />
                  <span>上一级</span>
                </button>
              )}
            </Show>

            <For each={l().dirs}>
              {(name) => (
                <button class={p.item} onClick={() => props.onNavigate(joinPath(l().dir, name))}>
                  <Icon name="folder" size={12} />
                  <span>{name}</span>
                </button>
              )}
            </For>

            <Show when={props.mode === 'file'}>
              <For each={files(l())}>
                {(name) => (
                  <button class={p.item} onClick={() => props.onPick(joinPath(l().dir, name))}>
                    <Icon name="file" size={12} />
                    <span class={u.mono}>{name}</span>
                  </button>
                )}
              </For>
            </Show>

            <Show when={l().dirs.length === 0 && (props.mode === 'dir' || files(l()).length === 0)}>
              <div class={p.empty}>
                {props.mode === 'dir' ? '这个目录下没有子目录' : '这里没有可选的 memos 可执行文件'}
              </div>
            </Show>

            <Show when={props.mode === 'dir' && l().dir}>
              {(dir) => (
                <div class={p.pickBar}>
                  <span class={s.hint}>也可以直接选当前这一层</span>
                  <button class={u.btn.primary} onClick={() => props.onPick(dir())}>
                    选择此目录
                  </button>
                </div>
              )}
            </Show>
          </>
        )}
      </Show>
    </div>
  )
}
