import { Markdown } from '@react-foundry/ui'
import { createPreview, type NavPath } from 'react-foundry'

import kitchenSink from './markdown-kitchen-sink.md?raw'

export const nav: NavPath = 'Dogfood/Markdown'

// Every element markdown can produce, in one document, so a styling change can be
// checked against all of them at once. Held to the landing screen's column width,
// since that is where prose gets read.
export const EveryElement = createPreview({
  label: 'Every Element',
  render: () => (
    <div style={{ maxWidth: 800 }}>
      <Markdown source={kitchenSink} />
    </div>
  ),
})

const typical = `# Button

Triggers an action. Use one primary button per view, and \`ghost\` for everything else.

## When to use it

- Submitting a form
- Confirming a dialog
- Starting a flow

## Usage

\`\`\`tsx
<Button variant="primary">Save</Button>
\`\`\`

> Prefer a link when the action only navigates.
`

// What a component's page is likely to look like in practice: short, a few headings,
// a list and a snippet.
export const TypicalPage = createPreview({
  label: 'Typical Page',
  render: () => (
    <div style={{ maxWidth: 800 }}>
      <Markdown source={typical} />
    </div>
  ),
})
