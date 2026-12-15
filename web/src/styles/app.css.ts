import { style } from '@vanilla-extract/css'

import { vars } from './theme.css'

export const app = style({
  maxWidth: '1180px',
  margin: '0 auto',
  padding: '28px 22px 60px',
})

export const topbar = style({
  display: 'flex',
  alignItems: 'flex-start',
  justifyContent: 'space-between',
  gap: '16px',
  flexWrap: 'wrap',
  '@media': {
    'screen and (max-width: 560px)': {
      flexDirection: 'column',
    },
  },
})

export const title = style({
  margin: 0,
  fontSize: '20px',
  fontWeight: 650,
  letterSpacing: '-0.01em',
  color: vars.color.text,
})

export const sub = style({
  margin: '4px 0 0',
  color: vars.color.muted,
  fontSize: '12.5px',
})

export const grid = style({
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))',
  gap: '14px',
  marginTop: '22px',
})

export const empty = style({
  gridColumn: '1 / -1',
  textAlign: 'center',
  padding: '60px 20px',
  border: `1px dashed ${vars.color.lineStrong}`,
  borderRadius: vars.radius.card,
  color: vars.color.muted,
  backgroundColor: 'rgba(255, 255, 255, 0.6)',
})

export const emptyTitle = style({
  color: vars.color.text,
  margin: '0 0 6px',
  fontSize: '15px',
  fontWeight: 600,
})

export const emptyText = style({
  margin: 0,
  fontSize: '13px',
})
