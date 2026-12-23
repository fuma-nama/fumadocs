# Plan the pages

## Study the Product

Read the sources of what you document:

| The product         | Sources                                                                                                           |
| ------------------- | ----------------------------------------------------------------------------------------------------------------- |
| A library or SDK    | The README, `package.json` (`exports`, `bin`), the exported types with their comments, the examples and the tests |
| A CLI               | The `--help` output of every command, and its config file                                                         |
| An HTTP API         | The OpenAPI schema, the routes, the authentication and the official SDKs                                          |
| An app or dashboard | The app itself: open it and go through its main flows. The labels on screen are the terms to use                  |

Read the existing docs and website too. Keep the terms they use, and the topics they cover that still apply, like upgrading from the last major version.

Take every code sample, option, command and endpoint from the sources. Leave out what you can't confirm, and tell the user what is missing when you finish.

## Pick the Tools

Fumadocs generates these from the sources. Set up the ones that fit before you write, and never write by hand what a tool generates:

| The product has                                    | Tool                                                                                | Set up                                                         |
| -------------------------------------------------- | ----------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| A TypeScript type for its options, props or config | `<auto-type-table>`: a table of its fields, with their types, defaults and comments | `npx @fumadocs/cli@latest feature type-table`                  |
| Code samples in TypeScript                         | Twoslash: the build type-checks each sample, and the reader sees the types on hover | `npx @fumadocs/cli@latest feature twoslash`                    |
| A UI that the reader works in                      | Screenshots of the running app, in light and dark mode                              | `npx @fumadocs/cli@latest feature screenshots`                 |
| An OpenAPI schema                                  | An API reference with a playground                                                  | https://fumadocs.dev/docs/{framework}/integrations/openapi.md  |
| A GraphQL schema                                   | A reference of its types and operations                                             | https://fumadocs.dev/docs/{framework}/integrations/graphql.md  |
| An AsyncAPI schema                                 | A reference of its channels and messages                                            | https://fumadocs.dev/docs/{framework}/integrations/asyncapi.md |

The tools read the product itself. When it is a package from npm and not in this repository, add it to the `devDependencies` of the site.

## List the Pages

Decide who the reader is and what they already know, like "a JavaScript developer who knows npm and has never used this library". Then list what they come to do, the most common first: "send a message", "handle a failed delivery", "rotate an API key".

Each task is a page. The modules and endpoints of the product are not pages, and neither are the sections of its README: "Sell a ticket" is a page, "The /tickets endpoint" is a row of the reference.

Order the pages so that each one needs only what the pages before it taught:

| Page      | Content                                                                                                                                                                                                                                                                                           |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `index`   | The quick start: one sentence on what the product is for, how to install it, and the shortest way to a result that is useful in a real project, with the defaults only: a menu whose items do something, not only a menu. Then where to go next. Not the feature list of the README               |
| Guides    | One page per task, showing the usual way to do it. Rare options go to the reference                                                                                                                                                                                                               |
| Reference | What readers look up while they work: every method, option, command and flag that they use themselves, but no exports that only types or plugins need. Generated by a tool above where one fits, tables for the rest. Below a generated table, a section only for an option that needs an example |

Give every task that the README shows a place first: nobody should learn more there than in the docs. Leave out a page with nothing specific to this product to say, like "Best Practices" or "About".

## Pick the Structure

Most products need one flat set of pages. Use another structure only when the product has the shape on the left:

| The product                                                                                                   | Structure                                                                                                                                       |
| ------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Has SDKs in several programming languages, or runs on several frameworks, and the tasks are the same for each | One `[language]` folder: a page is written once and generated per language, with a switcher in the sidebar. See below                           |
| Has parts with their own readers, like a dashboard, an API and a CLI                                          | A folder per part with `"root": true` in its `meta.json`: each part is a tab with its own sidebar. https://fumadocs.dev/docs/ui/layouts/docs.md |
| Keeps older versions that people still use                                                                    | A folder per version with `"root": "version"`. https://fumadocs.dev/docs/{framework}/navigation.md                                              |
| Is read in several human languages, and the user asked for translations                                       | Internationalization. https://fumadocs.dev/docs/{framework}/internationalization.md                                                             |

Its meta file lists the values, and `root` makes the switcher:

```ts title="content/docs/[language]/meta.ts"
const names = { node: 'Node.js', python: 'Python' };

export const staticParams = [{ language: 'node' }, { language: 'python' }];

export default ({ language }: { language: keyof typeof names }) => ({
  title: names[language],
  root: 'language',
  pages: ['index', 'send-a-message'],
});
```

A page in it is written once and reads the value as `props.language`. Put what differs in `<show>`, in place of code tabs for each language:

````mdx title="content/docs/[language]/index.mdx"
---
title: Quick Start
description: Install the SDK and send your first message.
---

<show when={props.language === 'node'}>

```npm
npm i acme-sdk
```

</show>

<show when={props.language === 'python'}>

```bash
pip install acme-sdk
```

</show>
````

The pages are `/docs/node` and `/docs/python`. On React Router and TanStack Start, the docs route passes the params too: its loader returns `params: page.params`, and the page calls `docsClient.getPage(path, params)`.

## Create the Structure

Delete the sample pages, and create a file per page with its frontmatter. The `title` names the task as a noun or a gerund, like `Sending Messages`, and the `description` says what the reader gets from the page:

```mdx title="content/docs/sending-messages.mdx"
---
title: Sending Messages
description: Send text and files, now or at a later time.
---
```

A `meta.json` sets the order of a folder, and `---Name---` is a section label:

```json title="content/docs/meta.json"
{
  "pages": [
    "index",
    "---Guides---",
    "sending-messages",
    "failed-deliveries",
    "---Reference---",
    "configuration"
  ]
}
```

- A page doesn't repeat the label above it: below `Reference`, it is named after its content, like `Components` or `Command Line`.
- A page that `pages` doesn't list is hidden from the sidebar. `"..."` includes the rest.
- Use a sub folder when a section has many pages. Its own `meta.json` sets the `title`, and leaves `index` out of `pages`: clicking the folder opens that page.

More: https://fumadocs.dev/docs/headless/page-conventions.md

Then write the pages one by one with `npx @fumadocs/cli@latest agent write`.
