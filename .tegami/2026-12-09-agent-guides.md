---
packages:
  '@fumadocs/cli': patch
  'create-fumadocs-app': patch
---

### Guides for AI agents

- `fumadocs agent` prints guides for AI agents to plan and write the pages, apply the brand of a product, and configure features.
- It reads the project and prints hints on common mistakes, like a page that `meta.json` hides from the sidebar.
- The `AGENTS.md` of new projects points agents to the command.
- New projects have a designed home page: set the `content` at the top of `components/home-page.tsx`.
- `fumadocs feature home` replaces the home page with another art style (Minimal, Y2K, Plotter), and sets the typefaces of the site to match.
- `fumadocs feature type-table` and `fumadocs feature twoslash` set up generated type tables and Twoslash.
- The typefaces of new projects are set in `theme.css` and self-hosted, the templates no longer load Inter from Google Fonts.
- The React Router and TanStack Start templates render pages of path param folders with their params, and TanStack Start and Waku pages have titles.
