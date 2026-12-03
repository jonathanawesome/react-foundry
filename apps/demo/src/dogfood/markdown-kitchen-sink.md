# Heading level 1

A paragraph of body text directly under the top heading. It runs long enough to wrap onto a second line at the width of the landing screen, so the line height and measure can be judged rather than guessed at.

## Heading level 2

### Heading level 3

#### Heading level 4

##### Heading level 5

###### Heading level 6

## Inline elements

Plain text with **strong text**, _emphasized text_, **_both at once_**, and ~~struck through text~~. A [link to somewhere](https://example.com) sits inline, as does a bare one: https://example.com. Here is `inline code` in a sentence, and a key to press: <kbd>Cmd</kbd> + <kbd>K</kbd>.

A line that ends with a hard break\
continues here on the next line of the same paragraph.

Water is H<sub>2</sub>O and the area is 12 m<sup>2</sup>.

## Lists

An unordered list, nested three deep:

- First item
- Second item
  - Nested item
  - Another nested item
    - Nested twice
- Third item

An ordered list, nested three deep:

1. First step
2. Second step
   1. A sub-step
   2. Another sub-step
      1. A sub-sub-step
3. Third step

A task list:

- [x] A finished task
- [ ] An unfinished task
- [ ] Another, with `code` and a [link](https://example.com)

A list whose items hold more than one block:

- The first paragraph of an item.

  A second paragraph in the same item.

- An item with a code block:

  ```tsx
  <Button size="sm" />
  ```

## Block quotes

> A single-paragraph quote.

> A quote with more than one paragraph.
>
> The second paragraph, with **strong text** and `code` inside it.
>
> > And a quote nested inside the quote.

## Code

A fenced block with a language:

```tsx
import { Button } from './button'

export function Example() {
  return (
    <Button variant="primary" onClick={() => console.log('clicked')}>
      Save changes
    </Button>
  )
}
```

A fenced block with no language, and one line long enough to scroll:

```
pnpm add react-foundry --save-dev --filter my-design-system --workspace-root --prefer-offline --reporter=append-only
```

An indented block:

    const answer = 42

## Tables

| Prop       | Type                     | Default     | Description                     |
| ---------- | ------------------------ | ----------- | ------------------------------- |
| `variant`  | `'primary' \| 'ghost'`   | `'primary'` | The visual weight of the button |
| `size`     | `'sm' \| 'md' \| 'lg'`   | `'md'`      | How large the button renders    |
| `disabled` | `boolean`                | `false`     | Blocks interaction when set     |

Column alignment:

| Left aligned | Centered | Right aligned |
| :----------- | :------: | ------------: |
| a            |    b     |             1 |
| longer cell  |  middle  |         1,000 |

A table wider than the column, which should scroll rather than overflow:

| One | Two | Three | Four | Five | Six | Seven | Eight | Nine | Ten | Eleven | Twelve |
| --- | --- | ----- | ---- | ---- | --- | ----- | ----- | ---- | --- | ------ | ------ |
| A fairly long cell | A fairly long cell | A fairly long cell | A fairly long cell | A fairly long cell | A fairly long cell | A fairly long cell | A fairly long cell | A fairly long cell | A fairly long cell | A fairly long cell | A fairly long cell |

## Horizontal rule

Text above the rule.

---

Text below the rule.

## Images

![A gray placeholder rectangle](data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22480%22%20height%3D%22160%22%3E%3Crect%20width%3D%22480%22%20height%3D%22160%22%20fill%3D%22%23888%22%2F%3E%3C%2Fsvg%3E)

## Raw HTML

<details>
<summary>A disclosure written as HTML</summary>

Content inside the disclosure, with **markdown** still parsed.

</details>

## Long unbroken text

Averyveryverylongwordwithnobreaksinitatallthatwouldotherwisepushthecolumnwiderthanitshouldbeandcauseahorizontalscrollbaronthewholepage.
