import { globalStyle, keyframes, style, themeContract } from '@react-foundry/style'

const { px } = themeContract

const PANEL_HEIGHT = '40vh'

/**
 * Pinned, not measured, so that collapsing has a definite height to animate to. CSS
 * cannot transition to `auto`, so a header that sized itself to its content would leave
 * the collapse as an instant jump, which is what it used to be.
 */
const HEADER_HEIGHT = '48px'

const fadeIn = keyframes({
  from: { opacity: 0 },
})

// Holds the right-hand status: the issue count, the pass mark, the unchecked count.
// Grouping them means only the group needs pushing right, however many are showing.
const headerStatus = style({
  marginLeft: 'auto',
  display: 'flex',
  alignItems: 'center',
  gap: px[8],

  // Dims while a scan is in flight, since what it shows is about to be replaced. A
  // scan shorter than the transition barely gets the dim started before it reverses,
  // so a quick re-run that changes nothing hardly registers.
  transition: `opacity 0.2s ${themeContract.motion.authentic}`,

  selectors: {
    '&[data-scanning="true"]': {
      opacity: 0.4,
    },
    // The canvas changed, so the result is on its way out. Listed after the scanning
    // dim so it wins if both are set.
    '&[data-stale="true"]': {
      opacity: 0,
    },
  },
})

// A result that was not there before the scan fades in rather than popping. Global
// because the children are Badges and the pass mark, which this file does not style.
globalStyle(`${headerStatus} > *`, {
  animation: `${fadeIn} 0.2s ${themeContract.motion.authentic}`,
})

export const accessibilityCheckerStyles = {
  /**
   * A flow row at the bottom of the canvas column, not an overlay. The shelf and props
   * panel are `position: fixed` but the layout reserves their gutters with padding, so
   * neither covers the canvas; this reserves its own height the same way, by taking part
   * in the column rather than floating above it.
   *
   * Three states, all definite heights so every move between them animates: closed is
   * nothing, open is the header alone, open and expanded is the full panel. The easing
   * and duration match the shelf and props panel slide.
   *
   * `position: relative` only exists to make `zIndex` apply, and keeps the documented
   * order of toolbar (1001) over panel (1000) over highlight overlay (999). It does not
   * create a containing block for `position: fixed` descendants the way a transform would.
   */
  container: style({
    position: 'relative',
    zIndex: 1000,
    flexShrink: 0,
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',

    backgroundColor: themeContract.colors.panel,

    // Border and shadow collapse with the panel. A zero-height element still paints its
    // shadow, so leaving it on would smudge a line across the bottom of a closed canvas.
    height: 0,
    borderTop: `0 solid ${themeContract.colors.border}`,
    transition: [
      `height 0.3s ${themeContract.motion.authentic}`,
      `border-top-width 0.3s ${themeContract.motion.authentic}`,
    ].join(', '),

    selectors: {
      '&[data-open="true"]': {
        height: HEADER_HEIGHT,
        borderTopWidth: '1px',
        boxShadow: themeContract.shadows.tight,
      },
      '&[data-open="true"][data-expanded="true"]': {
        height: PANEL_HEIGHT,
      },
    },
  }),

  // Height is pinned rather than derived from padding, because it is the collapsed height
  // of the whole panel and so has to be a value the container can animate to. Vertical
  // padding is dropped and the row centers instead: with padding, the natural content
  // height (~26px plus 24px of padding plus the border) exceeds 48px and gets clipped.
  header: style({
    height: HEADER_HEIGHT,
    boxSizing: 'border-box',
    flexShrink: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: `0 ${px[16]}`,
    borderBottom: `1px solid ${themeContract.colors.border}`,
    backgroundColor: themeContract.colors.panel,
  }),

  toggleButton: style({
    display: 'flex',
    alignItems: 'center',
    gap: px[8],
    background: 'none',
    border: 'none',
    cursor: 'pointer',
    padding: px[4],
    color: themeContract.colors.textStrong,
    fontSize: px[14],
    fontWeight: 500,
    ':hover': {
      opacity: 0.8,
    },
  }),

  title: style({
    fontWeight: 600,
  }),

  themeLabel: style({
    fontSize: px[12],
    fontWeight: 400,
    color: themeContract.colors.textMuted,
  }),

  headerStatus,

  passedIndicator: style({
    display: 'flex',
    alignItems: 'center',
    gap: px[4],
    color: themeContract.colors.statusSuccess,
    fontSize: px[12],
    fontWeight: 500,
  }),

  // Rendered by the Scrollable component, which supplies overflow + scrollbar styling.
  // `minHeight: 0` lets it shrink inside the column while the panel collapses, instead of
  // holding the panel open at its content height.
  content: style({
    flex: 1,
    minHeight: 0,
    padding: px[16],
    transition: `opacity 0.2s ${themeContract.motion.authentic}`,
  }),

  // Fades the result list out with the header status when the canvas changes.
  contentStale: style({
    opacity: 0,
  }),

  noViolations: style({
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: px[8],
    padding: px[32],
    color: themeContract.colors.statusSuccess,
    fontSize: px[14],
  }),

  scopeNote: style({
    margin: `0 0 ${px[16]}`,
    padding: `${px[8]} ${px[12]}`,
    borderRadius: themeContract.radii.medium,
    border: `1px solid ${themeContract.colors.border}`,
    fontSize: px[12],
    lineHeight: 1.5,
    color: themeContract.colors.textMuted,
  }),

  // Separates the "could not be checked" group from the violations above it.
  section: style({
    marginTop: px[24],
    paddingTop: px[16],
    borderTop: `1px solid ${themeContract.colors.border}`,
  }),

  sectionHeading: style({
    margin: `0 0 ${px[4]}`,
    fontSize: px[14],
    fontWeight: 600,
    color: themeContract.colors.textStrong,
  }),

  sectionNote: style({
    margin: `0 0 ${px[12]}`,
    fontSize: px[12],
    lineHeight: 1.5,
    color: themeContract.colors.textMuted,
  }),

  violation: style({
    marginBottom: px[12],
    border: `1px solid ${themeContract.colors.border}`,
    borderRadius: themeContract.radii.large,
    overflow: 'hidden',
  }),

  violationSummary: style({
    cursor: 'pointer',
    padding: px[12],
    backgroundColor: themeContract.colors.panel,
    ':hover': {
      backgroundColor: themeContract.colors.stateHover,
    },
    '::marker': {
      content: '""',
    },
  }),

  violationHeader: style({
    display: 'flex',
    alignItems: 'center',
    gap: px[8],
  }),

  violationTitle: style({
    flex: 1,
    fontWeight: 500,
    fontSize: px[14],
  }),

  nodeCount: style({
    fontSize: px[12],
    color: themeContract.colors.textBody,
  }),

  violationDetails: style({
    padding: px[16],
    backgroundColor: themeContract.colors.panel,
  }),

  description: style({
    marginBottom: px[16],
    fontSize: px[12],
    color: themeContract.colors.textBody,
    lineHeight: 1.5,
  }),

  nodes: style({
    display: 'flex',
    flexDirection: 'column',
    gap: px[12],
    marginBottom: px[16],
  }),

  node: style({
    padding: px[12],
    backgroundColor: themeContract.colors.panel,
    borderRadius: themeContract.radii.medium,
    border: `1px solid ${themeContract.colors.border}`,
  }),

  nodeSelector: style({
    display: 'flex',
    alignItems: 'center',
    gap: px[8],
    marginBottom: px[8],
    fontSize: px[12],
    fontFamily: themeContract.fonts.mono,
    color: themeContract.colors.textStrong,
  }),

  // `minWidth: 0` or the flex child refuses to shrink below its content width and pushes
  // the locate button out of the row instead of scrolling.
  nodeSelectorText: style({
    flex: 1,
    minWidth: 0,
    overflowX: 'auto',
  }),

  locateButton: style({
    flexShrink: 0,
  }),

  nodeMessage: style({
    fontSize: px[12],
    color: themeContract.colors.textBody,
    lineHeight: 1.4,
  }),

  helpLink: style({
    display: 'inline-flex',
    alignItems: 'center',
    fontSize: px[12],
    color: themeContract.colors.accent,
    textDecoration: 'none',
    ':hover': {
      textDecoration: 'underline',
    },
  }),
}
