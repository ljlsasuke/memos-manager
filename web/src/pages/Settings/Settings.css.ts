import { style } from '@vanilla-extract/css'

import { vars } from '@/styles/theme.css'

export const card = style({
  display: 'flex',
  flexDirection: 'column',
  gap: '14px',
  padding: '20px',
  border: `1px solid ${vars.color.line}`,
  borderRadius: vars.radius.card,
  backgroundColor: vars.color.bgSoft,
  maxWidth: '760px',
})

export const sectionTitle = style({
  margin: 0,
  fontSize: '14px',
  fontWeight: 600,
  color: vars.color.text,
})

export const actions = style({
  display: 'flex',
  justifyContent: 'flex-end',
  alignItems: 'center',
  gap: '8px',
  marginTop: '4px',
})
