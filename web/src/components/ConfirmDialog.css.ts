import { style } from '@vanilla-extract/css'

import { vars } from '@/styles/theme.css'

export const dialog = style({
  width: 'min(480px, 100%)',
  backgroundColor: vars.color.bgSoft,
  border: `1px solid ${vars.color.line}`,
  borderRadius: vars.radius.dialog,
  padding: '20px',
  display: 'flex',
  flexDirection: 'column',
  gap: '14px',
  boxShadow: vars.shadow.dialog,
})

export const title = style({
  margin: 0,
  fontSize: '16px',
  fontWeight: 600,
  color: vars.color.text,
})

export const message = style({
  margin: 0,
  fontSize: '13.5px',
  color: vars.color.text,
  lineHeight: 1.6,
})

export const warn = style({
  margin: 0,
  fontSize: '12.5px',
  fontWeight: 500,
  color: '#b42318',
})

export const actions = style({
  display: 'flex',
  justifyContent: 'flex-end',
  gap: '8px',
})
