---
"react-foundry": patch
---

The accessibility check re-runs on `r`, which leaves the pointer in place so a tooltip or hover card is still showing when it is scanned. Elements under "Could not be checked" now give axe's reason on its own instead of a "Fix any of the following" list, and that section's note names the usual causes (overlap, or an image or gradient background) rather than off-screen elements.
