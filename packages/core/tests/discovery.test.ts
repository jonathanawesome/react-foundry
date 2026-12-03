import type { ReactElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { createPreview, isPreview } from '../src/create-preview'
import { createDiscovery, deCamelCase, navPathFromFilename } from '../src/discovery'
import type { NavItem, NavNode, PreviewFile } from '../src/types'

const element = { type: 'div', props: {}, key: null } as unknown as ReactElement
const preview = (label?: string) =>
  label ? createPreview({ label, render: () => element }) : createPreview(() => element)

/**
 * Builds a preview file the way the Vite plugin emits one: statically parsed
 * metadata plus a lazy loader, with the module itself never touched by
 * discovery.
 *
 * The `order` argument controls the `previews` order, which tests about ordering
 * pass explicitly; a `nav` entry in it is dropped, mirroring the real parser,
 * which never lists the nav export. Labels are read off each `preview()` value
 * so call sites can keep declaring them inline.
 */
function previewFile(
  nav: string | undefined,
  previews: Record<string, unknown>,
  order?: string[]
): PreviewFile {
  const names = (order ?? Object.keys(previews)).filter((name) => name !== 'nav')

  return {
    nav: nav ?? null,
    previews: names.map((exportName) => {
      const value = previews[exportName]
      return { exportName, label: isPreview(value) ? (value.label ?? null) : null }
    }),
    load: async () => ({ ...previews }),
  }
}

/** Finds a node by its full path, depth first. */
function findNode(nodes: NavNode[], path: string): NavNode | undefined {
  for (const node of nodes) {
    if (node.path === path) return node

    const found = findNode(node.children, path)
    if (found) return found
  }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('deCamelCase', () => {
  it.each([
    ['Primary', 'Primary'],
    ['AllSizes', 'All Sizes'],
    ['WithLongText', 'With Long Text'],
    ['RTLSupport', 'RTL Support'],
    ['XL', 'XL'],
    ['Size2Large', 'Size2 Large'],
  ])('turns %s into %s', (input, expected) => {
    expect(deCamelCase(input)).toBe(expected)
  })
})

describe('navPathFromFilename', () => {
  it('strips the preview suffix and the directory', () => {
    expect(navPathFromFilename('/proj/src/components/button.preview.tsx')).toBe('button')
  })

  it('only strips a trailing suffix', () => {
    expect(navPathFromFilename('/proj/odd.preview.tsx.preview.tsx')).toBe(
      'odd.preview.tsx'
    )
  })
})

describe('createDiscovery', () => {
  it('returns an empty tree when there are no preview files', () => {
    expect(createDiscovery({})()).toEqual([])
  })

  it('places a preview at its declared nav path', () => {
    const nav: NavItem[] = [{ label: 'Forms', children: [{ label: 'Button' }] }]
    const tree = createDiscovery(
      { '/p/button.preview.tsx': previewFile('Forms/Button', { Primary: preview() }) },
      nav
    )()

    expect(findNode(tree, 'Forms/Button')?.leaves.map((l) => l.label)).toEqual([
      'Primary',
    ])
  })

  it('nests to the depth the config declares', () => {
    const nav: NavItem[] = [
      { label: 'a', children: [{ label: 'b', children: [{ label: 'c' }] }] },
    ]
    const tree = createDiscovery(
      { '/p/x.preview.tsx': previewFile('a/b/c', { Primary: preview() }) },
      nav
    )()

    expect(tree[0].children[0].children[0].path).toBe('a/b/c')
  })

  // Config order is author intent, so it must beat alphabetical.
  it('honours config declaration order rather than sorting', () => {
    const nav: NavItem[] = [{ label: 'Zulu' }, { label: 'Alpha' }]
    const tree = createDiscovery({}, nav)()

    expect(tree.map((n) => n.label)).toEqual(['Zulu', 'Alpha'])
  })

  // The single most important assertion here: a regression to Object.keys would
  // silently reorder every preview, and an alphabetical fixture would not catch it.
  it('orders leaves by the plugin export order, not alphabetically', () => {
    const files = {
      '/p/x.preview.tsx': previewFile(
        'Forms',
        { Zulu: preview(), Alpha: preview(), Mike: preview() },
        ['nav', 'Zulu', 'Alpha', 'Mike']
      ),
    }
    const tree = createDiscovery(files, [{ label: 'Forms' }])()

    expect(tree[0].leaves.map((l) => l.exportName)).toEqual(['Zulu', 'Alpha', 'Mike'])
  })

  it('derives a label from the export name', () => {
    const tree = createDiscovery(
      { '/p/x.preview.tsx': previewFile('Forms', { AllSizes: preview() }) },
      [{ label: 'Forms' }]
    )()

    expect(tree[0].leaves[0].label).toBe('All Sizes')
  })

  it('prefers an explicit label over the derived one', () => {
    const tree = createDiscovery(
      { '/p/x.preview.tsx': previewFile('Forms', { AllSizes: preview('Every Size') }) },
      [{ label: 'Forms' }]
    )()

    expect(tree[0].leaves[0].label).toBe('Every Size')
  })

  // Labels are copy and change freely; URLs must not.
  it('builds the id from the export name even when a label overrides it', () => {
    const tree = createDiscovery(
      { '/p/x.preview.tsx': previewFile('Forms', { AllSizes: preview('Every Size') }) },
      [{ label: 'Forms' }]
    )()

    expect(tree[0].leaves[0].id).toBe('Forms/AllSizes')
  })

  // Non-preview exports are filtered by the static parser now, not discovery, so
  // the `previews` metadata a file arrives with is trusted as-is. The nav export
  // is likewise never among them.
  it('never treats the nav export as a leaf', () => {
    const tree = createDiscovery(
      { '/p/x.preview.tsx': previewFile('Forms', { Primary: preview() }) },
      [{ label: 'Forms' }]
    )()

    expect(tree[0].leaves.map((l) => l.exportName)).not.toContain('nav')
  })

  describe('undeclared paths', () => {
    it('still shows the preview rather than dropping it', () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
      const tree = createDiscovery(
        { '/p/x.preview.tsx': previewFile('Lab/Scratch', { Primary: preview() }) },
        [{ label: 'Forms' }]
      )()

      expect(findNode(tree, 'Lab/Scratch')?.leaves).toHaveLength(1)
      // The warning is the feature here, so it has to name the offending path.
      expect(warn.mock.calls[0][0]).toContain('Lab/Scratch')
      expect(warn).toHaveBeenCalledTimes(1)
    })

    it('appends it after the declared nodes', () => {
      vi.spyOn(console, 'warn').mockImplementation(() => {})
      const tree = createDiscovery(
        { '/p/x.preview.tsx': previewFile('Lab', { Primary: preview() }) },
        [{ label: 'Forms' }]
      )()

      expect(tree.map((n) => n.label)).toEqual(['Forms', 'Lab'])
    })

    it('creates missing ancestors', () => {
      vi.spyOn(console, 'warn').mockImplementation(() => {})
      const tree = createDiscovery(
        { '/p/x.preview.tsx': previewFile('a/b/c', { Primary: preview() }) },
        [{ label: 'Forms' }]
      )()

      expect(findNode(tree, 'a')).toBeDefined()
      expect(findNode(tree, 'a/b')).toBeDefined()
      expect(findNode(tree, 'a/b/c')).toBeDefined()
    })

    // With no config there is nothing to be undeclared against, so warning on
    // every preview would be noise.
    it('does not warn when no nav config was supplied at all', () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
      createDiscovery({
        '/p/x.preview.tsx': previewFile('Anything', { Primary: preview() }),
      })()

      expect(warn).not.toHaveBeenCalled()
    })
  })

  it('falls back to the filename when a file declares no nav export', () => {
    const tree = createDiscovery({
      '/p/src/button.preview.tsx': previewFile(undefined, { Primary: preview() }),
    })()

    expect(tree[0].path).toBe('button')
    expect(tree[0].leaves[0].id).toBe('button/Primary')
  })

  it('merges two files that declare the same nav path', () => {
    const tree = createDiscovery(
      {
        '/p/a.preview.tsx': previewFile('Forms', { Primary: preview() }),
        '/p/b.preview.tsx': previewFile('Forms', { Secondary: preview() }),
      },
      [{ label: 'Forms' }]
    )()

    expect(tree).toHaveLength(1)
    expect(tree[0].leaves.map((l) => l.exportName)).toEqual(['Primary', 'Secondary'])
  })

  it('skips a duplicate leaf id and warns rather than silently overwriting', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const tree = createDiscovery(
      {
        '/p/a.preview.tsx': previewFile('Forms', { Primary: preview('First') }),
        '/p/b.preview.tsx': previewFile('Forms', { Primary: preview('Second') }),
      },
      [{ label: 'Forms' }]
    )()

    expect(tree[0].leaves).toHaveLength(1)
    expect(tree[0].leaves[0].label).toBe('First')
    expect(warn.mock.calls[0][0]).toContain('Forms/Primary')
    expect(warn.mock.calls[0][0]).toContain('/p/b.preview.tsx')
  })

  describe('malformed nav config', () => {
    // Both would render, but only the last could receive previews, leaving the
    // first permanently empty.
    it('merges siblings that declare the same label', () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
      const nav: NavItem[] = [
        { label: 'Forms', children: [{ label: 'Button' }] },
        { label: 'Forms', children: [{ label: 'Input' }] },
      ]
      const tree = createDiscovery({}, nav)()

      expect(tree).toHaveLength(1)
      expect(tree[0].children.map((c) => c.label)).toEqual(['Button', 'Input'])
      expect(warn.mock.calls[0][0]).toContain('declared more than once')
    })

    it('routes previews into the merged node', () => {
      vi.spyOn(console, 'warn').mockImplementation(() => {})
      const nav: NavItem[] = [{ label: 'Forms' }, { label: 'Forms' }]
      const tree = createDiscovery(
        { '/p/x.preview.tsx': previewFile('Forms', { Primary: preview() }) },
        nav
      )()

      expect(tree[0].leaves).toHaveLength(1)
    })

    it('warns about a label containing a slash', () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
      createDiscovery({}, [{ label: 'a/b' }])()

      expect(warn.mock.calls[0][0]).toContain('contains a slash')
    })
  })

  it('sorts alphabetically when no nav config is declared', () => {
    const tree = createDiscovery({
      '/p/z.preview.tsx': previewFile('Zulu', { A: preview() }),
      '/p/a.preview.tsx': previewFile('Alpha', { A: preview() }),
    })()

    expect(tree.map((n) => n.label)).toEqual(['Alpha', 'Zulu'])
  })

  it('is stable regardless of the order files arrive in', () => {
    const nav: NavItem[] = [{ label: 'Forms' }]
    const a = previewFile('Forms', { Primary: preview() })
    const b = previewFile('Forms', { Secondary: preview() })

    const forward = createDiscovery(
      { '/p/a.preview.tsx': a, '/p/b.preview.tsx': b },
      nav
    )()
    const reverse = createDiscovery(
      { '/p/b.preview.tsx': b, '/p/a.preview.tsx': a },
      nav
    )()

    // Assert the absolute order, not just that the two agree. Comparing two runs
    // of the same function would pass even with no sort at all.
    const expected = ['Forms/Primary', 'Forms/Secondary']
    expect(forward[0].leaves.map((l) => l.id)).toEqual(expected)
    expect(reverse[0].leaves.map((l) => l.id)).toEqual(expected)
  })

  describe('notes', () => {
    const withNotes = (nav: string, text: string): PreviewFile => ({
      ...previewFile(nav, { Primary: preview() }),
      notes: async () => text,
    })

    it("hangs a file's notes on the group the file lands in", async () => {
      const nav = createDiscovery({
        '/p/button.preview.tsx': withNotes('Forms/Button', '# Button'),
      })()

      expect(await findNode(nav, 'Forms/Button')?.notes?.()).toBe('# Button')
    })

    // Notes describe the component, so they stay on its group rather than
    // spreading to the groups above it.
    it('leaves a group without a notes file, and its ancestors, with none', () => {
      const nav = createDiscovery({
        '/p/button.preview.tsx': withNotes('Forms/Button', '# Button'),
        '/p/card.preview.tsx': previewFile('Surfaces/Card', { Primary: preview() }),
      })()

      expect(findNode(nav, 'Forms')?.notes).toBeUndefined()
      expect(findNode(nav, 'Surfaces/Card')?.notes).toBeUndefined()
    })

    it('keeps the first notes and warns when two files share a nav path', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

      const nav = createDiscovery({
        '/p/a.preview.tsx': {
          ...previewFile('Forms/Button', { Primary: preview() }),
          notes: async () => 'first',
        },
        '/p/b.preview.tsx': {
          ...previewFile('Forms/Button', { Ghost: preview() }),
          notes: async () => 'second',
        },
      })()

      expect(await findNode(nav, 'Forms/Button')?.notes?.()).toBe('first')
      expect(warn).toHaveBeenCalledTimes(1)
      expect(warn.mock.calls[0][0]).toContain('/p/b.preview.tsx')
    })
  })

  describe('memoization', () => {
    const files = { '/p/x.preview.tsx': previewFile('Forms', { Primary: preview() }) }
    const nav: NavItem[] = [{ label: 'Forms' }]

    // The root route calls this on every render.
    it('returns the same tree on repeated calls', () => {
      const discover = createDiscovery(files, nav)

      expect(discover()).toBe(discover())
    })

    it('reads the modules only once', () => {
      let reads = 0
      const counted = new Proxy(files, {
        ownKeys: (target) => {
          reads++
          return Reflect.ownKeys(target)
        },
      })
      const discover = createDiscovery(counted, nav)

      discover()
      discover()

      expect(reads).toBe(1)
    })

    // Per instance, not module-global. The full-reload strategy in the previews
    // plugin depends on a fresh instance producing a fresh tree.
    it('does not share a cache between instances', () => {
      expect(createDiscovery(files, nav)()).not.toBe(createDiscovery(files, nav)())
    })
  })
})
