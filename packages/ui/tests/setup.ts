import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// RTL only auto-registers cleanup when vitest globals are enabled; this project imports
// from 'vitest' explicitly, so unmounting has to be wired up by hand.
afterEach(cleanup)

// jsdom implements no layout, so none of these works in it. Stubbed here rather than
// guarded in the components, which run in browsers where all of them do.
Element.prototype.scrollTo = () => {}
// jsdom does define this one, as a stub that logs "Not implemented" on every call, and
// the router calls it to restore scroll on each navigation.
window.scrollTo = () => {}
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver
