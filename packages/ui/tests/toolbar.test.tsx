import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { Toolbar } from '../src/components/toolbar/toolbar'
import { useUIStore } from '../src/state'

const setTheme = vi.fn()
let theme = 'system'
let resolvedTheme = 'light'

vi.mock('@react-foundry/style', async () => {
  const actual = await vi.importActual('@react-foundry/style')
  return { ...actual, useTheme: () => ({ theme, resolvedTheme, setTheme }) }
})

describe('Toolbar', () => {
  beforeEach(() => {
    setTheme.mockClear()
    theme = 'system'
    resolvedTheme = 'light'
    useUIStore.setState({
      isAccessibilityEnabled: false,
      isShelfOpen: true,
      isPanelOpen: true,
      focusSnapshot: null,
      expandedNodes: [],
    })
  })

  it('toggles the shelf open and closed', async () => {
    render(<Toolbar />)
    const toggle = screen.getByLabelText('Toggle Component List')

    await userEvent.click(toggle)
    expect(useUIStore.getState().isShelfOpen).toBe(false)

    await userEvent.click(toggle)
    expect(useUIStore.getState().isShelfOpen).toBe(true)
  })

  it('toggles the controls panel open and closed', async () => {
    render(<Toolbar />)
    const toggle = screen.getByLabelText('Toggle Controls Panel')

    await userEvent.click(toggle)
    expect(useUIStore.getState().isPanelOpen).toBe(false)

    await userEvent.click(toggle)
    expect(useUIStore.getState().isPanelOpen).toBe(true)
  })

  it('enters and leaves focus mode', async () => {
    render(<Toolbar />)

    await userEvent.click(screen.getByLabelText('Enter Focus Mode'))
    expect(useUIStore.getState().isShelfOpen).toBe(false)
    expect(useUIStore.getState().isPanelOpen).toBe(false)

    await userEvent.click(screen.getByLabelText('Exit Focus Mode'))
    expect(useUIStore.getState().isShelfOpen).toBe(true)
    expect(useUIStore.getState().isPanelOpen).toBe(true)
  })

  // The styles shrink the bar on this attribute; jsdom applies no CSS, so the
  // attribute and the order the styles rely on are what can be checked here.
  describe('collapsing in focus mode', () => {
    it('marks the bar collapsed only in focus mode', async () => {
      const { container } = render(<Toolbar />)
      const bar = container.firstElementChild

      expect(bar).toHaveAttribute('data-collapsed', 'false')

      await userEvent.keyboard('f')
      expect(bar).toHaveAttribute('data-collapsed', 'true')
    })

    // Collapsing keeps the first control, so the focus toggle must be it, outside
    // the drawer that closes.
    it('puts the focus toggle first', () => {
      const { container } = render(<Toolbar />)

      expect(container.firstElementChild?.firstElementChild).toContainElement(
        screen.getByLabelText('Enter Focus Mode')
      )
    })
  })

  describe('opening the preview in a new tab', () => {
    const open = vi.fn()

    beforeEach(() => {
      open.mockClear()
      vi.stubGlobal('open', open)
      window.history.replaceState(null, '', '/Forms/Button?variant=danger')
    })

    afterEach(() => {
      vi.unstubAllGlobals()
      window.history.replaceState(null, '', '/')
    })

    const opened = () => new URL(open.mock.calls[0]![0] as string)

    it('opens the current URL without chrome, keeping its control values', async () => {
      render(<Toolbar hasPreview />)
      await userEvent.click(screen.getByLabelText('Open Preview in New Tab'))

      expect(open).toHaveBeenCalledTimes(1)
      expect(opened().pathname).toBe('/Forms/Button')
      expect(opened().searchParams.get('_chrome')).toBe('false')
      expect(opened().searchParams.get('variant')).toBe('danger')
    })

    // A new tab, and one that cannot reach back into this one.
    it('opens a new tab with no opener', async () => {
      render(<Toolbar hasPreview />)
      await userEvent.click(screen.getByLabelText('Open Preview in New Tab'))

      expect(open).toHaveBeenCalledWith(expect.any(String), '_blank', 'noopener')
    })

    it('opens on o', async () => {
      render(<Toolbar hasPreview />)
      await userEvent.keyboard('o')

      expect(opened().searchParams.get('_chrome')).toBe('false')
    })

    it('is disabled with no preview on the canvas', () => {
      render(<Toolbar />)

      expect(screen.getByLabelText('Open Preview in New Tab')).toBeDisabled()
    })

    // The shortcut does not go through the button, so `disabled` alone would not stop it.
    it('ignores o with no preview on the canvas', async () => {
      render(<Toolbar />)
      await userEvent.keyboard('o')

      expect(open).not.toHaveBeenCalled()
    })

    it('names itself and its shortcut on hover', async () => {
      render(<Toolbar hasPreview />)
      await userEvent.hover(screen.getByLabelText('Open Preview in New Tab'))

      expect(screen.getByText('Open Preview in New Tab')).toBeInTheDocument()
      expect(screen.getByText('o').tagName).toBe('KBD')
    })
  })

  it('toggles accessibility', async () => {
    render(<Toolbar />)
    await userEvent.click(screen.getByLabelText('Enable Accessibility Check'))

    expect(useUIStore.getState().isAccessibilityEnabled).toBe(true)
  })

  describe('active state', () => {
    it('marks the shelf and panel toggles active when open', () => {
      useUIStore.setState({ isShelfOpen: true, isPanelOpen: true })
      render(<Toolbar />)

      expect(screen.getByLabelText('Toggle Component List')).toHaveAttribute(
        'data-active',
        'true'
      )
      expect(screen.getByLabelText('Toggle Controls Panel')).toHaveAttribute(
        'data-active',
        'true'
      )
    })

    it('marks the shelf and panel toggles inactive when closed', () => {
      useUIStore.setState({ isShelfOpen: false, isPanelOpen: false })
      render(<Toolbar />)

      expect(screen.getByLabelText('Toggle Component List')).toHaveAttribute(
        'data-active',
        'false'
      )
      expect(screen.getByLabelText('Toggle Controls Panel')).toHaveAttribute(
        'data-active',
        'false'
      )
    })

    it('marks the accessibility toggle active when enabled', () => {
      useUIStore.setState({ isAccessibilityEnabled: true })
      render(<Toolbar />)

      expect(screen.getByLabelText('Disable Accessibility Check')).toHaveAttribute(
        'data-active',
        'true'
      )
    })

    it('marks the focus toggle active in focus mode', () => {
      useUIStore.setState({
        focusSnapshot: {
          isShelfOpen: true,
          isPanelOpen: true,
          isAccessibilityEnabled: false,
        },
      })
      render(<Toolbar />)

      expect(screen.getByLabelText('Exit Focus Mode')).toHaveAttribute(
        'data-active',
        'true'
      )
    })

    // The theme switcher has no on/off state, so it never carries one.
    it('leaves the theme switcher without an active state', () => {
      render(<Toolbar />)

      expect(screen.getByLabelText('Toggle Theme')).not.toHaveAttribute(
        'data-active',
        'true'
      )
    })
  })

  it('reflects accessibility being on in the button label', () => {
    useUIStore.setState({ isAccessibilityEnabled: true })
    render(<Toolbar />)

    expect(screen.getByLabelText('Disable Accessibility Check')).toBeInTheDocument()
  })

  describe('tooltips', () => {
    // The custom tooltip replaces the browser's; both would stack on hover.
    it('leaves the native tooltip off', () => {
      render(<Toolbar />)

      expect(screen.getByLabelText('Toggle Theme')).not.toHaveAttribute('title')
    })

    it('names the control and its shortcut on hover', async () => {
      render(<Toolbar />)
      await userEvent.hover(screen.getByLabelText('Toggle Theme'))

      expect(screen.getByText('Toggle Theme')).toBeInTheDocument()
      expect(screen.getByText('t').tagName).toBe('KBD')
    })

    it('describes every control', async () => {
      const expected = [
        ['Toggle Component List', 's'],
        ['Toggle Controls Panel', 'p'],
        ['Enter Focus Mode', 'f'],
        ['Toggle Theme', 't'],
        ['Enable Accessibility Check', 'a'],
      ]

      for (const [label, key] of expected) {
        const { unmount } = render(<Toolbar />)
        await userEvent.hover(screen.getByLabelText(label))

        expect(screen.getByText(label)).toBeInTheDocument()
        expect(screen.getByText(key).tagName).toBe('KBD')
        unmount()
      }
    })
  })

  describe('keyboard shortcuts', () => {
    it('toggles the shelf on s', async () => {
      render(<Toolbar />)
      await userEvent.keyboard('s')

      expect(useUIStore.getState().isShelfOpen).toBe(false)
    })

    it('toggles the controls panel on p', async () => {
      render(<Toolbar />)
      await userEvent.keyboard('p')

      expect(useUIStore.getState().isPanelOpen).toBe(false)
    })

    it('enters focus mode on f, and leaves it on f', async () => {
      render(<Toolbar />)

      await userEvent.keyboard('f')
      expect(useUIStore.getState().isShelfOpen).toBe(false)

      await userEvent.keyboard('f')
      expect(useUIStore.getState().isShelfOpen).toBe(true)
    })

    it('toggles the theme on t', async () => {
      render(<Toolbar />)
      await userEvent.keyboard('t')

      expect(setTheme).toHaveBeenCalledWith('dark')
    })

    it('toggles accessibility on a', async () => {
      render(<Toolbar />)
      await userEvent.keyboard('a')

      expect(useUIStore.getState().isAccessibilityEnabled).toBe(true)
    })

    it('matches the shortcut whatever the shift key is doing', async () => {
      render(<Toolbar />)
      await userEvent.keyboard('S')

      expect(useUIStore.getState().isShelfOpen).toBe(false)
    })

    it('fires against the current state rather than the state at mount', async () => {
      render(<Toolbar />)

      await userEvent.keyboard('s')
      await userEvent.keyboard('s')

      expect(useUIStore.getState().isShelfOpen).toBe(true)
    })

    it('ignores an unbound key', async () => {
      render(<Toolbar />)
      await userEvent.keyboard('z')

      expect(useUIStore.getState().isShelfOpen).toBe(true)
      expect(setTheme).not.toHaveBeenCalled()
    })

    // The canvas renders the consumer's own component, form controls and all.
    it('leaves typing in a text field alone', async () => {
      render(
        <>
          <Toolbar />
          <input aria-label="a preview's own field" />
        </>
      )

      await userEvent.type(screen.getByLabelText("a preview's own field"), 'spat')

      expect(screen.getByLabelText("a preview's own field")).toHaveValue('spat')
      expect(useUIStore.getState().isShelfOpen).toBe(true)
      expect(useUIStore.getState().isPanelOpen).toBe(true)
      expect(useUIStore.getState().isAccessibilityEnabled).toBe(false)
      expect(setTheme).not.toHaveBeenCalled()
    })

    it('leaves typing in a textarea alone', async () => {
      render(
        <>
          <Toolbar />
          <textarea aria-label="a preview's own notes" />
        </>
      )

      await userEvent.type(screen.getByLabelText("a preview's own notes"), 'stap')

      expect(useUIStore.getState().isShelfOpen).toBe(true)
    })

    it('leaves typing in a contenteditable alone', async () => {
      render(
        <>
          <Toolbar />
          {/* oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a rich text editor is the real case */}
          <div contentEditable role="textbox" tabIndex={0} aria-label="an editor" />
        </>
      )

      await userEvent.type(screen.getByLabelText('an editor'), 's')

      expect(useUIStore.getState().isShelfOpen).toBe(true)
    })

    // A held modifier means the user is reaching for a browser or OS command.
    it('ignores a shortcut letter held with a modifier', async () => {
      render(<Toolbar />)

      await userEvent.keyboard('{Control>}s{/Control}')
      await userEvent.keyboard('{Meta>}p{/Meta}')
      await userEvent.keyboard('{Alt>}t{/Alt}')

      expect(useUIStore.getState().isShelfOpen).toBe(true)
      expect(useUIStore.getState().isPanelOpen).toBe(true)
      expect(setTheme).not.toHaveBeenCalled()
    })

    it('stops listening once the toolbar unmounts', async () => {
      const { unmount } = render(<Toolbar />)
      unmount()

      await userEvent.keyboard('s')

      expect(useUIStore.getState().isShelfOpen).toBe(true)
    })
  })

  describe('theme toggle', () => {
    // On `system` the current theme is whatever the OS resolved to, so the
    // toggle has to flip that rather than the stored preference.
    it('flips away from the resolved theme when following the system', async () => {
      theme = 'system'
      resolvedTheme = 'dark'
      render(<Toolbar />)
      await userEvent.click(screen.getByLabelText('Toggle Theme'))

      expect(setTheme).toHaveBeenCalledWith('light')
    })

    it('flips to dark when following the system in light mode', async () => {
      theme = 'system'
      resolvedTheme = 'light'
      render(<Toolbar />)
      await userEvent.click(screen.getByLabelText('Toggle Theme'))

      expect(setTheme).toHaveBeenCalledWith('dark')
    })

    it('flips an explicit dark theme to light', async () => {
      theme = 'dark'
      render(<Toolbar />)
      await userEvent.click(screen.getByLabelText('Toggle Theme'))

      expect(setTheme).toHaveBeenCalledWith('light')
    })

    it('flips an explicit light theme to dark', async () => {
      theme = 'light'
      render(<Toolbar />)
      await userEvent.click(screen.getByLabelText('Toggle Theme'))

      expect(setTheme).toHaveBeenCalledWith('dark')
    })
  })
})
