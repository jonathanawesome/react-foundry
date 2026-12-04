import { colorWithAlpha, style, themeContract } from '@react-foundry/style'

import { iconColor } from '../icon/icon.css'

/**
 * `top`/`left` stay at 0 on purpose: the component writes the measured rect to
 * `transform` and the size instead. `zIndex` sits below the a11y panel (1000) and the
 * toolbar (1001), since the outline points at the canvas and should never cover
 * foundry's own chrome.
 */
export const highlightOverlayStyles = style({
  position: 'fixed',
  top: 0,
  left: 0,
  zIndex: 999,
  pointerEvents: 'none',

  // A border rather than an outline: the component clips itself to the canvas with
  // `clip-path`, which clips to the border box, and an outline paints outside that box so
  // it would be cut away even when the target is fully visible. `border` keeps the dashed
  // and solid states that `box-shadow` could not express.
  boxSizing: 'border-box',
  borderRadius: themeContract.radii.small,
  border: `2px dashed ${themeContract.colors.accent}`,
  backgroundColor: colorWithAlpha(themeContract.colors.accent, 0.08),

  selectors: {
    // Pinned is the committed state, hover is a preview, so pinned reads louder.
    '&[data-pinned="true"]': {
      borderStyle: 'solid',
      backgroundColor: colorWithAlpha(themeContract.colors.accent, 0.16),
    },
    // A ring is there to show the element's own colors, so it never tints. The
    // component draws it clear of the element; see RING_OFFSET.
    '&[data-variant="ring"]': {
      borderStyle: 'solid',
      backgroundColor: 'transparent',
    },
  },
})

/**
 * The close button beside an outline. It sits outside the box, above its right corner,
 * so it covers none of the element, and takes pointer events back from the overlay,
 * which passes them through. `right` is the line's width, to line up with its outer edge.
 */
export const dismissButtonStyles = style({
  position: 'absolute',
  right: -2,
  bottom: `calc(100% + ${themeContract.px[4]})`,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: themeContract.px[20],
  height: themeContract.px[20],
  borderRadius: themeContract.radii.small,
  border: `1px solid ${themeContract.colors.accent}`,
  // Opaque, unlike the toolbar's flat buttons: this one floats over the consumer's canvas.
  background: themeContract.colors.panel,
  boxShadow: themeContract.shadows.tight,
  cursor: 'pointer',
  pointerEvents: 'auto',
  vars: { [iconColor]: themeContract.colors.textBody },

  ':hover': {
    vars: { [iconColor]: themeContract.colors.textStrong },
  },

  selectors: {
    '[data-dismiss="below"] > &': {
      bottom: 'auto',
      top: `calc(100% + ${themeContract.px[4]})`,
    },
  },
})
