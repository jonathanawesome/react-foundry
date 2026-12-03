import { style, themeContract } from '@react-foundry/style'

import { SHELF_WIDTH } from '../../constants'
import { iconColor } from '../icon/icon.css'

export const shelfStyles = {
  overlay: style({
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    background: 'transparent',
    zIndex: 8,
  }),

  shelf: style({
    position: 'fixed',
    zIndex: 9,
    top: 0,
    left: 0,
    bottom: 0,
    width: SHELF_WIDTH,
    maxWidth: '90vw',
    display: 'flex',
    flexDirection: 'column',

    paddingTop: 48,

    background: themeContract.colors.panel,
    borderRight: `1px solid ${themeContract.colors.border}`,

    transform: 'translateX(-100%)',
    transition: `transform 0.3s ${themeContract.motion.authentic}`,

    selectors: {
      '&[data-open="true"]': {
        transform: 'translateX(0)',
      },
    },
  }),

  // Sits in the strip the shelf leaves clear for the floating toolbar, level
  // with the toolbar's own buttons: its top edge plus its border and padding.
  collapse: style({
    position: 'absolute',
    top: 21,
    right: themeContract.px[20],
  }),

  // Rendered by the Scrollable component, which supplies overflow + scrollbar styling.
  content: style({
    flex: 1,
    padding: themeContract.px[20],

    // Animates the jump to the active item, the only scroll set from code here.
    // Wheel and keyboard scrolling are unaffected. The first jump after a load
    // opts out of this from the hook that makes it.
    '@media': {
      '(prefers-reduced-motion: no-preference)': {
        scrollBehavior: 'smooth',
      },
    },
  }),

  sidebar: style({}),

  // The tree nests to arbitrary depth, so indentation comes from nesting the
  // lists rather than from a per-level style. Depth 0 sits flush.
  nodeList: style({
    listStyle: 'none',
    margin: 0,
    padding: 0,

    selectors: {
      '&:not([data-depth="0"])': {
        marginLeft: themeContract.px[12],
      },
    },
  }),

  node: style({
    marginBottom: themeContract.px[2],
  }),

  // The header and, for a group with notes, the link to them. Top-aligned because a
  // label can wrap, and the link belongs beside its first line.
  nodeRow: style({
    display: 'flex',
    alignItems: 'flex-start',
  }),

  nodeHeader: style({
    // Fills the row beside the notes link. `minWidth: 0` lets a long label wrap
    // instead of pushing the link out of the shelf.
    flex: 1,
    minWidth: 0,
    display: 'flex',
    alignItems: 'center',
    gap: themeContract.px[6],
    // Padding gives the hover fill room past the caret and the label. The
    // negative margin takes it back, so the caret stays on the tree's indent
    // grid and only the fill grows.
    padding: `0 ${themeContract.px[6]}`,
    margin: `0 calc(-1 * ${themeContract.px[6]})`,
    borderRadius: themeContract.radii.small,
    // Labels wrap, so the row grows past this floor rather than overflowing it.
    minHeight: themeContract.px[24],
    textAlign: 'left',
    fontSize: themeContract.px[14],
    lineHeight: 1.4,
    fontWeight: 500,
    color: themeContract.colors.textMuted,
    background: 'none',
    border: 'none',
    cursor: 'pointer',
    transition: `color 0.2s ${themeContract.motion.authentic}`,

    ':hover': {
      color: themeContract.colors.textStrong,
      backgroundColor: themeContract.colors.stateHover,
    },

    selectors: {
      '&[data-expanded="true"]': {
        color: themeContract.colors.textStrong,
      },
    },
  }),

  // A 20px square around a 12px icon, the size of a small icon button, centered on
  // the header's 24px first line.
  notesLink: style({
    flexShrink: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: themeContract.px[20],
    height: themeContract.px[20],
    marginTop: themeContract.px[2],
    // The header's fill overhangs the row by its negative margin. This clears that
    // overhang and leaves a sliver between the two hover fills.
    marginLeft: themeContract.px[8],
    borderRadius: themeContract.radii.small,
    transition: `background 0.15s ${themeContract.motion.authentic}`,

    ':hover': {
      background: themeContract.colors.stateHover,
      vars: { [iconColor]: themeContract.colors.textStrong },
    },

    selectors: {
      // On this group's landing screen, the same way a leaf link marks its preview.
      '&[data-active="true"]': {
        background: themeContract.colors.border,
        vars: { [iconColor]: themeContract.colors.textStrong },
      },
    },
  }),

  leafList: style({
    listStyle: 'none',
    margin: 0,
    padding: 0,
    // The caret's 12 plus the header's gap, so a leaf lines up under its
    // folder's label.
    marginLeft: themeContract.px[18],
  }),

  leafLink: style({
    display: 'flex',
    alignItems: 'center',
    minHeight: themeContract.px[24],
    textAlign: 'left',
    border: 'none',
    backgroundColor: 'transparent',
    color: themeContract.colors.textMuted,
    cursor: 'pointer',
    fontSize: themeContract.px[14],
    lineHeight: 1.4,
    transition: `background-color 0.2s ${themeContract.motion.authentic}`,

    ':hover': {
      color: themeContract.colors.textStrong,
    },

    selectors: {
      '&[data-active="true"]': {
        color: themeContract.colors.textStrong,
        fontWeight: 600,
      },
    },
  }),
}
