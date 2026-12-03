import { chromeSurfaceProps } from '@react-foundry/style'
import { useEffect, useState } from 'react'

import { markdownStyles } from './markdown.css'

export interface MarkdownProps {
  /** The markdown to render, as written. */
  source: string
  /** Composes after the base style, for layout the caller owns. */
  className?: string
}

/**
 * Renders a markdown string as styled prose.
 *
 * A chrome surface in its own right, so it reads the same wherever it is put: the
 * styles below assume foundry's resets, and without the mark a list or a heading would
 * fall back to whatever the surrounding document does to one.
 *
 * Raw HTML in the source is passed through as written. The source is the author's own
 * file, read from their repo, so it is trusted the way their preview code is.
 */
export function Markdown({ source, className }: MarkdownProps) {
  const [html, setHtml] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let stale = false

    // Loaded on demand: the parser is only needed once something with markdown is on
    // screen, so it stays out of the initial bundle as its own chunk.
    import('marked')
      .then(({ marked }) => {
        if (stale) return
        setHtml(marked.parse(source, { async: false, gfm: true }))
        setFailed(false)
      })
      .catch(() => {
        if (!stale) setFailed(true)
      })

    return () => {
      stale = true
    }
  }, [source])

  const surface = chromeSurfaceProps(
    ...(className ? [markdownStyles.root, className] : [markdownStyles.root])
  )

  // Unparsed markdown is still readable, which beats an empty space where the words
  // should be.
  if (failed) {
    return (
      <div {...surface}>
        <pre>{source}</pre>
      </div>
    )
  }

  // Nothing until the first parse lands, rather than a flash of raw source. A later
  // `source` keeps showing the previous render until its own is ready.
  if (html === null) return null

  return <div {...surface} dangerouslySetInnerHTML={{ __html: html }} />
}
