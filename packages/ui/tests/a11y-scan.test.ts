import { afterEach, describe, expect, it } from 'vitest'

import type { CheckResult, NodeResult } from 'axe-core'

import {
  resolveTarget,
  selectorOf,
  uncheckedReasons,
} from '../src/components/accessibility-checker/a11y-scan'

describe('selectorOf', () => {
  it('flattens an iframe or shadow path into one stable key', () => {
    expect(selectorOf(['.a'])).toBe('.a')
    expect(selectorOf([['#frame', '.a']])).toBe('#frame > .a')
  })
})

describe('resolveTarget', () => {
  let root: HTMLDivElement

  function mount(html: string) {
    document.body.innerHTML = `<div id="root">${html}</div><div id="outside"></div>`
    root = document.querySelector('#root') as HTMLDivElement
  }

  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('resolves a flat selector inside the root', () => {
    mount('<p class="target">hi</p>')

    expect(resolveTarget(['.target'], root)).toBe(root.querySelector('.target'))
  })

  it('falls back to the last segment of a nested path', () => {
    mount('<p class="inner">hi</p>')

    expect(resolveTarget([['#frame', '.inner']], root)).toBe(root.querySelector('.inner'))
  })

  // The guard that stops a stale selector from highlighting foundry's own chrome.
  it('returns null for an element outside the root', () => {
    mount('<p class="target">hi</p>')

    expect(resolveTarget(['#outside'], root)).toBeNull()
  })

  it('returns null when the target cannot be resolved', () => {
    mount('<p class="target">hi</p>')

    expect(resolveTarget(['.missing'], root)).toBeNull()
    expect(resolveTarget(['>>bad'], root)).toBeNull()
    expect(resolveTarget([], root)).toBeNull()
    expect(resolveTarget(['.target'], null)).toBeNull()
  })
})

describe('uncheckedReasons', () => {
  const check = (message: string) => ({ id: 'color-contrast', message }) as CheckResult

  const node = (
    checks: Partial<Pick<NodeResult, 'any' | 'all' | 'none'>>,
    summary = ''
  ) =>
    ({
      html: '<text />',
      target: ['text'],
      any: [],
      all: [],
      none: [],
      failureSummary: summary,
      ...checks,
    }) as NodeResult

  const OVERLAP =
    "Element's background color could not be determined because it is overlapped by another element"

  // The summary says "Fix any of the following", which is not what an unchecked node needs.
  it('gives the reason itself, not the failure template around it', () => {
    const result = node(
      { any: [check(OVERLAP)] },
      `Fix any of the following:\n  ${OVERLAP}`
    )

    expect(uncheckedReasons(result)).toEqual([OVERLAP])
  })

  it('reads every kind of check', () => {
    const result = node({ any: [check('a')], all: [check('b')], none: [check('c')] })

    expect(uncheckedReasons(result)).toEqual(['a', 'b', 'c'])
  })

  it('lists a repeated reason once', () => {
    const result = node({ any: [check('a')], all: [check('a')] })

    expect(uncheckedReasons(result)).toEqual(['a'])
  })

  it('skips a check with no message', () => {
    const result = node({ any: [check(''), check('a')] })

    expect(uncheckedReasons(result)).toEqual(['a'])
  })

  it('falls back to the summary when no check has a message', () => {
    expect(uncheckedReasons(node({}, 'why'))).toEqual(['why'])
  })

  it('is empty when there is nothing to say at all', () => {
    expect(uncheckedReasons(node({}))).toEqual([])
  })
})
