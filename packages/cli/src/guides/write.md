# Write the pages

Pages are MDX files in the content directory. The full syntax is at https://fumadocs.dev/docs/{framework}/markdown.md

## Syntax

This page shows the syntax you need most. It is not a structure to copy.

````mdx title="content/docs/quick-start.mdx"
---
title: Quick Start
description: Install the SDK and send your first request.
---

Install the package:

```npm
npm i acme-sdk
```

Create one client and reuse it for every request:

```ts title="lib/acme.ts"
import { Acme } from 'acme-sdk';

export const acme = new Acme({
  apiKey: process.env.ACME_KEY, // [!code highlight]
});
```

## Messages

### Send a Message

```ts tab="Node.js"
await acme.messages.send({ to: 'user_1', text: 'Hello' });
```

```python tab="Python"
acme.messages.send(to="user_1", text="Hello")
```

```json title="Response"
{ "id": "msg_1", "status": "queued" }
```

### Schedule with `sendAt`

Pass a date to send the message later:

```ts tab="Node.js"
await acme.messages.send({ to: 'user_1', text: 'Hello', sendAt: '2027-01-01' });
```

```python tab="Python"
acme.messages.send(to="user_1", text="Hello", send_at="2027-01-01")
```

<Callout type="warn" title="Server only">
  Never use the API key in the browser.
</Callout>

## Next Steps

<Cards>
  <Card title="Authentication" href="/docs/authentication">
    Scopes and key rotation.
  </Card>
</Cards>
````

| Syntax                                                       | Use                                                                                                                                                                                   |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `title` and `description`                                    | The page renders them at the top. Start the content with text or a `##` heading, never with `# Title`                                                                                 |
| An `npm` code block                                          | Tabs for npm, pnpm, yarn and bun. Write the npm command only                                                                                                                          |
| `title` on a code block                                      | The file path when the code belongs in a file, `Response` or `Output` for a result, none for other snippets                                                                           |
| `tab` on adjacent code blocks                                | One step with several forms, like languages or operating systems. Never a section or a separate code block for each form                                                              |
| `<show when={props.language === 'python'}>`                  | The same, in a `[language]` folder: the page is already for one language                                                                                                              |
| `// [!code highlight]`, `[!code ++]`, `[!code --]`           | Marked lines of code                                                                                                                                                                  |
| `<auto-type-table path="./types.ts" name="ClientOptions" />` | The options of a TypeScript type as a table, after `feature type-table`. `path` is a file beside the page that exports the type, like `export type { ClientOptions } from 'acme-sdk'` |
| `ts twoslash` as the language of a code block                | After `feature twoslash`: the build type-checks the sample, and the reader sees the types on hover. The sample needs its imports                                                      |
| `// ---cut---` in a `twoslash` sample                        | The lines above it are checked and hidden: the setup a sample needs, like `declare function getToken(): string`                                                                       |
| `##` and `###`                                               | `##` for the topics of a page, `###` for the parts of a topic, like its variations or each option of a reference                                                                      |
| Code in a heading                                            | Inline code, like ``### `--port` ``                                                                                                                                                   |
| `<Callout>`                                                  | The one thing a reader must not miss. Its types are `info`, `warn`, `error`, `success` and `idea`                                                                                     |
| `<Cards>`                                                    | Links to the next pages                                                                                                                                                               |
| A link to a page                                             | Its URL, like `/docs/authentication`                                                                                                                                                  |

These fail the build:

| Mistake                                           | Write                                                                                                                                                 |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `<` or `{` in text                                | Inline code, like `Array<string>` and `/users/{id}`                                                                                                   |
| `<!-- comment -->`                                | `{/* comment */}`                                                                                                                                     |
| A code block language that Shiki doesn't know     | `bash` for commands, `text` for plain output                                                                                                          |
| An image that is not in `public/`                 | `/dashboard.png` is the file `public/dashboard.png`                                                                                                   |
| A `twoslash` sample with a type error             | Correct the sample from the types of the product, the error names what is wrong. `// @noErrors` only for a sample that is incomplete on purpose       |
| A component that MDX doesn't have, like `<Steps>` | Import it from `fumadocs-ui/components/<name>` in `components/mdx.tsx` and add it to the components there. https://fumadocs.dev/docs/ui/components.md |

Use these when the product calls for them:

| Need                              | Use                                                                          |
| --------------------------------- | ---------------------------------------------------------------------------- |
| The numbered steps of a procedure | `<Steps>` and `<Step>`, added to `components/mdx.tsx` first                  |
| The same snippet on several pages | `<include>`: https://fumadocs.dev/docs/mdx/include.md                        |
| A flow or an architecture         | A Mermaid diagram: https://fumadocs.dev/docs/{framework}/markdown/mermaid.md |
| Formulas                          | Math: https://fumadocs.dev/docs/{framework}/markdown/math.md                 |

## Writing for the Reader

- Start with the usual case: the smallest example that works with the defaults. Add one variation at a time, and leave rare options to the reference.
- Show the result: the output or the response, in a code block titled `Output` or `Response` right after the command or the request.
- Give complete examples that run when copied, with imports and the real names of the product.
- The sentence before a code block says when or why to use the code. It never describes what the code shows: when there is nothing to add, the heading is enough.
- Keep a sentence only if the reader would do something differently without it. Leave out how the product works inside, its history, and where you learned a fact.
- A paragraph makes one point, in one or two short sentences. Parallel items, like options, go in a list or a table.
- No introductions, summaries or conclusions, and no "Step 1:" or emoji in headings.

| Instead of                                                                                             | Write                                                                |
| ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------- |
| The response is a list with one entry per message:                                                     | Nothing: a response needs no sentence before it                      |
| The message is an object with an `id` and a `status` field:                                            | A new message starts as `queued`. Check it again until it is `sent`: |
| `createClient` takes an options object and returns a client.                                           | Create one client and reuse it for every request:                    |
| Keys are hashed with SHA-256 in `auth/hash.ts` before they are stored.                                 | A key is shown once. Save it when you create it.                     |
| The README notes that retries are on by default.                                                       | A failed request is retried 3 times.                                 |
| Acme sends SMS, email and push messages. Each message has an ID of 24 characters, and it runs in Node. | Acme sends SMS, email and push messages.                             |

## Checking

```bash
{build}
npx @fumadocs/cli@latest agent
```

The second command prints hints on the content. Then read each page again as its reader, and delete what they would not miss.
