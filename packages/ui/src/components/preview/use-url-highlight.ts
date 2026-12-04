import { type RefObject, useEffect, useState } from 'react'

/**
 * The search param that holds a CSS selector to outline on arrival, as in
 * `/Floating/Menu/Rows?_highlight=[role="menuitem"]`.
 *
 * Prefixed so it cannot collide with a control: every other search param is control
 * state named after a prop, and `highlight` is a plausible prop name.
 */
export const HIGHLIGHT_PARAM = '_highlight'

/** How long to keep looking for a match before giving up on the selector. */
const RESOLVE_TIMEOUT_MS = 2000

const NO_TARGETS: HTMLElement[] = []

/**
 * Every element the selector matches that belongs to the preview.
 *
 * Looked up on the document rather than the canvas, because consumer components portal
 * out of it (menus, popovers, tooltips all default to `document.body`). Two things are
 * then dropped: foundry's own chrome, and anything that contains the canvas (`html`,
 * `body`, layout wrappers), which is unmarked by design and would otherwise match a
 * broad selector.
 */
function resolveHighlight(selector: string, canvas: HTMLElement): HTMLElement[] {
  try {
    return Array.from(document.querySelectorAll(selector)).filter(
      (el): el is HTMLElement =>
        el instanceof HTMLElement &&
        !el.closest('[data-foundry-chrome]') &&
        !el.contains(canvas)
    )
  } catch {
    // The selector comes from a URL, so it may be one the browser rejects.
    return NO_TARGETS
  }
}

/**
 * Resolves a selector read off the URL to the elements it should outline.
 *
 * The preview module loads lazily and portalled content mounts after the first paint, so
 * a selector that matches nothing yet is retried on each DOM change until it matches or
 * the timeout passes. A selector that is invalid or never matches resolves to nothing.
 *
 * @param selector The raw param value. Anything but a non-empty string is ignored.
 * @param canvasRef The preview canvas.
 * @param resolveKey Identity of whatever is on the canvas, so a new preview resolves afresh.
 */
export function useUrlHighlight(
  selector: unknown,
  canvasRef: RefObject<HTMLElement | null>,
  resolveKey: unknown
): HTMLElement[] {
  const [targets, setTargets] = useState(NO_TARGETS)

  useEffect(() => {
    const canvas = canvasRef.current
    if (typeof selector !== 'string' || selector === '' || !resolveKey || !canvas) return

    const tryResolve = () => {
      const found = resolveHighlight(selector, canvas)
      if (found.length > 0) setTargets(found)
      return found.length > 0
    }

    // Cleared on the way out, so the outline goes the moment the param or preview does.
    const clear = () => setTargets(NO_TARGETS)

    if (tryResolve()) return clear

    const observer = new MutationObserver(() => {
      if (tryResolve()) stop()
    })
    const timeout = setTimeout(() => stop(), RESOLVE_TIMEOUT_MS)
    const stop = () => {
      observer.disconnect()
      clearTimeout(timeout)
    }

    // Attributes too: a selector on state (`[aria-current]`, `[data-active]`) can start
    // matching without any node being added.
    observer.observe(document.body, { childList: true, subtree: true, attributes: true })

    return () => {
      stop()
      clear()
    }
  }, [selector, canvasRef, resolveKey])

  return targets
}
