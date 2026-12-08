import { beforeEach, describe, expect, it } from 'vitest'

import { useUIStore } from '../src/state'

const initialState = {
  isAccessibilityEnabled: false,
  isShelfOpen: true,
  isPanelOpen: true,
  focusSnapshot: null,
  expandedNodes: [],
}

describe('useUIStore', () => {
  beforeEach(() => {
    useUIStore.setState(initialState)
  })

  it('starts with the shelf and panel open and accessibility off', () => {
    const state = useUIStore.getState()

    expect(state.isShelfOpen).toBe(true)
    expect(state.isPanelOpen).toBe(true)
    expect(state.isAccessibilityEnabled).toBe(false)
  })

  it('toggles accessibility in both directions', () => {
    useUIStore.getState().toggleAccessibility()
    expect(useUIStore.getState().isAccessibilityEnabled).toBe(true)

    useUIStore.getState().toggleAccessibility()
    expect(useUIStore.getState().isAccessibilityEnabled).toBe(false)
  })

  it('toggles the shelf in both directions', () => {
    useUIStore.getState().toggleShelf()
    expect(useUIStore.getState().isShelfOpen).toBe(false)

    useUIStore.getState().toggleShelf()
    expect(useUIStore.getState().isShelfOpen).toBe(true)
  })

  it('toggles the panel in both directions', () => {
    useUIStore.getState().togglePanel()
    expect(useUIStore.getState().isPanelOpen).toBe(false)

    useUIStore.getState().togglePanel()
    expect(useUIStore.getState().isPanelOpen).toBe(true)
  })

  describe('focus mode', () => {
    it('hides the shelf, panel and accessibility panel together', () => {
      useUIStore.setState({ isAccessibilityEnabled: true })
      useUIStore.getState().toggleFocus()

      const state = useUIStore.getState()
      expect(state.isShelfOpen).toBe(false)
      expect(state.isPanelOpen).toBe(false)
      expect(state.isAccessibilityEnabled).toBe(false)
      expect(state.focusSnapshot).not.toBeNull()
    })

    it('puts back exactly what was showing', () => {
      useUIStore.setState({ isShelfOpen: false, isAccessibilityEnabled: true })
      useUIStore.getState().toggleFocus()
      useUIStore.getState().toggleFocus()

      const state = useUIStore.getState()
      expect(state.isShelfOpen).toBe(false)
      expect(state.isPanelOpen).toBe(true)
      expect(state.isAccessibilityEnabled).toBe(true)
      expect(state.focusSnapshot).toBeNull()
    })

    it.each([
      ['toggleShelf', 'isShelfOpen'],
      ['togglePanel', 'isPanelOpen'],
      ['toggleAccessibility', 'isAccessibilityEnabled'],
    ] as const)('leaves focus mode on %s, keeping that one change', (action, key) => {
      useUIStore.getState().toggleFocus()
      useUIStore.getState()[action]()

      const state = useUIStore.getState()
      expect(state.focusSnapshot).toBeNull()
      expect(state[key]).toBe(true)

      // The next press enters focus mode again rather than restoring a stale snapshot.
      useUIStore.getState().toggleFocus()
      expect(useUIStore.getState()[key]).toBe(false)
    })
  })

  it('exposes a selector hook for every state key, including actions', () => {
    expect(Object.keys(useUIStore.use).sort()).toEqual(
      Object.keys(useUIStore.getState()).sort()
    )
  })

  // Editing a preview file reloads the page, so this is what stops the shelf
  // collapsing on every save.
  describe('expanded nodes', () => {
    it('starts with nothing expanded', () => {
      expect(useUIStore.getState().expandedNodes).toEqual([])
    })

    it('toggles a node in both directions', () => {
      useUIStore.getState().toggleNode('Forms')
      expect(useUIStore.getState().expandedNodes).toEqual(['Forms'])

      useUIStore.getState().toggleNode('Forms')
      expect(useUIStore.getState().expandedNodes).toEqual([])
    })

    it('keeps other nodes untouched when toggling one', () => {
      useUIStore.getState().toggleNode('Forms')
      useUIStore.getState().toggleNode('Layout')
      useUIStore.getState().toggleNode('Forms')

      expect(useUIStore.getState().expandedNodes).toEqual(['Layout'])
    })

    it('expands several ancestors at once', () => {
      useUIStore.getState().expandNodes(['a', 'a/b', 'a/b/c'])

      expect(useUIStore.getState().expandedNodes).toEqual(['a', 'a/b', 'a/b/c'])
    })

    it('does not duplicate an already expanded node', () => {
      useUIStore.getState().toggleNode('a')
      useUIStore.getState().expandNodes(['a', 'a/b'])

      expect(useUIStore.getState().expandedNodes).toEqual(['a', 'a/b'])
    })

    // Auto-expanding runs on every navigation, so a no-op must not write. A new
    // array reference would re-render the shelf and hit storage each time.
    it('keeps the same array reference when nothing is new', () => {
      useUIStore.getState().expandNodes(['a'])
      const before = useUIStore.getState().expandedNodes

      useUIStore.getState().expandNodes(['a'])

      expect(useUIStore.getState().expandedNodes).toBe(before)
    })

    describe('collapsing', () => {
      it('leaves only the given paths open', () => {
        useUIStore.getState().expandNodes(['a', 'a/b', 'Forms', 'Layout'])

        useUIStore.getState().collapseNodesTo(['a', 'a/b'])

        expect(useUIStore.getState().expandedNodes).toEqual(['a', 'a/b'])
      })

      // The button means "show me where I am", so an ancestor closed by hand
      // comes back.
      it('opens a given path that was closed', () => {
        useUIStore.getState().expandNodes(['Forms'])

        useUIStore.getState().collapseNodesTo(['a', 'a/b'])

        expect(useUIStore.getState().expandedNodes).toEqual(['a', 'a/b'])
      })

      it('closes everything when given no paths', () => {
        useUIStore.getState().expandNodes(['a', 'Forms'])

        useUIStore.getState().collapseNodesTo([])

        expect(useUIStore.getState().expandedNodes).toEqual([])
      })

      it('keeps the same array reference when nothing changes', () => {
        useUIStore.getState().expandNodes(['a', 'a/b'])
        const before = useUIStore.getState().expandedNodes

        useUIStore.getState().collapseNodesTo(['a/b', 'a'])

        expect(useUIStore.getState().expandedNodes).toBe(before)
      })
    })

    // Nothing else ever removes a path, so renaming a nav folder would otherwise
    // strand its old paths in storage for good.
    describe('pruning', () => {
      it('drops paths the tree no longer has, keeping the rest', () => {
        useUIStore.getState().expandNodes(['Bricks', 'Bricks/Editor', 'Exported'])

        useUIStore.getState().pruneNodes(['Bricks', 'Bricks/Editor'])

        expect(useUIStore.getState().expandedNodes).toEqual(['Bricks', 'Bricks/Editor'])
      })

      it('clears everything when no path is valid', () => {
        useUIStore.getState().expandNodes(['a', 'a/b'])

        useUIStore.getState().pruneNodes([])

        expect(useUIStore.getState().expandedNodes).toEqual([])
      })

      it('ignores valid paths that were never expanded', () => {
        useUIStore.getState().expandNodes(['a'])

        useUIStore.getState().pruneNodes(['a', 'b', 'c'])

        expect(useUIStore.getState().expandedNodes).toEqual(['a'])
      })

      // Pruning runs on every boot, so a no-op must not write. Losing this
      // guard costs a re-render and a storage write each load, silently.
      it('keeps the same array reference when nothing is stale', () => {
        useUIStore.getState().expandNodes(['a', 'a/b'])
        const before = useUIStore.getState().expandedNodes

        useUIStore.getState().pruneNodes(['a', 'a/b'])

        expect(useUIStore.getState().expandedNodes).toBe(before)
      })
    })
  })
})
