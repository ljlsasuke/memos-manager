import arrowUp from '@/assets/icons/arrow-up.svg?raw'
import check from '@/assets/icons/check.svg?raw'
import chevron from '@/assets/icons/chevron.svg?raw'
import close from '@/assets/icons/close.svg?raw'
import error from '@/assets/icons/error.svg?raw'
import file from '@/assets/icons/file.svg?raw'
import folder from '@/assets/icons/folder.svg?raw'
import sync from '@/assets/icons/sync.svg?raw'
import * as u from '@/styles/ui.css'

/** 图标统一放在 assets/icons/*.svg，用 ?raw 内联，颜色继承 currentColor */
const ICONS = {
  'arrow-up': arrowUp,
  check,
  chevron,
  close,
  error,
  file,
  folder,
  sync,
} as const

export type IconName = keyof typeof ICONS

interface Props {
  name: IconName
  /** 边长（px），默认 14 */
  size?: number
  class?: string
}

export default function Icon(props: Props) {
  return (
    <span
      class={[u.icon, props.class]}
      style={`--icon-size:${props.size ?? 14}px`}
      aria-hidden="true"
      innerHTML={ICONS[props.name]}
    />
  )
}
