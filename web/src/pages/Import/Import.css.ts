import { style } from '@vanilla-extract/css'

import { vars } from '@/styles/theme.css'

export const card = style({
  display: 'flex',
  flexDirection: 'column',
  gap: '14px',
  padding: '18px 20px',
  border: `1px solid ${vars.color.line}`,
  borderRadius: vars.radius.card,
  backgroundColor: vars.color.bgSoft,
  maxWidth: '860px',
})

export const cardTitle = style({
  margin: 0,
  fontSize: '14px',
  fontWeight: 600,
  color: vars.color.text,
})

export const uploadRow = style({
  display: 'flex',
  alignItems: 'center',
  gap: '10px',
  flexWrap: 'wrap',
})

export const summaryGrid = style({
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
  gap: '10px',
})

export const stat = style({
  padding: '10px 12px',
  borderRadius: '10px',
  border: `1px solid ${vars.color.line}`,
  backgroundColor: vars.color.surface,
})

export const statLabel = style({
  margin: 0,
  fontSize: '11.5px',
  color: vars.color.muted,
})

export const statValue = style({
  margin: '4px 0 0',
  fontSize: '14px',
  fontWeight: 600,
  color: vars.color.text,
})

export const tagSection = style({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '6px',
})

export const tagLabel = style({
  flex: '0 0 auto',
  whiteSpace: 'nowrap',
  fontSize: '11.5px',
  color: vars.color.dimmer,
})

export const tagList = style({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '6px',
  minWidth: 0,
})

export const noteList = style({
  display: 'flex',
  flexDirection: 'column',
  gap: '6px',
  maxHeight: '220px',
  overflow: 'auto',
  padding: '8px',
  border: `1px solid ${vars.color.line}`,
  borderRadius: '10px',
  backgroundColor: '#fbfcfd',
})

export const noteItem = style({
  display: 'flex',
  flexDirection: 'column',
  gap: '2px',
  padding: '6px 8px',
  borderRadius: '6px',
  backgroundColor: vars.color.bgSoft,
  border: `1px solid ${vars.color.line}`,
})

export const noteMeta = style({
  display: 'flex',
  alignItems: 'center',
  gap: '8px',
  flexWrap: 'wrap',
  fontSize: '11.5px',
  color: vars.color.dim,
})

export const noteText = style({
  fontSize: '12.5px',
  color: vars.color.text,
  lineHeight: 1.5,
  wordBreak: 'break-word',
})

export const targetRow = style({
  display: 'flex',
  alignItems: 'center',
  gap: '8px',
  flexWrap: 'wrap',
})

export const select = style({
  padding: '6px 8px',
  border: `1px solid ${vars.color.line}`,
  borderRadius: vars.radius.sm,
  backgroundColor: vars.color.inputBg,
  color: vars.color.text,
  font: 'inherit',
  fontSize: '13px',
  minWidth: '240px',
})

export const fieldRow = style({
  display: 'flex',
  flexDirection: 'column',
  gap: '6px',
})

export const numInput = style({
  width: '120px',
  padding: '6px 8px',
  border: `1px solid ${vars.color.line}`,
  borderRadius: vars.radius.sm,
  backgroundColor: vars.color.inputBg,
  color: vars.color.text,
  font: 'inherit',
  fontSize: '13px',
})

export const fieldLabel = style({
  fontSize: '12px',
  color: vars.color.muted,
  fontWeight: 500,
})

export const hint = style({
  margin: 0,
  fontSize: '11.5px',
  color: vars.color.dimmer,
  lineHeight: 1.5,
})

export const checks = style({
  display: 'flex',
  gap: '18px',
  flexWrap: 'wrap',
  alignItems: 'center',
})

export const checkLabel = style({
  display: 'inline-flex',
  alignItems: 'center',
  gap: '6px',
  fontSize: '12.5px',
  color: vars.color.text,
  cursor: 'pointer',
})

export const progressTrack = style({
  height: '8px',
  borderRadius: '999px',
  backgroundColor: vars.color.surfaceHover,
  overflow: 'hidden',
})

export const progressBar = style({
  height: '100%',
  borderRadius: '999px',
  backgroundColor: vars.color.accent,
  transition: 'width 0.2s',
})

export const jobStats = style({
  display: 'flex',
  gap: '10px',
  flexWrap: 'wrap',
  fontSize: '12.5px',
  color: vars.color.muted,
})

export const errorList = style({
  margin: 0,
  paddingLeft: '18px',
  maxHeight: '180px',
  overflow: 'auto',
  fontSize: '12px',
  color: '#a82c2c',
  lineHeight: 1.7,
})

export const reviewBody = style({
  display: 'flex',
  flexDirection: 'column',
  gap: '12px',
})

export const parsing = style({
  display: 'flex',
  alignItems: 'center',
  gap: '10px',
  padding: '18px 4px',
  fontSize: '13px',
  color: vars.color.muted,
})

/** 右侧中间吸附的进度胶囊（右下角留给 toast） */
export const dock = style({
  position: 'fixed',
  right: 0,
  top: '50%',
  transform: 'translateY(-50%)',
  zIndex: 60,
  display: 'inline-flex',
  alignItems: 'center',
  gap: '8px',
  padding: '10px 14px 10px 12px',
  border: `1px solid ${vars.color.accent}`,
  borderRight: 'none',
  borderRadius: '999px 0 0 999px',
  backgroundColor: vars.color.accent,
  color: vars.color.accentInk,
  font: 'inherit',
  fontSize: '12.5px',
  fontWeight: 600,
  cursor: 'pointer',
  boxShadow: '0 6px 20px rgba(43, 108, 246, 0.28)',
  selectors: {
    '&:hover': {
      backgroundColor: vars.color.accentHover,
      borderColor: vars.color.accentHover,
    },
  },
})
