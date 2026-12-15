import { style } from '@vanilla-extract/css'

import { vars } from '@/styles/theme.css'

export const page = style({
  display: 'flex',
  flexDirection: 'column',
  gap: '18px',
})

export const head = style({
  display: 'flex',
  flexDirection: 'column',
  gap: '4px',
})

export const title = style({
  margin: 0,
  fontSize: '18px',
  fontWeight: 650,
  color: vars.color.text,
})

export const lead = style({
  margin: 0,
  fontSize: '12.5px',
  color: vars.color.muted,
})

export const soon = style({
  display: 'flex',
  gap: '14px',
  alignItems: 'flex-start',
  padding: '18px 20px',
  borderRadius: vars.radius.card,
  border: `1px dashed ${vars.color.lineStrong}`,
  backgroundColor: 'rgba(255, 255, 255, 0.7)',
  color: vars.color.dim,
})

export const soonTitle = style({
  margin: '0 0 6px',
  fontSize: '14px',
  fontWeight: 600,
  color: vars.color.text,
})

export const soonText = style({
  margin: '0 0 6px',
  fontSize: '12.5px',
  color: vars.color.muted,
})

export const steps = style({
  margin: 0,
  paddingLeft: '18px',
  fontSize: '12.5px',
  color: vars.color.muted,
  lineHeight: 1.8,
})

export const soonNote = style({
  margin: '10px 0 0',
  fontSize: '11.5px',
  color: vars.color.dimmer,
  lineHeight: 1.6,
})

export const inlineCode = style({
  fontFamily: "ui-monospace, SFMono-Regular, 'Cascadia Code', Consolas, monospace",
  fontSize: '11px',
  padding: '1px 4px',
  borderRadius: '4px',
  border: `1px solid ${vars.color.line}`,
  backgroundColor: '#ffffff',
  color: vars.color.muted,
})
