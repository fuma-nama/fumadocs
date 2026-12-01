/** the page's description in search results and link previews */
export const summary =
  'Fumadocs is a React documentation framework for developers, beautifully designed by Fuma Nama.';

/** shared by each page and its Markdown version */
export const copy = {
  hero: {
    title: 'Build better docs, in seconds.',
    body: 'Fumadocs is a React documentation framework. Your Markdown becomes a full docs site with navigation, search and a beautiful UI, on the React framework you already use.',
  },
  details: {
    title: 'Search finds the exact answer.',
    body: 'A matching row of a table comes back as the row itself, so readers often get their answer without opening the page.',
  },
  write: {
    title: 'Content is code.',
    body: 'Pages are MDX files next to your code, and Twoslash checks your examples against your types. A mistake stops the deploy instead of reaching readers.',
  },
  generate: {
    title: 'Your API docs stay in sync.',
    body: 'Reference pages are built from your schemas and types on every deploy, so they always match the code you ship.',
  },
  agents: {
    title: 'AI-native by default.',
    body: 'Every page is also served as Markdown, listed in llms.txt and searchable over MCP, so coding agents read your docs instead of guessing.',
  },
  layers: {
    title: 'Customize every layer.',
    body: 'Content, core and UI are separate layers. Configure one and keep updating, or copy its code with the CLI and change anything.',
  },
  features: {
    title: 'Every docs feature is built in.',
    body: 'No plugins to hunt for. Each feature ships with Fumadocs in the same design, and updates with it.',
  },
  stack: {
    title: 'Bring your own stack.',
    body: 'Keep your React framework and your content source, and give readers the UI in their language.',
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

/** what each integration gives you, by its file or folder name in the docs */
export const integrations: Record<string, string> = {
  asyncapi: 'Reference pages for your channels and messages.',
  blog: 'Posts with authors and tags, next to your docs.',
  changelog: 'A timeline of your releases, from GitHub.',
  feedback: 'Readers rate your pages and leave a message.',
  graphql: 'Reference pages for the types of your schema.',
  llms: 'Markdown and an MCP server for AI agents.',
  og: 'A preview image of each page, with its title.',
  openapi: 'Reference pages with a playground to send requests.',
  story: 'Live previews of your components, with controls.',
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
