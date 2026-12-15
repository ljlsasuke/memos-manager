import { createGlobalTheme } from '@vanilla-extract/css'

/** 全局设计令牌，编译成 :root 上的 CSS 变量 */
export const vars = createGlobalTheme(':root', {
  color: {
    /* 页面与容器 */
    bg: '#f5f6f8',
    bgSoft: '#ffffff',
    card: '#ffffff',
    cardHover: '#fbfcfe',
    cardRunningBorder: '#a7dcc4',
    line: '#e4e7ec',
    lineStrong: '#cbd2dc',
    inputBg: '#ffffff',
    surface: '#f6f7f9',
    surfaceHover: '#eceff4',
    overlay: 'rgba(16, 24, 40, 0.35)',

    /* 文字 */
    text: '#191c21',
    muted: '#5b6472',
    dim: '#79818f',
    dimmer: '#98a0ad',
    faint: '#c9cfd9',

    /* 强调与语义色 */
    accent: '#2b6cf6',
    accentHover: '#1c5ae0',
    accentInk: '#ffffff',
    green: '#12a05f',
    amber: '#b97b12',
    red: '#d64545',
    badgeBg: 'rgba(43, 108, 246, 0.10)',
    badgeText: '#1f56cc',
  },
  shadow: {
    dialog: '0 20px 48px rgba(17, 24, 39, 0.12)',
    drawer: '-24px 0 48px rgba(17, 24, 39, 0.10)',
  },
  radius: {
    card: '12px',
    btn: '8px',
    dialog: '14px',
    pill: '999px',
    sm: '8px',
  },
})
