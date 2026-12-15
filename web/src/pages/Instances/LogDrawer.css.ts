import { style } from '@vanilla-extract/css'

import { vars } from '@/styles/theme.css'

export const drawer = style({
  position: 'fixed',
  top: 0,
  right: 0,
  height: '100%',
  width: 'min(760px, 100%)',
  backgroundColor: vars.color.bgSoft,
  borderLeft: `1px solid ${vars.color.line}`,
  display: 'flex',
  flexDirection: 'column',
  boxShadow: vars.shadow.drawer,
})

export const head = style({
  display: 'flex',
  alignItems: 'flex-start',
  justifyContent: 'space-between',
  gap: '12px',
  padding: '16px 18px',
  borderBottom: `1px solid ${vars.color.line}`,
})

export const headTitle = style({
  margin: 0,
  fontSize: '15px',
  fontWeight: 600,
  color: vars.color.text,
})

export const headPath = style({
  margin: '3px 0 0',
  maxWidth: '52ch',
  color: vars.color.muted,
})

export const log = style({
  margin: 0,
  padding: '14px 18px',
  overflow: 'auto',
  flex: 1,
  backgroundColor: '#fbfcfd',
  fontFamily: "ui-monospace, SFMono-Regular, 'Cascadia Code', Consolas, monospace",
  fontSize: '12px',
  lineHeight: 1.55,
  color: '#2b3440',
  whiteSpace: 'pre-wrap',
  wordBreak: 'break-word',
})
