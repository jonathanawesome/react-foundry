import { Menu } from '@base-ui/react/menu'
import { useEffect, useState } from 'react'
import { createPreview, type NavPath } from 'react-foundry'
import { menu } from '../components/base-ui.css'
import { buttonStyles } from '../components/button.css'

export const nav: NavPath = 'Dogfood/Highlight Link'

/**
 * Foundry exercising `?_highlight=<selector>`, the param that lets a link outline part
 * of a preview. The tests can count overlays but jsdom has no layout, so whether an
 * outline lands on its element, centers it and stays inside the canvas is only visible
 * here.
 *
 * Each link is a plain anchor, a full page load, because that is how a consumer links to
 * a preview today and arriving cold is the case the param exists for.
 */
function linkTo(exportName: string, selector: string, search = '') {
  const path = encodeURI(`${nav}/${exportName}`)
  return `${import.meta.env.BASE_URL}${path}?_highlight=${encodeURIComponent(selector)}${search}`
}

const CASES = [
  {
    href: linkTo('Rows', '[role="menuitem"]'),
    label: 'Several matches',
    expect: 'Every row is outlined.',
  },
  {
    href: linkTo('Rows', '[role="menuitem"][aria-current]'),
    label: 'One match by state',
    expect: 'Only the current row is outlined.',
  },
  {
    href: linkTo('Portaled', '[role="menuitem"]'),
    label: 'A portaled match',
    expect: 'The rows of the open menu are outlined, though they sit outside the canvas.',
  },
  {
    href: linkTo('LateMounting', '[data-late]'),
    label: 'A late match',
    expect: 'The box is outlined when it mounts, a second after arrival.',
  },
  {
    href: linkTo('LateMounting', '[data-late]', '&delay=3000'),
    label: 'A match that comes too late',
    expect: 'Nothing is outlined: the box mounts after the two second wait is over.',
  },
  {
    href: linkTo('FarDownThePage', '[data-target]'),
    label: 'A match far down the page',
    expect: 'The canvas scrolls the outlined box to center.',
  },
  {
    href: linkTo('Rows', 'button, div, [['),
    label: 'A selector the browser rejects',
    expect: 'Nothing is outlined and nothing breaks.',
  },
  {
    href: linkTo('Rows', 'button, div, li'),
    label: 'A broad selector',
    expect: 'Outlines appear inside the canvas only, on none of foundry around it.',
  },
]

export const Links = createPreview(() => (
  <div style={{ maxWidth: 520 }}>
    <p>
      Each link opens a preview with a selector in the URL. The ring stands clear of the
      element and has a close button on the first match. That button, Escape, a control
      change, a pin from the accessibility panel and navigating away should each clear the
      rings and take the param out of the address bar.
    </p>
    <ul style={{ display: 'grid', gap: 12, paddingLeft: 20 }}>
      {CASES.map(({ href, label, expect }) => (
        <li key={href}>
          <a href={href}>{label}</a>
          <div>{expect}</div>
        </li>
      ))}
    </ul>
  </div>
))

const ROWS = ['Rename', 'Duplicate', 'Copy link', 'Archive project']

export const Rows = createPreview(() => (
  <div>
    <ul role="menu" style={{ listStyle: 'none', margin: 0, padding: 0, width: 220 }}>
      {ROWS.map((row, index) => (
        <li
          key={row}
          role="menuitem"
          tabIndex={index === 0 ? 0 : -1}
          aria-current={index === 1 ? 'true' : undefined}
          style={{ padding: '8px 12px' }}
        >
          {row}
        </li>
      ))}
    </ul>
  </div>
))

/**
 * Base UI portals the popup onto `document.body`, so nothing matched here is inside the
 * canvas element. Open on arrival, because the param outlines what is on screen and
 * forces no state. Escape closes the menu and clears the outline in one press.
 */
export const Portaled = createPreview(() => (
  <Menu.Root defaultOpen>
    <Menu.Trigger className={buttonStyles({ variant: 'secondary' })}>
      Project actions
    </Menu.Trigger>
    <Menu.Portal>
      <Menu.Positioner sideOffset={8}>
        <Menu.Popup className={menu.popup}>
          {ROWS.map((row) => (
            <Menu.Item key={row} className={menu.item}>
              {row}
            </Menu.Item>
          ))}
        </Menu.Popup>
      </Menu.Positioner>
    </Menu.Portal>
  </Menu.Root>
))

/**
 * The selector is retried for two seconds after arrival. The delay is a control so both
 * sides of that limit can be seen, and so there is a control to change: an edit rewrites
 * the search, which drops the param and the outline with it.
 */
export const LateMounting = createPreview({
  label: 'Late Mounting',
  controls: {
    delay: { type: 'range', min: 0, max: 4000, step: 500, default: 1000 },
  },
  render: ({ delay }) => {
    const [mounted, setMounted] = useState(false)
    useEffect(() => {
      setMounted(false)
      const timer = setTimeout(() => setMounted(true), delay)
      return () => clearTimeout(timer)
    }, [delay])

    return mounted ? (
      <div data-late style={{ padding: 16, width: 220 }}>
        Mounted after {delay}ms
      </div>
    ) : (
      <p>Waiting {delay}ms</p>
    )
  },
})

export const FarDownThePage = createPreview({
  label: 'Far Down the Page',
  render: () => (
    <div>
      <p>The target is below.</p>
      <div style={{ height: '150vh' }} />
      <div data-target style={{ padding: 16, width: 220 }}>
        The target
      </div>
      <div style={{ height: '150vh' }} />
    </div>
  ),
})
