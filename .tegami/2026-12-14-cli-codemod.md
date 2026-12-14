---
packages:
  '@fumadocs/cli': patch
---

### Codemods for major versions

- New `fumadocs codemod <package> --from <version>` command migrates your code after you install a new major version, and lists the steps left to you.
- `--to` defaults to the installed version, so update bots like Renovate can run it after an upgrade.
- Migrate projects to Fumadocs MDX 16 with `fumadocs codemod fumadocs-mdx --from 15`.
