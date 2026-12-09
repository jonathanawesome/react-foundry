import { type KeyHandlers, useKeyShortcuts } from '../../key-shortcuts'

/**
 * Single-key shortcuts for the toolbar's controls.
 *
 * One map rather than a letter written at the listener and again at the
 * tooltip, so the hint a user reads is by construction the key that fires.
 */
export const TOOLBAR_SHORTCUTS = {
  shelf: 's',
  panel: 'p',
  theme: 't',
  accessibility: 'a',
  focus: 'f',
  open: 'o',
} as const

export type ToolbarShortcut = keyof typeof TOOLBAR_SHORTCUTS

type ShortcutHandlers = Record<ToolbarShortcut, () => void>

/**
 * Binds the toolbar's single-key shortcuts for as long as the toolbar is mounted.
 * The listener and its guards are {@link useKeyShortcuts}'.
 */
export function useToolbarShortcuts(handlers: ShortcutHandlers) {
  const byKey: KeyHandlers = {}
  for (const name of Object.keys(handlers) as ToolbarShortcut[]) {
    byKey[TOOLBAR_SHORTCUTS[name]] = handlers[name]
  }

  useKeyShortcuts(byKey)
}
