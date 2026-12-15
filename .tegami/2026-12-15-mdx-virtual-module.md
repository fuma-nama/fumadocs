---
packages:
  'fumadocs-mdx': patch
---

### Compile virtual MDX modules again

- An `.mdx` module that a Vite plugin serves as a virtual module, with an id that starts with `\0`, compiles instead of throwing in `statSync()`.
