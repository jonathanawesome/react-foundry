import { useSearch } from '@tanstack/react-router'

/**
 * The search param that drops foundry's chrome, as in `/Pages/Dashboard?_chrome=false`:
 * no shelf, no panel, no toolbar, only the preview on a canvas the size of the window.
 *
 * That is what makes it more than focus mode. With nothing beside it, the canvas is the
 * viewport, so `100vw`, `position: fixed` and media queries in a preview answer to the
 * space the preview actually has.
 *
 * Prefixed for the same reason as `_highlight`: every other search param is control state
 * named after a prop, and `chrome` is a plausible prop name.
 */
export const CHROME_PARAM = '_chrome'

/**
 * Whether a parsed search asks for no chrome.
 *
 * The router parses `false` into a boolean, but a link written by hand, or one built
 * with `URLSearchParams` and parsed by something else, can arrive as the string.
 */
export function isChromelessSearch(search: Record<string, unknown>): boolean {
  const value = search[CHROME_PARAM]
  return value === false || value === 'false'
}

/** Whether the current route asks for no chrome. */
export function useIsChromeless(): boolean {
  return isChromelessSearch(useSearch({ strict: false }) as Record<string, unknown>)
}

/**
 * The chromeless twin of a URL, keeping everything else it carries: the control values
 * and any `_highlight` ride along, so the new tab shows what this one does.
 */
export function chromelessHref(href: string): string {
  const url = new URL(href)
  url.searchParams.set(CHROME_PARAM, 'false')
  return url.toString()
}
