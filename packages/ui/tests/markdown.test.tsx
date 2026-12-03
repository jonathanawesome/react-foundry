import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { Markdown } from '../src/components/markdown/markdown'
import { markdownStyles } from '../src/components/markdown/markdown.css'

// The parser arrives through a dynamic import, so every render lands a tick late.
describe('Markdown', () => {
  it('renders markdown as elements', async () => {
    render(<Markdown source={'# Button\n\nA **bold** claim.'} />)

    expect(await screen.findByRole('heading', { level: 1, name: 'Button' })).toBeVisible()
    expect(screen.getByText('bold').tagName).toBe('STRONG')
  })

  it('renders the GitHub extensions: tables, task lists and strikethrough', async () => {
    const source = [
      '| Prop | Type |',
      '| --- | --- |',
      '| size | string |',
      '',
      '- [x] done',
      '- [ ] not done',
      '',
      '~~gone~~',
    ].join('\n')

    render(<Markdown source={source} />)

    expect(await screen.findByRole('table')).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Prop' })).toBeInTheDocument()
    expect(screen.getAllByRole('checkbox')).toHaveLength(2)
    expect(screen.getByText('gone').tagName).toBe('DEL')
  })

  it('passes raw html through', async () => {
    render(<Markdown source={'Press <kbd>Enter</kbd> to submit.'} />)

    expect((await screen.findByText('Enter')).tagName).toBe('KBD')
  })

  // Its styles assume foundry's resets, which only reach a marked surface.
  it('is a chrome surface', async () => {
    const { container } = render(<Markdown source="Hello" />)
    await screen.findByText('Hello')

    const root = container.firstElementChild
    expect(root).toHaveClass(markdownStyles.root)
    expect(root).toHaveAttribute('data-foundry-chrome')
  })

  it('composes a passed class after its own', async () => {
    const { container } = render(<Markdown source="Hello" className="mine" />)
    await screen.findByText('Hello')

    expect(container.firstElementChild).toHaveClass(markdownStyles.root, 'mine')
  })

  it('re-renders when the source changes', async () => {
    const { rerender } = render(<Markdown source="# First" />)
    await screen.findByRole('heading', { name: 'First' })

    rerender(<Markdown source="# Second" />)

    expect(await screen.findByRole('heading', { name: 'Second' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'First' })).not.toBeInTheDocument()
  })
})
