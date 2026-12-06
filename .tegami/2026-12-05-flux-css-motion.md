---
packages:
  'fumadocs-ui': minor
  '@fumadocs/base-ui': minor
---

### Flux layout without Motion

- Refactored the Flux layout to animate with CSS, the UI packages no longer depend on `motion`.
- `NavigationPanel` and `NavigationPanelOverlay` accept the props of a `div`, wrap them with `motion.create()` for Motion props.
- Icons and labels in the server HTML show at first paint instead of fading in after hydration.
- Pages with narrow content take the full width of the Flux layout.
