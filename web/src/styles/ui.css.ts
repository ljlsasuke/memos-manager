import { keyframes, style } from '@vanilla-extract/css'

import { vars } from '@/styles/theme.css'

const pulse = keyframes({
  '50%': { opacity: 0.35 },
})

/* ---------- 基础排版 ---------- */

export const mono = style({
  fontFamily: "ui-monospace, SFMono-Regular, 'Cascadia Code', Consolas, monospace",
  fontSize: '12.5px',
})

/** 图标容器：尺寸由 --icon-size 控制，颜色继承文字色 */
export const icon = style({
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: 'var(--icon-size, 14px)',
  height: 'var(--icon-size, 14px)',
  flex: '0 0 auto',
  color: 'inherit',
  lineHeight: 0,
})

export const ellipsis = style({
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
})

/** flex 容器里用：允许自身收缩，才能真的出现省略号 */
export const truncate = style([
  ellipsis,
  {
    minWidth: 0,
    flex: '1 1 auto',
  },
])

export const ellipsisInline = style([
  ellipsis,
  {
    maxWidth: '46ch',
    display: 'inline-block',
    verticalAlign: 'bottom',
  },
])

export const muted = style({ color: vars.color.muted })

export const sep = style({
  margin: '0 8px',
  color: vars.color.faint,
})

export const row = style({
  display: 'flex',
  alignItems: 'center',
  gap: '8px',
})

/* ---------- 徽标 ---------- */

const badgeBase = style({
  fontSize: '10.5px',
  padding: '1px 6px',
  borderRadius: '5px',
  border: '1px solid transparent',
  whiteSpace: 'nowrap',
})

export const badge = style([
  badgeBase,
  {
    backgroundColor: vars.color.badgeBg,
    color: vars.color.badgeText,
    borderColor: 'rgba(43, 108, 246, 0.22)',
  },
])

export const badgeGhost = style([
  badgeBase,
  {
    backgroundColor: 'transparent',
    color: vars.color.muted,
    borderColor: vars.color.line,
  },
])

/* ---------- 按钮 ---------- */

const btnBase = style({
  appearance: 'none',
  border: `1px solid ${vars.color.line}`,
  backgroundColor: vars.color.bgSoft,
  color: vars.color.text,
  font: 'inherit',
  fontSize: '12.5px',
  padding: '6px 11px',
  borderRadius: vars.radius.btn,
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  whiteSpace: 'nowrap',
  flexShrink: 0,
  transition: 'background 0.15s, border-color 0.15s, box-shadow 0.15s, opacity 0.15s',
  selectors: {
    '&:hover:not(:disabled)': {
      backgroundColor: vars.color.surfaceHover,
      borderColor: vars.color.lineStrong,
    },
    '&:disabled, &[aria-disabled="true"]': {
      opacity: 0.45,
      cursor: 'not-allowed',
      pointerEvents: 'none',
    },
  },
})

export const btn = {
  primary: style([
    btnBase,
    {
      backgroundColor: vars.color.accent,
      borderColor: vars.color.accent,
      color: vars.color.accentInk,
      fontWeight: 600,
      boxShadow: '0 1px 2px rgba(43, 108, 246, 0.25)',
      selectors: {
        '&:hover:not(:disabled)': {
          backgroundColor: vars.color.accentHover,
          borderColor: vars.color.accentHover,
          boxShadow: '0 2px 6px rgba(43, 108, 246, 0.28)',
        },
      },
    },
  ]),
  danger: style([
    btnBase,
    {
      color: '#b42318',
      borderColor: 'rgba(214, 69, 69, 0.35)',
      backgroundColor: 'rgba(214, 69, 69, 0.06)',
      selectors: {
        '&:hover:not(:disabled)': {
          backgroundColor: 'rgba(214, 69, 69, 0.12)',
          borderColor: 'rgba(214, 69, 69, 0.5)',
        },
      },
    },
  ]),
  ghost: style([btnBase, { backgroundColor: 'transparent' }]),
  subtle: style([btnBase, { backgroundColor: 'transparent', color: vars.color.muted }]),
}

/* ---------- 状态灯 & 状态胶囊 ---------- */

export type Tone = 'running' | 'starting' | 'stopping' | 'stopped' | 'error'

const dotBase = style({
  width: '8px',
  height: '8px',
  borderRadius: '50%',
  backgroundColor: vars.color.faint,
  flex: '0 0 auto',
})

export const dotTone: Record<Tone, string> = {
  running: style([
    dotBase,
    {
      backgroundColor: vars.color.green,
      boxShadow: '0 0 0 3px rgba(18, 160, 95, 0.16)',
    },
  ]),
  starting: style([dotBase, { backgroundColor: vars.color.amber, animation: `${pulse} 1.2s infinite` }]),
  stopping: style([dotBase, { backgroundColor: vars.color.amber, animation: `${pulse} 1.2s infinite` }]),
  error: style([dotBase, { backgroundColor: vars.color.red }]),
  stopped: dotBase,
}

const statusBase = style({
  fontSize: '11.5px',
  padding: '2px 8px',
  borderRadius: vars.radius.pill,
  border: `1px solid ${vars.color.line}`,
  color: vars.color.muted,
  backgroundColor: vars.color.surface,
  whiteSpace: 'nowrap',
})

export const statusTone: Record<Tone, string> = {
  running: style([
    statusBase,
    {
      color: '#0b7048',
      borderColor: 'rgba(18, 160, 95, 0.35)',
      backgroundColor: 'rgba(18, 160, 95, 0.10)',
    },
  ]),
  starting: style([
    statusBase,
    {
      color: '#8a5a00',
      borderColor: 'rgba(185, 123, 18, 0.35)',
      backgroundColor: 'rgba(185, 123, 18, 0.10)',
    },
  ]),
  stopping: style([
    statusBase,
    {
      color: '#8a5a00',
      borderColor: 'rgba(185, 123, 18, 0.35)',
      backgroundColor: 'rgba(185, 123, 18, 0.10)',
    },
  ]),
  error: style([
    statusBase,
    {
      color: '#a82c2c',
      borderColor: 'rgba(214, 69, 69, 0.35)',
      backgroundColor: 'rgba(214, 69, 69, 0.08)',
    },
  ]),
  stopped: statusBase,
}

/* ---------- 提示条 ---------- */

const bannerBase = style({
  marginTop: '16px',
  padding: '10px 14px',
  borderRadius: '10px',
  fontSize: '13px',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '12px',
})

export const bannerDismiss = style({
  background: 'none',
  border: 'none',
  color: 'inherit',
  font: 'inherit',
  fontSize: '16px',
  lineHeight: 1,
  cursor: 'pointer',
  opacity: 0.7,
  padding: 0,
  selectors: {
    '&:hover': { opacity: 1 },
  },
})

export const bannerError = style([
  bannerBase,
  {
    backgroundColor: 'rgba(214, 69, 69, 0.08)',
    border: '1px solid rgba(214, 69, 69, 0.28)',
    color: '#a82c2c',
  },
])

export const bannerOk = style([
  bannerBase,
  {
    backgroundColor: 'rgba(18, 160, 95, 0.08)',
    border: '1px solid rgba(18, 160, 95, 0.25)',
    color: '#0b7048',
  },
])

export const bannerWarn = style([
  bannerBase,
  {
    backgroundColor: 'rgba(185, 123, 18, 0.09)',
    border: '1px solid rgba(185, 123, 18, 0.28)',
    color: '#8a5a00',
  },
])

/** 顶栏里可点击的纯文字入口（如 memos 路径） */
export const linkBtn = style({
  textDecoration: 'none',
  selectors: {
    '&:hover': {
      textDecoration: 'none',
    },
  },
})

export const textLink = style({
  background: 'none',
  border: 'none',
  font: 'inherit',
  color: 'inherit',
  padding: 0,
  cursor: 'pointer',
  selectors: {
    '&:hover': {
      color: vars.color.accent,
      textDecoration: 'underline',
    },
  },
})

/* ---------- 遮罩 ---------- */

export const overlay = style({
  position: 'fixed',
  inset: 0,
  backgroundColor: vars.color.overlay,
  backdropFilter: 'blur(2px)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: '24px',
  zIndex: 50,
})
