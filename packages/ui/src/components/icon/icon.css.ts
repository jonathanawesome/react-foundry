import {
  createVar,
  fallbackVar,
  keyframes,
  recipe,
  themeContract,
} from '@react-foundry/style'

// The svg fills with currentColor, so this is the one knob a parent needs to recolor an
// icon. Set it on a wrapper (hover, active) rather than relying on `color` inheritance,
// which the base below deliberately interrupts with its muted default.
export const iconColor = createVar()

// Only the end is named, so a turn starts from whatever the icon's own rotation is.
const spin = keyframes({
  to: { transform: 'rotate(360deg)' },
})

export const iconClass = recipe({
  base: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: fallbackVar(iconColor, themeContract.colors.textMuted),
    transform: 'rotate(0deg)',
    transition: `all .15s ${themeContract.motion.authentic}`,
  },

  variants: {
    rotate: {
      '90': {
        transform: 'rotate(90deg)',
      },
      '180': {
        transform: 'rotate(180deg)',
      },
      '270': {
        transform: 'rotate(270deg)',
      },
    },
    // Eased per turn rather than linear, so a spin that stops at the end of a turn comes
    // to rest instead of cutting off. Short, because a fast task is over well before one
    // turn is, and the turn should not trail it by much. Left out under reduced motion,
    // where the icon simply stays still.
    spin: {
      true: {
        '@media': {
          '(prefers-reduced-motion: no-preference)': {
            animation: `${spin} 0.5s ${themeContract.motion.authentic} infinite`,
          },
        },
      },
    },
    size: {
      sm: {
        height: themeContract.px[12],
        width: themeContract.px[12],
      },
      md: {
        height: themeContract.px[16],
        width: themeContract.px[16],
      },
    },
  },
})
