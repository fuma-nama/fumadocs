---
packages:
  'fumadocs-ui': minor
  '@fumadocs/base-ui': minor
---

### Flux layout without Motion

- Refactored the Flux layout to animate with CSS, so the UI packages no longer depend on `motion`.
- `NavigationPanel` and `NavigationPanelOverlay` accept the props of a `div`. Wrap them with `motion.create()` for Motion props.
- Icons and labels in the server HTML no longer wait for hydration to appear.
- Pages with narrow content take the full width of the Flux layout.
