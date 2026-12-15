import { style } from '@vanilla-extract/css'

import { vars } from '@/styles/theme.css'

export const panel = style({
  border: `1px solid ${vars.color.line}`,
  borderRadius: vars.radius.sm,
  backgroundColor: '#fbfcfd',
  maxHeight: '240px',
  overflow: 'auto',
  padding: '6px',
})

export const crumb = style({
  fontSize: '11.5px',
  color: vars.color.muted,
  fontFamily: "ui-monospace, SFMono-Regular, 'Cascadia Code', Consolas, monospace",
  marginBottom: '6px',
  wordBreak: 'break-all',
})

export const item = style({
  display: 'flex',
  alignItems: 'center',
  gap: '6px',
  width: '100%',
  textAlign: 'left',
  padding: '4px 8px',
  borderRadius: '6px',
  border: 'none',
  backgroundColor: 'transparent',
  color: vars.color.text,
  font: 'inherit',
  fontSize: '12.5px',
  cursor: 'pointer',
  selectors: {
    '&:hover': { backgroundColor: vars.color.surfaceHover },
  },
})

export const empty = style({
  fontSize: '11.5px',
  color: vars.color.dimmer,
  padding: '4px 8px',
})

export const pickBar = style({
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  gap: '8px',
  marginTop: '6px',
  paddingTop: '6px',
  borderTop: `1px solid ${vars.color.line}`,
})
