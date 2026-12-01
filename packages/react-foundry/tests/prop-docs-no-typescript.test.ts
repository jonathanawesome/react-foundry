import { describe, expect, it, vi } from 'vitest'

import { createPropDocsService } from '../src/vite/prop-docs'

/**
 * What a project on TypeScript 6 or older looks like to the loader: `typescript`
 * is installed, and it exports neither of the entries the TypeScript 7 API lives
 * at. A project with no `typescript` at all fails the same way with a different
 * code.
 */
vi.mock('node:module', () => ({
  createRequire: () => (id: string) => {
    throw Object.assign(new Error(`Package subpath is not exported: ${id}`), {
      code: 'ERR_PACKAGE_PATH_NOT_EXPORTED',
    })
  },
}))

describe('prop docs without TypeScript 7', () => {
  it('creates no service, so previews fall back to the control definitions', () => {
    expect(createPropDocsService(process.cwd(), () => [])).toBeNull()
  })
})
