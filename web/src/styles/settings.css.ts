import { style } from '@vanilla-extract/css'

import { vars } from '@/styles/theme.css'

export const verifyOk = style({
  fontSize: '12px',
  color: '#0b7048',
})

export const verifyBad = style({
  fontSize: '12px',
  color: '#a82c2c',
})

export const hint = style({
  fontSize: '11.5px',
  color: vars.color.dimmer,
  lineHeight: 1.45,
})

export const filedRow = style({
  display: 'flex',
  gap: '8px',
  alignItems: 'center',
  minWidth: 0,
})

export const grow = style({
  flex: '1 1 auto',
  minWidth: 0,
})
