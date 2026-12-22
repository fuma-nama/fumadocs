# Build a docs site with Fumadocs

The site is set up. What makes it a real docs site is still to do: content from the actual product, its brand, and the features it needs.

Each part has a guide. Read a guide when you start its part:

1. `npx @fumadocs/cli@latest agent plan`: study what you document, and plan the pages.
2. `npx @fumadocs/cli@latest agent write`: the syntax and style of pages.
3. `npx @fumadocs/cli@latest agent design`: name, logo, colors and layout.
4. `npx @fumadocs/cli@latest agent features`: search, AI chat, Open Graph images and more.

Find out what you can from the code and the web yourself. Ask the user only for what you can't find, like what to document when it isn't in this repository.

After each part, build the site and run this command again. It reads the project every time, and prints hints on the mistakes it finds:

```bash
{build}
npx @fumadocs/cli@latest agent
```

To upgrade Fumadocs, follow https://fumadocs.dev/docs/{framework}/upgrade.md
