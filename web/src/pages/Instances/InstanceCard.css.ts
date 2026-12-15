import { style } from '@vanilla-extract/css'

import { vars } from '@/styles/theme.css'

export const card = style({
  backgroundColor: vars.color.card,
  border: `1px solid ${vars.color.line}`,
  borderRadius: vars.radius.card,
  padding: '16px',
  display: 'flex',
  flexDirection: 'column',
  gap: '12px',
  boxShadow: '0 1px 2px rgba(17, 24, 39, 0.05)',
  transition: 'background 0.15s, border-color 0.15s, box-shadow 0.15s',
  selectors: {
    '&:hover': {
      backgroundColor: vars.color.cardHover,
      borderColor: vars.color.lineStrong,
      boxShadow: '0 4px 14px rgba(17, 24, 39, 0.07)',
    },
  },
})

export const cardRunning = style({
  borderColor: vars.color.cardRunningBorder,
  selectors: {
    '&:hover': {
      borderColor: vars.color.cardRunningBorder,
    },
  },
})

export const head = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '10px',
})

export const title = style({
  display: 'flex',
  alignItems: 'center',
  gap: '8px',
  minWidth: 0,
})

export const titleText = style({
  margin: 0,
  fontSize: '15px',
  fontWeight: 600,
  color: vars.color.text,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
})

export const meta = style({
  display: 'grid',
  gridTemplateColumns: '1fr 1fr',
  gap: '10px 14px',
  margin: 0,
  '@media': {
    'screen and (max-width: 560px)': {
      gridTemplateColumns: '1fr',
    },
  },
})

export const metaItem = style({
  minWidth: 0,
})

export const metaTerm = style({
  fontSize: '11px',
  color: vars.color.dim,
  marginBottom: '2px',
})

export const metaDesc = style({
  margin: 0,
  display: 'flex',
  alignItems: 'center',
  gap: '6px',
  minWidth: 0,
  fontSize: '13px',
  color: vars.color.text,
})

export const error = style({
  margin: 0,
  fontSize: '12px',
  color: '#a82c2c',
  backgroundColor: 'rgba(214, 69, 69, 0.07)',
  border: '1px solid rgba(214, 69, 69, 0.25)',
  borderRadius: vars.radius.sm,
  padding: '7px 9px',
})

export const warn = style({
  margin: 0,
  fontSize: '12px',
  color: '#8a5a00',
  backgroundColor: 'rgba(185, 123, 18, 0.09)',
  border: '1px solid rgba(185, 123, 18, 0.28)',
  borderRadius: vars.radius.sm,
  padding: '7px 9px',
})

export const actions = style({
  display: 'flex',
  gap: '6px',
  flexWrap: 'wrap',
  marginTop: 'auto',
  paddingTop: '2px',
})
