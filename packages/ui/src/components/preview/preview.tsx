import {
  coerceControlValues,
  deriveControlValues,
  type FoundryProvider,
  type Preview as PreviewComponent,
} from '@react-foundry/core'
import { chromeSurfaceProps, ThemeContext } from '@react-foundry/style'
import { useNavigate, useSearch } from '@tanstack/react-router'
import {
  type ReactNode,
  type RefObject,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'

import { useUIStore } from '../../state'

import { AccessibilityChecker } from '../accessibility-checker/accessibility-checker'
import { HighlightOverlay } from '../highlight-overlay/highlight-overlay'
import { isChromelessSearch } from './chromeless'
import { previewStyles } from './preview.css'
import { HIGHLIGHT_PARAM, useUrlHighlight } from './use-url-highlight'

/** Used when the consumer has no `foundry.providers.tsx`: render the preview as-is. */
const PassthroughProvider: FoundryProvider = ({ children }) => children

/**
 * Centers an element vertically within the preview pane.
 *
 * Scrolls the pane directly rather than calling `scrollIntoView`, which walks every
 * scrollable ancestor and obeys the document's `scroll-behavior`, and so does not
 * reliably move this particular scrollport. The panel below the pane needs no correction:
 * it is a flow row, so the pane's scrollport already ends where the panel begins.
 */
function centerInPane(target: HTMLElement, pane: HTMLElement) {
  const paneBox = pane.getBoundingClientRect()
  const targetBox = target.getBoundingClientRect()
  const offset = targetBox.top + targetBox.height / 2 - (paneBox.top + paneBox.height / 2)

  pane.scrollTo({ top: pane.scrollTop + offset, behavior: 'smooth' })
}

/**
 * Stands in for the canvas ref on a surface with no preview, so the accessibility
 * checker keeps its existing "nothing to scan" behaviour. Handing it the empty canvas
 * instead would let axe's page-level rules report on foundry's own chrome.
 */
const NO_CANVAS_REF: RefObject<HTMLDivElement | null> = { current: null }

interface PreviewProps {
  preview: PreviewComponent | null
  /** Shown when nothing is selected and no `fallback` is given. */
  emptyMessage?: string
  /**
   * Foundry chrome to show in place of the canvas when there is no preview, such as the
   * group landing under `/$`. Rendered outside the consumer's Provider on purpose: it is
   * foundry's own UI, and putting it inside consumer context is exactly the inversion the
   * canvas boundary exists to prevent.
   */
  fallback?: ReactNode
  /** The consumer's global provider, mounted on every surface. */
  Provider?: FoundryProvider
}

export function Preview({
  preview,
  emptyMessage = 'Select a preview from the sidebar',
  fallback,
  Provider = PassthroughProvider,
}: PreviewProps) {
  const previewPaneRef = useRef<HTMLDivElement>(null)

  // Highlight state lives here rather than in AccessibilityChecker, because the overlay
  // has to render outside that panel. See HighlightOverlay for why.
  const [pinnedTarget, setPinnedTarget] = useState<HTMLElement | null>(null)
  const [hoveredTarget, setHoveredTarget] = useState<HTMLElement | null>(null)

  const isAccessibilityEnabled = useUIStore.use.isAccessibilityEnabled()

  // Read foundry's resolved mode straight off the context, not via useTheme(), which
  // throws with no provider. Passed to the consumer's Provider so their design system
  // can track foundry's light/dark toggle. Defaults to light outside a ThemeProvider.
  const theme = useContext(ThemeContext)?.resolvedTheme ?? 'light'

  // Control values ride in the URL. Coerce them against the preview's own schema
  // so a hand-edited or shared link resolves to typed values, then apply each
  // control's `derive` so render receives what its prop takes.
  //
  // Memoized on the search object, which the router keeps stable between
  // navigations, so a derive runs once per values change and not on every render
  // of this component: pinning a node or flipping the theme re-renders it too.
  const search = useSearch({ strict: false }) as Record<string, unknown>
  const controls = preview?.controls
  const controlValues = useMemo(
    () =>
      controls
        ? deriveControlValues(controls, coerceControlValues(controls, search))
        : undefined,
    [controls, search]
  )

  // A link can point at part of a preview: `?_highlight=<selector>` outlines every match.
  // Kept apart from the pin, which belongs to the accessibility panel and outranks it.
  //
  // The param is the only state there is: the outline shows exactly while it is in the
  // URL, so every way of dismissing it is a way of removing the param. A control change
  // and a navigation both rewrite the search and drop it for free. A pin, Escape and the
  // outline's own close button remove it here, keeping whatever else the search holds.
  // With no chrome there is no toolbar to turn the checker off from, so it stays out of
  // the way whatever the stored state says. A linked highlight still shows: it is part
  // of what the link points at.
  const isChromeless = isChromelessSearch(search)

  const linkedSelector = search[HIGHLIGHT_PARAM]
  const linkedTargets = useUrlHighlight(linkedSelector, previewPaneRef, preview)

  const navigate = useNavigate()
  const clearLinkedHighlight = useCallback(() => {
    void navigate({
      to: '.',
      search: ({ [HIGHLIGHT_PARAM]: _dropped, ...rest }: Record<string, unknown>) => rest,
      replace: true,
    })
  }, [navigate])

  const hasLinkedSelector = linkedSelector !== undefined
  const handlePin = useCallback(
    (target: HTMLElement | null) => {
      setPinnedTarget(target)
      if (!target) return

      // Only a real pin dismisses the link's outline. The checker also calls this with
      // null on every scan and canvas change, which must leave it alone.
      if (hasLinkedSelector) clearLinkedHighlight()
      if (previewPaneRef.current) centerInPane(target, previewPaneRef.current)
    },
    [hasLinkedSelector, clearLinkedHighlight]
  )

  // Listening only while an outline is showing. Captured, so a preview that handles
  // Escape itself (a menu closing) and stops it there cannot keep the outline up, and
  // not prevented, so that preview still gets the key.
  const hasLinkedTargets = linkedTargets.length > 0
  useEffect(() => {
    if (!hasLinkedTargets) return

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') clearLinkedHighlight()
    }
    document.addEventListener('keydown', onKeyDown, { capture: true })
    return () => document.removeEventListener('keydown', onKeyDown, { capture: true })
  }, [hasLinkedTargets, clearLinkedHighlight])

  const firstLinkedTarget = linkedTargets[0]
  useEffect(() => {
    if (firstLinkedTarget && previewPaneRef.current) {
      centerInPane(firstLinkedTarget, previewPaneRef.current)
    }
  }, [firstLinkedTarget])

  // Capitalised so JSX treats it as a component. Rendering it as an element
  // rather than calling it gives the preview its own fiber, which is what makes
  // hooks inside a preview legal.
  const Component = preview

  return (
    <div className={previewStyles.previewContainer}>
      {/*
        The canvas mounts on every surface, preview or not, so the consumer's Provider is
        always mounted. Design systems routinely do document-level work on mount (a theme
        class on <html>, `dir`, font loading, portal roots), and none of it ran until a
        preview was selected: a cold load on `/` rendered under the wrong palette, and any
        group node dropped back to it.

        data-foundry-canvas names the consumer's half of the tree: foundry's appearance
        resets (global-styles.css.ts) are scoped to marked chrome and never reach it,
        wherever a preview renders, portals included. The Provider wraps inside it, so app
        context and the consumer's canvas-scoped CSS reach the preview the same way in
        every state, with foundry's chrome resets touching neither.
      */}
      <div
        className={previewStyles.previewPane}
        ref={previewPaneRef}
        data-foundry-canvas
        data-empty={Component === null}
        data-layout={preview?.layout ?? 'centered'}
      >
        <Provider theme={theme}>
          {Component ? <Component controlValues={controlValues} /> : null}
        </Provider>
      </div>

      {Component === null &&
        (fallback ?? (
          <div {...chromeSurfaceProps(previewStyles.noSelection)}>{emptyMessage}</div>
        ))}

      <AccessibilityChecker
        targetRef={Component ? previewPaneRef : NO_CANVAS_REF}
        isEnabled={isAccessibilityEnabled && !isChromeless}
        onPin={handlePin}
        onHover={setHoveredTarget}
        pinnedTarget={pinnedTarget}
        scanKey={preview}
      />

      {/* A pin outranks a hover, so moving the pointer away keeps the pin visible. */}
      <HighlightOverlay
        target={pinnedTarget ?? hoveredTarget}
        pinned={pinnedTarget !== null}
        clipTo={previewPaneRef}
      />

      {/*
        Rings, not the pin's tinted box: a link often points at a color, and anything
        painted on the element would change the thing the visitor came to see. One close
        button, on the first match, dismisses them all.

        Keyed by position: the matches are resolved once and never reordered.
      */}
      {pinnedTarget === null &&
        linkedTargets.map((target, index) => (
          <HighlightOverlay
            key={index}
            target={target}
            variant="ring"
            onDismiss={index === 0 ? clearLinkedHighlight : undefined}
            clipTo={previewPaneRef}
          />
        ))}
    </div>
  )
}
