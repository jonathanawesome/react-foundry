---
"react-foundry": patch
---

A link can now point at part of a preview: add `?_highlight=<css selector>` and every matching element is ringed on arrival, including ones in a portal, with the first scrolled to center. The ring stands clear of the element and has no fill, so its own colors stay visible. It clears from its close button, on Escape, on a control change, on pinning a node from the accessibility panel, and on navigating away.
