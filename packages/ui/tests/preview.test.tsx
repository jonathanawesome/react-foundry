import { createPreview, type FoundryProvider } from '@react-foundry/core'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { beforeEach, describe, expect, it } from 'vitest'

import { Preview } from '../src/components/preview/preview'
import { PropsPanel } from '../src/components/props-panel/props-panel'
import { useUIStore } from '../src/state'
import { renderWithRouter } from './test-utils'

describe('Preview', () => {
  beforeEach(() => {
    useUIStore.setState({
      isAccessibilityEnabled: false,
      isShelfOpen: true,
    })
  })

  it('renders the given preview', async () => {
    await renderWithRouter(
      <Preview
        preview={createPreview(() => (
          <p>Hello</p>
        ))}
      />
    )

    expect(screen.getByText('Hello')).toBeInTheDocument()
  })

  describe('the canvas layout', () => {
    it('centers a preview that does not ask for a layout', async () => {
      const { container } = await renderWithRouter(
        <Preview
          preview={createPreview(() => (
            <p>Hello</p>
          ))}
        />
      )

      expect(container.querySelector('[data-foundry-canvas]')).toHaveAttribute(
        'data-layout',
        'centered'
      )
    })

    it('gives a fullscreen preview the whole pane', async () => {
      const { container } = await renderWithRouter(
        <Preview
          preview={createPreview({ layout: 'fullscreen', render: () => <p>Hello</p> })}
        />
      )

      expect(container.querySelector('[data-foundry-canvas]')).toHaveAttribute(
        'data-layout',
        'fullscreen'
      )
    })

    // The fallback chrome shares the pane with an empty canvas, which must stay collapsed.
    it('centers the canvas when nothing is selected', async () => {
      const { container } = await renderWithRouter(<Preview preview={null} />)

      expect(container.querySelector('[data-foundry-canvas]')).toHaveAttribute(
        'data-layout',
        'centered'
      )
    })
  })

  describe('with no chrome', () => {
    const Hello = createPreview(() => <p>Hello</p>)
    const checker = (container: HTMLElement) => container.querySelector('[data-open]')

    it('still renders the preview', async () => {
      await renderWithRouter(<Preview preview={Hello} />, '/Forms/Button?_chrome=false')

      expect(screen.getByText('Hello')).toBeInTheDocument()
    })

    // There is no toolbar to turn it off from, so stored state must not bring it up.
    it('keeps the accessibility panel closed even when the check is on', async () => {
      useUIStore.setState({ isAccessibilityEnabled: true })

      const { container } = await renderWithRouter(
        <Preview preview={Hello} />,
        '/Forms/Button?_chrome=false'
      )

      expect(checker(container)).toHaveAttribute('data-open', 'false')
    })

    it('leaves the accessibility panel alone when the param is absent', async () => {
      useUIStore.setState({ isAccessibilityEnabled: true })

      const { container } = await renderWithRouter(
        <Preview preview={Hello} />,
        '/Forms/Button'
      )

      expect(checker(container)).toHaveAttribute('data-open', 'true')
    })
  })

  it('renders the empty state when nothing is selected', async () => {
    await renderWithRouter(<Preview preview={null} />)

    expect(screen.getByText('Select a preview from the sidebar')).toBeInTheDocument()
  })

  it('accepts a custom empty message', async () => {
    await renderWithRouter(<Preview preview={null} emptyMessage="Nothing here" />)

    expect(screen.getByText('Nothing here')).toBeInTheDocument()
  })

  /**
   * The load-bearing test for the whole rework. Under the old model a preview
   * holding state had to be a `demo` rather than a `variant`; now there is one
   * primitive and hooks must work in it.
   *
   * This only passes because Preview renders the function as an element rather
   * than calling it, which is what gives it its own fiber.
   */
  it('supports hooks and interaction inside a preview', async () => {
    const Counter = createPreview(() => {
      const [count, setCount] = useState(0)
      return (
        <button type="button" onClick={() => setCount(count + 1)}>
          Clicked {count}
        </button>
      )
    })

    await renderWithRouter(<Preview preview={Counter} />)

    const button = screen.getByRole('button', { name: 'Clicked 0' })
    await userEvent.click(button)

    expect(screen.getByRole('button', { name: 'Clicked 1' })).toBeInTheDocument()
  })

  it('supports a preview built with the options form', async () => {
    const preview = createPreview({ label: 'Every Size', render: () => <p>Sizes</p> })

    await renderWithRouter(<Preview preview={preview} />)

    expect(screen.getByText('Sizes')).toBeInTheDocument()
  })

  it('feeds coerced URL search values into a controlled preview', async () => {
    const preview = createPreview({
      controls: { variant: { type: 'select', options: ['primary', 'danger'] } },
      render: (v) => <p>variant: {v?.variant}</p>,
    })

    await renderWithRouter(<Preview preview={preview} />, '/Forms/Button?variant=danger')

    expect(screen.getByText('variant: danger')).toBeInTheDocument()
  })

  /**
   * The controlled counterpart of the hooks test above: `render` holds its own
   * state, with no wrapper component extracted to carry it, and a controls change
   * re-renders it with new props rather than remounting it. This depends on
   * `createPreview` mounting `render` as an element with a stable identity: a
   * fresh function per render would be a new component type to React, and the
   * count would reset to 0 on every control edit.
   */
  it('keeps state held directly in render across a controls change', async () => {
    const preview = createPreview({
      controls: { variant: { type: 'select', options: ['primary', 'danger'] } },
      render: (v) => {
        const [count, setCount] = useState(0)
        return (
          <button type="button" onClick={() => setCount(count + 1)}>
            {v.variant} clicked {count}
          </button>
        )
      },
    })
    useUIStore.setState({ isPanelOpen: true })

    await renderWithRouter(
      <>
        <Preview preview={preview} />
        <PropsPanel controls={preview.controls} />
      </>,
      '/Forms/Button'
    )

    await userEvent.click(screen.getByRole('button', { name: 'primary clicked 0' }))
    await userEvent.click(screen.getByRole('button', { name: 'primary clicked 1' }))
    await userEvent.selectOptions(screen.getByRole('combobox'), 'danger')

    expect(screen.getByRole('button', { name: 'danger clicked 2' })).toBeInTheDocument()
  })

  // `derive` maps a control's value to what the prop takes. It runs here, between
  // coercing the URL and mounting render, so the panel and the URL only ever hold
  // the raw value.
  describe('a derived control', () => {
    const CLIENTS = ['acme', 'globex', 'initech']

    function derivedPreview(onDerive?: () => void) {
      return createPreview({
        controls: {
          count: {
            type: 'select',
            options: ['1', '2', '3'],
            default: '1',
            derive: (n) => {
              onDerive?.()
              return CLIENTS.slice(0, Number(n))
            },
          },
        },
        render: (v) => <p>{v.count.join(', ')}</p>,
      })
    }

    it('hands render the derived value', async () => {
      await renderWithRouter(<Preview preview={derivedPreview()} />, '/Forms/Select')

      expect(screen.getByText('acme')).toBeInTheDocument()
    })

    it('derives from a value read off the URL', async () => {
      await renderWithRouter(
        <Preview preview={derivedPreview()} />,
        '/Forms/Select?count=3'
      )

      expect(screen.getByText('acme, globex, initech')).toBeInTheDocument()
    })

    it('re-derives when the control changes', async () => {
      const preview = derivedPreview()
      useUIStore.setState({ isPanelOpen: true })

      await renderWithRouter(
        <>
          <Preview preview={preview} />
          <PropsPanel controls={preview.controls} />
        </>,
        '/Forms/Select'
      )
      await userEvent.selectOptions(screen.getByRole('combobox'), '2')

      expect(screen.getByText('acme, globex')).toBeInTheDocument()
    })

    // The canvas re-renders for reasons that have nothing to do with the values, a
    // pinned node or a theme flip among them. A derive is a user function of unknown
    // cost, so it runs once per values change and not once per render.
    it('derives once per values change, not on every render', async () => {
      let derived = 0
      const preview = derivedPreview(() => {
        derived += 1
      })
      useUIStore.setState({ isPanelOpen: true })

      // Re-renders Preview with a fresh element each time, so React cannot bail out
      // on element identity and the memo inside is what has to hold.
      function Harness() {
        const [tick, setTick] = useState(0)
        return (
          <>
            <Preview preview={preview} emptyMessage={`tick ${tick}`} />
            <PropsPanel controls={preview.controls} />
            <button type="button" onClick={() => setTick(tick + 1)}>
              rerender
            </button>
          </>
        )
      }

      await renderWithRouter(<Harness />, '/Forms/Select')
      expect(derived).toBe(1)

      await userEvent.click(screen.getByRole('button', { name: 'rerender' }))
      expect(derived).toBe(1)

      await userEvent.selectOptions(screen.getByRole('combobox'), '3')
      expect(screen.getByText('acme, globex, initech')).toBeInTheDocument()
      expect(derived).toBe(2)
    })
  })

  // A list's value reaches render as the array its rows make, from the default
  // and from the URL alike.
  describe('a list control', () => {
    const preview = createPreview({
      controls: {
        tags: { type: 'list', of: { type: 'text' }, default: ['one', 'two'] },
      },
      render: (v) => <p>{v.tags.join(', ')}</p>,
    })

    it('hands render the default rows', async () => {
      await renderWithRouter(<Preview preview={preview} />, '/Forms/Tags')

      expect(screen.getByText('one, two')).toBeInTheDocument()
    })

    it('hands render the rows read off the URL', async () => {
      const rows = encodeURIComponent(JSON.stringify(['a', 'b', 'c']))
      await renderWithRouter(<Preview preview={preview} />, `/Forms/Tags?tags=${rows}`)

      expect(screen.getByText('a, b, c')).toBeInTheDocument()
    })
  })

  // The consumer's global provider wraps the preview inside the canvas, and receives
  // foundry's resolved mode. Outside a ThemeProvider that mode defaults to light.
  it('wraps the preview in the given Provider and passes the resolved theme', async () => {
    const Provider: FoundryProvider = ({ children, theme }) => (
      <div data-testid="consumer-provider" data-theme={theme}>
        {children}
      </div>
    )

    await renderWithRouter(
      <Preview
        preview={createPreview(() => (
          <p>Inside</p>
        ))}
        Provider={Provider}
      />
    )

    const wrapper = screen.getByTestId('consumer-provider')
    expect(wrapper).toHaveAttribute('data-theme', 'light')
    expect(wrapper).toContainElement(screen.getByText('Inside'))
  })

  /**
   * The Provider used to mount only on a rendered preview, so a design system that does
   * document-level work on mount (a theme class on `<html>`, `dir`, fonts, portal roots)
   * did none of it until one was selected, and undid it again on any group node. The
   * consumer-side workaround for that was a MutationObserver at module scope.
   */
  describe('the consumer Provider on a surface with no preview', () => {
    const Provider: FoundryProvider = ({ children, theme }) => (
      <div data-testid="consumer-provider" data-theme={theme}>
        {children}
      </div>
    )

    it('mounts on the empty state', async () => {
      await renderWithRouter(<Preview preview={null} Provider={Provider} />)

      expect(screen.getByTestId('consumer-provider')).toBeInTheDocument()
    })

    it('mounts alongside a fallback', async () => {
      await renderWithRouter(
        <Preview preview={null} Provider={Provider} fallback={<p>Group landing</p>} />
      )

      expect(screen.getByTestId('consumer-provider')).toBeInTheDocument()
      expect(screen.getByText('Group landing')).toBeInTheDocument()
    })

    // The fallback is foundry's own chrome. Inside consumer context it would inherit the
    // consumer's wrapper, which inverts the isolation the canvas boundary exists to keep.
    it('leaves the fallback outside the Provider', async () => {
      await renderWithRouter(
        <Preview preview={null} Provider={Provider} fallback={<p>Group landing</p>} />
      )

      expect(screen.getByTestId('consumer-provider')).not.toContainElement(
        screen.getByText('Group landing')
      )
    })

    // Canvas-scoped consumer CSS should apply in every state, not only once something
    // is selected.
    it('keeps the canvas boundary marked', async () => {
      const { container } = await renderWithRouter(
        <Preview preview={null} Provider={Provider} />
      )

      const canvas = container.querySelector('[data-foundry-canvas]')
      expect(canvas).not.toBeNull()
      expect(canvas).toHaveAttribute('data-empty', 'true')
    })

    it('marks the canvas as occupied once a preview renders', async () => {
      const { container } = await renderWithRouter(
        <Preview
          preview={createPreview(() => (
            <p>Hello</p>
          ))}
          Provider={Provider}
        />
      )

      expect(container.querySelector('[data-foundry-canvas]')).toHaveAttribute(
        'data-empty',
        'false'
      )
    })

    it('prefers the fallback over the empty message', async () => {
      await renderWithRouter(
        <Preview preview={null} fallback={<p>Group landing</p>} emptyMessage="Nothing" />
      )

      expect(screen.getByText('Group landing')).toBeInTheDocument()
      expect(screen.queryByText('Nothing')).not.toBeInTheDocument()
    })
  })

  // `?_highlight=<selector>` lets a link point at part of a preview. The overlay marks
  // itself with `data-foundry-highlight`, and jsdom has no layout, so these count the
  // overlays rather than measure them.
  describe('a highlight read off the URL', () => {
    const overlays = () => document.querySelectorAll('[data-foundry-highlight]')
    const at = (selector: string) =>
      `/Floating/Menu?_highlight=${encodeURIComponent(selector)}`

    const Rows = createPreview(() => (
      <ul>
        <li role="menuitem">One</li>
        <li role="menuitem">Two</li>
        <li role="menuitem">Three</li>
      </ul>
    ))

    // A ring stands off the element and has no fill, where the accessibility pin sits
    // on it and tints it. A link often points at a color, which a tint would change.
    it('rings every match', async () => {
      await renderWithRouter(<Preview preview={Rows} />, at('[role="menuitem"]'))

      expect(overlays()).toHaveLength(3)
      for (const overlay of overlays()) {
        expect(overlay).toHaveAttribute('data-variant', 'ring')
      }
    })

    it('offers one dismiss button however many matches there are', async () => {
      await renderWithRouter(<Preview preview={Rows} />, at('[role="menuitem"]'))

      expect(screen.getAllByRole('button', { name: 'Dismiss highlight' })).toHaveLength(1)
    })

    it('outlines nothing without the param', async () => {
      await renderWithRouter(<Preview preview={Rows} />, '/Floating/Menu')

      expect(overlays()).toHaveLength(0)
    })

    // Menus, popovers and tooltips render into `document.body`, outside the canvas.
    it('outlines a match that portals out of the canvas', async () => {
      const Portaled = createPreview(() =>
        createPortal(<div role="menu">Menu</div>, document.body)
      )

      await renderWithRouter(<Preview preview={Portaled} />, at('[role="menu"]'))

      expect(overlays()).toHaveLength(1)
    })

    it('waits for a match that mounts late', async () => {
      const Late = createPreview(() => {
        const [open, setOpen] = useState(false)
        useEffect(() => {
          const timer = setTimeout(() => setOpen(true), 50)
          return () => clearTimeout(timer)
        }, [])
        return open ? <div role="menu">Menu</div> : null
      })

      await renderWithRouter(<Preview preview={Late} />, at('[role="menu"]'))
      expect(overlays()).toHaveLength(0)

      await waitFor(() => expect(overlays()).toHaveLength(1))
    })

    // State attributes are the stable hooks on a hashed-class design system, and one
    // can be set after mount without a node being added.
    it('waits for a match that comes from an attribute change', async () => {
      const Late = createPreview(() => {
        const [active, setActive] = useState(false)
        useEffect(() => {
          const timer = setTimeout(() => setActive(true), 50)
          return () => clearTimeout(timer)
        }, [])
        return <div role="tab" data-active={active ? '' : undefined} />
      })

      await renderWithRouter(<Preview preview={Late} />, at('[role="tab"][data-active]'))
      expect(overlays()).toHaveLength(0)

      await waitFor(() => expect(overlays()).toHaveLength(1))
    })

    it('ignores a selector the browser rejects', async () => {
      await renderWithRouter(<Preview preview={Rows} />, at('[['))

      expect(overlays()).toHaveLength(0)
      expect(screen.getByText('One')).toBeInTheDocument()
    })

    it('ignores a selector that matches nothing', async () => {
      await renderWithRouter(<Preview preview={Rows} />, at('[role="tab"]'))

      expect(overlays()).toHaveLength(0)
    })

    // `button` also matches the accessibility panel's own controls, and `div` matches
    // every wrapper around the canvas. Neither is part of the preview.
    it('leaves out foundry chrome and the ancestors of the canvas', async () => {
      const preview = createPreview(() => (
        <div data-testid="inner">
          <button type="button">Save</button>
        </div>
      ))

      await renderWithRouter(
        <>
          <div data-foundry-chrome>
            <button type="button">Chrome</button>
          </div>
          <Preview preview={preview} />
        </>,
        at('button, div')
      )

      // The preview's own div and button, and nothing else.
      expect(overlays()).toHaveLength(2)
    })

    // The outline shows exactly while the param is in the URL, so each way of
    // dismissing it has to take the param with it. Pinning from the accessibility
    // panel is the fourth, covered beside the locate button's own tests.
    describe('clearing', () => {
      it('clears every ring from the dismiss button, and drops the param', async () => {
        const { router } = await renderWithRouter(
          <Preview preview={Rows} />,
          at('[role="menuitem"]')
        )
        expect(overlays()).toHaveLength(3)

        await userEvent.click(screen.getByRole('button', { name: 'Dismiss highlight' }))

        await waitFor(() => expect(overlays()).toHaveLength(0))
        expect(router.state.location.search).toEqual({})
        expect(screen.getByText('One')).toBeInTheDocument()
      })

      it('clears on Escape and drops the param, keeping the rest of the search', async () => {
        const preview = createPreview({
          controls: { variant: { type: 'select', options: ['primary', 'danger'] } },
          render: (v) => <button type="button">{v.variant}</button>,
        })

        const { router } = await renderWithRouter(
          <Preview preview={preview} />,
          `${at('button')}&variant=danger`
        )
        expect(overlays()).toHaveLength(1)

        await userEvent.keyboard('{Escape}')

        await waitFor(() => expect(overlays()).toHaveLength(0))
        expect(router.state.location.search).toEqual({ variant: 'danger' })
        expect(router.state.location.pathname).toBe('/Floating/Menu')
        expect(screen.getByRole('button', { name: 'danger' })).toBeInTheDocument()
      })

      // A menu that closes on Escape often stops the key there.
      it('clears on an Escape the preview stops from propagating', async () => {
        const preview = createPreview(() => (
          <button type="button" onKeyDown={(event) => event.stopPropagation()}>
            Menu
          </button>
        ))

        await renderWithRouter(<Preview preview={preview} />, at('button'))
        screen.getByRole('button', { name: 'Menu' }).focus()

        await userEvent.keyboard('{Escape}')

        await waitFor(() => expect(overlays()).toHaveLength(0))
      })

      // The panel writes the whole search from the control values, so the param goes
      // with the first edit, and the outline has to go at the same moment.
      it('clears when a control changes', async () => {
        const preview = createPreview({
          controls: { variant: { type: 'select', options: ['primary', 'danger'] } },
          render: (v) => <button type="button">{v.variant}</button>,
        })
        useUIStore.setState({ isPanelOpen: true })

        const { router } = await renderWithRouter(
          <>
            <Preview preview={preview} />
            <PropsPanel controls={preview.controls} />
          </>,
          at('button')
        )
        expect(overlays()).toHaveLength(1)

        await userEvent.selectOptions(screen.getByRole('combobox'), 'danger')

        await waitFor(() => expect(overlays()).toHaveLength(0))
        expect(router.state.location.search).toEqual({ variant: 'danger' })
      })

      it('clears on navigating to another preview', async () => {
        const { router } = await renderWithRouter(<Preview preview={Rows} />, at('li'))
        expect(overlays()).toHaveLength(3)

        // oxlint-disable-next-line typescript/no-explicit-any -- the router is intentionally unregistered
        await router.navigate({ to: '/$', params: { _splat: 'Forms/Button' } } as any)

        await waitFor(() => expect(overlays()).toHaveLength(0))
      })
    })
  })
})
