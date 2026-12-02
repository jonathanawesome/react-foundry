---
'react-foundry': patch
---

Preview discovery now uses Node's built-in `glob` instead of the `glob` package, which removes that dependency and the advisories that came with it. This raises the minimum Node to 22.17, and a `previews` pattern no longer matches through a symlinked directory.
