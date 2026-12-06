---
packages:
  'fumadocs-ui': patch
  '@fumadocs/base-ui': patch
  '@fumadocs/ai-chat': patch
  '@fumadocs/asyncapi': patch
  '@fumadocs/graphql': patch
  '@fumadocs/notion': patch
  'fumadocs-openapi': patch
  'fumadocs-python': patch
  '@fumadocs/story': patch
---

### Bundled icons

- The UI packages and integrations ship the Lucide icons they use, so `lucide-react` is no longer a dependency. Add it to your app if you import it.
- A `<LucideProvider>` in the app no longer changes the icons of Fumadocs.
