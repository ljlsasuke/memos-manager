import { style } from '@vanilla-extract/css'

import { vars } from '@/styles/theme.css'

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
