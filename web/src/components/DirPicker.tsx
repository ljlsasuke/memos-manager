import { createEffect, createSignal, createStore, For, onSettled, Show } from 'solid-js'

import type { DirListing } from '@/types'

import { systemApi } from '@/api/system'
import Icon from '@/components/Icon'
import { joinPath } from '@/lib/paths'
import * as p from '@/styles/dirPicker.css'
import * as u from '@/styles/ui.css'

interface Props {
  /** 当前选中/定位的目录（受控）。空串 = 尚未选择（Windows 显示盘符列表） */
  dir: string
  /** dir = 只能选目录；file = 只能选文件 */
  mode: 'dir' | 'file'
  /**
   * 每次点击树里的目录节点时回调，参数是被点击的目录。
   * 组件本身不保存选中状态，外部应在这里更新 `dir`（以及自己的业务值）。
   */
  onSelectDir: (dir: string) => void
  /** 确认选择：dir 模式点「选择此目录」/双击目录，file 模式点击文件 */
  onPick: (path: string) => void
  onError: (message: string) => void
  /** file 模式下的过滤，默认只列 .exe 或名为 memos 的文件 */
  fileFilter?: (name: string) => boolean
}

interface NodeState {
  loading: boolean
  loaded: boolean
  error: string
  listing: DirListing | null
}

const defaultFileFilter = (name: string) => /\.exe$/i.test(name) || name === 'memos'

const isWinPath = (path: string) => /^[a-zA-Z]:/.test(path) || path.includes('\\')

/** 去掉末尾多余分隔符（盘符根 D:\ 与 POSIX 根 / 保留） */
function trimTrailing(path: string): string {
  let s = path
  while (s.length > 1 && /[\\/]$/.test(s) && !/^[a-zA-Z]:[\\/]$/.test(s)) s = s.slice(0, -1)
  return s
}

/** 用作展开/选中状态的键：Windows 路径大小写不敏感 */
function pathKey(path: string): string {
  if (!path) return ''
  const s = trimTrailing(path)
  return isWinPath(s) ? s.toLowerCase() : s
}

/** 从根到 dir 的父级目录链（不含 dir 自身）；用于定位时自动展开祖先 */
function ancestorsOf(dir: string): string[] {
  if (!dir) return []
  const s = trimTrailing(dir)
  if (/^[a-zA-Z]:/.test(s)) {
    const root = `${s.slice(0, 2)}\\`
    const rest = s.slice(2).replace(/^[\\/]+/, '')
    const parts = rest ? rest.split(/[\\/]+/) : []
    const out: string[] = parts.length ? [root] : []
    let cur = root
    for (let i = 0; i < parts.length - 1; i++) {
      cur = joinPath(cur, parts[i])
      out.push(cur)
    }
    return out
  }
  if (s.startsWith('/')) {
    const parts = s.split('/').filter(Boolean)
    if (parts.length === 0) return []
    const out = ['/']
    for (let i = 0; i < parts.length - 1; i++) out.push(`/${parts.slice(0, i + 1).join('/')}`)
    return out
  }
  return []
}

const indent = (depth: number) => `${depth * 14}px`
const noteIndent = (depth: number) => `${depth * 14 + 18}px`

export default function DirPicker(props: Props) {
  // 以路径为键缓存每一层的列表结果，展开时才加载（懒加载）
  const [nodes, setNodes] = createStore<Record<string, NodeState>>({})
  const [expanded, setExpanded] = createStore<Record<string, boolean>>({})
  const [pickedFile, setPickedFile] = createSignal('')
  const pending = new Map<string, Promise<boolean>>()

  const patchNode = (key: string, patch: Partial<NodeState>) =>
    setNodes((draft) => {
      const node = draft[key]
      if (node) Object.assign(node, patch)
      else draft[key] = { loading: false, loaded: false, error: '', listing: null, ...patch }
    })

  const load = (dir: string): Promise<boolean> => {
    const key = pathKey(dir)
    if (nodes[key]?.loaded) return Promise.resolve(true)
    const inflight = pending.get(key)
    if (inflight) return inflight

    patchNode(key, { loading: true, error: '' })
    const task = systemApi
      .listDir(dir)
      .then((listing) => {
        patchNode(key, { loading: false, loaded: true, error: '', listing })
        return true
      })
      .catch((err: Error) => {
        patchNode(key, { loading: false, loaded: false, error: err.message })
        props.onError(err.message)
        return false
      })
      .finally(() => {
        pending.delete(key)
      })
    pending.set(key, task)
    return task
  }

  const setOpen = (dir: string, open: boolean) => {
    const key = pathKey(dir)
    setExpanded((draft) => {
      draft[key] = open
    })
    if (open) void load(dir)
  }

  const toggle = (dir: string) => setOpen(dir, !expanded[pathKey(dir)])

  /** 点击目录节点：通知外部选中，并展开该节点（已展开则保持） */
  const focusDir = (dir: string) => {
    props.onSelectDir(dir)
    setOpen(dir, true)
  }

  /** 把 dir 的各级祖先依次展开并加载，让它出现在树里 */
  const reveal = async (dir: string) => {
    if (!dir) return
    if (!(await load(''))) return
    for (const anc of ancestorsOf(dir)) {
      setOpen(anc, true)
      if (!(await load(anc))) break
    }
  }

  const filesOf = (l: DirListing) => l.files.filter(props.fileFilter ?? defaultFileFilter)

  onSettled(() => {
    void load('')
  })

  // 外部受控目录变化（或其他位置定位到某个目录）时自动展开祖先
  createEffect(
    () => props.dir,
    (dir) => {
      if (dir) void reveal(dir)
    },
  )

  function FolderNode(node: { path: string; label: string; depth: number }) {
    const key = () => pathKey(node.path)
    const state = () => nodes[key()]
    const isOpen = () => Boolean(expanded[key()])
    const selected = () => Boolean(props.dir) && pathKey(props.dir) === key()
    const listing = () => state()?.listing

    return (
      <>
        <div
          class={[p.row, { [p.rowSelected]: selected() }]}
          style={{ 'padding-left': indent(node.depth) }}
          role="treeitem"
          aria-selected={selected() ? 'true' : 'false'}
          aria-expanded={isOpen() ? 'true' : 'false'}
          title={node.path}
          tabindex={0}
          onClick={() => focusDir(node.path)}
          onKeyDown={(e) => {
            if (e.target !== e.currentTarget) return
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              focusDir(node.path)
            }
          }}
          onDblClick={() => {
            if (props.mode === 'dir') props.onPick(node.path)
          }}
        >
          <button
            type="button"
            class={[p.twisty, { [p.twistyOpen]: isOpen() }]}
            aria-label={isOpen() ? '收起' : '展开'}
            onClick={(e) => {
              e.stopPropagation()
              toggle(node.path)
            }}
          >
            <Icon name="chevron" size={10} />
          </button>
          <span class={p.label}>
            <Icon name="folder" size={13} />
            <span class={u.truncate}>{node.label}</span>
          </span>
        </div>

        <Show when={isOpen()}>
          <Show when={state()?.error}>
            {(err) => (
              <div class={p.note} style={{ 'padding-left': noteIndent(node.depth + 1) }}>
                <span class={p.noteError}>加载失败：{err()}</span>
                <button type="button" class={p.retry} onClick={() => void load(node.path)}>
                  重试
                </button>
              </div>
            )}
          </Show>

          <Show when={state()?.loading && !state()?.loaded}>
            <div class={p.note} style={{ 'padding-left': noteIndent(node.depth + 1) }}>
              加载中…
            </div>
          </Show>

          <Show when={listing()}>
            {(l) => (
              <>
                <For each={l().dirs}>
                  {(name) => (
                    <FolderNode
                      path={joinPath(l().dir || node.path, name)}
                      label={name}
                      depth={node.depth + 1}
                    />
                  )}
                </For>

                <Show when={props.mode === 'file'}>
                  <For each={filesOf(l())}>
                    {(name) => {
                      const full = () => joinPath(l().dir || node.path, name)
                      const picked = () => Boolean(pickedFile()) && pathKey(pickedFile()) === pathKey(full())
                      return (
                        <div
                          class={[p.row, { [p.rowSelected]: picked() }]}
                          style={{ 'padding-left': noteIndent(node.depth + 1) }}
                          role="treeitem"
                          aria-selected={picked() ? 'true' : 'false'}
                          title={full()}
                          tabindex={0}
                          onClick={() => {
                            setPickedFile(full())
                            props.onPick(full())
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault()
                              setPickedFile(full())
                              props.onPick(full())
                            }
                          }}
                        >
                          <span class={p.twistyPlaceholder} />
                          <span class={p.label}>
                            <Icon name="file" size={13} />
                            <span class={u.truncate}>{name}</span>
                          </span>
                        </div>
                      )
                    }}
                  </For>
                </Show>

                <Show when={l().dirs.length === 0 && (props.mode === 'dir' || filesOf(l()).length === 0)}>
                  <div class={p.note} style={{ 'padding-left': noteIndent(node.depth + 1) }}>
                    {props.mode === 'dir' ? '没有子目录' : '没有可选的 memos 可执行文件'}
                  </div>
                </Show>
              </>
            )}
          </Show>
        </Show>
      </>
    )
  }

  const root = () => nodes['']

  return (
    <div class={p.panel}>
      <div class={p.crumb} title={props.dir}>
        <Icon name="folder" size={12} />
        <span class={p.crumbPath}>{props.dir || '此电脑'}</span>
      </div>

      <div class={p.tree} role="tree" aria-label="目录树">
        <Show when={root()?.listing}>
          {(l) => (
            <For each={l().dirs}>
              {(name) => <FolderNode path={name} label={name.replace(/[\\/]+$/, '') || name} depth={0} />}
            </For>
          )}
        </Show>

        <Show when={!root()?.listing}>
          <Show
            when={root()?.error}
            fallback={<div class={p.note}>{root()?.loading ? '加载中…' : '暂无可浏览的目录'}</div>}
          >
            {(err) => (
              <div class={p.note}>
                <span class={p.noteError}>加载失败：{err()}</span>
                <button type="button" class={p.retry} onClick={() => void load('')}>
                  重试
                </button>
              </div>
            )}
          </Show>
        </Show>
      </div>

      <Show when={props.mode === 'dir'}>
        <div class={p.pickBar}>
          <span class={p.pickPath} title={props.dir}>
            {props.dir || '请在树中点击选择一个目录'}
          </span>
          <button
            type="button"
            class={u.btn.primary}
            disabled={!props.dir}
            onClick={() => props.onPick(props.dir)}
          >
            选择此目录
          </button>
        </div>
      </Show>
    </div>
  )
}
