# react-foundry

## 0.0.24

### Patch Changes

- 2a9f5bf: The accessibility check re-runs on `r`, which leaves the pointer in place so a tooltip or hover card is still showing when it is scanned. Elements under "Could not be checked" now give axe's reason on its own instead of a "Fix any of the following" list, and that section's note names the usual causes (overlap, or an image or gradient background) rather than off-screen elements.

## 0.0.23

### Patch Changes

- 70435ef: Previews of whole pages get three new tools. `createPreview` takes `layout: 'fullscreen'`, which drops the canvas padding and stretches the preview to the pane's edges. Focus mode, on `f` or the first toolbar button, hides the shelf, props panel and accessibility panel together and restores exactly what was showing, and the toolbar slides closed to that one button while it is on. Adding `?_chrome=false` to a preview's URL renders it alone on a canvas the size of the window, so viewport units, fixed positioning and media queries behave as they will in an app; the new Open Preview in New Tab toolbar button, on `o`, builds that link with the current control values.

## 0.0.22

### Patch Changes

- fca63c9: A markdown file beside a preview file (`button.md` next to `button.preview.tsx`) is now shown on that component's landing screen, above its list of previews. A group with a page gets a docs icon in the shelf that opens it, and the landing screen scrolls.
- 61936ec: A link can now point at part of a preview: add `?_highlight=<css selector>` and every matching element is ringed on arrival, including ones in a portal, with the first scrolled to center. The ring stands clear of the element and has no fill, so its own colors stay visible. It clears from its close button, on Escape, on a control change, on pinning a node from the accessibility panel, and on navigating away.
- 1e67a38: The accessibility checker's results now fade out when you change previews instead of vanishing, and its panel uses the theme's spacing, type and shadow tokens. Saving two preview files at nearly the same moment no longer drops one of the changes.
- fca63c9: The accessibility checker's re-run icon now spins while a check runs, and the header status dims and fades instead of flickering through a "Scanning..." label.

## 0.0.21

### Patch Changes

- 6c16d0c: Runtime dependencies are now caret ranges instead of exact versions, so your package manager can dedupe them and pick up patch releases without waiting for a Foundry release.
- 6c16d0c: Preview discovery now uses Node's built-in `glob` instead of the `glob` package, which removes that dependency and the advisories that came with it. This raises the minimum Node to 22.17, and a `previews` pattern no longer matches through a symlinked directory.

## 0.0.20

### Patch Changes

- 1b9ee1b: Prop docs now use the TypeScript 7 API and need TypeScript 7; on older versions the info mark shows the control's own definition. Fixes a crash when TypeScript 7 was installed.

## 0.0.19

### Patch Changes

- 394793d: The shelf gains a Collapse Others button that folds the nav tree down to the current preview, and it scrolls the active item into view on load and on navigation. Folder rows get more space between the chevron and the label, and a padded hover fill.

## 0.0.18

### Patch Changes

- 4ca6709: Restore the `react` and `react-dom` peer ranges to `^18.0.0 || ^19.0.0`. 0.0.17 published them pinned to `19.2.1`, which left React 18 projects with an unmet peer.

## 0.0.17

### Patch Changes

- 4422378: Vite is now a peer dependency (`^8.0.0`). Foundry runs on your project's Vite instead of shipping its own, so the plugins in your `foundry.config.ts` and the server they run in share one copy.

## 0.0.16

### Patch Changes

- f464950: Previews mount `render` as a component, so hooks work without a wrapper and state survives Fast Refresh. Controls gain `derive`, `label`, and a `list` type. The props panel gets collapsible sections and an info mark showing each prop's TypeScript type and description, read through the project's `typescript` (an optional peer, `>=5.4`). Numbers and booleans are written to the URL bare, and tooltips render in a portal so they are never clipped.

## 0.0.15

### Patch Changes

- ef5f4c6: Toolbar controls now have keyboard shortcuts, and a tooltip on each button naming the control and its key. <kbd>S</kbd> and <kbd>P</kbd> toggle the shelf and the controls panel, <kbd>T</kbd> flips the theme, <kbd>A</kbd> toggles the accessibility check.

  They are bare letters with no modifier, since the obvious chords are already taken by browsers. To stay out of your component's way, a keystroke is ignored when it lands on an input, a textarea, a select or a rich text editor on the canvas, when ctrl, cmd or alt is held, or when something closer to the keystroke has already handled it. The shortcut is announced to a screen reader as a description on the button, so it is discoverable without seeing the key cap.

## 0.0.14

### Patch Changes

- db167f9: Fixes nav items overlapping
- 1860327: recurse controlsFor into object-typed props

## 0.0.13

### Patch Changes

- e20ce6f: Add `controlsFor`, which accepts a component for typing.

## 0.0.12

### Patch Changes

- 2a020b7: Fix previews that render through a portal losing their margin and padding. Menus, popovers, dropdowns and tooltips mount on `document.body` by default in Base UI, Radix and Floating UI, which puts them outside the preview canvas, where foundry's chrome reset was stripping their spacing. The reset is now scoped to foundry's own chrome rather than to everything that is not the canvas, so a portalled popup renders exactly as it does in your app.

## 0.0.11

### Patch Changes

- 685f8ca: Fix hot reloading in the preview canvas: component and preview edits now patch in place instead of doing nothing. Changing `previews`, `port` or `host` now warns that a restart is needed.

## 0.0.10

### Patch Changes

- 156f5d3: Fixes and new API from a real migration onto foundry

## 0.0.9

### Patch Changes

- e93fe6a: Fix a crash on first load when installed from npm. The `use-sync-external-store` shim was inlined into the client bundle as CommonJS, leaving a `require("react")` call that throws in the browser. It is now external and resolves from foundry's own dependencies.

## 0.0.8

### Patch Changes

- 0dc7539: TanStack Router is no longer part of your project's module graph.

  Foundry's shell is built on TanStack Router, but that was leaking out: the
  app tree and the client bundle both carried bare `@tanstack/react-router`
  imports your Vite had to resolve, held together by a forced `dedupe` you
  could add to but never remove.

  If you use TanStack Router yourself, this was worse than overhead. Dedupe
  resolved the router from foundry's own directory, so a previewed component
  bound to foundry's copy and its provider. Calling `useParams()` in a preview
  didn't throw, it quietly returned the shell's own route params. Your previews
  now get your version and your context.

  If you don't use it, it's simply gone: `react-foundry` no longer depends on
  `@tanstack/react-router` or `@tanstack/react-store`, and neither is
  pre-bundled into your dev server.

  No API change, and nothing to do on your end.

- fee9468: Prune stale navigation UI state

## 0.0.7

### Patch Changes

- 9a50835: Document the a11y checker and style isolation
- ec0ad5e: Locate accessibility violations in the preview canvas, and reporthonestly on what was measured.

## 0.0.6

### Patch Changes

- 449088a: Fix router basepath

## 0.0.5

### Patch Changes

- e31cd97: Fix two pnpm-monorepo dev-server issues: pre-bundle and dedupe foundry's own app-shell runtime, and confine foundry's CSS to its chrome so previews render as they do in the consumer's app.

## 0.0.4

### Patch Changes

- 3134fcc: The `viteConfig` field on `FoundryConfig` is now typed against Vite 8's`UserConfig`, so plugins and config from a Vite 8 consumer type-check againstthe Vite version foundry actually runs.
- 885a266: Foundry now detects your monorepo workspace root (via Vite's own searchForWorkspaceRoot) and adds it to server.fs.allow automatically, so previews and providers that import symlinked workspace packages are served without hand-adding server.fs.allow to viteConfig. Outside a workspace this is a no-op.

## 0.0.3

### Patch Changes

- d8c30e9: Add demos
- 8495a32: Fix typed NavPath for monorepos where previews live in a separate package. Adds optional `navTypesPath` override.

## 0.0.2

### Patch Changes

- 8548846: Preview modules now load on demand
- 11ebc8c: Adds the ability to wrap all previews in Providers
