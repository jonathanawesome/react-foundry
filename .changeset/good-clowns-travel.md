---
"react-foundry": patch
---

Previews of whole pages get three new tools. `createPreview` takes `layout: 'fullscreen'`, which drops the canvas padding and stretches the preview to the pane's edges. Focus mode, on `f` or the first toolbar button, hides the shelf, props panel and accessibility panel together and restores exactly what was showing, and the toolbar slides closed to that one button while it is on. Adding `?_chrome=false` to a preview's URL renders it alone on a canvas the size of the window, so viewport units, fixed positioning and media queries behave as they will in an app; the new Open Preview in New Tab toolbar button, on `o`, builds that link with the current control values.
