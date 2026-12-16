import { style } from '@vanilla-extract/css'

import { vars } from '@/styles/theme.css'

export const dialog = style({
  backgroundColor: vars.color.bgSoft,
  border: `1px solid ${vars.color.line}`,
  borderRadius: vars.radius.dialog,
  padding: '20px',
  display: 'flex',
  flexDirection: 'column',
  gap: '14px',
  boxShadow: vars.shadow.dialog,
  maxHeight: '90vh',
  overflow: 'hidden',
})

export const size = {
  sm: style({ width: 'min(480px, 100%)' }),
  md: style({ width: 'min(560px, 100%)' }),
  lg: style({ width: 'min(760px, 100%)' }),
}

export const title = style({
  margin: 0,
  fontSize: '16px',
  fontWeight: 600,
  color: vars.color.text,
})

/** 弹窗正文区：内容过长时只滚动这里，标题与底部操作区保持固定 */
export const body = style({
  flex: '1 1 auto',
  minHeight: 0,
  overflow: 'auto',
  display: 'flex',
  flexDirection: 'column',
  gap: '14px',
})

/** 弹窗底部操作区：右对齐的一排按钮 */
export const footer = style({
  flexShrink: 0,
  display: 'flex',
  justifyContent: 'flex-end',
  alignItems: 'center',
  gap: '8px',
})

/** 弹窗内部纵向表单布局（供需要在面板里放 <form> 的调用方使用） */
export const stack = style({
  display: 'flex',
  flexDirection: 'column',
  gap: '14px',
})
