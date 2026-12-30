# Write the pages

Pages are MDX files in the content directory. Their syntax is at the end of this guide.

## Picking the Syntax

More than one row can apply: a TypeScript file has `twoslash` and a `title`.

| To show                                                                 | Use                                                                                                                    |
| ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Options, props or config with a TypeScript type                         | `<auto-type-table>`, set up by {type-table}. Never write it by hand, also not as `<TypeTable>`                         |
| Options without a type, like CLI flags or the parameters of an endpoint | A Markdown table. Put a backslash before a pipe in a cell, also in inline code                                         |
| An install command                                                      | An `npm` code block, never tabs for package managers                                                                   |
| A TypeScript sample                                                     | `ts twoslash` as the language, set up by {twoslash}: the build type-checks it                                          |
| A file that the reader creates or edits                                 | A code block with its path as the `title`. A snippet for the reader's own code has no title: never make up a file name |
| The result of a command or a request                                    | A code block titled `Output` or `Response`, right after it                                                             |
| A code file of this repository, like a tested example                   | `<include>`                                                                                                            |
| Alternatives of one step in code only, like languages                   | Code blocks with a `tab`, never a section for each                                                                     |
| Alternatives of one step with text or images, like operating systems    | `<Tabs>`                                                                                                               |
| A procedure whose order matters                                         | `<Steps>`, whose headings are imperatives like `Install the CLI`                                                       |
| Files and folders                                                       | `<Files>`                                                                                                              |
| Questions and answers, like troubleshooting                             | `<Accordions>`                                                                                                         |
| The one thing a reader must not miss                                    | `<Callout>`                                                                                                            |
| Pages that a reader picks from, like on `index`                         | `<Cards>`. The footer of a page already links the next one                                                             |
| A flow or an architecture                                               | Mermaid: https://fumadocs.dev/docs/{framework}/markdown/mermaid.md                                                     |
| A formula                                                               | Math: https://fumadocs.dev/docs/{framework}/markdown/math.md                                                           |

The descriptions and defaults of a generated table are the comments of the code. Check them: a comment that is wrong or missing is corrected in the code, or below the table when the product is not in this repository. A type without fields of its own, like a `Record`, has an empty table: show an example of its value instead.

These break a page:

| Mistake                                       | Write                                                                                                                            |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `<` or `{` in text                            | Inline code, like `Array<string>` and `/users/{id}`                                                                              |
| `<!-- comment -->`                            | `{/* comment */}`                                                                                                                |
| A code block language that Shiki doesn't know | `bash` for commands, `text` for plain output                                                                                     |
| An image without its file                     | `/dashboard.png` is the file `public/dashboard.png`                                                                              |
| A `twoslash` sample with a type error         | Correct the sample: the error names what is wrong. Declare a missing value above `// ---cut---`, which hides the lines before it |
| A component that the page doesn't have        | See "Components" in the syntax below. Don't run `add` for it                                                                     |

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
- `##` is a topic, and `###` a part of it, like a variation, or an option that needs an example. Group related sections under one `##` instead of listing them all as `##`. A `##` with a single `###` needs no `###`.
- The page renders its `title`, so the content has no `#` heading.
- A heading is a noun or a gerund that names its section in the words a reader searches for. Headings next to each other have the same form. A name from the code is inline code there too, like ``## `beforeRequest` ``.
- A section that belongs to another task goes to the page of that task.
- Every table, option and sample has one page. The other pages link to it, also when one of them is the reference.

| Instead of                      | Write                                       |
| ------------------------------- | ------------------------------------------- |
| `## Use it`                     | `## Sending a Message`                      |
| `## Things to know`             | `## Rate Limits`                            |
| `## Messages that are not sent` | `## Handling Failures`                      |
| `## Retries`, `## Timeouts`     | `## Network`, with a `###` for each of them |

## Getting the Facts Right

- Stop once the reader can do the task. Most wrong statements are details that nobody needs: rare cases, how two options combine, or words like "always", "only" and "every". Leave them out, unless the task depends on them and you ran exactly that case.
- Say what an option does in one short sentence, from the code that reads it. Its name, its comment, the `--help` text and the README are often incomplete or outdated.
- Take samples from the examples and tests of the product, and never merge two of them into one. Run each as the whole file that the page shows, in an empty project with only what the page tells the reader to install. Do the same with a sample of the README before you copy it.
- Names, folders and values of your own test runs don't belong in an output, like `/tmp/test`. Delete the files that you made to try something.

## Writing for the Reader

- Start with the usual case: the smallest example that works with the defaults. Add one variation at a time, and leave rare options to the reference.
- Give complete examples that run when copied, with every import, lines like `'use client'`, and the real names of the product.
- Show what has a form: the fields of an object, an option, a file or a command are a code block or a table, never a sentence that lists them.
- The sentence before a code block says when or why to use the code. It never describes what the code shows: when there is nothing to add, the heading is enough.
- Keep a sentence only if the reader would do something differently without it. Leave out how the product works inside, its history, and where you learned a fact, like "the schema says".
- A paragraph makes one point, in one or two short sentences.
- No introductions, summaries or conclusions, and no "Step 1:" or emoji in headings.

| Instead of                                                                                             | Write                                                                |
| ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------- |
| The response is a list with one entry per message:                                                     | Nothing: a response needs no sentence before it                      |
| The message is an object with an `id` and a `status` field:                                            | A new message starts as `queued`. Check it again until it is `sent`: |
| `createClient` takes an options object and returns a client.                                           | Create one client and reuse it for every request:                    |
| `retry` is an object with `times`, `factor` and `maxDelay`, and `onError` is called with the error.    | A code block with `retry` and `onError` in use                       |
| Keys are hashed with SHA-256 in `auth/hash.ts` before they are stored.                                 | A key is shown once. Save it when you create it.                     |
| Acme sends SMS, email and push messages. Each message has an ID of 24 characters, and it runs in Node. | Acme sends SMS, email and push messages.                             |

## Checking

```bash
{build}
{command}
```

Look for errors in the output of the build, also when it passes. The second command prints hints on what is left to do. Then read each page again as its reader, and delete what they would not miss.
