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

## Sending Messages

```ts tab="Node.js"
await acme.messages.send({ to: 'user_1', text: 'Hello' });
```

```python tab="Python"
acme.messages.send(to="user_1", text="Hello")
```

```json title="Response"
{ "id": "msg_1", "status": "queued" }
```

### Scheduling with `sendAt`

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
````

| Syntax                                                       | Use                                                                                                                                                                                                      |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `title` and `description`                                    | The page renders them at the top. Start the content with text or a `##` heading, never with `# Title` or a heading that repeats the title                                                                |
| An `npm` code block                                          | Tabs for npm, pnpm, yarn and bun. Write the npm command only                                                                                                                                             |
| `title` on a code block                                      | The path of a file the reader creates or edits, like `lib/acme.ts`, or `Response` and `Output` for a result. A snippet that goes in the reader's own code has no title: never make up a file name for it |
| `tab` on adjacent code blocks                                | One step with several forms, like languages or operating systems. Never a section or a separate code block for each form                                                                                 |
| `// [!code highlight]`, `[!code ++]`, `[!code --]`           | Marked lines of code                                                                                                                                                                                     |
| `<auto-type-table path="./types.ts" name="ClientOptions" />` | The options of a TypeScript type as a table, after `feature type-table`. `path` is a file beside the page that exports the type, like `export type { ClientOptions } from 'acme-sdk'`                    |
| `ts twoslash` as the language of a code block                | Every TypeScript sample after `feature twoslash`: the build type-checks it, and the reader sees the types on hover                                                                                       |
| `// ---cut---` in a `twoslash` sample                        | Hides the lines above it, like `declare function getToken(): string` for a value the sample uses. Put them above the imports, which the reader copies                                                    |
| Code in a heading                                            | Inline code for a name from the code, like an option, a hook or a method: ``## `beforeRequest` ``                                                                                                        |
| `<Callout>`                                                  | The one thing a reader must not miss. Its types are `info`, `warn`, `error`, `success` and `idea`                                                                                                        |
| `<Cards>`                                                    | Links to the pages a reader picks from, like on `index`. The footer of every page already links the next one                                                                                             |
| A link to a page                                             | Its URL, like `/docs/authentication`                                                                                                                                                                     |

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

## Structuring a Page

Settle who opens the page, what they already know, and what they came to do. Then write its headings before its text. They are an outline that a reader finds their task in:

```text
Sending Messages
├── the smallest example, without a heading
├── ## Attachments
├── ## Scheduling
│   ├── ### Changing the Date
│   └── ### Canceling
└── ## Handling Failures
```

- Order the sections by need: what most readers do first, then its variations, then the rare cases.
- `##` is a topic, and `###` a part of it, like a variation or an option of a reference. Group related sections under one `##` instead of listing them all as `##`. A `##` with a single `###` needs no `###`.
- A heading is a noun or a gerund that names its section in the words a reader searches for. Headings next to each other have the same form.
- A section that belongs to another task goes to the page of that task. A rare option goes to the reference.

| Instead of                      | Write                                       |
| ------------------------------- | ------------------------------------------- |
| `## Use it`                     | `## Sending a Message`                      |
| `## Things to know`             | `## Rate Limits`                            |
| `## Messages that are not sent` | `## Handling Failures`                      |
| `## Retries`, `## Timeouts`     | `## Network`, with a `###` for each of them |

## Writing for the Reader

- Start with the usual case: the smallest example that works with the defaults. Add one variation at a time, and leave rare options to the reference.
- Show the result: the output or the response, in a code block titled `Output` or `Response` right after the command or the request.
- Give complete examples that run when copied, with imports and the real names of the product.
- Show what has a form: the fields of an object, an option, a file or a command are a code block or a table, never a sentence that lists them.
- The sentence before a code block says when or why to use the code. It never describes what the code shows: when there is nothing to add, the heading is enough.
- Keep a sentence only if the reader would do something differently without it. Leave out how the product works inside, its history, and where you learned a fact.
- A paragraph makes one point, in one or two short sentences. Parallel items, like options, go in a list or a table.
- No introductions, summaries or conclusions, and no "Step 1:" or emoji in headings.

| Instead of                                                                                             | Write                                                                |
| ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------- |
| The response is a list with one entry per message:                                                     | Nothing: a response needs no sentence before it                      |
| The message is an object with an `id` and a `status` field:                                            | A new message starts as `queued`. Check it again until it is `sent`: |
| `createClient` takes an options object and returns a client.                                           | Create one client and reuse it for every request:                    |
| `retry` is an object with `times`, `factor` and `maxDelay`, and `onError` is called with the error.    | A code block with `retry` and `onError` in use                       |
| Keys are hashed with SHA-256 in `auth/hash.ts` before they are stored.                                 | A key is shown once. Save it when you create it.                     |
| The README notes that retries are on by default.                                                       | A failed request is retried 3 times.                                 |
| Acme sends SMS, email and push messages. Each message has an ID of 24 characters, and it runs in Node. | Acme sends SMS, email and push messages.                             |

## Checking

```bash
{build}
npx @fumadocs/cli@latest agent
```

The second command prints hints on the content. Then read each page again as its reader, and delete what they would not miss.
