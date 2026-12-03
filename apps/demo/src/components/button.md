Triggers an action. A screen should have one `primary` button, for the thing the screen is about; everything beside it is `secondary`.

## When to use it

- Submitting a form or confirming a dialog
- Starting a flow, such as "New project"
- Destroying something, with the `danger` variant

Reach for a link instead when the action only navigates.

## Variants

| Variant     | Use it for                                |
| ----------- | ----------------------------------------- |
| `primary`   | The one action the screen is about        |
| `secondary` | The actions beside it                     |
| `danger`    | An action that deletes or cannot be undone |

## Usage

```tsx
<Button variant="primary" onClick={save}>
  Save changes
</Button>
```

> `Button` forwards nothing to the underlying element, so it cannot stand in for a Base UI trigger. Give the trigger the `buttonStyles` class instead.
