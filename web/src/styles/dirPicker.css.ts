import { style } from '@vanilla-extract/css'

import { vars } from '@/styles/theme.css'

const mono = "ui-monospace, SFMono-Regular, 'Cascadia Code', Consolas, monospace"

export const panel = style({
  border: `1px solid ${vars.color.line}`,
  borderRadius: vars.radius.sm,
  backgroundColor: '#fbfcfd',
  overflow: 'hidden',
})

export const crumb = style({
  display: 'flex',
  alignItems: 'center',
  gap: '6px',
  padding: '6px 10px',
  borderBottom: `1px solid ${vars.color.line}`,
  backgroundColor: vars.color.bgSoft,
  color: vars.color.muted,
  fontSize: '11.5px',
})

export const crumbPath = style({
  flex: '1 1 auto',
  minWidth: 0,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
  fontFamily: mono,
})

export const tree = style({
  maxHeight: '240px',
  minHeight: '84px',
  overflow: 'auto',
  padding: '4px 6px',
  boxSizing: 'border-box',
})

export const row = style({
  display: 'flex',
  alignItems: 'center',
  borderRadius: '6px',
  cursor: 'pointer',
  userSelect: 'none',
  selectors: {
    '&:hover': { backgroundColor: vars.color.surfaceHover },
    '&:focus-visible': {
      outline: `2px solid ${vars.color.accent}`,
      outlineOffset: '-2px',
    },
  },
})

export const rowSelected = style({
  backgroundColor: 'rgba(43, 108, 246, 0.12)',
  selectors: {
    '&:hover': { backgroundColor: 'rgba(43, 108, 246, 0.18)' },
  },
})

export const twisty = style({
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: '18px',
  height: '22px',
  flex: '0 0 auto',
  padding: 0,
  border: 'none',
  borderRadius: '4px',
  backgroundColor: 'transparent',
  color: vars.color.dim,
  cursor: 'pointer',
  transition: 'transform 0.12s, color 0.12s',
  selectors: {
    '&:hover': { color: vars.color.text },
  },
})

export const twistyOpen = style({
  transform: 'rotate(90deg)',
})

export const twistyPlaceholder = style({
  display: 'inline-block',
  width: '18px',
  height: '22px',
  flex: '0 0 auto',
})

export const label = style({
  flex: '1 1 auto',
  minWidth: 0,
  display: 'flex',
  alignItems: 'center',
  gap: '6px',
  padding: '4px 6px 4px 0',
  color: vars.color.text,
  fontSize: '12.5px',
  lineHeight: 1.45,
})

export const note = style({
  display: 'flex',
  alignItems: 'center',
  gap: '6px',
  padding: '4px 6px 4px 24px',
  fontSize: '11.5px',
  color: vars.color.dimmer,
})

export const noteError = style({
  color: vars.color.red,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
})

export const retry = style({
  flex: '0 0 auto',
  padding: '0 4px',
  border: 'none',
  backgroundColor: 'transparent',
  color: vars.color.accent,
  font: 'inherit',
  fontSize: '11.5px',
  cursor: 'pointer',
  selectors: {
    '&:hover': { textDecoration: 'underline' },
  },
})

export const pickBar = style({
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  gap: '8px',
  padding: '6px 8px',
  borderTop: `1px solid ${vars.color.line}`,
  backgroundColor: vars.color.bgSoft,
})

export const pickPath = style({
  flex: '1 1 auto',
  minWidth: 0,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
  fontSize: '11.5px',
  color: vars.color.dim,
  fontFamily: mono,
})
