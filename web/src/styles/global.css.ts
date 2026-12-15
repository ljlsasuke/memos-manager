import { globalStyle } from '@vanilla-extract/css'

import { vars } from '@/styles/theme.css'

/* 这里只放「真正全局」的元素选择器：重置、文档级元素、表单控件默认态 */

globalStyle('*', {
  boxSizing: 'border-box',
})

globalStyle('html, body, #root', {
  height: '100%',
  margin: 0,
})

globalStyle(':root', {
  colorScheme: 'light',
})

globalStyle('body', {
  backgroundColor: vars.color.bg,
  backgroundImage: `radial-gradient(1000px 500px at 70% -10%, #eaf0ff 0%, ${vars.color.bg} 60%)`,
  color: vars.color.text,
  fontFamily: "system-ui, -apple-system, 'Segoe UI', 'Microsoft YaHei', sans-serif",
  fontSize: '14px',
  lineHeight: 1.5,
  WebkitFontSmoothing: 'antialiased',
})

globalStyle('a', {
  color: vars.color.accent,
  textDecoration: 'none',
})

globalStyle('a:hover', {
  textDecoration: 'underline',
})

globalStyle('input[type="text"], input[type="number"], input:not([type])', {
  backgroundColor: vars.color.inputBg,
  border: `1px solid ${vars.color.line}`,
  borderRadius: vars.radius.sm,
  color: vars.color.text,
  fontFamily: 'inherit',
  fontSize: '13px',
  padding: '8px 10px',
  width: '100%',
  minWidth: 0,
  transition: 'border-color 0.15s, box-shadow 0.15s',
})

globalStyle('input:focus', {
  outline: 'none',
  borderColor: vars.color.accent,
  boxShadow: '0 0 0 3px rgba(43, 108, 246, 0.16)',
})

globalStyle('input:disabled', {
  opacity: 0.55,
})
