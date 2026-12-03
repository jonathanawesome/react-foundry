import type { NavNode } from '@react-foundry/core'
import { chromeSurfaceProps } from '@react-foundry/style'
import { Link } from '@tanstack/react-router'
import { useEffect, useState } from 'react'

import { Markdown } from '../markdown/markdown'
import { Scrollable } from '../scrollable/scrollable'
import { componentLandingStyles as styles } from './component-landing.css'

interface ComponentLandingProps {
  node: NavNode | null
  path: string
}

/**
 * Fetches a group's notes, when it has any.
 *
 * What comes back is tagged with the path it was fetched for and only handed out while
 * that is still the group on screen, so moving between two groups never shows the first
 * one's notes under the second one's title while the second's are still loading.
 */
function useNotes(node: NavNode | null): string | null {
  const [loaded, setLoaded] = useState<{ path: string; source: string } | null>(null)

  const path = node?.path
  const load = node?.notes

  useEffect(() => {
    if (!load || path === undefined) return

    let stale = false

    load()
      .then((source) => {
        if (!stale) setLoaded({ path, source })
      })
      // A page without its notes is still a working page, so a failed fetch just
      // leaves them off.
      .catch(() => {})

    return () => {
      stale = true
    }
  }, [load, path])

  return load && loaded && loaded.path === path ? loaded.source : null
}

/**
 * Landing view for a nav path that resolves to a group rather than a preview.
 *
 * Shows the group's notes when it has them, then lists what sits under it, so a
 * partial URL is a useful page instead of a dead end.
 */
export const ComponentLanding = ({ node, path }: ComponentLandingProps) => {
  const notes = useNotes(node)

  if (!node) {
    return (
      <div {...chromeSurfaceProps(styles.notFound)}>
        <h1>Not found</h1>
        <p>Nothing is registered at &quot;{path}&quot;.</p>
        <Link to="/">← Back to home</Link>
      </div>
    )
  }

  // A group that holds only notes is not empty, even before they have loaded.
  const isEmpty = node.leaves.length === 0 && node.children.length === 0 && !node.notes

  // The landing sits in a column that is exactly the height of the window, so a page
  // longer than that has to scroll within it: the layout around it clips.
  return (
    <Scrollable className={styles.scroller}>
      <div {...chromeSurfaceProps(styles.container)}>
        <h1 className={styles.title}>{node.label}</h1>
        <p className={styles.sourcePath}>{node.path}</p>

        {isEmpty && <p className={styles.emptyState}>Nothing here yet.</p>}

        {notes !== null && <Markdown source={notes} className={styles.notes} />}

        {node.leaves.length > 0 && (
          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>Previews</h2>
            <ul className={styles.list}>
              {node.leaves.map((leaf) => (
                <li key={leaf.id} className={styles.listItem}>
                  <Link to="/$" params={{ _splat: leaf.id }} className={styles.itemLink}>
                    {leaf.label}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {node.children.length > 0 && (
          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>Sections</h2>
            <ul className={styles.list}>
              {node.children.map((child) => (
                <li key={child.path} className={styles.listItem}>
                  <Link
                    to="/$"
                    params={{ _splat: child.path }}
                    className={styles.itemLink}
                  >
                    {child.label}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </Scrollable>
  )
}
