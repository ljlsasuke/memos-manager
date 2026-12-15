import { style } from '@vanilla-extract/css'

import { vars } from '@/styles/theme.css'

export const shell = style({
  minHeight: '100%',
  display: 'flex',
  flexDirection: 'column',
})

export const header = style({
  position: 'sticky',
  top: 0,
  zIndex: 10,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '16px',
  padding: '12px 22px',
  backgroundColor: 'rgba(255, 255, 255, 0.86)',
  backdropFilter: 'blur(8px)',
  borderBottom: `1px solid ${vars.color.line}`,
  flexWrap: 'wrap',
})

export const brand = style({
  fontSize: '17px',
  fontWeight: 650,
  letterSpacing: '-0.01em',
  color: vars.color.text,
})

export const nav = style({
  display: 'flex',
  alignItems: 'center',
  gap: '4px',
})

export const tab = style({
  padding: '6px 12px',
  borderRadius: vars.radius.btn,
  fontSize: '13px',
  color: vars.color.muted,
  textDecoration: 'none',
  transition: 'background 0.15s, color 0.15s',
  selectors: {
    '&:hover': {
      backgroundColor: vars.color.surfaceHover,
      color: vars.color.text,
      textDecoration: 'none',
    },
    '&[data-active]': {
      backgroundColor: vars.color.badgeBg,
      color: vars.color.badgeText,
      fontWeight: 600,
    },
    '&[data-active]:hover': {
      backgroundColor: vars.color.badgeBg,
      color: vars.color.badgeText,
    },
  },
})

export const main = style({
  flex: '1 1 auto',
  width: '100%',
  maxWidth: '1180px',
  margin: '0 auto',
  padding: '22px 22px 60px',
})
