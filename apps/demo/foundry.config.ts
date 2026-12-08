import { defineConfig } from 'react-foundry'

export default defineConfig({
  previews: 'src/**/*.preview.tsx',
  port: 5173,
  title: 'Foundry Demo - Base',
  nav: [
    // Foundry previewing its own presentational primitives.
    {
      label: 'Dogfood',
      children: [
        { label: 'Accessibility Violations' },
        { label: 'Badge' },
        { label: 'Collapsible Section' },
        { label: 'Control Field' },
        { label: 'Fullscreen' },
        { label: 'Highlight Link' },
        { label: 'Icon' },
        { label: 'Icon Button' },
        { label: 'Markdown' },
        { label: 'Providers' },
        { label: 'Render True' },
        { label: 'Scrollable' },
        { label: 'Tooltip' },
      ],
    },
    // Example components built on Base UI, showing the authoring surface.
    {
      label: 'Demo',
      children: [
        {
          label: 'Inputs',
          children: [{ label: 'Checkbox' }, { label: 'Switch' }, { label: 'Slider' }],
        },
        { label: 'Actions', children: [{ label: 'Button' }] },
        { label: 'Surfaces', children: [{ label: 'Card' }] },
        {
          label: 'Overlays',
          children: [{ label: 'Dialog' }, { label: 'Menu' }, { label: 'Popover' }],
        },
        {
          label: 'Disclosure',
          children: [{ label: 'Accordion' }, { label: 'Tabs' }],
        },
      ],
    },
  ],
})
