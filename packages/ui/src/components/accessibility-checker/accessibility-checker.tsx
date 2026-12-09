import { chromeSurfaceProps, ThemeContext } from '@react-foundry/style'
import { useCallback, useContext, useEffect, useRef, useState } from 'react'

import { useKeyShortcuts } from '../../key-shortcuts'
import { Badge, type BadgeTone } from '../badge/badge'
import { IconButton } from '../icon-button/icon-button'
import { Icon } from '../icon/icon'
import { Scrollable } from '../scrollable/scrollable'
import { Tooltip } from '../tooltip/tooltip'
import { resolveTarget, selectorOf, uncheckedReasons, type Violation } from './a11y-scan'
import { accessibilityCheckerStyles } from './accessibility-checker.css'

interface AccessibilityCheckerProps {
  targetRef: React.RefObject<HTMLDivElement | null>
  isEnabled: boolean
  /** Pins the highlight to an element, or clears it when passed null. */
  onPin?: (target: HTMLElement | null) => void
  /** Previews the highlight while a locate button is hovered or focused. */
  onHover?: (target: HTMLElement | null) => void
  /** The currently pinned element, so its locate button can render as pressed. */
  pinnedTarget?: HTMLElement | null
  /**
   * Identity of whatever is on the canvas. When it changes the results no longer
   * describe what is on screen, so they are dropped and a fresh scan is queued.
   */
  scanKey?: unknown
}

/**
 * Re-runs the check from the keyboard.
 *
 * The button cannot reach a state the pointer is holding open: a tooltip or a hover
 * card closes the moment the pointer leaves for the button. A key leaves the pointer
 * where it is, so what the hover revealed is still there when axe reads the canvas.
 */
export const RECHECK_SHORTCUT = 'r'

/** Long enough for a preview to settle after a navigation or a control change. */
const SCAN_DEBOUNCE_MS = 500

/** How long a stale result takes to fade. Matches the opacity transition in the stylesheet. */
const RESULT_FADE_MS = 200

interface RuleGroupProps {
  rule: Violation
  targetRef: React.RefObject<HTMLDivElement | null>
  onPin?: (target: HTMLElement | null) => void
  onHover?: (target: HTMLElement | null) => void
  pinnedTarget: HTMLElement | null
  /**
   * The rule comes from axe's incomplete bucket, so each node says why it could not be
   * checked rather than what to fix. See {@link uncheckedReasons}.
   */
  unchecked?: boolean
}

/** One axe rule and every node that tripped it, collapsed until opened. */
function RuleGroup({
  rule,
  targetRef,
  onPin,
  onHover,
  pinnedTarget,
  unchecked = false,
}: RuleGroupProps) {
  return (
    <details className={accessibilityCheckerStyles.violation}>
      <summary className={accessibilityCheckerStyles.violationSummary}>
        <div className={accessibilityCheckerStyles.violationHeader}>
          <span className={accessibilityCheckerStyles.violationTitle}>{rule.help}</span>
          <Badge tone={impactTone(rule.impact)}>{rule.impact}</Badge>
          <span className={accessibilityCheckerStyles.nodeCount}>
            {rule.nodes.length} instance{rule.nodes.length !== 1 ? 's' : ''}
          </span>
        </div>
      </summary>
      <div className={accessibilityCheckerStyles.violationDetails}>
        <p className={accessibilityCheckerStyles.description}>{rule.description}</p>
        <div className={accessibilityCheckerStyles.nodes}>
          {rule.nodes.map((node) => {
            // Resolved per render rather than stored: the canvas can re-render under us,
            // and a button that outlines nothing is worse than none.
            const target = resolveTarget(node.target, targetRef.current)
            const isPinned = target !== null && target === pinnedTarget

            return (
              <div
                key={selectorOf(node.target)}
                className={accessibilityCheckerStyles.node}
              >
                <div className={accessibilityCheckerStyles.nodeSelector}>
                  <span className={accessibilityCheckerStyles.nodeSelectorText}>
                    <code>{node.target.join(' > ')}</code>
                  </span>
                  {target && onPin && (
                    <Tooltip
                      label={isPinned ? 'Clear highlight' : 'Highlight in the preview'}
                    >
                      <IconButton
                        icon="Crosshair"
                        className={accessibilityCheckerStyles.locateButton}
                        title={isPinned ? 'Clear highlight' : 'Highlight in the preview'}
                        nativeTooltip={false}
                        active={isPinned}
                        onClick={() => onPin(isPinned ? null : target)}
                        onPointerEnter={() => onHover?.(target)}
                        onPointerLeave={() => onHover?.(null)}
                        onFocus={() => onHover?.(target)}
                        onBlur={() => onHover?.(null)}
                      />
                    </Tooltip>
                  )}
                </div>
                <div className={accessibilityCheckerStyles.nodeMessage}>
                  {unchecked
                    ? uncheckedReasons(node).map((reason) => <p key={reason}>{reason}</p>)
                    : node.failureSummary}
                </div>
              </div>
            )
          })}
        </div>
        <a
          href={rule.helpUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={accessibilityCheckerStyles.helpLink}
        >
          Learn more →
        </a>
      </div>
    </details>
  )
}

/** Maps an axe impact level to the badge tone used to show it. */
export function impactTone(impact: string | null): BadgeTone {
  switch (impact) {
    case 'critical':
      return 'danger'
    case 'serious':
      return 'warning'
    case 'moderate':
      return 'caution'
    case 'minor':
      return 'info'
    default:
      return 'neutral'
  }
}

export function AccessibilityChecker({
  targetRef,
  isEnabled,
  onPin,
  onHover,
  pinnedTarget = null,
  scanKey,
}: AccessibilityCheckerProps) {
  const [violations, setViolations] = useState<Violation[]>([])
  // axe's third bucket: rules it ran but could not reach a verdict on, such as text over
  // a background image or a 1:1 ratio it cannot attribute. Note this is NOT where
  // off-screen contrast goes; `color-contrast` matches on `isVisibleOnScreen`, which
  // excludes those before the rule evaluates, so they land in no bucket at all.
  const [incomplete, setIncomplete] = useState<Violation[]>([])
  /** Whether the canvas overflowed at scan time, so contrast covered only part of it. */
  const [canvasScrolls, setCanvasScrolls] = useState(false)
  const [isExpanded, setIsExpanded] = useState(true)
  const [isScanning, setIsScanning] = useState(false)
  const [lastScanTime, setLastScanTime] = useState<Date | null>(null)
  /** The canvas changed under the results, which are fading out before they are dropped. */
  const [isStale, setIsStale] = useState(false)
  const staleTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  // Contrast is measured from rendered colors, so a theme flip invalidates the last scan.
  // Keyed on the resolved mode rather than the toolbar button, so following the system
  // into dark at sunset re-checks the same way clicking the toggle does. Read off the
  // context, not useTheme(), which throws where there is no provider.
  const resolvedTheme = useContext(ThemeContext)?.resolvedTheme

  // Held in a ref so clearing the pin does not depend on the caller memoizing `onPin`,
  // which would otherwise restart the debounced scan on every render.
  const onPinRef = useRef(onPin)
  useEffect(() => {
    onPinRef.current = onPin
  })

  const runAccessibilityCheck = useCallback(async () => {
    if (!targetRef.current || !isEnabled) return

    // Dropped up front rather than keyed off the new results: a scan re-resolves every
    // selector, so whatever is pinned may be detached by the time it finishes, and
    // watching `violations` for a change would rely on axe handing back a fresh array.
    onPinRef.current?.(null)
    setIsScanning(true)

    try {
      // Loaded on demand: axe-core is ~1MB and only needed once the checker is
      // enabled, so it stays out of the initial bundle as its own chunk.
      const { default: axe } = await import('axe-core')
      const results = await axe.run(targetRef.current)

      // These describe the current canvas, so a fade-out still pending from the last
      // canvas change must not go on to clear them.
      clearTimeout(staleTimer.current)
      setIsStale(false)
      setViolations(results.violations as Violation[])
      // Defaulted because a stubbed axe in tests need not supply every bucket.
      setIncomplete((results.incomplete ?? []) as Violation[])

      // axe matches color-contrast on `isVisibleOnScreen`, which treats anything scrolled
      // outside an overflow ancestor as hidden, so contrast covers only what was on screen.
      const canvas = targetRef.current
      setCanvasScrolls(canvas ? canvas.scrollHeight > canvas.clientHeight + 1 : false)
      setLastScanTime(new Date())
    } catch {
      // Silently fail - accessibility checking is non-critical
    } finally {
      setIsScanning(false)
    }
  }, [targetRef, isEnabled])

  // Results describe one canvas. Once that changes, a leftover count in the header would
  // be describing a preview that is no longer on screen, so drop them. They fade first
  // and unmount once the fade is over, so the header does not blink empty. The pin goes
  // at once: it outlines an element that may already be gone.
  useEffect(() => {
    onPinRef.current?.(null)
    setIsStale(true)

    const timeout = setTimeout(() => {
      setViolations([])
      setIncomplete([])
      setLastScanTime(null)
      setIsStale(false)
    }, RESULT_FADE_MS)
    staleTimer.current = timeout

    return () => clearTimeout(timeout)
  }, [scanKey, isEnabled])

  // Collapsed means the results are off screen, so scanning then is work nobody can see;
  // expanding is what triggers the catch-up. The debounce also gives a theme flip time to
  // travel through the consumer's provider and repaint before axe reads colors back.
  useEffect(() => {
    if (!isEnabled || !isExpanded) return

    const timeout = setTimeout(() => void runAccessibilityCheck(), SCAN_DEBOUNCE_MS)
    return () => clearTimeout(timeout)
  }, [isEnabled, isExpanded, scanKey, resolvedTheme, runAccessibilityCheck])

  // Bound only while the checker is on, so `r` is not swallowed for nothing when it is off.
  useKeyShortcuts({
    [RECHECK_SHORTCUT]: isEnabled ? () => void runAccessibilityCheck() : undefined,
  })

  const countNodes = (rules: Violation[]) =>
    rules.reduce((sum, rule) => sum + rule.nodes.length, 0)

  const totalViolations = countNodes(violations)
  const totalIncomplete = countNodes(incomplete)

  return (
    <div
      {...chromeSurfaceProps(accessibilityCheckerStyles.container)}
      data-open={isEnabled}
      data-expanded={isExpanded}
      aria-hidden={!isEnabled}
    >
      <div className={accessibilityCheckerStyles.header}>
        <button
          type="button"
          className={accessibilityCheckerStyles.toggleButton}
          onClick={() => setIsExpanded(!isExpanded)}
          aria-expanded={isExpanded}
        >
          <Icon name="CaretRight" rotate={isExpanded ? '90' : '270'} size={'sm'} />
          <span className={accessibilityCheckerStyles.title}>Accessibility Check</span>
          {resolvedTheme && (
            <span
              className={accessibilityCheckerStyles.themeLabel}
              title="Contrast results describe the active theme only"
            >
              {resolvedTheme}
            </span>
          )}
          {/* Stays mounted through a scan, dimmed, rather than making way for a
              "scanning" label: most scans are over in a blink, and swapping the status
              out and back for one is a flicker. The re-run icon's spin says a scan is
              running; `aria-busy` says it to assistive tech. */}
          <span
            className={accessibilityCheckerStyles.headerStatus}
            data-scanning={isScanning}
            data-stale={isStale}
            aria-busy={isScanning}
          >
            {violations.length > 0 && (
              <Badge tone="danger">
                {violations.length} issue{violations.length !== 1 ? 's' : ''} (
                {totalViolations} instance
                {totalViolations !== 1 ? 's' : ''})
              </Badge>
            )}
            {/* Only a clean sweep counts as passing. Saying "Passed" next to results
                axe could not reach a verdict on would overstate what was checked. */}
            {violations.length === 0 && incomplete.length === 0 && lastScanTime && (
              <span className={accessibilityCheckerStyles.passedIndicator}>
                <Icon name="Circle" weight="fill" size={'sm'} />
                Passed
              </span>
            )}
            {incomplete.length > 0 && (
              <Badge tone="caution">{totalIncomplete} unchecked</Badge>
            )}
          </span>
        </button>

        <Tooltip label="Re-run accessibility check" shortcut={RECHECK_SHORTCUT}>
          <IconButton
            icon="ArrowsClockwise"
            spin={isScanning}
            onClick={() => void runAccessibilityCheck()}
            title="Re-run accessibility check"
            nativeTooltip={false}
          />
        </Tooltip>
      </div>

      {/* Stays mounted while collapsed so the height has something to animate against.
          `inert` keeps the clipped controls out of the tab order and off screen readers,
          which `overflow: hidden` alone does not do. */}
      {isEnabled && (
        <Scrollable
          className={
            isStale
              ? `${accessibilityCheckerStyles.content} ${accessibilityCheckerStyles.contentStale}`
              : accessibilityCheckerStyles.content
          }
          inert={!isExpanded || isStale}
        >
          {canvasScrolls && lastScanTime && (
            <p className={accessibilityCheckerStyles.scopeNote}>
              Contrast was only measured for the part of the canvas on screen. Scroll the
              rest into view and re-run to check it.
            </p>
          )}

          {violations.length === 0 &&
            incomplete.length === 0 &&
            !isScanning &&
            lastScanTime && (
              <div className={accessibilityCheckerStyles.noViolations}>
                <Icon name="Circle" weight="fill" size={'sm'} />
                <span>No accessibility violations detected!</span>
              </div>
            )}

          {violations.map((rule) => (
            <RuleGroup
              key={rule.id}
              rule={rule}
              targetRef={targetRef}
              onPin={onPin}
              onHover={onHover}
              pinnedTarget={pinnedTarget}
            />
          ))}

          {incomplete.length > 0 && (
            <div className={accessibilityCheckerStyles.section}>
              <h3 className={accessibilityCheckerStyles.sectionHeading}>
                Could not be checked
              </h3>
              <p className={accessibilityCheckerStyles.sectionNote}>
                axe ran these rules but could not reach a verdict. For contrast that
                usually means it could not tell what color sits behind the text: another
                element overlaps it, or the background is an image or a gradient. Each
                element below gives its reason, and needs checking by eye.
              </p>
              {incomplete.map((rule) => (
                <RuleGroup
                  key={rule.id}
                  rule={rule}
                  unchecked
                  targetRef={targetRef}
                  onPin={onPin}
                  onHover={onHover}
                  pinnedTarget={pinnedTarget}
                />
              ))}
            </div>
          )}
        </Scrollable>
      )}
    </div>
  )
}
