import { createPreview, type NavPath } from 'react-foundry'

export const nav: NavPath = 'Dogfood/Fullscreen'

const border = '1px solid color-mix(in srgb, currentColor 20%, transparent)'

// Sized with percentages, never viewport units: the canvas is the space between the shelf
// and the controls panel, so `100vw` would run underneath both.
const AppShell = ({ rows }: { rows: number }) => (
  <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100%' }}>
    <header style={{ padding: '12px 16px', borderBottom: border }}>App header</header>
    <div style={{ display: 'flex', flex: 1 }}>
      <nav style={{ width: 200, padding: 16, borderRight: border }}>Sidebar</nav>
      <main style={{ flex: 1, minWidth: 0, padding: 16 }}>
        {Array.from({ length: rows }, (_, i) => (
          <p key={i}>Row {i + 1}</p>
        ))}
      </main>
    </div>
  </div>
)

// Shorter than the canvas: the shell should still reach all four edges.
export const FillsTheCanvas = createPreview({
  layout: 'fullscreen',
  render: () => <AppShell rows={3} />,
})

// Taller than the canvas: the canvas scrolls and the header stays reachable.
export const ScrollsWhenTall = createPreview({
  layout: 'fullscreen',
  render: () => <AppShell rows={60} />,
})

// The same shell without the option, for comparison: padded, centered, shrink-to-fit.
export const CenteredForComparison = createPreview(() => <AppShell rows={3} />)
