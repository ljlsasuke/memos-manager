import { style } from '@vanilla-extract/css'

import { vars } from '@/styles/theme.css'

export const field = style({
  display: 'flex',
  flexDirection: 'column',
  gap: '6px',
})

export const fieldLabel = style({
  fontSize: '12px',
  color: vars.color.muted,
  fontWeight: 500,
})

export const fieldHint = style({
  fontSize: '11.5px',
  color: vars.color.dimmer,
  lineHeight: 1.45,
})

export const hintWarn = style([
  fieldHint,
  {
    color: '#8a5a00',
  },
])

export const checkbox = style({
  display: 'flex',
  alignItems: 'flex-start',
  gap: '9px',
  fontSize: '13px',
  color: vars.color.text,
  cursor: 'pointer',
})

export const checkboxInput = style({
  marginTop: '3px',
  accentColor: vars.color.accent,
  flex: '0 0 auto',
})

export const checkboxInputInline = style([
  checkboxInput,
  {
    marginTop: 0,
  },
])

export const checkboxLabel = style({
  display: 'flex',
  flexDirection: 'column',
  gap: '2px',
})

export const checkboxHint = style({
  fontSize: '11.5px',
  color: vars.color.dimmer,
  fontWeight: 400,
})

export const checkboxInline = style([
  checkbox,
  {
    alignItems: 'center',
    fontSize: '12.5px',
    color: vars.color.muted,
    userSelect: 'none',
  },
])
