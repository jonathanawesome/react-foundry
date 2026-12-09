import { useEffect, useRef } from 'react'

/** Handlers by key, lowercase. An undefined entry is a key that is not bound right now. */
export type KeyHandlers = Record<string, (() => void) | undefined>

// `isContentEditable` is the direct question, but jsdom does not implement it,
// which would leave this guard untested. Walking the attribute asks the same
// thing, and covers a cursor sitting in a child of the editable host.
const EDITABLE_HOST =
  '[contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"]'

/**
 * Whether the keystroke landed somewhere that a bare `s` means "type an s"
 * rather than "toggle the shelf".
 *
 * The canvas renders the consumer's own component, form controls and all, so
 * foundry's chrome must never swallow a keystroke that was aimed at it.
 */
function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.closest(EDITABLE_HOST)) return true

  return ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
}

/**
 * Binds single-key shortcuts for as long as the calling component is mounted.
 *
 * Bare letters rather than chords: foundry's chrome is a development tool a user
 * reaches for constantly, and the obvious chords are already claimed by browsers
 * (ctrl+shift+t reopens a tab, ctrl+shift+p opens a private window). The cost is
 * that the guards below have to be right.
 *
 * Shared by every surface that binds a key, so there is one set of guards. Two
 * surfaces must not bind the same key: both would fire.
 */
export function useKeyShortcuts(handlers: KeyHandlers) {
  // The handlers close over their component's state, so they are new on every
  // render. Reading them from a ref keeps one listener for the component's whole
  // life instead of tearing down and rebinding on each keystroke's own re-render.
  const handlersRef = useRef(handlers)

  useEffect(() => {
    handlersRef.current = handlers
  })

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      // A modifier means the user is reaching for a browser or OS command, not
      // for us. Shift is not in the list: it only changes the letter's case,
      // which `toLowerCase` below has already undone.
      if (event.metaKey || event.ctrlKey || event.altKey) return

      // Something closer to the keystroke, a preview's own handler or a dialog,
      // has already claimed it.
      if (event.defaultPrevented) return

      if (event.repeat) return
      if (isTypingTarget(event.target)) return

      const handler = handlersRef.current[event.key.toLowerCase()]
      if (!handler) return

      event.preventDefault()
      handler()
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])
}
