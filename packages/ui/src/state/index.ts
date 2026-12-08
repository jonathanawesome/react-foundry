import { create } from 'zustand'
import { persist } from 'zustand/middleware'

import { createSelectors } from './create-selectors'

/** What focus mode hid, so leaving it puts back exactly that. */
export type FocusSnapshot = {
  isShelfOpen: boolean
  isPanelOpen: boolean
  isAccessibilityEnabled: boolean
}

type UIStore = {
  // accessibility
  isAccessibilityEnabled: boolean
  toggleAccessibility: () => void

  // shelf — a single open state that both shows it and reserves its gutter
  isShelfOpen: boolean
  toggleShelf: () => void

  // props panel — same single-open-state model
  isPanelOpen: boolean
  togglePanel: () => void

  // focus mode: shelf, panel and accessibility panel out of the way at once
  /**
   * What was showing when focus mode began, or null outside it. The snapshot is the mode:
   * there is no separate flag that could disagree with it.
   */
  focusSnapshot: FocusSnapshot | null
  /** Hides all three, or puts back what the snapshot recorded. */
  toggleFocus: () => void

  // nav tree
  /** Paths of expanded nav nodes. An array rather than a Set so it serializes. */
  expandedNodes: string[]
  toggleNode: (path: string) => void
  expandNodes: (paths: string[]) => void
  /** Leaves exactly these paths open, closing every other node. */
  collapseNodesTo: (paths: string[]) => void
  /** Drops expanded paths that no longer name a node, e.g. a renamed folder. */
  pruneNodes: (validPaths: string[]) => void
}

const uiStore = create<UIStore>()(
  persist(
    (set, get) => ({
      isAccessibilityEnabled: false,
      isShelfOpen: true,
      isPanelOpen: true,
      focusSnapshot: null,
      expandedNodes: [],

      // Each single toggle also leaves focus mode. Opening the shelf while focused is a
      // decision about the layout, and a later `f` restoring the snapshot over it would
      // undo that decision with a key that looks like it only exits a mode.
      toggleAccessibility: () => {
        const isAccessibilityEnabled = get().isAccessibilityEnabled
        return set({
          isAccessibilityEnabled: !isAccessibilityEnabled,
          focusSnapshot: null,
        })
      },

      toggleShelf: () => {
        const isShelfOpen = get().isShelfOpen
        return set({ isShelfOpen: !isShelfOpen, focusSnapshot: null })
      },

      togglePanel: () => {
        const isPanelOpen = get().isPanelOpen
        return set({ isPanelOpen: !isPanelOpen, focusSnapshot: null })
      },

      toggleFocus: () => {
        const { focusSnapshot, isShelfOpen, isPanelOpen, isAccessibilityEnabled } = get()

        if (focusSnapshot) return set({ ...focusSnapshot, focusSnapshot: null })

        return set({
          focusSnapshot: { isShelfOpen, isPanelOpen, isAccessibilityEnabled },
          isShelfOpen: false,
          isPanelOpen: false,
          isAccessibilityEnabled: false,
        })
      },

      toggleNode: (path) => {
        const expandedNodes = get().expandedNodes

        return set({
          expandedNodes: expandedNodes.includes(path)
            ? expandedNodes.filter((p) => p !== path)
            : [...expandedNodes, path],
        })
      },

      expandNodes: (paths) => {
        const expandedNodes = get().expandedNodes
        const missing = paths.filter((p) => !expandedNodes.includes(p))

        // Skip the write when nothing is new, so auto-expanding on navigation
        // does not trigger a re-render or a storage write on every route change.
        if (missing.length === 0) return

        return set({ expandedNodes: [...expandedNodes, ...missing] })
      },

      collapseNodesTo: (paths) => {
        const expandedNodes = get().expandedNodes
        const isSame =
          paths.length === expandedNodes.length &&
          paths.every((path) => expandedNodes.includes(path))

        // Same contract as expandNodes: a click that changes nothing must not
        // re-render the shelf or rewrite storage.
        if (isSame) return

        return set({ expandedNodes: paths })
      },

      pruneNodes: (validPaths) => {
        const expandedNodes = get().expandedNodes
        const valid = new Set(validPaths)
        const kept = expandedNodes.filter((path) => valid.has(path))

        // Same contract as expandNodes: when nothing was stale, keep the array
        // reference, or every boot re-renders the shelf and rewrites storage.
        if (kept.length === expandedNodes.length) return

        return set({ expandedNodes: kept })
      },
    }),
    {
      name: 'react-foundry-ui',

      // Editing a preview file reloads the page, so without persistence the
      // shelf and panel would collapse, and the tree would fold shut, on every save.
      partialize: (state) => ({
        isAccessibilityEnabled: state.isAccessibilityEnabled,
        isShelfOpen: state.isShelfOpen,
        isPanelOpen: state.isPanelOpen,
        // Persisted with the three it hid, or a save while focused would reload into a
        // bare canvas with nothing for `f` to put back.
        focusSnapshot: state.focusSnapshot,
        expandedNodes: state.expandedNodes,
      }),
    }
  )
)

export const useUIStore = createSelectors(uiStore)
