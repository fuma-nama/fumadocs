/** the page's description in search results and link previews, and the hero's first sentence */
export const summary =
  'Fumadocs is a React documentation framework for developers, beautifully designed by Fuma\u{a0}Nama.';

/** shared by each page and its Markdown version */
export const copy = {
  hero: {
    title: 'Build better docs, in seconds.',
    body: summary,
    /** what Fumadocs brings, each answered by its row */
    strengths: [
      { row: 'features', text: 'The features docs need' },
      { row: 'layers', text: 'Every layer customizable' },
      { row: 'stack', text: 'Any React framework and CMS' },
    ] as const,
  },
  details: {
    title: 'Search finds the exact answer.',
    body: 'Readers answer their own questions instead of asking you. Search works from your first deploy, with no hosted service to pay for.',
  },
  write: {
    title: 'Content is code.',
    body: 'Your docs stay accurate as your code changes. They go through your code review, and an example that no longer type-checks fails the build.',
  },
  generate: {
    title: 'Your API docs stay in sync.',
    body: 'Reference pages are built from your schemas and types on every deploy, so they always match the code you ship.',
  },
  agents: {
    title: 'AI-native by default.',
    body: 'Coding agents can read and search your docs directly, so their code follows your current API instead of their training data.',
  },
  layers: {
    title: 'Customize every layer.',
    body: "Change each layer through its options and still get Fumadocs updates, or copy the UI's source with the CLI and edit any line.",
  },
  features: {
    title: 'Every docs feature is built in.',
    body: 'When your docs need API references, a blog or reader feedback, Fumadocs already supports them.',
  },
  stack: {
    title: 'Bring your own stack.',
    body: "Fumadocs works with the React framework and the CMS or Markdown files you already use, and serves your docs in your readers' languages.",
  },
  proof: {
    title: 'Trusted by teams in production.',
    body: 'UI libraries, auth frameworks, databases and validators publish their docs with Fumadocs.',
  },
  start: {
    title: 'Your docs are one command away.',
  },
  /** the `/showcase` page */
  showcase: {
    title: 'Your favorite docs run on Fumadocs.',
    vercel: "Vercel's open source SDKs",
    blogs: 'Blogs',
  },
};

/** what each integration gives you, by its file or folder name in the docs; Features' console reads them too */
export const integrations: Record<string, string> = {
  asyncapi: 'Reference pages for your channels and messages.',
  blog: 'A blog with authors and tags, on the same site as your docs.',
  changelog: 'A timeline of your releases, from GitHub.',
  feedback: 'Readers rate each page and tell you what is missing.',
  graphql: 'Reference pages generated from your GraphQL schema.',
  llms: 'Markdown and an MCP server for AI agents.',
  og: 'A link preview image for each page, made from its title.',
  openapi: 'Reference pages with a playground to send requests.',
  story: 'Live previews of your components, with their controls.',
};

export const command = 'pnpm create fumadocs-app';

export const frameworks = [
  { name: 'Next.js', href: '/docs/next/manual-installation' },
  { name: 'React Router', href: '/docs/react-router/manual-installation' },
  { name: 'TanStack Start', href: '/docs/tanstack-start/manual-installation' },
  { name: 'Waku', href: '/docs/waku/manual-installation' },
  { name: 'Astro', href: '/docs/astro/manual-installation' },
];

/** verbatim, `handle` is the GitHub login */
export const quotes = [
  {
    name: 'shadcn',
    handle: 'shadcn',
    role: 'Creator of Shadcn UI',
    message:
      'You know how you end up rebuilding a full docs site every time you start a new project? Fumadocs fixes this by giving you all the right blocks that you compose together. Like headless docs to build exactly what you need.',
  },
  {
    name: 'Anthony Shew',
    handle: 'anthonyshew',
    role: 'Turbo DX at Vercel',
    message:
      'Major shoutout to @fuma_nama for making fumadocs, a gorgeous documentation framework that composes beautifully into the App Router.',
  },
  {
    name: 'David Blass',
    handle: 'ssalbdivad',
    role: 'Creator of Arktype',
    message: "I'd have no shot building @arktypeio docs that looked half this good without it 😍",
  },
];
