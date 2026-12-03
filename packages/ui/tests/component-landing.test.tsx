import type { NavNode, PreviewLeaf } from '@react-foundry/core'
import { fireEvent, screen } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'

import { ComponentLanding } from '../src/components/component-landing/component-landing'
import { renderWithRouter } from './test-utils'

const load = async () => ({})

function leaf(id: string, label = id.split('/').pop() ?? id): PreviewLeaf {
  return { id, label, exportName: label, load }
}

function node(
  path: string,
  { leaves = [], children = [] }: { leaves?: PreviewLeaf[]; children?: NavNode[] } = {}
): NavNode {
  return { label: path.split('/').pop() ?? path, path, children, leaves }
}

describe('ComponentLanding', () => {
  it('names the missing path when there is no node', async () => {
    await renderWithRouter(<ComponentLanding node={null} path="Forms/Nope" />)

    expect(screen.getByRole('heading', { name: 'Not found' })).toBeInTheDocument()
    expect(screen.getByText(/Forms\/Nope/)).toBeInTheDocument()
  })

  it('offers a way home when there is no node', async () => {
    await renderWithRouter(<ComponentLanding node={null} path="Forms/Nope" />)

    expect(screen.getByRole('link')).toHaveAttribute('href', '/')
  })

  it('shows the node label and path', async () => {
    await renderWithRouter(<ComponentLanding node={node('Forms/Button')} path="x" />)

    expect(screen.getByRole('heading', { name: 'Button' })).toBeInTheDocument()
    expect(screen.getByText('Forms/Button')).toBeInTheDocument()
  })

  it('says so when a node has nothing under it', async () => {
    await renderWithRouter(<ComponentLanding node={node('Forms')} path="Forms" />)

    expect(screen.getByText('Nothing here yet.')).toBeInTheDocument()
  })

  it('lists previews when the node has leaves', async () => {
    const target = node('Forms', { leaves: [leaf('Forms/Primary')] })

    await renderWithRouter(<ComponentLanding node={target} path="Forms" />)

    expect(screen.getByRole('heading', { name: 'Previews' })).toBeInTheDocument()
    expect(screen.queryByText('Nothing here yet.')).not.toBeInTheDocument()
  })

  it('lists sections when the node has children', async () => {
    const target = node('Forms', { children: [node('Forms/Button')] })

    await renderWithRouter(<ComponentLanding node={target} path="Forms" />)

    expect(screen.getByRole('heading', { name: 'Sections' })).toBeInTheDocument()
  })

  it('lists both when the node has leaves and children', async () => {
    const target = node('Forms', {
      leaves: [leaf('Forms/Overview')],
      children: [node('Forms/Button')],
    })

    await renderWithRouter(<ComponentLanding node={target} path="Forms" />)

    expect(screen.getByRole('link', { name: 'Overview' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Button' })).toBeInTheDocument()
  })

  // Leaves link by id, children by path. Swapping them produces plausible URLs
  // that resolve to nothing.
  it('links a leaf by its id and a child by its path', async () => {
    const target = node('Forms', {
      leaves: [leaf('Forms/Overview')],
      children: [node('Forms/Button')],
    })

    await renderWithRouter(<ComponentLanding node={target} path="Forms" />)

    expect(screen.getByRole('link', { name: 'Overview' })).toHaveAttribute(
      'href',
      '/Forms/Overview'
    )
    expect(screen.getByRole('link', { name: 'Button' })).toHaveAttribute(
      'href',
      '/Forms/Button'
    )
  })

  it('uses the leaf label rather than its export name', async () => {
    const custom: PreviewLeaf = {
      id: 'Forms/AllSizes',
      label: 'Every Size',
      exportName: 'AllSizes',
      load,
    }

    await renderWithRouter(
      <ComponentLanding node={node('Forms', { leaves: [custom] })} path="Forms" />
    )

    expect(screen.getByRole('link', { name: 'Every Size' })).toHaveAttribute(
      'href',
      '/Forms/AllSizes'
    )
  })

  describe('notes', () => {
    const withNotes = (path: string, notes: NavNode['notes']): NavNode => ({
      ...node(path, { leaves: [leaf(`${path}/Primary`)] }),
      notes,
    })

    it("renders a group's notes as markdown", async () => {
      const target = withNotes('Forms/Button', async () => 'Use **one** per view.')

      await renderWithRouter(<ComponentLanding node={target} path="Forms/Button" />)

      expect((await screen.findByText('one')).tagName).toBe('STRONG')
    })

    it('puts the notes ahead of the list of previews', async () => {
      const target = withNotes('Forms/Button', async () => 'Use one per view.')

      await renderWithRouter(<ComponentLanding node={target} path="Forms/Button" />)

      const notes = await screen.findByText('Use one per view.')
      const previews = screen.getByRole('heading', { name: 'Previews' })
      expect(
        notes.compareDocumentPosition(previews) & Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy()
    })

    it('does not call a group holding only notes empty', async () => {
      const target: NavNode = { ...node('Guides'), notes: async () => 'Start here.' }

      await renderWithRouter(<ComponentLanding node={target} path="Guides" />)

      expect(await screen.findByText('Start here.')).toBeInTheDocument()
      expect(screen.queryByText('Nothing here yet.')).not.toBeInTheDocument()
    })

    // The page is still useful without them.
    it('leaves the notes off when they fail to load', async () => {
      const target = withNotes('Forms/Button', async () => {
        throw new Error('chunk failed')
      })

      await renderWithRouter(<ComponentLanding node={target} path="Forms/Button" />)

      expect(screen.getByRole('heading', { name: 'Previews' })).toBeInTheDocument()
    })

    // Notes for one group must never sit under another group's title.
    it("drops the previous group's notes when the group changes", async () => {
      const button = withNotes('Forms/Button', async () => 'About the button.')
      const card = node('Surfaces/Card', { leaves: [leaf('Surfaces/Card/Primary')] })

      // The router helper closes over what it renders, so the move from one group
      // to the next has to happen from inside.
      function TwoGroups() {
        const [current, setCurrent] = useState(button)
        return (
          <>
            <button type="button" onClick={() => setCurrent(card)}>
              Go to card
            </button>
            <ComponentLanding node={current} path={current.path} />
          </>
        )
      }

      await renderWithRouter(<TwoGroups />)
      await screen.findByText('About the button.')

      fireEvent.click(screen.getByRole('button', { name: 'Go to card' }))

      expect(screen.getByRole('heading', { name: 'Card' })).toBeInTheDocument()
      expect(screen.queryByText('About the button.')).not.toBeInTheDocument()
    })
  })
})
