import type { ReactNode } from 'react'

import { useUIStore } from '../../state'
import * as styles from './layout.css'

interface LayoutProps {
  children: ReactNode
  /**
   * No shelf or panel is mounted, so no gutter is reserved for them whatever the
   * stored state says. See `CHROME_PARAM`.
   */
  chromeless?: boolean
}

export function Layout({ children, chromeless = false }: LayoutProps) {
  const isShelfOpen = useUIStore.use.isShelfOpen() && !chromeless
  const isPanelOpen = useUIStore.use.isPanelOpen() && !chromeless

  return (
    <div
      className={styles.layout}
      data-shelf-open={isShelfOpen}
      data-panel-open={isPanelOpen}
    >
      {children}
    </div>
  )
}
