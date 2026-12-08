import { chromeSurfaceProps, useTheme } from '@react-foundry/style'

import { useUIStore } from '../../state'
import { IconButton, type IconButtonProps } from '../icon-button/icon-button'
import { chromelessHref } from '../preview/chromeless'
import { Tooltip } from '../tooltip/tooltip'
import { TOOLBAR_SHORTCUTS, useToolbarShortcuts } from './toolbar-shortcuts'
import { toolbarStyles } from './toolbar.css'

interface ToolbarButtonProps extends Pick<
  IconButtonProps,
  'icon' | 'onClick' | 'title' | 'active' | 'disabled'
> {
  shortcut: string
}

/**
 * A toolbar control and the tooltip describing it.
 *
 * Paired here so the label is written once and cannot end up describing one
 * button while naming another. The native tooltip is off because this one
 * replaces it; left on, both would stack up on hover.
 */
const ToolbarButton = ({
  icon,
  onClick,
  title,
  active,
  disabled,
  shortcut,
}: ToolbarButtonProps) => (
  <Tooltip label={title} shortcut={shortcut}>
    <IconButton
      icon={icon}
      onClick={onClick}
      title={title}
      active={active}
      disabled={disabled}
      nativeTooltip={false}
    />
  </Tooltip>
)

/**
 * The floating control bar: shelf, panel and focus toggles, theme and
 * accessibility controls, and a way out to the preview on its own. The nav *tree* is the {@link Shelf}; this is the
 * chrome around it.
 *
 * Also the host for the keyboard shortcuts, since it is mounted for the whole
 * session and owns every action they fire.
 */
interface ToolbarProps {
  /**
   * Whether a preview is on the canvas, which is what opening one in a new tab needs.
   * A prop rather than a route read, so the toolbar renders without a router.
   */
  hasPreview?: boolean
}

export const Toolbar = ({ hasPreview = false }: ToolbarProps) => {
  const isAccessibilityEnabled = useUIStore.use.isAccessibilityEnabled()
  const isShelfOpen = useUIStore.use.isShelfOpen()
  const isPanelOpen = useUIStore.use.isPanelOpen()
  const isFocused = useUIStore.use.focusSnapshot() !== null
  const toggleAccessibility = useUIStore.use.toggleAccessibility()
  const toggleShelf = useUIStore.use.toggleShelf()
  const togglePanel = useUIStore.use.togglePanel()
  const toggleFocus = useUIStore.use.toggleFocus()
  const { theme, setTheme, resolvedTheme } = useTheme()

  const handleToggleTheme = () => {
    if (theme === 'system') {
      setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')
    } else {
      setTheme(theme === 'dark' ? 'light' : 'dark')
    }
  }

  // Read at click time rather than from the router, so the URL is whatever the
  // address bar holds now, control values included.
  const handleOpenPreview = () => {
    if (!hasPreview) return
    window.open(chromelessHref(window.location.href), '_blank', 'noopener')
  }

  useToolbarShortcuts({
    shelf: toggleShelf,
    panel: togglePanel,
    theme: handleToggleTheme,
    accessibility: toggleAccessibility,
    focus: toggleFocus,
    open: handleOpenPreview,
  })

  return (
    // Collapsed to the focus toggle in focus mode, which is why that toggle sits
    // outside the drawer holding the rest: see toolbar.css.ts.
    <div {...chromeSurfaceProps(toolbarStyles.container)} data-collapsed={isFocused}>
      <ToolbarButton
        icon="CornersOut"
        onClick={toggleFocus}
        title={isFocused ? 'Exit Focus Mode' : 'Enter Focus Mode'}
        shortcut={TOOLBAR_SHORTCUTS.focus}
        active={isFocused}
      />

      <div className={toolbarStyles.drawer}>
        <div className={toolbarStyles.drawerContent}>
          <div
            className={`${toolbarStyles.separator} ${toolbarStyles.leadSeparator}`}
            aria-hidden
          />

          <ToolbarButton
            icon="Notebook"
            onClick={toggleShelf}
            title="Toggle Component List"
            shortcut={TOOLBAR_SHORTCUTS.shelf}
            active={isShelfOpen}
          />

          <ToolbarButton
            icon="Sliders"
            onClick={togglePanel}
            title="Toggle Controls Panel"
            shortcut={TOOLBAR_SHORTCUTS.panel}
            active={isPanelOpen}
          />

          <div className={toolbarStyles.separator} aria-hidden />

          <ToolbarButton
            icon={theme === 'dark' ? 'Sun' : 'Moon'}
            onClick={handleToggleTheme}
            title="Toggle Theme"
            shortcut={TOOLBAR_SHORTCUTS.theme}
          />

          <ToolbarButton
            icon="Wheelchair"
            onClick={toggleAccessibility}
            title={
              isAccessibilityEnabled
                ? 'Disable Accessibility Check'
                : 'Enable Accessibility Check'
            }
            shortcut={TOOLBAR_SHORTCUTS.accessibility}
            active={isAccessibilityEnabled}
          />

          <div className={toolbarStyles.separator} aria-hidden />

          <ToolbarButton
            icon="ArrowSquareOut"
            onClick={handleOpenPreview}
            title="Open Preview in New Tab"
            shortcut={TOOLBAR_SHORTCUTS.open}
            disabled={!hasPreview}
          />
        </div>
      </div>
    </div>
  )
}
