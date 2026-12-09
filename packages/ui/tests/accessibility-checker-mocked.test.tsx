import { createPreview } from '@react-foundry/core'
import { ThemeContext } from '@react-foundry/style'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRef } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  AccessibilityChecker,
  RECHECK_SHORTCUT,
} from '../src/components/accessibility-checker/accessibility-checker'
import { Preview } from '../src/components/preview/preview'
import { TOOLBAR_SHORTCUTS } from '../src/components/toolbar/toolbar-shortcuts'
import { useUIStore } from '../src/state'
import { renderWithRouter } from './test-utils'

// Everything here needs controlled violations, so axe is mocked. That is why it lives
// apart from accessibility-checker.test.tsx, whose slowest test needs the real axe.
const run = vi.fn()
vi.mock('axe-core', () => ({ default: { run: () => run() } }))

function node(target: string[]) {
  return { html: '<img />', target, any: [], all: [], none: [], failureSummary: 'why' }
}

const LOCATE = 'Highlight in the preview'
const CLEAR = 'Clear highlight'

const preview = createPreview(() => (
  <div>
    {/* oxlint-disable-next-line jsx-a11y/alt-text -- the violations here are fabricated anyway */}
    <img className="first" src="a.png" />
    {/* oxlint-disable-next-line jsx-a11y/alt-text -- the violations here are fabricated anyway */}
    <img className="second" src="b.png" />
  </div>
))

/** Renders the canvas with the checker on, and waits out its 500ms scan debounce. */
async function renderScanned() {
  const result = await renderWithRouter(<Preview preview={preview} />)
  await waitFor(
    () => expect(screen.getAllByRole('button', { name: LOCATE })).toHaveLength(2),
    {
      timeout: 3000,
    }
  )
  return result
}

const overlay = () => document.querySelector('[data-foundry-highlight]')

describe('locate button', () => {
  beforeEach(() => {
    useUIStore.setState({ isAccessibilityEnabled: true, isShelfOpen: false })
    run.mockResolvedValue({
      violations: [
        {
          id: 'image-alt',
          impact: 'critical',
          description: 'Images must have alternate text',
          help: 'Images must have alternate text',
          helpUrl: 'https://dequeuniversity.com/rules/axe/4.11/image-alt',
          nodes: [node(['.first']), node(['.second']), node(['.gone'])],
        },
      ],
    })
  })

  // Three violating nodes, but only two of them exist in the canvas. A button that
  // outlines nothing is worse than no button.
  it('renders one per resolvable node and none for the rest', async () => {
    await renderScanned()

    expect(screen.getAllByRole('button', { name: LOCATE })).toHaveLength(2)
  })

  it('pins on click and unpins on a second click', async () => {
    await renderScanned()
    const [first] = screen.getAllByRole('button', { name: LOCATE })

    await userEvent.click(first)
    expect(screen.getByRole('button', { name: CLEAR })).toHaveAttribute(
      'aria-pressed',
      'true'
    )
    expect(overlay()).toHaveAttribute('data-pinned', 'true')

    const pinned = screen.getByRole('button', { name: CLEAR })
    await userEvent.click(pinned)
    expect(screen.queryByRole('button', { name: CLEAR })).not.toBeInTheDocument()

    // The pointer never left the button, so unpinning drops back to a hover preview
    // rather than clearing the overlay outright.
    expect(overlay()).toHaveAttribute('data-pinned', 'false')
    await userEvent.unhover(pinned)
    expect(overlay()).not.toBeInTheDocument()
  })

  it('moves the pin when a second node is clicked', async () => {
    await renderScanned()

    await userEvent.click(screen.getAllByRole('button', { name: LOCATE })[0])
    await userEvent.click(screen.getByRole('button', { name: LOCATE }))

    // Exactly one pinned button, and it is no longer the first.
    const pinned = screen.getByRole('button', { name: CLEAR })
    expect(pinned).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getAllByRole('button', { name: LOCATE })).toHaveLength(1)
    expect(pinned).not.toBe(screen.getAllByRole('button', { name: LOCATE })[0])
  })

  // Hover is a preview of the pin, so it draws a fainter overlay and leaves no pressed
  // state behind once the pointer moves away.
  it('previews on hover without pinning', async () => {
    await renderScanned()
    const [first] = screen.getAllByRole('button', { name: LOCATE })

    await userEvent.hover(first)
    expect(overlay()).toHaveAttribute('data-pinned', 'false')
    expect(first).toHaveAttribute('aria-pressed', 'false')

    await userEvent.unhover(first)
    expect(overlay()).not.toBeInTheDocument()
  })

  // A link can outline part of a preview with `?_highlight=<selector>`. A pin outranks
  // it and removes the param, so the URL and the canvas keep agreeing.
  it('replaces a highlight read off the URL, and drops its param', async () => {
    const { router } = await renderWithRouter(
      <Preview preview={preview} />,
      '/Media/Image?_highlight=img'
    )
    await waitFor(
      () => expect(screen.getAllByRole('button', { name: LOCATE })).toHaveLength(2),
      { timeout: 3000 }
    )
    // Scans call onPin(null) on the way in, which must not dismiss the link's outline.
    expect(document.querySelectorAll('[data-foundry-highlight]')).toHaveLength(2)

    await userEvent.click(screen.getAllByRole('button', { name: LOCATE })[0])

    await waitFor(() =>
      expect(document.querySelectorAll('[data-foundry-highlight]')).toHaveLength(1)
    )
    expect(router.state.location.search).toEqual({})

    // Unpinning does not bring the link's outline back: the param is gone.
    const pinned = screen.getByRole('button', { name: CLEAR })
    await userEvent.click(pinned)
    await userEvent.unhover(pinned)
    expect(overlay()).not.toBeInTheDocument()
  })

  it('drops the pin on a rescan, which invalidates every resolved element', async () => {
    await renderScanned()

    await userEvent.click(screen.getAllByRole('button', { name: LOCATE })[0])
    expect(overlay()).toBeInTheDocument()

    await userEvent.click(
      screen.getByRole('button', { name: 'Re-run accessibility check' })
    )

    await waitFor(() => expect(overlay()).not.toBeInTheDocument())
  })
})

/**
 * Drives the checker directly, so `scanKey` and the theme can be changed without a
 * navigation or a real ThemeProvider.
 */
function Checker({
  scanKey = 'a',
  theme = 'light',
}: {
  scanKey?: string
  theme?: 'light' | 'dark'
}) {
  const ref = useRef<HTMLDivElement>(null)
  return (
    <ThemeContext.Provider value={{ theme, resolvedTheme: theme, setTheme: () => {} }}>
      <div ref={ref}>
        {/* oxlint-disable-next-line jsx-a11y/alt-text -- the violation is fabricated by the mock */}
        <img className="first" src="a.png" />
      </div>
      {/* onPin is wired but inert: locate buttons only render when a handler exists, and
          these tests assert on their presence rather than on the highlight itself. */}
      <AccessibilityChecker
        targetRef={ref}
        isEnabled
        scanKey={scanKey}
        onPin={() => {}}
      />
    </ThemeContext.Provider>
  )
}

const collapse = () => userEvent.click(screen.getByRole('button', { expanded: true }))
const expand = () => userEvent.click(screen.getByRole('button', { expanded: false }))

// axe's third bucket: rules it ran but could not reach a verdict on, such as contrast for
// text over an image. Dropping it would let a thin report look like a clean one. Off-screen
// contrast is not in here: axe excludes those elements before the rule runs.
describe('incomplete results', () => {
  const rule = (id: string, selector: string) => ({
    id,
    impact: 'serious',
    description: `${id} description`,
    help: `${id} help`,
    helpUrl: `https://dequeuniversity.com/rules/axe/4.11/${id}`,
    nodes: [node([selector])],
  })

  beforeEach(() => {
    run.mockClear()
  })

  it('lists them under their own heading, with locate buttons', async () => {
    run.mockResolvedValue({
      violations: [],
      incomplete: [rule('color-contrast', '.first')],
    })
    render(<Checker />)

    expect(
      await screen.findByText('Could not be checked', {}, { timeout: 3000 })
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: LOCATE })).toBeInTheDocument()
  })

  // axe wraps every reason in "Fix any of the following", which is wrong for a node it
  // never reached a verdict on: there is nothing to fix, only something it could not see.
  it('gives each node its reason, without the failure template', async () => {
    const reason =
      "Element's background color could not be determined because it is overlapped by another element"
    const unchecked = rule('color-contrast', '.first')
    unchecked.nodes = [
      {
        ...node(['.first']),
        any: [{ id: 'color-contrast', message: reason }] as never[],
        failureSummary: `Fix any of the following:\n  ${reason}`,
      },
    ]
    run.mockResolvedValue({ violations: [], incomplete: [unchecked] })
    render(<Checker />)

    expect(await screen.findByText(reason, {}, { timeout: 3000 })).toBeInTheDocument()
    expect(screen.queryByText(/Fix any of the following/)).not.toBeInTheDocument()
  })

  // The note once blamed off-screen elements, which axe never puts in this bucket: it
  // excludes them before the rule runs. The scroll note covers those instead.
  it('explains the bucket without blaming off-screen elements', async () => {
    run.mockResolvedValue({
      violations: [],
      incomplete: [rule('color-contrast', '.first')],
    })
    render(<Checker />)

    const note = await screen.findByText(
      /could not reach a verdict/,
      {},
      { timeout: 3000 }
    )
    expect(note).toHaveTextContent(/overlaps it/)
    expect(note).not.toHaveTextContent(/off screen|into view/)
  })

  // "Passed" beside results axe never reached a verdict on would overstate the scan.
  it('withholds the pass mark and counts them in the header', async () => {
    run.mockResolvedValue({
      violations: [],
      incomplete: [rule('color-contrast', '.first')],
    })
    render(<Checker />)

    expect(
      await screen.findByText(/1 unchecked/, {}, { timeout: 3000 })
    ).toBeInTheDocument()
    expect(screen.queryByText('Passed')).not.toBeInTheDocument()
  })

  it('still passes when both buckets are empty', async () => {
    run.mockResolvedValue({ violations: [], incomplete: [] })
    render(<Checker />)

    expect(await screen.findByText('Passed', {}, { timeout: 3000 })).toBeInTheDocument()
  })
})

describe('scan triggers', () => {
  beforeEach(() => {
    run.mockClear()
    run.mockResolvedValue({
      violations: [
        {
          id: 'image-alt',
          impact: 'critical',
          description: 'Images must have alternate text',
          help: 'Images must have alternate text',
          helpUrl: 'https://dequeuniversity.com/rules/axe/4.11/image-alt',
          nodes: [node(['.first'])],
        },
      ],
    })
  })

  const scanned = (times: number) =>
    waitFor(() => expect(run).toHaveBeenCalledTimes(times), { timeout: 3000 })

  it('rescans when the canvas changes', async () => {
    const { rerender } = render(<Checker scanKey="a" />)
    await scanned(1)

    rerender(<Checker scanKey="b" />)

    await scanned(2)
  })

  // Contrast is measured from rendered colors, so the previous results are stale the
  // moment the mode flips, however the flip was triggered.
  it('rescans when the resolved theme changes', async () => {
    const { rerender } = render(<Checker theme="light" />)
    await scanned(1)

    rerender(<Checker theme="dark" />)

    await scanned(2)
  })

  // Proving a negative, so the debounce has to be given time to fire and not.
  it('does not scan while collapsed', async () => {
    const { rerender } = render(<Checker scanKey="a" />)
    await scanned(1)

    await collapse()
    rerender(<Checker scanKey="b" />)
    await new Promise((resolve) => setTimeout(resolve, 900))

    expect(run).toHaveBeenCalledTimes(1)
  })

  it('catches up on the scan it skipped when expanded again', async () => {
    render(<Checker scanKey="a" />)
    await scanned(1)

    await collapse()
    await expand()

    await scanned(2)
  })

  // Collapsing hides the detail, but the header count still describes the canvas on
  // screen, so blanking it would read as "no issues" rather than "not shown".
  it('keeps the last count in the header while collapsed', async () => {
    render(<Checker scanKey="a" />)
    await screen.findByText(/1 issue/, {}, { timeout: 3000 })

    await collapse()

    expect(screen.getByText(/1 issue/)).toBeInTheDocument()
  })

  // The old result describes a canvas that is gone, but vanishing in one frame reads
  // as a glitch, so it is marked stale to fade and only then removed.
  it('fades the old result out before dropping it when the canvas changes', async () => {
    const { rerender } = render(<Checker scanKey="a" />)
    const count = await screen.findByText(/1 issue/, {}, { timeout: 3000 })
    // The next scan never lands, so nothing but the clear can remove the count.
    run.mockReturnValue(new Promise(() => {}))

    rerender(<Checker scanKey="b" />)

    expect(count).toBeInTheDocument()
    expect(count.closest('[data-stale]')).toHaveAttribute('data-stale', 'true')
    await waitFor(() => expect(screen.queryByText(/1 issue/)).not.toBeInTheDocument())
  })

  it('keeps a result that lands while the old one is still fading', async () => {
    const { rerender } = render(<Checker scanKey="a" />)
    await scanned(1)

    rerender(<Checker scanKey="b" />)
    await userEvent.click(
      screen.getByRole('button', { name: 'Re-run accessibility check' })
    )
    await scanned(2)
    // Past the fade, which would have cleared it, and short of the debounced scan,
    // which would have put it back.
    await new Promise((resolve) => setTimeout(resolve, 300))

    const count = screen.getByText(/1 issue/)
    expect(count.closest('[data-stale]')).toHaveAttribute('data-stale', 'false')
  })
})

describe('re-running from the keyboard', () => {
  beforeEach(() => {
    run.mockReset()
    run.mockResolvedValue({ violations: [], incomplete: [] })
  })

  const Harness = ({ isEnabled = true }: { isEnabled?: boolean }) => {
    const ref = useRef<HTMLDivElement>(null)
    return (
      <>
        <div ref={ref}>
          <input aria-label="a preview's own field" />
        </div>
        <AccessibilityChecker targetRef={ref} isEnabled={isEnabled} />
      </>
    )
  }

  /** Waits out the scan the checker queues on mount, so later calls are the key's. */
  async function renderSettled(isEnabled = true) {
    render(<Harness isEnabled={isEnabled} />)
    if (isEnabled) {
      await waitFor(() => expect(run).toHaveBeenCalledTimes(1), { timeout: 3000 })
    }
    run.mockClear()
  }

  // The point of the key: the pointer stays where it is, so a state it is holding
  // open is still on the canvas when axe reads it.
  it('scans again on r, without the pointer leaving the preview', async () => {
    await renderSettled()
    await userEvent.keyboard(RECHECK_SHORTCUT)

    await waitFor(() => expect(run).toHaveBeenCalledTimes(1))
  })

  it('leaves r alone while the checker is off', async () => {
    await renderSettled(false)
    await userEvent.keyboard(RECHECK_SHORTCUT)

    expect(run).not.toHaveBeenCalled()
  })

  it('leaves an r typed into the preview alone', async () => {
    await renderSettled()
    await userEvent.type(screen.getByLabelText("a preview's own field"), 'rr')

    expect(screen.getByLabelText("a preview's own field")).toHaveValue('rr')
    expect(run).not.toHaveBeenCalled()
  })

  it('names the shortcut on the button', async () => {
    await renderSettled()
    await userEvent.hover(
      screen.getByRole('button', { name: 'Re-run accessibility check' })
    )

    expect(screen.getByText(RECHECK_SHORTCUT).tagName).toBe('KBD')
  })

  // Both listeners sit on the window, so a shared key would fire both.
  it('does not share a key with the toolbar', () => {
    expect(Object.values(TOOLBAR_SHORTCUTS)).not.toContain(RECHECK_SHORTCUT)
  })
})
