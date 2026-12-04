import { useLayoutEffect, useRef } from 'react'

import { Icon } from '../icon/icon'
import { dismissButtonStyles, highlightOverlayStyles } from './highlight-overlay.css'

/**
 * How far a ring stands off its target on every side: a 4px gap plus its own 2px line,
 * so nothing is painted on the element, its border included.
 */
const RING_OFFSET = 6

/** Room kept unclipped around the box for the dismiss button, which sits outside it. */
const DISMISS_ROOM = 32

interface HighlightOverlayProps {
  /** The element to outline, or null to render nothing. */
  target: HTMLElement | null
  /** Solid outline for a committed pin, faint for a hover preview. */
  pinned?: boolean
  /**
   * `cover` sits on the element and tints it, which finds a node at a glance. `ring`
   * stands off it with no fill, for a highlight whose point is the element's own colors.
   */
  variant?: 'cover' | 'ring'
  /** Renders a close button beside the outline. Without it the overlay is inert. */
  onDismiss?: () => void
  /** Canvas the outline is confined to, so it cannot spill onto foundry's chrome. */
  clipTo?: React.RefObject<HTMLElement | null>
}

/**
 * Outlines an element in the preview canvas.
 *
 * Renders outside `AccessibilityChecker` because it belongs to the canvas, not the panel:
 * the panel collapses to zero height with `overflow: hidden` and goes `inert`, all of
 * which an outline living inside it would inherit.
 */
export function HighlightOverlay({
  target,
  pinned = false,
  variant = 'cover',
  onDismiss,
  clipTo,
}: HighlightOverlayProps) {
  const grow = variant === 'ring' ? RING_OFFSET : 0
  const room = onDismiss ? DISMISS_ROOM : 0

  const ref = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const el = ref.current
    if (!target || !el) return

    // Written straight to the node rather than through state. Scroll fires per frame, and
    // a React render per frame is wasted work for four numbers nothing else reads.
    const measure = () => {
      const box = target.getBoundingClientRect()
      const left = box.left - grow
      const top = box.top - grow
      const width = box.width + grow * 2
      const height = box.height + grow * 2
      el.style.transform = `translate(${left}px, ${top}px)`
      el.style.width = `${width}px`
      el.style.height = `${height}px`

      // Confine the outline to the canvas. Without this it keeps drawing at the element's
      // position after it scrolls out, and at zIndex 999 it lands on top of the shelf and
      // props panel, which sit at 9. Insets are measured from this element's own edges, so
      // a target fully inside the pane yields inset(0) and one fully outside clips away.
      // A negative inset widens the clip past the box, which is what leaves the dismiss
      // button visible: it is let out by `room` at most, and never past the pane.
      const pane = clipTo?.current?.getBoundingClientRect()
      const inset = (overshoot: number) => `${Math.max(-room, overshoot)}px`
      el.style.clipPath = pane
        ? `inset(${inset(pane.top - top)} ${inset(left + width - pane.right)} ${inset(top + height - pane.bottom)} ${inset(pane.left - left)})`
        : 'none'

      // The button sits above the box, and drops below it when the pane has no room there.
      el.dataset.dismiss = pane && top - room < pane.top ? 'below' : 'above'
    }

    measure()

    // Capture, because the preview pane scrolls its own overflow and that does not bubble.
    window.addEventListener('scroll', measure, { capture: true, passive: true })
    window.addEventListener('resize', measure)

    // The target, for previews that resize themselves via their own controls. The pane
    // too, because toggling the checker panel resizes the canvas and moves the target
    // without firing either scroll or resize.
    const observer = new ResizeObserver(measure)
    observer.observe(target)
    const pane = clipTo?.current
    if (pane) observer.observe(pane)

    return () => {
      window.removeEventListener('scroll', measure, { capture: true })
      window.removeEventListener('resize', measure)
      observer.disconnect()
    }
  }, [target, clipTo, grow, room])

  if (!target) return null

  return (
    <div
      ref={ref}
      className={highlightOverlayStyles}
      // Foundry chrome that lives outside every chrome surface, so it is marked directly.
      data-foundry-chrome
      data-foundry-highlight
      data-pinned={pinned}
      data-variant={variant}
      // Hidden only while it is decoration. With a button in it, it has to be reachable.
      aria-hidden={onDismiss ? undefined : true}
    >
      {onDismiss && (
        <button
          type="button"
          className={dismissButtonStyles}
          onClick={onDismiss}
          aria-label="Dismiss highlight"
          title="Dismiss highlight"
        >
          <Icon name="X" size="sm" />
        </button>
      )}
    </div>
  )
}
