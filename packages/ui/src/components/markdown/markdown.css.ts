import { globalStyle, style, themeContract } from '@react-foundry/style'

const c = themeContract.colors
const px = themeContract.px

/**
 * The prose container. Everything inside it is HTML the markdown parser wrote, with no
 * class names to hang a style on, so the elements are reached from here with
 * `globalStyle`. Every rule is scoped under this class and so cannot leak.
 *
 * These sit on top of foundry's chrome resets, which zero every margin and padding and
 * strip list markers. That is why each element below states its own spacing.
 */
const root = style({
  color: c.textBody,
  fontSize: px[14],
  lineHeight: 1.6,
  overflowWrap: 'break-word',
})

const within = (selectors: string) =>
  selectors
    .split(',')
    .map((selector) => `${root} ${selector.trim()}`)
    .join(', ')

// ── Rhythm ─────────────────────────────────────────────────────────────────────
// One rule spaces every block from the one before it, so no element needs to know what
// it follows, and the first block sits flush with the top of the container.

globalStyle(`${root} > * + *`, {
  marginTop: px[16],
})

// ── Headings ───────────────────────────────────────────────────────────────────

globalStyle(within('h1, h2, h3, h4, h5, h6'), {
  color: c.textStrong,
  fontWeight: 600,
  lineHeight: 1.25,
})

// More room above a heading than below it, so it reads as belonging to what follows.
globalStyle(`${root} > * + :is(h1, h2, h3, h4, h5, h6)`, {
  marginTop: px[32],
})

globalStyle(within('h1'), { fontSize: px[32] })
globalStyle(within('h2'), {
  fontSize: px[24],
  paddingBottom: px[8],
  borderBottom: `1px solid ${c.border}`,
})
globalStyle(within('h3'), { fontSize: px[20] })
globalStyle(within('h4'), { fontSize: px[16] })
globalStyle(within('h5'), { fontSize: px[14] })
globalStyle(within('h6'), { fontSize: px[14], color: c.textMuted })

// ── Inline ─────────────────────────────────────────────────────────────────────

globalStyle(within('a'), {
  color: c.accent,
  textDecoration: 'underline',
  textUnderlineOffset: '2px',
})

globalStyle(within('a:hover'), {
  textDecorationThickness: '2px',
})

globalStyle(within('strong'), {
  color: c.textStrong,
  fontWeight: 600,
})

globalStyle(within('del'), {
  color: c.textMuted,
})

globalStyle(within(':not(pre) > code'), {
  padding: `${px[2]} ${px[4]}`,
  borderRadius: themeContract.radii.small,
  backgroundColor: c.stateHover,
  color: c.textStrong,
  fontSize: '0.9em',
})

globalStyle(within('kbd'), {
  padding: `${px[2]} ${px[6]}`,
  border: `1px solid ${c.border}`,
  borderBottomWidth: '2px',
  borderRadius: themeContract.radii.small,
  backgroundColor: c.panel,
  color: c.textStrong,
  fontSize: '0.85em',
})

// ── Lists ──────────────────────────────────────────────────────────────────────

globalStyle(within('ul, ol'), {
  paddingLeft: px[24],
})

globalStyle(within('ul'), { listStyle: 'disc' })
globalStyle(within('ul ul'), { listStyle: 'circle' })
globalStyle(within('ul ul ul'), { listStyle: 'square' })
globalStyle(within('ol'), { listStyle: 'decimal' })
globalStyle(within('ol ol'), { listStyle: 'lower-alpha' })
globalStyle(within('ol ol ol'), { listStyle: 'lower-roman' })

globalStyle(within('li + li, li > ul, li > ol'), {
  marginTop: px[4],
})

// A list item with several paragraphs gets them spaced like any other blocks.
globalStyle(within('li > * + p, li > p + *'), {
  marginTop: px[8],
})

globalStyle(within('li::marker'), {
  color: c.textMuted,
})

// A task item carries its own checkbox, so the bullet would be a second marker. The
// parser always writes the box disabled, and foundry's reset already dims it.
globalStyle(within('li:has(> input[type="checkbox"])'), {
  listStyle: 'none',
  marginLeft: `calc(${px[20]} * -1)`,
})

globalStyle(within('li > input[type="checkbox"]'), {
  marginRight: px[8],
  verticalAlign: 'middle',
})

// ── Blocks ─────────────────────────────────────────────────────────────────────

globalStyle(within('blockquote'), {
  paddingLeft: px[16],
  borderLeft: `3px solid ${c.border}`,
  color: c.textMuted,
})

globalStyle(within('blockquote > * + *'), {
  marginTop: px[8],
})

globalStyle(within('pre'), {
  padding: px[16],
  border: `1px solid ${c.border}`,
  borderRadius: themeContract.radii.medium,
  backgroundColor: c.panel,
  color: c.textStrong,
  fontSize: px[12],
  lineHeight: 1.5,
  // Long lines scroll inside the block; wrapping would break the indentation that
  // code depends on to be read.
  overflowX: 'auto',
})

globalStyle(within('hr'), {
  height: 0,
  border: 'none',
  borderTop: `1px solid ${c.border}`,
})

// `fit-content` with a max width lets a narrow table keep its natural size while a wide
// one scrolls within the prose column instead of pushing the page sideways. That needs
// `display: block`, since a table element will not scroll.
globalStyle(within('table'), {
  display: 'block',
  width: 'fit-content',
  maxWidth: '100%',
  overflowX: 'auto',
})

globalStyle(within('th, td'), {
  padding: `${px[6]} ${px[12]}`,
  border: `1px solid ${c.border}`,
  textAlign: 'left',
  verticalAlign: 'top',
})

// The parser writes a column's alignment as an attribute, which the rule above would
// otherwise flatten.
globalStyle(within('th[align="center"], td[align="center"]'), { textAlign: 'center' })
globalStyle(within('th[align="right"], td[align="right"]'), { textAlign: 'right' })

globalStyle(within('th'), {
  backgroundColor: c.stateHover,
  color: c.textStrong,
  fontWeight: 600,
})

globalStyle(within('img'), {
  borderRadius: themeContract.radii.medium,
})

globalStyle(within('details'), {
  padding: `${px[8]} ${px[12]}`,
  border: `1px solid ${c.border}`,
  borderRadius: themeContract.radii.medium,
})

globalStyle(within('summary'), {
  color: c.textStrong,
  fontWeight: 600,
  cursor: 'pointer',
})

globalStyle(within('details[open] > summary'), {
  marginBottom: px[8],
})

export const markdownStyles = { root }
