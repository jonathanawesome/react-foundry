import { describe, expect, it } from 'vitest'

import {
  CHROME_PARAM,
  chromelessHref,
  isChromelessSearch,
} from '../src/components/preview/chromeless'

describe('isChromelessSearch', () => {
  // The router parses `?_chrome=false` into a boolean; a search parsed elsewhere
  // leaves it a string.
  it.each([false, 'false'])('is true for %j', (value) => {
    expect(isChromelessSearch({ [CHROME_PARAM]: value })).toBe(true)
  })

  it.each([true, 'true', '', 0, null, undefined])('is false for %j', (value) => {
    expect(isChromelessSearch({ [CHROME_PARAM]: value })).toBe(false)
  })

  it('is false when the param is absent', () => {
    expect(isChromelessSearch({ variant: 'primary' })).toBe(false)
  })
})

describe('chromelessHref', () => {
  it('adds the param', () => {
    expect(chromelessHref('http://localhost:5173/Pages/Dashboard')).toBe(
      'http://localhost:5173/Pages/Dashboard?_chrome=false'
    )
  })

  // The new tab should show what this one does.
  it('keeps the control values and the highlight the URL already carries', () => {
    const url = new URL(
      chromelessHref(
        'http://localhost:5173/Forms/Button?variant=danger&_highlight=button'
      )
    )

    expect(url.searchParams.get('variant')).toBe('danger')
    expect(url.searchParams.get('_highlight')).toBe('button')
    expect(url.searchParams.get(CHROME_PARAM)).toBe('false')
  })

  it('does not repeat the param on a URL that already has it', () => {
    const url = new URL(
      chromelessHref('http://localhost:5173/Forms/Button?_chrome=false')
    )

    expect(url.searchParams.getAll(CHROME_PARAM)).toEqual(['false'])
  })

  it('keeps a base path', () => {
    expect(chromelessHref('https://example.com/foundry/Forms/Button')).toBe(
      'https://example.com/foundry/Forms/Button?_chrome=false'
    )
  })
})
