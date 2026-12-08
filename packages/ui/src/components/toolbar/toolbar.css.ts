import { globalStyle, style, themeContract } from '@react-foundry/style'

/**
 * Matches the toolbar while it is shrunk to its focus toggle: in focus mode, and
 * with neither the pointer nor keyboard focus inside it.
 *
 * Hover and focus both open it, so every control stays one move away by mouse or
 * by Tab. The focus toggle sits first and outside the drawer, so it never moves:
 * the bar grows and shrinks to its right, away from the pointer.
 */
const COLLAPSED = '[data-collapsed="true"]:not(:hover):not(:focus-within)'

/** Matches the shelf and panel's slide, so the chrome moves as one system. */
const DURATION = '0.3s'

const container = style({
  position: 'fixed',
  top: themeContract.px[12],
  left: themeContract.px[12],
  zIndex: 1001,

  display: 'flex',
  alignItems: 'center',
  padding: themeContract.px[8],

  background: themeContract.colors.panel,
  border: `1px solid ${themeContract.colors.border}`,
  borderRadius: themeContract.radii.large,
  boxShadow: themeContract.shadows.wide,

  transition: `opacity ${DURATION} ${themeContract.motion.authentic}`,

  // Dimmed rather than hidden, so it reads as out of the way without becoming
  // something to hunt for.
  selectors: {
    [`&${COLLAPSED}`]: {
      opacity: 0.5,
    },
  },
})

/**
 * Everything but the focus toggle, in a grid track that animates between its
 * content's width and nothing. `grid-template-columns` interpolates between `1fr`
 * and `0fr` where `width` cannot reach `auto`, which is the whole reason for a grid
 * with one column.
 *
 * Faded and hidden rather than clipped. Clipping would cut off the focus ring, which
 * sits 2px outside each button. So the controls overflow the shrinking track and fade
 * out faster than it closes, then go `visibility: hidden` once it has, which takes
 * them out of the tab order as `display: none` would.
 *
 * Each state carries the transition that leads into it. Closing fades first and
 * hides at the end; opening shows at once and fades in once there is room.
 */
const drawer = style({
  display: 'grid',
  gridTemplateColumns: '1fr',
  transition: [
    `grid-template-columns ${DURATION} ${themeContract.motion.authentic}`,
    `opacity 0.2s ${themeContract.motion.authentic} 0.1s`,
    `visibility 0s`,
  ].join(', '),
})

globalStyle(`${container}${COLLAPSED} > ${drawer}`, {
  gridTemplateColumns: '0fr',
  opacity: 0,
  visibility: 'hidden',
  transition: [
    `grid-template-columns ${DURATION} ${themeContract.motion.authentic}`,
    `opacity 0.15s ${themeContract.motion.authentic}`,
    `visibility 0s ${DURATION}`,
  ].join(', '),
})

export const toolbarStyles = {
  // A floating toolbar in the top-left corner: rounded, shadowed, above
  // everything so its shelf-reopen button is always reachable.
  container,

  drawer,

  // The grid item. `minWidth: 0` is what lets the track close: a grid item's automatic
  // minimum is its content's width, which would hold the track open. The spacing lives
  // in here as a flex gap, so none of it survives outside the closed track.
  drawerContent: style({
    minWidth: 0,
    display: 'flex',
    alignItems: 'center',
    gap: themeContract.px[8],
  }),

  // Sets the focus toggle apart, then divides the shelf/panel controls from the
  // view controls.
  separator: style({
    width: '1px',
    height: themeContract.px[16],
    margin: `0 ${themeContract.px[4]}`,
    background: themeContract.colors.border,
  }),

  // The first separator stands in for the gap the bar no longer has between the
  // focus toggle and the drawer. A margin rather than padding on the drawer, since
  // padding would floor the closed track at its own width.
  leadSeparator: style({
    marginLeft: themeContract.px[12],
  }),
}
