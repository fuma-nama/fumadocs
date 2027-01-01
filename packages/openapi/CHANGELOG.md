## fumadocs-openapi@13.0.5

### Show files of OpenAPI 3.0 as files again

- `format: binary` fields have a file input in the playground, are typed `file`, and are part of code examples.

### Fix XML string bodies in the playground

- An XML request body given as a string is no longer split into one element per character.

## fumadocs-openapi@13.0.4

### Fix the API proxy behind reverse proxies

- The proxy of `createProxy()` no longer fails with "fetch failed" when a reverse proxy such as Nginx adds `Connection: upgrade` or `Transfer-Encoding` to requests.

## fumadocs-openapi@13.0.3

### Send form and text values as is in cURL examples

- Form values use `--form-string`, so `;`, `<` and `"` are no longer special. Values that start with `@` still upload a file.
- Text bodies that start with `@` use `--data-raw`, cURL read a file for them.

### Send nested objects in parameters as JSON

- Objects inside array or object parameters are JSON like in Swagger UI, they were `[object Object]` in example requests and the playground.
- Unset members of a parameter are left out, they were sent as `undefined` or `null`.

## fumadocs-openapi@13.0.2

### Apply `schemaUI.transform` to the playground

- The popover of playground fields shows the info tags of Schema UI, changed by `schemaUI.transform`.

## fumadocs-openapi@13.0.1

### Customize the data of Schema UI

- Add a `schemaUI.transform` option to change the data of each schema before it renders, with the schema itself.
- Info tags of keywords have an `id`, like `range` or `enum`, to find them without their translated labels.
- Enum values show their descriptions from `x-enumDescriptions` or `x-enum-descriptions`.
- Enums of more than 12 values show the first 8, with a button to show the rest.

## fumadocs-openapi@13.0.0

### Removed deprecated APIs

- Removed the standalone loader plugins: use `loaderPlugin()` of `createOpenAPI()`, `createAsyncAPI()` and `createGraphQL()`.
- Removed the `shiki` and `shikiOptions` options: use `highlighter`.
- OpenAPI: replaced `writeOnly`, `readOnly` and `FormValues` of the playground with `usePlayground().stf`.

### Highlights replaces Shiki

- Code is highlighted with [Highlights](https://diffs.com/highlights) instead of Shiki, which is no longer installed.
- `rehypeCode` keeps its options, including `theme`, `themes`, `defaultColor`, `fallbackLanguage`, `langAlias`, and Shiki `transformers`.
- Removed `lazy` and `engine` from `rehypeCode`, along with Shiki TextMate themes and grammars (`langs` now takes custom Highlights `Language` objects): use Shiki through `createShikiHighlighter()` to keep TextMate themes or grammars.
- `createShikiHighlighter()` from `fumadocs-core/highlight/shiki` needs `shiki` installed, and takes your own Shiki instance.
- Removed `getHighlighter()`, `createShikiFactory()`, `highlight/shiki/full`, `highlight/shiki/react` and `highlight/client`: use `createHighlights()`, or Shiki's `createHighlighter()` with `createShikiHighlighter()`.
- `createHighlights()` loads only the languages in use, also in the browser: call `loadLanguage()` before `codeToHast()`.
- `createHighlights()` passes its options to Highlights (`theme`, `themes`, `defaultColor`, `cssVariablePrefix`, `tokenizeMaxLineLength`, `langs`), accepts theme names or `@pierre/highlights` theme objects, and renames `shikiTransformers` to `transformers`.
- `highlight()`, `highlightHast()` and `ServerCodeBlock` accept `HighlightsOptions` directly or a `highlighter` instance, removing Shiki-only options like `engine`.
- Refactored `DynamicCodeBlock` of `dynamic-codeblock.core` to take a `highlighter` and `components`.
- `fumadocs-python` highlights with Highlights by default and requires `fumadocs-core` 17.
- `@fumadocs/local-html` and `fumadocs-twoslash` no longer need `shiki`.

## fumadocs-openapi@12.6.14

### Description under the title on API pages

- The description of an operation follows its title, before the endpoint bar. It applies to pages that group several operations too.
- Fixed the missing space between an operation title and the endpoint bar on grouped OpenAPI pages.

## fumadocs-openapi@12.6.13

### Consistent generated page paths on Windows

- Grouped OpenAPI pages use the same relative paths on Windows and Unix.

## fumadocs-openapi@12.6.12

### Smaller API pages

- API pages ship about 4 KB less JavaScript (gzipped).

### Bundled icons

- The UI packages and integrations ship the Lucide icons they use, so `lucide-react` is no longer a dependency. Add it to your app if you import it.
- A `<LucideProvider>` in the app no longer changes the icons of Fumadocs.

## fumadocs-openapi@12.6.11

### Join `spaceDelimited` and `pipeDelimited` query parameters by default

A query parameter with `style: spaceDelimited` or `pipeDelimited` and no `explode` is now sent as `id=3 4 5` or `id=3|4|5`, since `explode` only defaults to `true` for the `form` style. Before, it was sent as `id=3&id=4&id=5`. A non-exploded object parameter of these styles is now joined with `|` or a space as well, instead of a comma.

### Merge `meta.json` of multiple schemas

- Schemas that share a folder now list all their pages in one `meta.json`, instead of only one schema's pages.

### C# request media types

- C# examples send the declared media type, like `application/merge-patch+json`, instead of `application/json`.

### Fix cURL examples for HEAD requests

- cURL examples of `HEAD` operations use `--head`, so they no longer wait for a response body.

### NDJSON request bodies

- Code examples and the playground send the same NDJSON body, one compact record per line.

## fumadocs-openapi@12.6.10

### List parameters described with `content`

- A parameter with `content` instead of `schema`, like a JSON-encoded query parameter, is listed with the schema of its media type.

### Example requests include auth on the first render

- Code usages show the auth of the playground's providers from the server render, instead of gaining it after hydration.

### OpenAPI JSON request bodies

- Preserve `false`, `0`, empty strings, and `null` in request examples, generated snippets, and playground requests.

### Keep `null` examples

- Examples with `dataValue: null` are shown instead of skipped.

### OpenAPI operation headings

- Include visible operation and webhook headings in the table of contents even when the spec omits `operationId`.

### Generate pages for path items that are a `$ref`

Generating a page per operation with the default names no longer throws for a path item that is a `$ref`, like `/pets: { $ref: './paths/pets.yaml' }` in a split document.

### OpenAPI request URLs

- Substitute every occurrence of a path parameter in example requests and the API playground.

### Type labels by type

- `SchemaData` of primitives keeps their JSON Schema type in `primitive`.
- Type labels of the Schema UI have a `data-type` attribute, like `string` or `object`, for styling them by type.

## fumadocs-openapi@12.6.9

### Don't send a JSON body that doesn't parse

- When the playground's JSON editor holds invalid JSON, Send (and Cmd/Ctrl+Enter) stops and shows the parse error, instead of sending the last valid body, which is often the example.

## fumadocs-openapi@12.6.8

### Playgrounds with blocked storage

- The playground and its server selector work where `localStorage` and `sessionStorage` are blocked, like with site data blocked, instead of throwing.

## fumadocs-openapi@12.6.7

### Fix playground crash on free-form JSON request bodies

- The playground no longer crashes with free-form JSON request bodies.

### API docs fixes

- Titles generated from ids keep acronyms and mixed-case names whole, like `HTTPServer` to "HTTP Server" and `KSeF`.
- With `includeDescription`, pages of a tag or a file keep the tag's or the document's description in their body.
- OpenAPI: request bodies and responses of sequential media types with only an `itemSchema` (OpenAPI 3.2), like JSON Lines and Server-Sent Events, show their items' schema, examples and playground.
- OpenAPI: the Scalar modal of `withScalar()` follows the site's light or dark mode.
- OpenAPI: no more undici warning about the `patch` method on the server.

### Focus indicators in forced colors mode

- Focus indicators stay visible in Windows High Contrast and other forced colors modes.

### Fix borders next to Base UI triggers

- Opening a sidebar tab menu in the Spacious layout no longer shifts its trigger content.
- The "Show Property" row of playground and story fields no longer draws an extra bottom border.

## fumadocs-openapi@12.6.6

### Support the HTTP QUERY method

- Generate pages and code samples for `query`, `options` and `trace` operations, with a playground for the methods browsers can send.
- Show QUERY in its own color, and OPTIONS, TRACE and unknown methods in gray.
- The playground sends its requests to the proxy as `POST`, so the proxy route only needs a `POST` handler and supports every method.
- The proxy keeps the method of non-POST requests on 301/302 redirects, like `fetch()`.
- Example request bodies leave out read-only properties for every method.
- The playground centers its empty parameters message, and response descriptions replace "No example available.".

## fumadocs-openapi@12.6.5

### Long paths and strings in API pages

- A long field path in the playground truncates its middle crumbs and keeps Unset and Remove in reach, instead of widening the form under the request panel.
- Long unbroken strings in descriptions wrap inside property cards, security scheme cards, playground panels and field info popovers.

## fumadocs-openapi@12.6.4

### Cookie parameters

- Exploded `form` cookies are sent as `color=blue&color=black` and `R=100&G=200`, instead of repeating the name as `color=color=blue&color=black` or splitting an object into separate cookies.
- `style: cookie` is supported: values are sent as given and joined by `; `.
- Code usages percent-encode `form` cookie values like the playground.

### Encode path parameters

- The playground and code usages percent-encode path parameter values, so `#`, `?`, `/` or a space in a value no longer cuts the request URL short or sends it to another path.

### Form bodies keep their fields

- `application/x-www-form-urlencoded` bodies keep `0`, `false` and empty fields in code usages, leave out unset fields instead of sending `"null"`, repeat the key for each array item and send objects as JSON, like `multipart/form-data`.
- The playground and the code usages of every language send the same form body.

### Multipart arrays in code usages

- Code usages of `multipart/form-data` bodies send one part for each item of an array, like the playground, instead of the whole array as JSON in one part.
- Object fields are sent as compact JSON, like the playground.

### Response examples without write-only fields

- Response examples generated from a schema leave out `writeOnly` properties, like the response schema and its TypeScript definitions already do.

### Ruby code usages

- Operation pages and the playground show a Ruby code usage, with `Net::HTTP` from the standard library. Every body media type is supported, multipart bodies are sent with `set_form`.
- `fumadocs-openapi/requests/generators/ruby` exports the generator.

## fumadocs-openapi@12.6.3

### Credentials in the playground

- API keys and tokens use password inputs, like passwords already do, so session replay tools don't record them as typed.
- Code usages and the connection URL show credentials as `********`.
- Tokens are entered after their scheme, which `Value` rows of auth providers show with `start`. Values with a scheme still work.
- Optional fields out of the request show as muted rows with their default or example, clicking one adds it in place.
- `null` is chosen from the type of nullable fields, and an added text field left empty sends `""`.
- The type of a field and its actions (choose a type, add, unset, remove) share one pill in their own column. Selects and objects show their value with its arrow.
- Field names open their description and constraints on hover.
- Boolean fields use a select, like enums.
- The connection URL is one line as tall as a field row, and the message composer shows only while connected.

## fumadocs-openapi@12.6.2

### Keep OAuth answers out of the page address

- `createOAuthHandler()` hands the authorization code or token to the playground through `sessionStorage`, so scripts on the docs page no longer see it in the address.

## fumadocs-openapi@12.6.1

### OAuth redirect on static sites

- `createOAuthHandler({ inline: true })` puts its script in the page, so the redirect route can be prerendered on static sites.

### Show OAuth provider errors in the playground

- When the OAuth provider refuses a flow (e.g. `access_denied`), the playground shows its error instead of returning silently.

## fumadocs-openapi@12.6.0

### Framework plugins

- Added `fumadocs-core/framework/plugin`: the plugin API for integrations to add routes and page content to frameworks.
- Integrations export their plugin as the default export of `/press`: `openapiPlugin()`, `asyncapiPlugin()`, `graphqlPlugin()`, `notionPlugin()`, `obsidianPlugin()` and `sanityPlugin()`.
- The pages of `staticSource()` and `dynamicSource()` of OpenAPI, AsyncAPI and GraphQL have `full: true` in their page data, like generated files.

### Deprecated standalone loader plugins

- Deprecated `openapiPlugin()`, `asyncapiPlugin()` and `graphqlPlugin()` of `/server`: use `loaderPlugin()` of `createOpenAPI()`, `createAsyncAPI()` and `createGraphQL()` instead.

## fumadocs-openapi@12.5.8

### Unions of `const` members and `string` suggest their values

- In the playground, a `oneOf`/`anyOf` of `const` strings and `string` is one input that suggests the `const` members, labelled by their `title` and filtered as you type, while it still takes any string, instead of a switch between members.

## fumadocs-openapi@12.5.7

### Fix OAuth handler redirects that other subdomains could control

`createOAuthHandler()` read the page to return to from a cookie, which other subdomains could set to send authorization codes and tokens to another site. The page is now kept in `sessionStorage`, and the handler sends users back from the browser.

It loads its script from the same route, Content Security Policies need to allow `'self'` scripts there (without `'strict-dynamic'`), or leave the route out.

## fumadocs-openapi@12.5.6

### Unions of `const` members render as a labelled select

- In the playground, a `oneOf`/`anyOf` whose members are all `const` is one select labelled by each member's `title`, instead of a switch between members.

### `renderParameterField` can render the default input with another schema

`renderParameterField` gets `ctx.renderDefault(schema)` as its third argument, which renders the parameter's default input with `schema` replacing its own. For example, an `enum` of values loaded at runtime shows the playground's select.

### Index card links with `contentDir`

- `index.url.contentDir` of `generateFiles()` resolves the generated pages from the `output` directory, card links no longer start with `../`.
- Card links use forward slashes on Windows.

### Names for the selects of operation pages

The selects that switch the code language, the example request, the response status, the media type, the security scheme and the variant of a union schema now have an accessible name, so a screen reader announces what they choose and not only their value. The names go through `t()` like the other labels. `ExampleSelect` accepts an `aria-label`.

### The proxy keeps `fetch()` working

- Without `allowedOrigins`, the proxy imports undici, which replaced the dispatcher of the built-in `fetch()`. Afterwards, `fetch()` rejected requests setting `content-length`, and ignored configured dispatchers like `NODE_USE_ENV_PROXY`. The dispatcher is now restored.
- The proxy no longer forwards `content-length`, `fetch()` sets it from the body.

## fumadocs-openapi@12.5.5

### `Value` rows of auth providers accept `end`

The `Value` row an auth provider renders can take `end`, which shows after the input, like a button that fills the value. The playground already rendered it, now its type has it.

### Parameter examples follow the selected request example

When a parameter has an example under the same key as a request body example, that example's request uses it, so each example can show its own path, query, header or cookie values. Without a matching key, a parameter still uses its first example.

### `renderParameterField` can keep the default input

When `renderParameterField` returns `undefined` for a parameter, the playground renders its default input, so you can customize a few parameters without re-implementing the rest. Return `null` to render nothing.

### Bring your own highlighter

Shiki stays the default, and isn't loaded when you highlight code with another highlighter.

- `fumadocs-core/highlight` exports a `Highlighter` interface, created with `createHighlights()` from `fumadocs-core/highlight/highlights` (`@pierre/highlights`) or `createShikiHighlighter()` from `fumadocs-core/highlight/shiki`, `override()` creates one with other options.
- `rehypeCodeFromHighlighter` from `fumadocs-core/mdx-plugins/rehype-code.core` highlights code blocks with a highlighter, or a function creating one with the transformers of Fumadocs. `createRehypeCode` is deprecated, Sätteri has `rehypeCodeFromHighlighter` in `@fumadocs/satteri/rehype-code`. Pass `transformerTwoslash()` in its `transformers` option to analyze Twoslash blocks in batches.
- `createServerCodeBlock()` and `createDynamicCodeBlock()` in Fumadocs UI create code blocks from a highlighter. Dynamic code blocks are highlighted on the server too.
- `toJsx()` from `fumadocs-core/utils/hast-to-jsx` converts hast into React elements like `toJsxRuntime()` of `hast-util-to-jsx-runtime`, MDX nodes through an `evaluator`, over 10x faster on highlighted code, whose spans render as one HTML string. Every Fumadocs renderer uses it, `hast-util-to-jsx-runtime` is no longer a dependency.
- Twoslash loads the languages of code blocks in popups before highlighting, an unknown language there no longer fails the code block.
- OpenAPI Standalone highlights code blocks with Highlights, in its server-rendered pages too.
- The page factories of OpenAPI, GraphQL and AsyncAPI, type tables, `createPython()`, `createPythonComponents()`, `localHtml()` and the shadcn `createSnippet()` take a `highlighter`.
- Deprecated `shiki` and `shikiOptions` of the API pages and `shiki` of type tables, pass a `highlighter` instead.
- Integrations require `fumadocs-core` 16.17.8, the API pages and shadcn also require `fumadocs-ui` 16.17.8.

## fumadocs-openapi@12.5.4

### Load documents once

- `includeDocument: false` of `createOpenAPI()` and `createAsyncAPI()` leaves documents out of page props, pages load each one once per browser session with `loadDocument` of `createOpenAPIPage()` and `createAsyncAPIPage()`.
- Same for GraphQL schemas: `includeSchema: false` of `createGraphQL()` with `loadSchema` of `createGraphQLPage()`.

## fumadocs-openapi@12.5.3

### Smaller bundles

- `fumadocs-openapi/ui/base` and `createOpenAPIBaseRenderer()` no longer bundle the full Shiki bundle.

Fix [#3714](https://github.com/fuma-nama/fumadocs/issues/3714)

### Code samples

- Bodies with quotes, line breaks, NUL, BOM or bidi characters produce valid Python, Java, Go, Rust, JavaScript and C# samples that send them exactly.
- Go and Rust samples no longer indent the lines of multi-line bodies.
- `text/plain` bodies are sent as written, in samples and the playground.
- cURL samples send JSON bodies of `+json` and `; charset=` media types as JSON.

### Example cards with code block title bars

- Example cards put their controls in the title bar of their code block, next to its copy button, so code no longer runs under the button on narrow screens.
- Selects with a single option, like one status code, show a plain label.
- The playground button follows the corner radius of the bar around it.

### Tag hierarchy in `per: 'tag'`

- Pages follow the OpenAPI 3.2 tag hierarchy, in the folder of their `parent` tag.
- Tags without operations or with a `kind` other than `nav` get no page.
- Undeclared tags get pages too, untagged operations are listed in `unknown`.
- Index cards of `generateFiles()` include pages in folders.

Fix [#3719](https://github.com/fuma-nama/fumadocs/issues/3719)

### Generated pages in every language

- Virtual files accept a `locale`, `$` for every language, instead of parsing it from their path.
- Pages from `staticSource()` and `dynamicSource()` of OpenAPI, AsyncAPI and GraphQL are shared with every language of `loader()`.

Fix [#3720](https://github.com/fuma-nama/fumadocs/issues/3720)

## fumadocs-openapi@12.5.2

### Generated files

- `watch` of `generateFiles()` watches the files of record inputs, like `{ petstore: './petstore.yaml' }`.
- Index cards with quotes in titles or descriptions generate valid MDX.
- Generated pages keep backslashes in document IDs, like Windows paths.
- `staticSource()` and `generateFiles()` are faster on large documents, `per: 'tag'` groups operations in one pass.

### Playground details

- The selected server is highlighted in the server list.
- Server list items highlight on hover without a fade.
- Edits of server variables no longer apply to the next selected server.
- Boolean fields line up with the values of other fields.

## fumadocs-openapi@12.5.1

### Faster API pages and search indexes

- Schema UI generates the schemas it shows when they open, instead of every schema reachable from the root.
- Inline schemas are identified by their position, links to their properties copied before this version no longer open them.
- TypeScript definitions of bodies are generated when copied.
- Search indexes take breadcrumbs from one walk of the page tree, instead of a search for each page.

### Example request select in the card title

- The select of example requests replaces the title of the example request card, its options show the descriptions of examples.
- `renderAPIExampleLayout()` gets the `selector` slot only with `renderAPIExampleUsageTabs()`.
- Options with descriptions line up their labels with the select.

### Refuse schemas not listed in `input`

- `getSchema()` and page preloads throw for schema IDs not listed in `input`, instead of loading them as file paths or URLs.

## fumadocs-openapi@12.5.0

### All security schemes in the API playground

- Support OAuth 2.0 `deviceAuthorization` flows, `openIdConnect` schemes and PKCE.
- OAuth requests with a client secret and device flows go through `proxyUrl` when set, allow your authorization server in `allowedOrigins`.
- The OAuth panel remembers the client ID.
- `mutualTLS` schemes no longer send an `Authorization` header.
- Headless: `useOpenIdConnectFlows()`, `stf` and `returned` of `usePlaygroundAuth()`, `requestOAuthToken()` accepts `onUserCode`, `signal` and `proxyUrl`.
- Playgrounds on a page share their auth values, `useAuthFields().mapValues()` reads them from the page.
- The playground reopens after OAuth flows return in client-rendered sites.
- Returning OAuth flows no longer switch the security requirement of other playgrounds.
- Added translation keys to `@fumadocs/language`.

### Share `@fumari/stf` and `@fumadocs/json-schema` with installed UI

They are depended on with a caret range instead of an exact version, so UI installed with Fumadocs CLI can share one copy with the package.

### Redesign the example request and response

- Titled cards with selects instead of tabs, for the language, the response status and the examples of webhooks.
- A Schema switch shows the JSON Schema of example responses.
- Webhook examples show their body and parameters in sections instead of accordions.
- The playground shows its code usages under a Request header, in the language selected on the page.
- The playground shows response descriptions in full, in the Response header.
- Added translation keys to `@fumadocs/language`.

### Fix inline code samples with a function `source`

`x-codeSamples` and `generateCodeSamples` with a function as `source` rendered an empty code sample.

### Fix the sticky example column

The example column sat under the header of Notebook layouts, and could be taller than the viewport.

### Hide internal APIs

- `generatePythonObject()` of `fumadocs-openapi/requests/generators/python`.
- `InternalOpenAPIMeta` of `fumadocs-openapi/server`, and `_getWatchPaths()` of the OpenAPI server.
- The `Awaitable` and `DistributiveOmit` types.
- `subscribe()` of `usePlaygroundAuth()`, listen to the auth values in its `stf` instead.
- Files under `fumadocs-openapi/css/` other than `preset.css`.

### Optional `allowedOrigins` in `createProxy()`

- Without `allowedOrigins`, the proxy accepts any public origin instead of its own origin, and refuses hosts on private networks (Node.js and Deno).
- Without `allowedOrigins`, cookies of your site and `Set-Cookie` headers of responses are not forwarded.
- Proxied responses can't run scripts on your site, and their headers that apply to your site (e.g. `Strict-Transport-Security`, `Clear-Site-Data`) are removed.
- Redirects to other origins drop the `Authorization`, `Proxy-Authorization` and `Cookie` headers, like `fetch()`.
- Remove all `Access-Control-*` headers of responses, some were kept before.
- Abort the proxied request when the client disconnects.
- Forward request bodies without a `Content-Length` header, and read them once.
- Respond with 502 instead of 500 to upstream statuses outside 200-599 (e.g. 999).

### Use `prose-sm` and `prose-xs` for small prose

Small prose in TOC items, type tables, API descriptions and AI chat scales its code and headings with the text.

## fumadocs-openapi@12.4.2

### Playground focus

- Focused fields highlight their own border, instead of a ring inside the column borders.

## fumadocs-openapi@12.4.1

### Write `imports` of `generateFiles()` as import lines

The `imports` option of `generateFiles()` no longer splits the generated imports into one character per line. Each entry is written as one `import { ... } from '...';` line.

Fix [#3676](https://github.com/fuma-nama/fumadocs/issues/3676)

## fumadocs-openapi@12.4.0

### Fix images in descriptions, show the OAuth redirect URI

- Images in Markdown of API pages, like the description of an operation, and in descriptions of `<AutoTypeTable />` props no longer crash the page with "Element type is invalid".
- The OAuth panel of the playground shows the `redirect_uri` of the authorization code and implicit flows, with a button to copy it: the `oauthRedirectUrl` route when set, otherwise the current page.
- The Authorize row of OAuth schemes in the playground is one button, filling the row.

Fix [#3661](https://github.com/fuma-nama/fumadocs/issues/3661), [#3663](https://github.com/fuma-nama/fumadocs/issues/3663)

### Auth providers in the API playground

- `playground.authProviders` handle security schemes: their rows, panels like signing in, and how values are sent. Omitted options come from the built-in providers.
- Sign-ins leaving the page use `useAuthRedirect()`.
- HTTP schemes other than Basic default to their own prefix, like `Token `.
- The username and password of HTTP Basic auth are remembered.
- OpenID Connect schemes default to a `Bearer` token.

Fix [#3671](https://github.com/fuma-nama/fumadocs/issues/3671)

### Fix code samples and matrix parameters

- Render absolute server URLs on the server instead of `https://example.com`.
- Escape values correctly in every language, and send `multipart/form-data` fields.
- Go, Java, C# and Rust samples compile for every HTTP method.
- Serialize `style: matrix` arrays according to `explode`.

Fix [#3673](https://github.com/fuma-nama/fumadocs/issues/3673)

## fumadocs-openapi@12.3.0

### Schema UI in cards

Nested schemas open in a card instead of a popover, navigated with breadcrumbs on top of it. Request bodies and responses render in the card directly, a property opens its card below itself.

- Panels slide in from the side they are navigated to, the page scrolls back to the breadcrumbs after navigating.
- Breadcrumbs that don't fit collapse into a menu, keeping the first crumb and the ones closest to the current schema.
- The union selector moves next to the breadcrumbs, the filter into the top of the card. In narrow cards, the filter takes a row of its own.
- Rows are more compact, enum values and constraints are shown as tags.
- The Schema UI client props accept `selector`, shown above the breadcrumbs, and `actions`, shown next to the filter.

On API pages:

- The media type of request bodies and responses is selected in the top of their cards.
- Authorization fields start with where they are sent, like `header` or `query`. The security requirement is selected in the top of their card.
- Parameters and authorization are grouped in cards.
- Responses are tabs of their status codes instead of accordions, a link to a response selects its tab and scrolls to it.
- Callbacks open in a dialog instead of expanding in the page, with their full URL on top.
- Runtime expressions in routes, like `{$request.body#/url}`, are highlighted as a whole.
- TypeScript definitions are copied from a button in the top of the body and response cards.

## fumadocs-openapi@12.2.0

### Redesigned API playground

The playground moves into a dialog, opened from **Try in Playground** on the endpoint bar of API pages.

- The URL bar selects the server, edits its variables, and fills path parameters inline.
- Auth, parameters and the request body are edited in one panel, one row per field with its type in the input. Descriptions and constraints like ranges and defaults open from the info button next to the field name.
- Nested objects and arrays open in their own panel, navigated with breadcrumbs. The current breadcrumb switches between the nested fields of its parent, and the body can be edited as JSON.
- OAuth 2.0 authorization opens in the same panel instead of a nested dialog, with the flow, client credentials and scopes to request. When a flow redirects to authorize, the playground reopens with the token once it returns to the page.
- The response shows beside the code usages with its status, duration, size and headers. Until a request is sent, the documented response examples are shown instead.
- Send requests with <kbd>Cmd/Ctrl</kbd> + <kbd>Enter</kbd>.

`components.CollapsiblePanel` of the playground options is removed, with the `DefaultCollapsiblePanel` and `CollapsiblePanelProps` exports of `fumadocs-openapi/ui/playground/client`.

Extra props of `<PlaygroundClient />` like `className` now go to its endpoint bar instead of a form, so form props like `onSubmit` are no longer accepted.

### Headless API playground

`usePlayground()` from `fumadocs-openapi/playground` holds the state of an API playground: its form, auth and the request it sends. The playground installed with Fumadocs CLI is built on it, so the installed code is only UI.

- Responses of `createBrowserFetcher()` carry `duration`, `mediaType`, `fileName` and `text()`.
- Parameters of `useOperation()` are typed as `OperationParameter`, with the `name` and `in` required by OpenAPI. Parameters without a name are skipped.
- `writeOnly` and `readOnly` of `<PlaygroundClient />` are deprecated, they default to the values for requests.
- `FormValues` of `fumadocs-openapi/ui/playground/client` is deprecated.

## fumadocs-openapi@12.1.1

### Download response bodies from the playground

The result panel of the API playground has a **Download** button for non-empty responses. The file is named from the `Content-Disposition` header, preferring `filename*` and without directories, otherwise `response`, which browsers complete with the extension of the media type.

For the browser to read `Content-Disposition`, cross-origin APIs have to list it in `Access-Control-Expose-Headers`, or be requested through the proxy.

Fix [#3625](https://github.com/fuma-nama/fumadocs/issues/3625)

### Send OAuth client credentials as HTTP Basic by default

Token requests of the playground default to **Send as Basic Auth header**, which RFC 6749 requires authorization servers to support.

- The authorization code flow has the **Client Authentication** selector too, it always sent the client credentials in the body.
- The password flow no longer requires client credentials with either method.
- Without a client secret, the `client_id` is sent in the body instead, as public clients do.

Fix [#3629](https://github.com/fuma-nama/fumadocs/issues/3629)

## fumadocs-openapi@12.1.0

### Render security scheme descriptions as Markdown in the playground

Fix [#3607](https://github.com/fuma-nama/fumadocs/issues/3607)

### Render request bodies of unsupported media types read-only

A request body with a media type that has no adapter no longer throws. It is shown as usual, left out of code usages, and cannot be sent from the playground.

`text/plain` with parameters, like `text/plain; charset=utf-8`, is also handled like `text/plain`.

`isMediaTypeSupported()` is removed, use `resolveMediaAdapter()` instead.

Fix [#3615](https://github.com/fuma-nama/fumadocs/issues/3615)

### Add `createOAuthHandler()`

A route handler to use as the single OAuth redirect URI of API playgrounds, instead of registering every page. Pass its URL to `createOpenAPIPage({ oauthRedirectUrl })`.

```ts title="app/api/oauth/route.ts"
import { openapi } from '@/lib/openapi';

export const GET = openapi.createOAuthHandler();
```

Fix [#3611](https://github.com/fuma-nama/fumadocs/issues/3611)

### Fix OAuth flows of the API playground

- The client credentials flow can send the client credentials in an HTTP Basic `Authorization` header, like the password flow ([#3609](https://github.com/fuma-nama/fumadocs/issues/3609)).
- Relative `authorizationUrl` and `tokenUrl` are resolved against the selected server, `requestOAuthToken()` requires a `serverUrl` for it ([#3610](https://github.com/fuma-nama/fumadocs/issues/3610)).
- The `redirect_uri` leaves out the fragment and query of the page, a fragment is not allowed in redirect URIs.
- Multiple scopes are space-delimited, they were sent as a single scope joined by `+`.
- Query params of `authorizationUrl`, like `audience`, are kept.
- HTTP Basic client credentials are form-encoded, as RFC 6749 requires.
- The implicit and authorization code flows send a random `state`, and keep the flow in `sessionStorage` instead of the URL: the client secret is no longer sent to the authorization server, the token URL resolves against the server selected when the flow starts, and only flows started in the same tab are accepted.

### Skip response examples without a value

An Example Object can omit `value`, like when it uses `externalValue`, which crashed the operation page. These examples are skipped.

Examples with the OpenAPI 3.2 `dataValue` are rendered too.

Fix [#3608](https://github.com/fuma-nama/fumadocs/issues/3608)

## fumadocs-openapi@12.0.4

### Name schema property link buttons for screen readers

Give the icon-only property link button a translated label and announce when its link has been copied.
Include Simplified and Traditional Chinese translations for both labels.

## fumadocs-openapi@12.0.3

### Send uppercase HTTP methods from the playground

The Fetch API only normalizes the case of some methods, so PATCH requests were sent as `patch`, which servers and edges like Vercel reject.

## fumadocs-openapi@12.0.2

### Subscribe with `useSyncExternalStore`

#### Optimize Performance

Use `useSyncExternalStore()` from React.

## fumadocs-openapi@12.0.1

### Fix the installed API playground

The playground installed by `npx @fumadocs/cli add openapi/playground` imported `useAuthFields`, `requestOAuthToken` and their types from `fumadocs-openapi/playground`, which did not export them. They are now exported.

## fumadocs-openapi@12.0.0

### Fumadocs OpenAPI v12

#### Headless API pages

API pages are now built on a headless layer, use it to build your own UI:

- `fumadocs-openapi`: `createOpenAPIRenderer()` with your own components, and the hooks of a page: `useOpenAPI()`, `useComponents()`, `useServer()` and `useRenderContext()`. `createOpenAPIBaseRenderer()` is the same with nothing built in: pass `shiki`, `codeUsages` and `generateTypeScriptDefinitions` yourself.
- `fumadocs-openapi/operation`: `<OperationProvider />` and the hooks of an operation, like `useOperation()` and `useExampleRequests()`.
- `fumadocs-openapi/playground`: `useAuthFields()` turns the security requirements of an operation into form fields, the ones the API playground renders and encodes into request data. `requestOAuthToken()` runs an OAuth flow of a security scheme.
- the Schema UI, installed with `npx @fumadocs/cli add fumadocs/api-docs/schema`: its generation and navigation state (`generateSchemaUI()`, `useSchemaTabs()`) come with the copy.

`useServer()` also resolves the URL of a request: `resolveUrl(pathname)` fills in the variables of the selected server, against the page origin.

See [Headless](https://fumadocs.dev/docs/integrations/openapi/headless).

#### Install the full UI

The entire UI of API pages can be installed with Fumadocs CLI:

```npm
npx @fumadocs/cli add fumadocs/openapi/page
```

It installs `<OpenAPIPage />` itself, import it from `@/components/openapi/page` in place of your `components/api-page.tsx`.

To customise parts of it, install `fumadocs/openapi/operation` or `fumadocs/api-docs/schema`, and pass them to the new `components` options:

```tsx
export const OpenAPIPage = createOpenAPIPage({
  components: { Operation, SchemaUI: Schema },
});
```

#### Render custom inline code samples

Code samples from `x-codeSamples` and `generateCodeSamples` are now rendered when their id isn't a built-in generator.

#### Data info tags in Schema UI

`SchemaData.infoTags` entries are data rendered by the UI: `{ label, value, block? }` or `{ label, list }`. Custom nodes (`{ node }`) are still accepted, code reading `tag.node` must handle all shapes.

#### Migrate options of `createOpenAPIPage()`

Pass components to the `components` option:

```diff
 createOpenAPIPage({
-  schemaUI: { render: (props) => <Schema {...props} /> },
-  renderHeading: (props, depth) => <Heading depth={depth} {...props} />,
-  renderCodeBlock: (props) => <CodeBlock {...props} />,
-  renderMarkdown: (md) => <Markdown md={md} />,
+  components: { SchemaUI: Schema, Heading, CodeBlock, Markdown },
 });
```

- `playground.provider` is removed, the page provides the auth state of API playground.
- `playground.render` and `generateTypeScriptDefinitions` no longer receive `ctx`, read the document from `useOpenAPI().doc`, or the `doc` passed to `generateTypeScriptDefinitions`.
- `operation.APIExampleSelector` is removed, install `fumadocs/openapi/operation` and edit the selector in `usage-tabs.tsx`.
- `<PlaygroundClient />` reads the operation from `useOperation()`, its `route`, `method`, `operation` and `pathItem` props are gone: `playground.render` becomes `() => <PlaygroundClient writeOnly readOnly={false} />`.
- The `ctx` of `content` render options is the render options of the page, what `useRenderContext()` returns: `shiki`, `content`, `playground`, `showResponseSchema` and `schemaUI`. `ctx.schema`, `ctx.SchemaUI` and `ctx._default_processMarkdown` are removed, read the document from `useOpenAPI().doc` and the components from `useComponents()`.

#### Migrate hooks

The hooks of `fumadocs-openapi/ui` are replaced by the headless ones:

| v11                     | v12                                                                                                                    |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `useRenderContext()`    | `useOpenAPI()` (`schema` is renamed to `doc`), `useComponents()`, and `useRenderContext()` for the render options only |
| `useServerContext()`    | `useServer()`                                                                                                          |
| `useOperationContext()` | `useOperation()`, `useExampleRequests()`, `useExampleRequest()` (on `/operation`)                                      |

```diff
- const { route, examples, example, setExample, setExampleData } = useOperationContext();
+ const { path } = useOperation();
+ const { items, selected, select, update } = useExampleRequests();
+ // data of the selected example, replaces `addListener()`
+ const data = useExampleRequest();
```

Components installed from v11 with Fumadocs CLI (e.g. the API playground) use the old hooks, reinstall them.

#### Remove deprecated APIs

| Removed                                                    | Use                                                 |
| ---------------------------------------------------------- | --------------------------------------------------- |
| `fumadocs-openapi/ui/create-client`                        | `createOpenAPIPage()` from `fumadocs-openapi/ui`    |
| `ApiPageProps`                                             | `OpenAPIPageProps`                                  |
| `OperationItem` and `WebhookItem` of `fumadocs-openapi/ui` | import them from `fumadocs-openapi`                 |
| `getAPIPageProps()` and `getClientAPIPageProps()`          | `getOpenAPIPageProps()`                             |
| `defineI18nOpenAPI()`                                      | `i18n.translations().extend(openapiTranslations())` |
| `APIPage` of MDX components                                | `OpenAPIPage`, generated files only render it       |

#### Moved exports

Everything that renders sits under `/ui`:

| Was                                  | Now                                     |
| ------------------------------------ | --------------------------------------- |
| `fumadocs-openapi/playground/client` | `fumadocs-openapi/ui/playground/client` |
| `fumadocs-openapi/scalar`            | `fumadocs-openapi/ui/scalar`            |

`GenerateTypeScriptDefinitionsContext` now comes from the package entry, next to the runtime option it types.

#### Client-safe package entry

`generateFiles()` reads and writes files, so the package entry ships a stubbed build under the `browser` condition. Client components can import `createOpenAPIRenderer()` and the hooks without pulling `node:fs` into the bundle.

### Shared components of API pages

#### Default page components

`createOpenAPIRenderer()`, `createAsyncAPIRenderer()` and `createGraphQLRenderer()` fill the `Markdown`, `CodeBlock` and `Heading` components you didn't pass, rendering Markdown through Remark and code blocks through Shiki:

```tsx
createOpenAPIRenderer({
  components: { SchemaUI, Operation },
});
```

`shiki` defaults to the full bundle, `createOpenAPIBaseRenderer()` takes the factory you pass instead and leaves the bundle out.

#### Installable UI

The UI an API page renders through is now part of the installation, instead of being imported from the package:

| Component                                                                                   | Installed at                               |
| ------------------------------------------------------------------------------------------- | ------------------------------------------ |
| `Select`, `Input`                                                                           | `components/ui`, reusing the project's own |
| `Accordion`, `Collapsible`, `Dialog`, `Popover`, `Spinner`, `SelectTabs`, playground inputs | `components/api/ui`                        |
| anchor IDs of deep-linkable sections                                                        | `components/api/ui/auto-anchor`            |

`Select` and `Input` follow the Shadcn UI API, so a project that already has them keeps its own. `@fumadocs/story` no longer ships a second copy of either.

`labelVariants` moved to the installed `label` component, leaving the input a plain Shadcn-compatible primitive.

The integrations share one implementation of these internally, instead of each keeping a copy: the selected server and its variables, the state of an async request, the coloured label of methods and kinds, and the plain-object check of both schema layers.

The request pipeline of the playground stays in the package too, so an installed playground drives it instead of copying it: `encodeRequestData()`, `resolveMediaAdapter()`, `isMediaTypeSupported()` and the request data types come from `fumadocs-openapi/requests`, and `createBrowserFetcher()` with `usePlaygroundAuth()` from `fumadocs-openapi/playground`.

### JSON Schema toolkit

#### `@fumadocs/json-schema`

The JSON Schema utilities of API pages are now their own package, with no Fumadocs dependencies:

```ts
import { dereference, matches, mergeAllOf, sample, stringify } from '@fumadocs/json-schema';
import { bundle } from '@fumadocs/json-schema/bundle';
```

`bundle()` is a separate entry because it reads files and URLs, everything else runs in the browser.

`@fumadocs/json-schema/react` renders a schema into the data an API page draws: `generateSchemaUI()` with the `SchemaData` and `InfoTag` types. It was in the Schema UI before, where every install copied it. A labelled tag can be `prose`, for values like a Markdown deprecation reason.

They were `@fumadocs/api-docs/schema/*` before, and the API was cleaned up while moving:

| Before                                         | Now                                    |
| ---------------------------------------------- | -------------------------------------- |
| `ParsedSchema`                                 | `JsonSchema`                           |
| `NoReference` / `NoReferenceSwallow`           | `Dereferenced` / `DereferencedShallow` |
| `dereferenceShallow(schema)`                   | `dereference(schema)`                  |
| `matchesSchema(schema, value)`                 | `matches(schema, value)`               |
| `typeMatches(value, type)`                     | `matchesType(value, type)`             |
| `schemaToString(schema, FormatFlags.UseAlias)` | `stringify(schema, { alias: true })`   |

#### Trim code usages and TypeScript definitions

`createOpenAPIBaseRenderer()` from `fumadocs-openapi` registers no code usage generators and no TypeScript definitions, so a page built on it bundles only what you pass:

```tsx
import { createCodeUsageGeneratorRegistry } from 'fumadocs-openapi/requests/generators';
import { curl } from 'fumadocs-openapi/requests/generators/curl';

createOpenAPIBaseRenderer({
  shiki,
  codeUsages: createCodeUsageGeneratorRegistry().register(curl),
  components: { ... },
});
```

`createOpenAPIRenderer()` and `fumadocs-openapi/ui` register every language and TypeScript definitions for you.

#### Remove `useStorageKey()`

The hook returned `(name) => storageKeyPrefix + name`. Read the prefix from the page instead:

```tsx
const { storageKeyPrefix } = useOpenAPI();
localStorage.getItem(`${storageKeyPrefix}my-key`);
```

`useAsyncAPI()` works the same way.

#### `@fumadocs/api-docs` is no longer published

It held the UI the integrations share, and that UI is now either bundled into them or installed with Fumadocs CLI, so nothing imports it by name any more. If you imported it directly:

| Before                                     | Now                                                  |
| ------------------------------------------ | ---------------------------------------------------- |
| `@fumadocs/api-docs/schema/*`              | `@fumadocs/json-schema`                              |
| `@fumadocs/api-docs/components/schema*`    | `npx @fumadocs/cli add fumadocs/api-docs/schema`     |
| `@fumadocs/api-docs/components/*` (the UI) | installed with the component that uses it            |
| `@fumadocs/api-docs/i18n`                  | the integration's own `Translations` covers its keys |
| `@fumadocs/api-docs/css/preset.css`        | already included by the integration's preset         |

The CLI namespace is unchanged, `fumadocs/api-docs/schema` still installs the Schema UI.

## fumadocs-openapi@11.4.3

### Mark packages side-effect free

All packages now declare `sideEffects` in `package.json`, so bundlers can tree-shake unused modules. Packages shipping stylesheets list them as side effects to keep CSS imports.

## fumadocs-openapi@11.4.2

### `path` in operation renderers

`renderOperationLayout` and `generateCodeSamples` now receive the operation's `path`, so custom layouts no longer need a React context to reach it:

```tsx
renderOperationLayout: (slots, { path, method }) => (
  <div>
    {slots.header}
    <EndpointPreview path={path} method={method} />
    {slots.description}
    {slots.apiPlayground}
  </div>
);
```

## fumadocs-openapi@11.4.1

### Replace `cnfast` with `cn`

Internal refactor only.

## fumadocs-openapi@11.4.0

### Support installing the API playground via Fumadocs CLI

```npm
npx @fumadocs/cli add fumadocs/openapi/playground
```

Use it with the `playground.provider` and `playground.render` options, see [Customise UI](https://fumadocs.dev/docs/integrations/openapi/api-page#customise-ui).

### Pass full props to `schemaUI.render`

It now receives the same props as the built-in Schema UI (including `renderMarkdown` and `renderCodeblock`), so a customised Schema UI can act as a drop-in replacement:

```tsx
schemaUI: {
  render: (props) => <Schema {...props} />,
},
```

### New exports

- OpenAPI schema types from `fumadocs-openapi` (e.g. `OperationObject`, `HttpMethods`).
- `useRenderContext`, `useServerContext` and `useOperationContext` from `fumadocs-openapi/ui`.

## fumadocs-openapi@11.3.5

### Fix OpenAPI 3.0 `example` in external files crashing `OpenAPIPage`

The version upgrader ran after external documents were embedded under `x-ext`, where it can no longer classify schemas by their JSON path: a schema-level `example` from an external 3.0 file became an Example Object map instead of the JSON Schema `examples` array, crashing the schema UI with `schema.examples is not iterable`.

Each document is now upgraded before bundling embeds it. This also honors the external file's own declared OpenAPI version, so a 3.0 file referenced from a 3.1 document is upgraded too (previously it was skipped entirely).

### Support OpenAPI 3.2 tag hierarchy in `groupBy: 'tag'`

`generateFiles` now follows the tag hierarchy introduced in OpenAPI 3.2: a tag with a `parent` becomes a folder nested inside its parent tag's folder (including the generated `meta.json`), and tags with a `kind` other than `nav` no longer form groups, matching their intent (e.g. `badge`).

Operations referencing undeclared tags or having no tags are no longer dropped silently, which previously could produce an empty output directory. Undeclared tags now form their own group, and untagged operations are grouped under an `unknown` folder with a warning.

## fumadocs-openapi@11.3.4

### Support HTTP Basic client authentication in OAuth password flow

Some OAuth servers require client credentials in an HTTP Basic `Authorization` header instead of the request body. The password flow dialog now offers a Client Authentication select to choose between the two methods, as described in [RFC 6749, section 2.3.1](https://www.rfc-editor.org/rfc/rfc6749#section-2.3.1).

Fix [#3506](https://github.com/fuma-nama/fumadocs/issues/3506)

## fumadocs-openapi@11.3.3

### Fix playground result URL

## fumadocs-openapi@11.3.2

### Improve OAuth Password Flow

Support optional Client ID and Client Secret in the OAuth password flow of API playground, they are sent along the token request when specified.

### Enhance result display of API playground

The response panel now gives you the full picture of a request:

- the resolved request URL, including path and query parameters
- response headers in a collapsible list
- response body labeled with its content type

Client-side errors also show the request URL, making issues like a wrong server URL easy to spot.

For custom `ResultDisplay` components, `FetchResult` now carries a `url` field.

`@fumadocs/language` includes translations for the new UI.

## fumadocs-openapi@11.3.1

### Simplify cache

## fumadocs-openapi@11.3.0

### Redesign source API

Content sources can hook into the static loader they are attached to, and dynamic sources can opt out of the loader's in-memory file cache.

`configureStatic` runs when a source is attached to `loader()`, and again whenever `dynamicLoader()` builds a new static loader:

```ts
export function createMySource(): DynamicSource {
  return {
    cache: 'custom',
    async files() {
      return loadFiles();
    },
    configureStatic({ loader, source }) {
      // `loader` is the created static loader
      // `source` is the record key when using named sources
    },
    configure(loader, { source }) {
      loader.invalidate();
    },
  };
}
```

- `cache: 'memory'` (default): `files()` is called once until `invalidate()`.
- `cache: 'custom'`: the source caches itself. `dynamicLoader()` re-runs `files()` on `get()` and rebuilds only when the file list is shallowly different (by identity).

### Integrations

GraphQL cross-links are generated from the attached loader instead of a `baseUrl` option on `staticSource()`. Local, OpenAPI, and AsyncAPI `dynamicSource()` use `cache: 'custom'` and reuse generated files by identity until `invalidate()`.

Sanity now uses `cache: 'custom'` when given a `sanityFetch` from `next-sanity/live`, calling `invalidate()` in draft mode is no longer needed.

## fumadocs-openapi@11.2.4

### Improve OpenAPI source generation performance

Reuse the JSON Magic proxy while generating static data for pages from the same OpenAPI document.

## fumadocs-openapi@11.2.2

### Harden `createProxy()` against SSRF

- `allowedOrigins` now defaults to the proxy route's own origin, so an unconfigured proxy is same-origin only instead of an open proxy. A warning is logged when neither `allowedOrigins` nor `filterRequest` is set.
- The allowlist is now enforced on redirects: an allowed upstream can no longer redirect the proxy to a disallowed origin.

### `allowedOrigins` regex support

`allowedOrigins` entries can now be a `RegExp` in addition to an exact origin string.

### Fix proxy decoding

Fix `ERR_CONTENT_DECODING_FAILED` for compressed upstream responses: the stale `content-encoding`/`content-length` headers are now dropped, since `fetch()` already decodes the body before it is proxied back.

## fumadocs-openapi@11.2.1

### Fix invalid data in generated request examples

Remove invalid data from generated request body example.

## fumadocs-openapi@11.2.0

### Use `@scalar/json-magic` for dereferencing

This will affect all raw access to OpenAPI/AsyncAPI documents, ensure to use `dereferenceShallow()` public API.

### Migrate from `js-yaml` to `yaml`

## fumadocs-openapi@11.1.1

### Fix minor UI inconsistencies

More aligned with original styles.

## fumadocs-openapi@11.1.0

### Add Rust codegen for OpenAPI examples



### Default to Base UI

Internal packages & templates now use Base UI rather than Radix UI.

## fumadocs-openapi@11.0.6

### Migrate to `cnfast`

Drop `tailwind-merge`.

## fumadocs-openapi@11.0.4

### Improve Schema UI tag rendering

Change behaviour for multi-line value in schema tags.

## fumadocs-openapi@11.0.3

### Fix style warning in usage tabs



### Fix TypeScript definitions name

The type name now reflect on the actual meaning.

# @fuma-docs/openapi

## 11.0.2

### Patch Changes

- 2b79077: fix missing legacy export

## 11.0.1

### Patch Changes

- 5017289: Use stable `fuma-translate`
- Updated dependencies [5017289]
- Updated dependencies [7a77722]
  - @fumadocs/api-docs@0.0.2
  - fumadocs-ui@16.10.1
  - fumadocs-core@16.10.1

## 11.0.0

### Major Changes

- f027706: **Unify RSC & client APIs**
  - `createAPIPage()` & `createClientAPIPage()` unify into `createOpenAPIPage()`:
    - no longer accepts an `OpenAPIServer` & `client` option.
    - requires `api-page.tsx` to be a client component.
    - server should pass page props using `page.data.getOpenAPIPageProps()` (virtual files) or `openapi.preloadOpenAPIPage()` (pre-generated files).
  - Remove subpath exports: `ui/client`.

  **Server & loader**
  - `getSchema()` no longer includes the dereferenced document.
  - `input`: drop the whole-map factory `() => SchemaMap`. Use a record instead: `[k: string]: string | Document | (() => Awaitable<string | Document>)`.

  **Customization callbacks**

  More context will be available to callbacks:
  - `generateCodeSamples`: `(method: MethodInformation)` → `({ operation, method, pathItem })`.
  - `renderOperationLayout`: `(slots, ctx, method)` → `(slots, { operation, method, pathItem, ctx })`.
  - `playground.render`: `method: MethodInformation` → `({ operation, method, pathItem })`.

  **Drop deprecated APIs**
  - `transformerOpenAPI()`: use `openapiPlugin()` instead.
  - `createCodeSample()`: use `CodeUsageGenerator` API instead.
  - `generateTypeScriptSchema()`: use `generateTypeScriptDefinitions()` instead.
  - `playground.requestTimeout` option: use `fetchOptions.requestTimeout` instead.
  - `allowedUrls` option: use `allowedOrigins` or `filterRequest` instead.
  - `groupStyle` option: use `folderStyle` instead.

  **Other**
  - `generateFiles` & `beforeWrite` context: remove `documents` field, access from the OpenAPI server instead.

### Minor Changes

- 779efff: **Introduce new translations API**

  It is now powered by `fuma-translate`. Be careful: while the API surface is same, some translation keys are changed, unused labels will be ignored.

### Patch Changes

- Updated dependencies [9b9545f]
- Updated dependencies [0cc1fac]
- Updated dependencies [779efff]
  - fumadocs-core@16.10.0
  - fumadocs-ui@16.10.0

## 10.10.3

### Patch Changes

- 4f22826: Improve micro-interaction

## 10.10.2

### Patch Changes

- 2771e34: Reduce package size

## 10.10.1

### Patch Changes

- 8eb7782: Support `components.Heading` in client config

## 10.10.0

### Minor Changes

- 2305581: Support anchor link for schema UI properties

### Patch Changes

- c5d1619: Deprecate `renderHeading` option

## 10.9.1

### Patch Changes

- 5d579bd: improve loader API types
- Updated dependencies [5d579bd]
- Updated dependencies [84ce691]
- Updated dependencies [5836093]
  - fumadocs-core@16.9.2
  - fumadocs-ui@16.9.2

## 10.9.0

### Minor Changes

- 214d5b0: Introduce new translations API

### Patch Changes

- Updated dependencies [818ed21]
- Updated dependencies [214d5b0]
- Updated dependencies [3b66725]
  - fumadocs-core@16.9.0
  - fumadocs-ui@16.9.0

## 10.8.6

### Patch Changes

- 975b530: Add Source API methods & Dynamic Source support to OpenAPI server
- Updated dependencies [768b676]
  - fumadocs-core@16.8.12
  - fumadocs-ui@16.8.12

## 10.8.5

### Patch Changes

- da4a81a: Bundle `ajv`

## 10.8.4

### Patch Changes

- e84da60: Bundle `xml-js`

## 10.8.3

### Patch Changes

- d4c78e4: OpenAPI: display a "Deprecated" badge for operations marked as `deprecated: true` in the spec, next to the operation heading and the method/path bar.
- Updated dependencies [1dc86c7]
  - fumadocs-core@16.8.11
  - fumadocs-ui@16.8.11

## 10.8.2

### Patch Changes

- e89fd74: fix hydration errors
- Updated dependencies [2ca3eab]
  - fumadocs-core@16.8.9
  - fumadocs-ui@16.8.9

## 10.8.1

### Patch Changes

- 970b1bf: fix inconsistency in option names
- Updated dependencies [79d3209]
  - fumadocs-core@16.8.5
  - fumadocs-ui@16.8.5

## 10.8.0

### Minor Changes

- cfeb2c5: Fix `@scalar/api-client-react` version as 2.0.2 has a breaking change

### Patch Changes

- Updated dependencies [3ae8809]
  - fumadocs-ui@16.8.1
  - fumadocs-core@16.8.1

## 10.7.1

### Patch Changes

- 1ecb7ae: expose more types
  - fumadocs-ui@16.7.16

## 10.7.0

### Minor Changes

- ccad791: Update min Fumadocs versions requirements

### Patch Changes

- Updated dependencies [e1567e2]
- Updated dependencies [9a200c8]
- Updated dependencies [c731a92]
- Updated dependencies [ccad791]
- Updated dependencies [a4189ce]
  - fumadocs-core@16.7.15
  - fumadocs-ui@16.7.15

## 10.6.8

### Patch Changes

- 9518cc8: Reduce deps
- 690ddb9: bundle more deps
- Updated dependencies [690ddb9]
  - fumadocs-ui@16.7.13
  - fumadocs-core@16.7.13
  - @fumari/stf@1.0.5

## 10.6.7

### Patch Changes

- 8462aa6: Support displaying response results of different mime types
- Updated dependencies [5524927]
- Updated dependencies [d47c4f1]
  - fumadocs-core@16.7.11
  - fumadocs-ui@16.7.11

## 10.6.6

### Patch Changes

- f15e322: Improve auth UI for playground
- Updated dependencies [f15e322]
  - @fumari/stf@1.0.4

## 10.6.5

### Patch Changes

- 94a45da: workaround ajv limitations

## 10.6.4

### Patch Changes

- 9b88a56: Avoid re-serialization on non-RSC mode
  - fumadocs-core@16.7.10
  - fumadocs-ui@16.7.10

## 10.6.3

### Patch Changes

- b9dd611: Improve pre-render layout shift
- Updated dependencies [f580ef6]
  - fumadocs-ui@16.7.9
  - fumadocs-core@16.7.9

## 10.6.2

### Patch Changes

- 9b350d7: Support sync loading components on client mode
- f1962ec: [Schema UI] prefer alias name for display names
- Updated dependencies [f7e69a6]
  - fumadocs-ui@16.7.8
  - fumadocs-core@16.7.8

## 10.6.1

### Patch Changes

- d38e641: Support forwarding pure playground cookies with proxy

## 10.6.0

### Minor Changes

- 9b7b5b5: Support non-RSC environment via `createClientAPIPage()`

### Patch Changes

- b8a95e8: Improve performance
- a5186a7: Support `watch` option
- Updated dependencies [9eb3c84]
- Updated dependencies [0f39a9f]
- Updated dependencies [0a6507b]
  - fumadocs-ui@16.7.7
  - fumadocs-core@16.7.7

## 10.5.0

### Minor Changes

- 0edf9ce: Support `meta.json` file generation

### Patch Changes

- Updated dependencies [6849807]
  - fumadocs-ui@16.7.6
  - fumadocs-core@16.7.6

## 10.4.1

### Patch Changes

- 440b954: support unsetting auth fields in playground
- Updated dependencies [11b8691]
- Updated dependencies [75b0b94]
  - fumadocs-ui@16.7.1
  - fumadocs-core@16.7.1

## 10.4.0

### Minor Changes

- bdffeba: Implement i18n
- 1fc5549: Bump deps

### Patch Changes

- 42bf43e: Implement newer JSON Schema spec `$ref` resolution behaviour
- Updated dependencies [8bdee70]
- Updated dependencies [bdffeba]
- Updated dependencies [3d17757]
- Updated dependencies [f45d703]
- Updated dependencies [45aa454]
  - fumadocs-ui@16.7.0
  - fumadocs-core@16.7.0

## 10.3.18

### Patch Changes

- c1c954d: fix schema intersection
- Updated dependencies [86d3abb]
  - fumadocs-ui@16.6.15
  - fumadocs-core@16.6.15

## 10.3.17

### Patch Changes

- e2e0782: Fix broken `dereference-json-schema` import in built output caused by `unbundle + inlineOnly` producing hardcoded `.pnpm/` paths
- Updated dependencies [d35f30c]
- Updated dependencies [ae3e742]
- Updated dependencies [269dfb3]
  - fumadocs-core@16.6.11
  - fumadocs-ui@16.6.11

## 10.3.16

### Patch Changes

- 1f4ccb4: expose heading & codeblock renderer
- Updated dependencies [9b5c2dd]
  - fumadocs-core@16.6.10
  - fumadocs-ui@16.6.10

## 10.3.15

### Patch Changes

- 440a7ef: Fix intersection resolution
- e68700e: fix parameter encoding

## 10.3.14

### Patch Changes

- 53856d2: Improve dereference & TypeScript generation
- 5453502: use Shiki.js v4
- Updated dependencies [5453502]
  - fumadocs-ui@16.6.8
  - fumadocs-core@16.6.8
  - @fumari/stf@1.0.3

## 10.3.13

### Patch Changes

- 825f401: enable Typescript definition generation for request body
- 146bb4b: Support code usage generator registry
- Updated dependencies [8faa2e4]
  - fumadocs-ui@16.6.7
  - fumadocs-core@16.6.7

## 10.3.12

### Patch Changes

- fcdaa9f: better schema popover UI
- a6e3b58: improve default value generation
- 41ac2c6: fix `$ref` handling in stringifier
- b01665e: support lazy field reveal on playground
- 9013195: fix typescript schema generation
- Updated dependencies [38bd784]
- Updated dependencies [bd8c33a]
  - fumadocs-ui@16.6.6
  - @fumari/stf@1.0.2
  - fumadocs-core@16.6.6

## 10.3.11

### Patch Changes

- 5a9b381: Pass `isRequired` to `FieldSet` for parameter enum fields in playground, fixing required enum parameters incorrectly showing an "Unset" option.
- 21e60c3: support cleaning namespace information
- Updated dependencies [21e60c3]
  - @fumari/stf@1.0.1

## 10.3.10

### Patch Changes

- ff9e919: add unset button to non-primitive fields
- Updated dependencies [fe37b9f]
- Updated dependencies [fe37b9f]
  - @fumari/stf@1.0.0

## 10.3.9

### Patch Changes

- 5537900: allow optional parameter schema

## 10.3.8

### Patch Changes

- f5e7993: improve edge case handling
- Updated dependencies [1a614de]
- Updated dependencies [6ab6692]
  - fumadocs-core@16.6.5
  - fumadocs-ui@16.6.5

## 10.3.7

### Patch Changes

- 3f8c9b0: Support OpenAPI 3.2 security scheme deprecation
- Updated dependencies [8f8e7f0]
  - fumadocs-ui@16.6.4
  - fumadocs-core@16.6.4

## 10.3.6

### Patch Changes

- 6ded66b: Improve server selector UI
- Updated dependencies [1c26656]
  - fumadocs-ui@16.6.3
  - fumadocs-core@16.6.3

## 10.3.5

### Patch Changes

- 013bba7: support servers override
- Updated dependencies [9241992]
- Updated dependencies [64a0057]
  - fumadocs-ui@16.6.0
  - fumadocs-core@16.6.0

## 10.3.4

### Patch Changes

- 7872e27: fix change detector
- Updated dependencies [7872e27]
- Updated dependencies [1ad8a38]
- Updated dependencies [3e8efb0]
  - @fumari/stf@0.0.3
  - fumadocs-core@16.5.4
  - fumadocs-ui@16.5.4

## 10.3.3

### Patch Changes

- c22f6ee: bump tsdown
- Updated dependencies [c22f6ee]
  - fumadocs-ui@16.5.2
  - fumadocs-core@16.5.2
  - @fumari/stf@0.0.2

## 10.3.2

### Patch Changes

- 53ad20b: Pre-scan class names to optimize Tailwind CSS compilation performance
- Updated dependencies [c08364a]
- Updated dependencies [53ad20b]
  - fumadocs-ui@16.5.1
  - fumadocs-core@16.5.1

## 10.3.1

### Minor Changes

- c03f8c3: Support `/ui/base` for reduced bundle size

### Patch Changes

- Updated dependencies [9ba1250]
  - fumadocs-ui@16.5.0
  - fumadocs-core@16.5.0

## 10.2.7

### Patch Changes

- eb3d763: Break long words in openapi examples
- 2abaff9: Improve object inputs
- Updated dependencies [430a5f1]
- Updated dependencies [099fde7]
- Updated dependencies [6fd7e63]
  - fumadocs-ui@16.4.10
  - fumadocs-core@16.4.10

## 10.2.6

### Patch Changes

- 8d1362e: Fixed a performance issue where getSchema() would bypass the internal cache and reparse the OpenAPI spec on every call. This was caused by calling the internal getSchemas() function instead of the cached method.

## 10.2.5

### Patch Changes

- cadff12: Use internal implementation for form in OpenAPI playground
- 897cc26: Improve schema UI array rendering
- Updated dependencies [6ac37c4]
  - @fumari/stf@0.0.1

## 10.2.4

### Patch Changes

- e55510b: fix unknown parameter encoding
- Updated dependencies [9f06196]
  - fumadocs-ui@16.4.5
  - fumadocs-core@16.4.5

## 10.2.3

### Patch Changes

- 7e58c8e: Fix Parameter Serialization
- b16a32f: Switch to tsdown for bundling
- Updated dependencies [590d36a]
- Updated dependencies [98d38ff]
- Updated dependencies [446631d]
- Updated dependencies [b16a32f]
  - fumadocs-core@16.4.2
  - fumadocs-ui@16.4.2

## 10.2.2

### Patch Changes

- b752aff: Add `getSchema()` to virtual pages
- Updated dependencies [da98fe2]
- Updated dependencies [a3b7919]
  - fumadocs-ui@16.4.0
  - fumadocs-core@16.4.0

## 10.2.1

### Patch Changes

- 058a46b: Support `structuredData` in virtual file source
- 52e84ad: improve schema UI for large unions

## 10.2.0

### Minor Changes

- a69b060: Support both Base UI and Radix UI as base component libraries

### Patch Changes

- Updated dependencies [a69b060]
  - fumadocs-ui@16.3.0
  - fumadocs-core@16.3.0
  - @fumadocs/ui@16.3.0

## 10.1.4

### Patch Changes

- 90ada4b: Fix example value generation for parameters

## 10.1.3

### Patch Changes

- ddeeb74: Improve error message on invalid document props
- fb3440c: fix possible hydration errors
- Updated dependencies [8469c6d]
- Updated dependencies [7292424]
  - fumadocs-ui@16.2.5
  - fumadocs-core@16.2.5

## 10.1.2

### Patch Changes

- 88150ae: Handle empty summary when generating display name

## 10.1.1

### Patch Changes

- 25393cd: Fix duplicated security scheme name in requirements
- 928cc25: Fix wrong option types

## 10.1.0

### Minor Changes

- 4b2a7e4: Require peer dep of Fumadocs 16.2.0
- e5c9f7f: Display webhook request examples

### Patch Changes

- ed67af0: enhance schema generation by merging properties from extended schema properties
- 196d71c: support webhook badge
- 0e327bd: use container query
- c44d999: Fix schema scope in API playgrounds
- 6635eb5: Improve UX
- 0e327bd: Improve `allOf` merging util
- 60e3324: improve description rendering
- Updated dependencies [80579fd]
- Updated dependencies [a9f4eda]
- Updated dependencies [36eb90a]
- Updated dependencies [5d65002]
- Updated dependencies [9a39883]
- Updated dependencies [12d3f78]
  - fumadocs-ui@16.2.0
  - fumadocs-core@16.2.0

## 10.0.11

### Patch Changes

- 5ac448a: Improve response rendering
- Updated dependencies [2e01720]
- Updated dependencies [15bd183]
- Updated dependencies [42ad84c]
  - fumadocs-core@16.1.0
  - fumadocs-ui@16.1.0

## 10.0.10

### Patch Changes

- fb3401a: Fix errors on empty callbacks
- Updated dependencies [fe380da]
- Updated dependencies [40d9b75]
- Updated dependencies [ade44d0]
  - fumadocs-core@16.0.15
  - fumadocs-ui@16.0.15

## 10.0.9

### Patch Changes

- Updated dependencies [c3b8474]
  - fumadocs-core@16.0.14
  - fumadocs-ui@16.0.14

## 10.0.8

### Patch Changes

- Updated dependencies [88dae4d]
  - fumadocs-ui@16.0.13
  - fumadocs-core@16.0.13

## 10.0.7

### Patch Changes

- Updated dependencies [c5c00e9]
  - fumadocs-core@16.0.12
  - fumadocs-ui@16.0.12

## 10.0.6

### Patch Changes

- e792e43: hotfix recursive `oneOf` schema UI

## 10.0.5

### Patch Changes

- Updated dependencies [ff68f69]
- Updated dependencies [00058c8]
  - fumadocs-core@16.0.11
  - fumadocs-ui@16.0.11

## 10.0.4

### Patch Changes

- 0ada792: Enhance Schema UI to display inherited properties for `oneOf`.
- Updated dependencies [112e8d9]
- Updated dependencies [733b01e]
  - fumadocs-ui@16.0.10
  - fumadocs-core@16.0.10

## 10.0.3

### Patch Changes

- 9a7fd08: Improve integer fields handling
- Updated dependencies [2eef888]
  - fumadocs-ui@16.0.9
  - fumadocs-core@16.0.9

## 10.0.2

### Patch Changes

- 6d0ddb9: fix unset values on number & boolean fields

## 10.0.1

### Patch Changes

- 2347d33: Fix Scalar integration

## 10.0.0

### Major Changes

- ccae0ac: Rename option `content.showExampleInFields` to `schemaUI.showExample`.
- 87cdffa: **Drop `renderer` & `fields` API**

  Fumadocs OpenAPI now expects per-feature customizations, dropping the old centralized `renderer` API.

  ```ts
  // components/api-page.tsx
  import { openapi } from "@/lib/openapi";
  import { createAPIPage } from "fumadocs-openapi/ui";

  export const APIPage = createAPIPage(openapi, {
    // e.g. customize render functions
    content: {
      renderResponseTabs,
      renderAPIExampleLayout,
      renderAPIExampleUsageTabs,
    },
  });
  ```

  For migrating the `fields` option of Playground, you can use `render*` APIs on client configs.

  ```ts
  // components/api-page.client.tsx
  'use client';
  import { defineClientConfig } from 'fumadocs-openapi/ui/client';

  export default defineClientConfig({
    playground: {
      renderParameterField: (fieldName, field) => ...
    }
  })
  ```

  You can customize the renderers of different layouts:

  ```tsx
  // components/api-page.tsx
  import { openapi } from "@/lib/openapi";
  import { createAPIPage } from "fumadocs-openapi/ui";

  export const APIPage = createAPIPage(openapi, {
    content: {
      renderResponseTabs: (tabs) => <div></div>,
      renderAPIExampleLayout: ({ selector, usageTabs, responseTabs }) => (
        <div></div>
      ),
      renderAPIExampleUsageTabs: (generators) => <div></div>,
      renderPageLayout: ({ operations, webhooks }) => <div></div>,
      renderOperationLayout: (slots) => <div></div>,
      renderWebhookLayout: ({
        header,
        authSchemes,
        parameters,
        body,
        responses,
        callbacks,
      }) => <div></div>,
    },
  });
  ```

- 40d0fa3: **Expect OpenAPI server to use `generateFiles()`**

  File generation is now part of OpenAPI server, the `input` field requires the server instead of string array.

  Before:

  ```ts
  import { openapi } from "@/lib/openapi";

  void generateFiles({
    input: ["./products.yaml"],
    output: "./content/docs",
  });
  ```

  After:

  ```ts
  import { generateFiles } from "fumadocs-openapi";
  import { openapi } from "@/lib/openapi";

  void generateFiles({
    input: openapi,
    output: "./content/docs",
  });
  ```

- aa4e1ad: **Redesign `createOpenAPI` usage**
  1. Isolate API page and API server.

  Before:

  ```ts
  // lib/openapi.ts
  import { createOpenAPI } from 'fumadocs-openapi/server';
  import path from 'node:path';

  export const openapi = createOpenAPI({
    input: [path.resolve('./scalar.yaml')],
    proxyUrl: '/api/proxy',

    mediaAdapters: { ... },
    shikiOptions: {
      themes: {
        dark: 'vesper',
        light: 'vitesse-light',
      },
    },
  });
  ```

  After:

  ```ts
  // lib/openapi.ts
  import { createOpenAPI } from "fumadocs-openapi/server";
  import path from "node:path";

  export const openapi = createOpenAPI({
    input: [path.resolve("./scalar.yaml")],
    proxyUrl: "/api/proxy",
  });
  ```

  ```ts
  // components/api-page.tsx
  import { openapi } from '@/lib/openapi';
  import { createAPIPage } from 'fumadocs-openapi/ui';

  export const APIPage = createAPIPage(openapi, {
    mediaAdapters: { ... },
    shikiOptions: {
      themes: {
        dark: 'vesper',
        light: 'vitesse-light',
      },
    },
  });
  ```

  2. Remove `disablePlayground` from `createAPIPage()`, use `playground.enabled` instead:

  ```ts
  // components/api-page.tsx
  import { openapi } from "@/lib/openapi";
  import { createAPIPage } from "fumadocs-openapi/ui";

  export const APIPage = createAPIPage(openapi, {
    playground: {
      enabled: false,
    },
  });
  ```

  3. Support client config:

  ```tsx
  // components/api-page.tsx
  import { openapi } from "@/lib/openapi";
  import { createAPIPage } from "fumadocs-openapi/ui";
  import client from "./api-page.client";

  export const APIPage = createAPIPage(openapi, {
    client,
  });
  ```

  ```tsx
  // components/api-page.client.tsx
  "use client";
  import { defineClientConfig } from "fumadocs-openapi/ui/client";

  export default defineClientConfig({
    playground: {
      transformAuthInputs: (inputs) => [
        ...inputs,
        {
          fieldName: "auth.tests",
          children: <div>Tests</div>,
          defaultValue: "",
        },
      ],
    },
  });
  ```

  4. Prefer client config for `adapter.client`:

  Forwarding client-side media adapters is also done with `api-page.client.tsx`:

  ```tsx
  // components/api-page.tsx
  import { openapi } from "@/lib/openapi";
  import { createAPIPage } from "fumadocs-openapi/ui";
  import { adapters } from "./my-media-adapters";
  import client from "./api-page.client";

  export const APIPage = createAPIPage(openapi, {
    client,
    mediaAdapters: adapters,
  });
  ```

  ```tsx
  // components/api-page.client.tsx
  "use client";
  import { defineClientConfig } from "fumadocs-openapi/ui/client";
  import { adapters } from "./my-media-adapters";

  export default defineClientConfig({
    mediaAdapters: adapters,
  });
  ```

### Minor Changes

- 189028a: Add `storageKeyPrefix` option to isolate `localStorage` for multiple API instances

  When using multiple `createOpenAPI()` instances in the same application, the server selection state would bleed between different APIs because they all shared the same storage key prefix.
  Set a prefix to avoid this.

  **Usage:**

  ```tsx
  // components/api-page.client.tsx
  "use client";
  import { defineClientConfig } from "fumadocs-openapi/ui/client";

  export default defineClientConfig({
    storageKeyPrefix: "fumadocs-openapi-custom-",
  });
  ```

### Patch Changes

- c1026b8: Fix TypeScript schema wrong output.

  Note: code formatting has been disabled to improve performance.

- ca09b6a: Core: Support accessing MDX plugins separately at `fumadocs-core/mdx-plugins/*`
- Updated dependencies [bc97236]
- Updated dependencies [ca09b6a]
- Updated dependencies [c0df2c4]
- Updated dependencies [117ad86]
  - fumadocs-core@16.0.8
  - fumadocs-ui@16.0.8

## 9.7.3

### Patch Changes

- Updated dependencies [f97cd1e]
- Updated dependencies [f7e15e2]
  - fumadocs-core@16.0.7
  - fumadocs-ui@16.0.7

## 9.7.2

### Patch Changes

- f0111ba: no longer generate default values for optional params
- 9845ffc: Support `+variant` media types
- Updated dependencies [b95b0cf]
  - fumadocs-core@16.0.6
  - fumadocs-ui@16.0.6

## 9.7.1

### Patch Changes

- Updated dependencies [8221785]
  - fumadocs-core@16.0.5
  - fumadocs-ui@16.0.5

## 9.7.0

### Minor Changes

- ef73516: Support `per: custom`

## 9.6.5

### Patch Changes

- d9d73f3: Support `groupBy` function value
- Updated dependencies [99971c7]
  - fumadocs-core@16.0.4
  - fumadocs-ui@16.0.4

## 9.6.4

### Patch Changes

- fumadocs-core@16.0.3
- fumadocs-ui@16.0.3

## 9.6.3

### Patch Changes

- cc179fb: Generate Python objects for code examples

## 9.6.2

### Patch Changes

- Updated dependencies [d511232]
  - fumadocs-core@16.0.2
  - fumadocs-ui@16.0.2

## 9.6.1

### Patch Changes

- Updated dependencies [45f0c1f]
  - fumadocs-core@16.0.1
  - fumadocs-ui@16.0.1

## 9.6.0

### Minor Changes

- 8ebd28f: _Redesign schema UI to leverage CSR_

  Fumadocs OpenAPI now uses CSR to render recursive components, hugely reducing the size of page for highly nested JSON schemas & improve performance.

- ef9737d: Add reset value button to non-required fields

### Patch Changes

- 21fcc0b: Support `content.showExampleInFields` option
- 4a36701: avoid render-time form modifications
- 5210f18: Support Fumadocs 16 in `peerDependencies`.
- Updated dependencies [1494340]
- Updated dependencies [230c6bf]
- Updated dependencies [851897c]
- Updated dependencies [de0ce6d]
- Updated dependencies [4049ccc]
- Updated dependencies [0ed0ca6]
- Updated dependencies [429c41a]
- Updated dependencies [5210f18]
- Updated dependencies [cbc93e9]
- Updated dependencies [42f09c3]
- Updated dependencies [55afd8a]
- Updated dependencies [5966e23]
  - fumadocs-ui@16.0.0
  - fumadocs-core@16.0.0

## 9.5.0

### Minor Changes

- 5cb199f: Support generating virtual pages for Source API

### Patch Changes

- Updated dependencies [ce2be59]
- Updated dependencies [31b9494]
  - fumadocs-core@15.8.4
  - fumadocs-ui@15.8.4

## 9.4.1

### Patch Changes

- a3a14e7: Bump deps
- Updated dependencies [a3a14e7]
- Updated dependencies [7b0d839]
  - fumadocs-core@15.8.3
  - fumadocs-ui@15.8.3

## 9.4.0

### Minor Changes

- ac8e67d: OpenAPI: Custom request timeout for API playground

### Patch Changes

- Updated dependencies [90cf1fe]
- Updated dependencies [ad9a004]
- Updated dependencies [90cf1fe]
- Updated dependencies [6c3bde5]
- Updated dependencies [747bdbc]
  - fumadocs-ui@15.8.2
  - fumadocs-core@15.8.2

## 9.3.13

### Patch Changes

- f04547f: Publish `plugins` API on `loader()`
- Updated dependencies [71bce86]
- Updated dependencies [f04547f]
  - fumadocs-core@15.8.1
  - fumadocs-ui@15.8.1

## 9.3.12

### Patch Changes

- 0bb67d3: Improve error message
- 46e76eb: Fix `minItems` being ignored
- Updated dependencies [655bb46]
- Updated dependencies [53a0635]
- Updated dependencies [d1ae3e8]
- Updated dependencies [6548a59]
- Updated dependencies [51268ec]
- Updated dependencies [51268ec]
  - fumadocs-core@15.8.0
  - fumadocs-ui@15.8.0

## 9.3.11

### Patch Changes

- 3e7e178: OpenAPI: handle undefined description in index.md generation

## 9.3.10

### Patch Changes

- Updated dependencies [982aed6]
  - fumadocs-core@15.7.13
  - fumadocs-ui@15.7.13

## 9.3.9

### Patch Changes

- Updated dependencies [846b28a]
- Updated dependencies [2b30315]
  - fumadocs-core@15.7.12
  - fumadocs-ui@15.7.12

## 9.3.8

### Patch Changes

- e37b291: Migrate to `@scalar/openapi-parser@0.20.3`
- Updated dependencies [9304db9]
- Updated dependencies [dd7338b]
  - fumadocs-ui@15.7.11
  - fumadocs-core@15.7.11

## 9.3.7

### Patch Changes

- 0146178: include content encoding into proxied response
- 44a560f: Remove undefined values in generated frontmatter
- Updated dependencies [c948f59]
  - fumadocs-core@15.7.10
  - fumadocs-ui@15.7.10

## 9.3.6

### Patch Changes

- Updated dependencies [45c7531]
- Updated dependencies [d135efd]
- Updated dependencies [4082acc]
- Updated dependencies [4082acc]
  - fumadocs-ui@15.7.9
  - fumadocs-core@15.7.9

## 9.3.5

### Patch Changes

- Updated dependencies [f65778d]
- Updated dependencies [ba3382f]
- Updated dependencies [e4c12a3]
- Updated dependencies [efba995]
- Updated dependencies [bec3b36]
  - fumadocs-core@15.7.8
  - fumadocs-ui@15.7.8

## 9.3.4

### Patch Changes

- Updated dependencies [0b53056]
- Updated dependencies [3490285]
  - fumadocs-core@15.7.7
  - fumadocs-ui@15.7.7

## 9.3.3

### Patch Changes

- Updated dependencies [dc6d8a0]
  - fumadocs-ui@15.7.6
  - fumadocs-core@15.7.6

## 9.3.2

### Patch Changes

- Updated dependencies [cedc494]
  - fumadocs-core@15.7.5
  - fumadocs-ui@15.7.5

## 9.3.1

### Patch Changes

- 585e1b2: Enhance resolveRequestData to support query parameters in path (legacy OpenAPI behavior)
- e1b61ea: Unify input id and output documents
- Updated dependencies [302cdc2]
- Updated dependencies [02d3453]
  - fumadocs-ui@15.7.4
  - fumadocs-core@15.7.4

## 9.3.0

### Minor Changes

- 22371ce: Support `index` generation in `generateFiles`: create index files to link all generated pages.

### Patch Changes

- 3d3790b: Use schema ID for anti-circular reference
- Updated dependencies [f6de900]
- Updated dependencies [6d97379]
- Updated dependencies [e776ee5]
  - fumadocs-ui@15.7.3
  - fumadocs-core@15.7.3

## 9.2.3

### Patch Changes

- Updated dependencies [88b5a4e]
- Updated dependencies [039b24b]
- Updated dependencies [08eee2b]
  - fumadocs-core@15.7.2
  - fumadocs-ui@15.7.2

## 9.2.2

### Patch Changes

- Updated dependencies [195b090]
- Updated dependencies [e1c84a2]
- Updated dependencies [b4e6147]
  - fumadocs-core@15.7.1
  - fumadocs-ui@15.7.1

## 9.2.1

### Patch Changes

- 2122783: Fix absolute path when `input` is string/array
- Updated dependencies [514052e]
- Updated dependencies [e254c65]
- Updated dependencies [ec75601]
- Updated dependencies [e785f98]
- Updated dependencies [0531bf4]
- Updated dependencies [50eb07f]
- Updated dependencies [67df155]
- Updated dependencies [b109d06]
- Updated dependencies [b99cf51]
  - fumadocs-core@15.7.0
  - fumadocs-ui@15.7.0

## 9.2.0

### Minor Changes

- 2ef7f6b: **Introduce `input` API on `createOpenAPI()`, unify `generateFiles()`**

  Migration: Move the server object from `lib/source` to `lib/openapi`

  ```ts
  import { createOpenAPI } from "fumadocs-openapi/server";

  export const openapi = createOpenAPI({
    input: ["./my-schema.json"],
  });
  ```

  Use the server object for `generateFiles()`:

  ```ts
  import { generateFiles } from "fumadocs-openapi";
  import { openapi } from "@/lib/openapi";

  void generateFiles({
    input: openapi,
    output: "./content/docs",
    // we recommend to enable it
    // make sure your endpoint description doesn't break MDX syntax.
    includeDescription: true,
  });
  ```

### Patch Changes

- Updated dependencies [fe31a72]
  - fumadocs-ui@15.6.12
  - fumadocs-core@15.6.12

## 9.1.13

### Patch Changes

- Updated dependencies [6de6ff3]
- Updated dependencies [f0b1fee]
  - fumadocs-ui@15.6.11
  - fumadocs-core@15.6.11

## 9.1.12

### Patch Changes

- 8e3c07e: load default examples without lazy loading

## 9.1.11

### Patch Changes

- c07af6f: Support `serverContext` & `createCodeSample` for custom `generateCodeSamples()` function
- Updated dependencies [569bc26]
- Updated dependencies [817c237]
  - fumadocs-core@15.6.10
  - fumadocs-ui@15.6.10

## 9.1.10

### Patch Changes

- 86c973d: fix(multipart): improve encode logic for multipart/form-data

## 9.1.9

### Patch Changes

- 790494a: fix(ui): Allow decimal values in number inputs
- 04a73ea: Remove explicit form data `Content-Type`

## 9.1.8

### Patch Changes

- Updated dependencies [0ab2cdd]
- Updated dependencies [f2b22ca]
  - fumadocs-core@15.6.9
  - fumadocs-ui@15.6.9

## 9.1.7

### Patch Changes

- 224f259: Make Next.js dependency optional
- 6e29dd1: Fix Waku compatibility
  - fumadocs-core@15.6.8
  - fumadocs-ui@15.6.8

## 9.1.6

### Patch Changes

- Updated dependencies [e9fef34]
- Updated dependencies [d4a9037]
- Updated dependencies [6fa1442]
  - fumadocs-ui@15.6.7
  - fumadocs-core@15.6.7

## 9.1.5

### Patch Changes

- ec7b9ed: Fix request serialization stripped auth parameters
- Updated dependencies [2a0b45b]
- Updated dependencies [5913cc4]
- Updated dependencies [1b0e9d5]
- Updated dependencies [79248f6]
  - fumadocs-ui@15.6.6
  - fumadocs-core@15.6.6

## 9.1.4

### Patch Changes

- d449bb1: fix `groupBy: route` ignoring curly braces
- ac33c3c: Add method option and Content-Type header to generated JavaScript code examples
- Updated dependencies [658fa96]
  - fumadocs-core@15.6.5
  - fumadocs-ui@15.6.5

## 9.1.3

### Patch Changes

- Updated dependencies [dca17d7]
  - fumadocs-ui@15.6.4
  - fumadocs-core@15.6.4

## 9.1.2

### Patch Changes

- 742c0a6: fix spacing issues

## 9.1.1

### Patch Changes

- dd94271: Fix handling of primitive types in `anyOf`/`allOf`
- Updated dependencies [a2d7940]
  - fumadocs-ui@15.6.3
  - fumadocs-core@15.6.3

## 9.1.0

### Minor Changes

- b60c8ed: **Support Parameter Serialization**

  Maybe need to update your code if you've added custom media adapters.

### Patch Changes

- Updated dependencies [1e50889]
- Updated dependencies [353c139]
- Updated dependencies [5844c6f]
  - fumadocs-ui@15.6.2
  - fumadocs-core@15.6.2

## 9.0.18

### Patch Changes

- ae38ed0: Fix Scalar `upgrade()` is somehow ignored
- a35597e: Use new codeblock tab style
- 8f69e33: Always display collapsible for array items

## 9.0.17

### Patch Changes

- 7328590: OpenAPI: Fix non-undefined values not rendering
- b606d36: support custom slugify function for generate files

## 9.0.16

### Patch Changes

- Updated dependencies [1a902ff]
  - fumadocs-core@15.6.1
  - fumadocs-ui@15.6.1

## 9.0.15

### Patch Changes

- 504ab2e: Fix minor UI bugs
- Updated dependencies [d0f8a15]
- Updated dependencies [84918b8]
- Updated dependencies [bf15617]
- Updated dependencies [f8d1709]
  - fumadocs-core@15.6.0
  - fumadocs-ui@15.6.0

## 9.0.14

### Patch Changes

- Updated dependencies [e9b1c9c]
- Updated dependencies [d5c9b11]
- Updated dependencies [0d3f76b]
  - fumadocs-ui@15.5.5
  - fumadocs-core@15.5.5

## 9.0.13

### Patch Changes

- Updated dependencies [4a1d3cf]
- Updated dependencies [35c3c0b]
- Updated dependencies [58b7596]
  - fumadocs-ui@15.5.4
  - fumadocs-core@15.5.4

## 9.0.12

### Patch Changes

- b1f805a: Parse body optionally in proxy

## 9.0.11

### Patch Changes

- Updated dependencies [7d1ac21]
  - fumadocs-core@15.5.3
  - fumadocs-ui@15.5.3

## 9.0.10

### Patch Changes

- 7a45921: Add `absolutePath` and `path` properties to pages, mark `file` as deprecated
- 1b7bc4b: Add `@types/react` to optional peer dependency to avoid version conflict in monorepos
- bc7af38: Support C# code example
- 250ab97: Support Java code example
- Updated dependencies [b675728]
- Updated dependencies [7a45921]
- Updated dependencies [1b7bc4b]
- Updated dependencies [82fc4c8]
  - fumadocs-ui@15.5.2
  - fumadocs-core@15.5.2

## 9.0.9

### Patch Changes

- 201235f: Fix trailing slashes being normalized

## 9.0.8

### Patch Changes

- d435088: fix proxy clone request

## 9.0.7

### Patch Changes

- 77461e5: Fix root schema manipulation with TypeScript definition generation

## 9.0.6

### Patch Changes

- 99e3c95: Consistent URL resolution
- Updated dependencies [b4916d2]
- Updated dependencies [8738b9c]
- Updated dependencies [68526ea]
- Updated dependencies [a66886b]
  - fumadocs-core@15.5.1
  - fumadocs-ui@15.5.1

## 9.0.5

### Patch Changes

- 5067efc: Improved support for all OAuth flows
- Updated dependencies [50f8f7f]
- Updated dependencies [589d101]
- Updated dependencies [697d5b4]
  - fumadocs-ui@15.5.0
  - fumadocs-core@15.5.0

## 9.0.4

### Patch Changes

- 9721f6f: Introduce `allowedOrigins` and `filterRequest` options to `createProxy`. Deprecate `allowedUrls` in favour of new APIs.

## 9.0.3

### Patch Changes

- 5770180: Implement multiple security schemes support
- d2a2d47: Skip non-required values when generating code examples
- Updated dependencies [0ab6c7f]
  - fumadocs-core@15.4.2
  - fumadocs-ui@15.4.2

## 9.0.2

### Patch Changes

- 0a90cb9: Improve auth handling
- Updated dependencies [e72b7b4]
  - fumadocs-ui@15.4.1
  - fumadocs-core@15.4.1

## 9.0.1

### Patch Changes

- 2f2ae4d: Disable schema inline on `generateFiles()`
- 951a1a4: Support overriding request/response from `createProxy()`
- 2f2ae4d: Support code samples without `label`
- 2f2ae4d: Hide internal APis since their changes are not documented

## 9.0.0

### Major Changes

- bdef238: **Redesign `generateFiles`**

  This redesign will finalize the behaviour of `generateFiles` to make it simpler, consistent across different versions of Fumadocs OpenAPI.
  - Abandoned `groupByFolder`, it's deprecated long time ago and can be replaced with `groupBy`.
  - Improved type safety, `groupBy` is now only available with `per` set to `operation`.
  - `name` usage changed (see below).

  The `name` option was supposed to designate an output path for generated page. Since `groupBy` was introduced, `name` became somehow useless because its design doesn't work well with `groupBy`.

  **New `name` Design**:

  It now accepts a function:

  ```ts
  generateFiles({
    input: ["./content/docs/openapi/museum.yaml"],
    output: "./content/docs/openapi/(generated)",
    per: "operation",
    name: (output, document) => {
      // page info
      output.item;
      // parsed OpenAPI schema
      document;
      return "dir/my-file";
    },
  });
  ```

  You can set `algorithm` to `v1` to keep the behaviour of Fumadocs OpenAPI v8:

  ```ts
  generateFiles({
    input: ["./content/docs/openapi/museum.yaml"],
    output: "./content/docs/openapi/(generated)",
    per: "operation",
    name: {
      algorithm: "v1",
    },
  });
  ```

  `per: operation`:

  File name will be identical with your `operationId` if defined, otherwise fallback to endpoint path or webhook name.

  ```ts
  generateFiles({
    input: ["./content/docs/openapi/museum.yaml"],
    output: "./content/docs/openapi/(generated)",
    per: "operation",
  });
  ```

  With `per: operation`, you can use `groupBy` to group pages:
  - tag: `{tag}/{file}`
  - route: `{endpoint}/{method}` (it will ignore the `name` option)
  - none: `{file}` (default)

  `per: tag | file`:

  They are unchanged.

### Minor Changes

- c945b5f: Mark `mediaAdapters` API stable
- b0c02a0: Redesign schema display UI

### Patch Changes

- 00a81e1: Improve playground body input
- 1bcdc84: Fix recursive reference in `anyOf`/`allOf`/`oneOf`
- Updated dependencies [092fd04]
- Updated dependencies [1b999eb]
- Updated dependencies [961b67e]
- Updated dependencies [7d78bc5]
  - fumadocs-ui@15.4.0
  - fumadocs-core@15.4.0

## 8.1.12

### Patch Changes

- a6c909b: Removed unused devDependencies and migrated from `fast-glob` to `tinyglobby`
- Updated dependencies [e0c2a92]
- Updated dependencies [71fc1a5]
  - fumadocs-ui@15.3.4
  - fumadocs-core@15.3.4

## 8.1.11

### Patch Changes

- Updated dependencies [05b3bd9]
- Updated dependencies [39bf088]
- Updated dependencies [4ae7b4a]
- Updated dependencies [e955a98]
  - fumadocs-ui@15.3.3
  - fumadocs-core@15.3.3

## 8.1.10

### Patch Changes

- 623610a: Improve error message
- Updated dependencies [1753cf1]
- Updated dependencies [9b38baf]
- Updated dependencies [8e862e5]
- Updated dependencies [ac0ab12]
- Updated dependencies [c25d678]
  - fumadocs-ui@15.3.2
  - fumadocs-core@15.3.2

## 8.1.9

### Patch Changes

- Updated dependencies [3372792]
  - fumadocs-core@15.3.1
  - fumadocs-ui@15.3.1

## 8.1.8

### Patch Changes

- Updated dependencies [52b5ad8]
- Updated dependencies [c05dc03]
- Updated dependencies [abce713]
  - fumadocs-ui@15.3.0
  - fumadocs-core@15.3.0

## 8.1.7

### Patch Changes

- 12297de: Lazy load media adapters on client side
- Updated dependencies [50db874]
- Updated dependencies [79e75c3]
  - fumadocs-core@15.2.15
  - fumadocs-ui@15.2.15

## 8.1.6

### Patch Changes

- 3e69302: Support media adapter API
- Updated dependencies [6ea1718]
  - fumadocs-core@15.2.14
  - fumadocs-ui@15.2.14

## 8.1.5

### Patch Changes

- a7ef446: Fix empty directory detection
- Updated dependencies [b433d93]
- Updated dependencies [1e07ed8]
  - fumadocs-ui@15.2.13
  - fumadocs-core@15.2.13

## 8.1.4

### Patch Changes

- 8c67955: Fix duplications with `generateFiles`
- 4b1502e: Improve response type UX
- 47670c8: Support more JSON schema features

## 8.1.3

### Patch Changes

- 67070db: Add missing file
- Updated dependencies [acff667]
- Updated dependencies [b68bb51]
- Updated dependencies [127e681]
  - fumadocs-core@15.2.12
  - fumadocs-ui@15.2.12

## 8.1.2

### Patch Changes

- 2d18405: Support array type in parameters
- 4e62b41: Bundle `lucide-react` as part of library
- Updated dependencies [d4d1ba7]
- Updated dependencies [4e62b41]
- Updated dependencies [07cd690]
  - fumadocs-ui@15.2.11
  - fumadocs-core@15.2.11

## 8.1.1

### Patch Changes

- 4dbb7fb: tolerate array schema without `items` type
- 2625723: Fix infinite rendering on schema
- bd280c8: Change generated file paths for documents

## 8.1.0

### Minor Changes

- bb515b7: Display Response in a separate section

### Patch Changes

- 540027e: **Support `fumadocs-openapi/css/preset.css` for Tailwind CSS**

  We highly recommend to use the following instead:

  ```css
  @import "tailwindcss";
  @import "fumadocs-ui/css/neutral.css";
  @import "fumadocs-ui/css/preset.css";
  /* do this */
  @import "fumadocs-openapi/css/preset.css";
  ```

- Updated dependencies [3a5595a]
- Updated dependencies [8c9fc1f]
  - fumadocs-ui@15.2.10
  - fumadocs-core@15.2.10

## 8.0.3

### Patch Changes

- Updated dependencies [e72af4b]
- Updated dependencies [ea0f468]
- Updated dependencies [7f3c30e]
  - fumadocs-ui@15.2.9
  - fumadocs-core@15.2.9

## 8.0.2

### Patch Changes

- Updated dependencies [4fad539]
- Updated dependencies [a673ef4]
  - fumadocs-ui@15.2.8
  - fumadocs-core@15.2.8

## 8.0.1

### Patch Changes

- 5a6bf83: fix(#1717): add number type stringify for getPathnameFromInput

## 8.0.0

### Major Changes

- ff12b53: **Move `APIPage` to `fumadocs-openapi/ui`**

  migrate:

  in your `mdx-components.tsx` (or where you pass MDX components):

  ```tsx
  import defaultComponents from "fumadocs-ui/mdx";
  import { APIPage } from "fumadocs-openapi/ui";
  import { openapi } from "@/lib/source";
  import type { MDXComponents } from "mdx/types";

  export function getMDXComponents(components?: MDXComponents): MDXComponents {
    return {
      ...defaultComponents,
      // use this instead
      APIPage: (props) => <APIPage {...openapi.getAPIPageProps(props)} />,
      ...components,
    };
  }
  ```

  why: Next.js compiles the same module in different layers: route handlers, pages (which include browser bundle), and middleware (Edge Runtime). It avoids compiling React components of `fumadocs-openapi` twice when you reference the OpenAPI server in a route handler.

### Patch Changes

- 24ea50d: support JSON mode for body input
- b664784: support `application/x-www-form-urlencoded` content type
- Updated dependencies [eb18da9]
- Updated dependencies [085e39f]
- Updated dependencies [4d50bcf]
- Updated dependencies [ec85a6c]
- Updated dependencies [e1a61bf]
  - fumadocs-ui@15.2.7
  - fumadocs-core@15.2.7

## 7.0.14

### Patch Changes

- Updated dependencies [d49f9ae]
- Updated dependencies [b07e98c]
- Updated dependencies [b07e98c]
- Updated dependencies [3a4bd88]
  - fumadocs-core@15.2.6
  - fumadocs-ui@15.2.6

## 7.0.13

### Patch Changes

- 4d89c13: Improve `generateFiles` warnings
- Updated dependencies [c66ed79]
  - fumadocs-core@15.2.5
  - fumadocs-ui@15.2.5

## 7.0.12

### Patch Changes

- Updated dependencies [1057957]
  - fumadocs-core@15.2.4
  - fumadocs-ui@15.2.4

## 7.0.11

### Patch Changes

- Updated dependencies [5e4e9ec]
- Updated dependencies [293178f]
  - fumadocs-ui@15.2.3
  - fumadocs-core@15.2.3

## 7.0.10

### Patch Changes

- Updated dependencies [0829544]
- Updated dependencies [0829544]
  - fumadocs-ui@15.2.2
  - fumadocs-core@15.2.2

## 7.0.9

### Patch Changes

- 70d7ab0: Change playground `localStorage` key for authorization info
  - fumadocs-ui@15.2.1

## 7.0.8

### Patch Changes

- Updated dependencies [22aeafb]
  - fumadocs-ui@15.2.1
  - fumadocs-core@15.2.1

## 7.0.7

### Patch Changes

- c37b12a: Fix security display issues
- Updated dependencies [c5af09f]
- Updated dependencies [2fd325c]
- Updated dependencies [a7cf4fa]
  - fumadocs-ui@15.2.0
  - fumadocs-core@15.2.0

## 7.0.6

### Patch Changes

- Updated dependencies [b734f92]
  - fumadocs-core@15.1.3
  - fumadocs-ui@15.1.3

## 7.0.5

### Patch Changes

- Updated dependencies [44d5acf]
- Updated dependencies [3f580c4]
  - fumadocs-ui@15.1.2
  - fumadocs-core@15.1.2

## 7.0.4

### Patch Changes

- Updated dependencies [c5add28]
- Updated dependencies [f3cde4f]
- Updated dependencies [7c8a690]
- Updated dependencies [b812457]
  - fumadocs-core@15.1.1
  - fumadocs-ui@15.1.1

## 7.0.3

### Patch Changes

- Updated dependencies [f491f6f]
- Updated dependencies [f491f6f]
- Updated dependencies [f491f6f]
  - fumadocs-core@15.1.0
  - fumadocs-ui@15.1.0

## 7.0.2

### Patch Changes

- 30b7bd4: Fix codeblock highlight options being ignored
- Updated dependencies [e7e2a2a]
  - fumadocs-ui@15.0.18
  - fumadocs-core@15.0.18

## 7.0.1

### Patch Changes

- Updated dependencies [b790699]
- Updated dependencies [72f79cf]
  - fumadocs-ui@15.0.17
  - fumadocs-core@15.0.17

## 7.0.0

### Major Changes

- 190ec35: Auto-update generated API example as user interact with API Playground

### Minor Changes

- 670c179: Support cookie parameters

### Patch Changes

- fumadocs-core@15.0.16
- fumadocs-ui@15.0.16

## 7.0.0-beta.0

### Major Changes

- Auto-update generated API example as user interact with API Playground

## 6.3.0

### Minor Changes

- 70d715d: Added auto-generated comments to top of generated openapi docs files

### Patch Changes

- Updated dependencies [9f6d39a]
- Updated dependencies [0e5e14d]
- Updated dependencies [2035cb1]
  - fumadocs-core@15.0.15
  - fumadocs-ui@15.0.15

## 6.2.1

### Patch Changes

- Updated dependencies [37dc0a6]
- Updated dependencies [796cc5e]
- Updated dependencies [2cc0be5]
- Updated dependencies [6bc033a]
  - fumadocs-core@15.0.14
  - fumadocs-ui@15.0.14

## 6.2.0

### Minor Changes

- ecf7288: Support OAuth 2.0 in-browser authorize dialog

### Patch Changes

- Updated dependencies [7608f4e]
- Updated dependencies [89ff3ae]
- Updated dependencies [16c8944]
  - fumadocs-ui@15.0.13
  - fumadocs-core@15.0.13

## 6.1.1

### Patch Changes

- 3534a10: Move `fumadocs-core` highlighting utils to `fumadocs-core/highlight` and `fumadocs-core/highlight/client`
- Updated dependencies [3534a10]
- Updated dependencies [ecacb53]
- Updated dependencies [93952db]
  - fumadocs-core@15.0.12
  - fumadocs-ui@15.0.12

## 6.1.0

### Minor Changes

- 3d211f3: throw error, when input file is not found

### Patch Changes

- 5730116: Improve experience to customize API Playground
- Updated dependencies [886da49]
- Updated dependencies [04e6c6e]
  - fumadocs-ui@15.0.11
  - fumadocs-core@15.0.11

## 6.0.11

### Patch Changes

- 0a13c45: Support response examples
- Updated dependencies [e8a3ab7]
- Updated dependencies [d95c21f]
  - fumadocs-ui@15.0.10
  - fumadocs-core@15.0.10

## 6.0.10

### Patch Changes

- Updated dependencies [fa5b908]
  - fumadocs-ui@15.0.9
  - fumadocs-core@15.0.9

## 6.0.9

### Patch Changes

- Updated dependencies [8f5993b]
  - fumadocs-ui@15.0.8
  - fumadocs-core@15.0.8

## 6.0.8

### Patch Changes

- f118e24: Fix gaps of property components under parameters section
- Updated dependencies [5deaf40]
- Updated dependencies [f782c2c]
  - fumadocs-core@15.0.7
  - fumadocs-ui@15.0.7

## 6.0.7

### Patch Changes

- e7b6f0a: Support `disablePlayground` option
- Updated dependencies [08236e1]
- Updated dependencies [a06af26]
  - fumadocs-core@15.0.6
  - fumadocs-ui@15.0.6

## 6.0.6

### Patch Changes

- Updated dependencies [14b2f95]
  - fumadocs-ui@15.0.5
  - fumadocs-core@15.0.5

## 6.0.5

### Patch Changes

- c892bd9: fix(packages/openapi): hide AuthSection is security is an empty array
- cd894b1: Feat: support multiple examples in openapi operation #1370

  Adds two new options to the ApiExample renderer "Samples" and "Sample"

- 31e7e3e: Improve sample select UI
- Updated dependencies [c892bd9]
- Updated dependencies [c892bd9]
  - fumadocs-ui@15.0.4
  - fumadocs-core@15.0.4

## 6.0.4

### Patch Changes

- f3ccad2: fix: openapi - preserve <> placeholder marker for params with no example value
- ff9bf0f: Fix: Hide the server select panel, not just the select, if no or only one server is present
- Updated dependencies [47171db]
  - fumadocs-ui@15.0.3
  - fumadocs-core@15.0.3

## 6.0.3

### Patch Changes

- a8e9e1f: Bump deps
- ab44e05: Add file extensions to imports
- Updated dependencies [a8e9e1f]
  - fumadocs-ui@15.0.2
  - fumadocs-core@15.0.2

## 6.0.2

### Patch Changes

- a127dc4: Move to `tsc` for building package
- Updated dependencies [421166a]
  - fumadocs-ui@15.0.1
  - fumadocs-core@15.0.1

## 6.0.1

### Patch Changes

- 127d9df: Fix type errors

## 6.0.0

### Major Changes

- 1286a04: **Change interface for `useScalar`**

  From:

  ```tsx
  import { createOpenAPI } from "fumadocs-openapi/server";
  import { APIPlayground } from "fumadocs-openapi/scalar";

  export const openapi = createOpenAPI({
    useScalar: true,
  });
  ```

  To:

  ```tsx
  import { createOpenAPI } from "fumadocs-openapi/server";
  import { APIPlayground } from "fumadocs-openapi/scalar";

  export const openapi = createOpenAPI({
    renderer: {
      APIPlayground,
    },
  });
  ```

### Minor Changes

- 9e02460: Add built-in UI to basic auth input (username:password)

## 5.12.0

### Minor Changes

- 471478b: Support `useScalar` option

### Patch Changes

- 983b8a6: Use path of operation when id is not defined
- Updated dependencies [5b8cca8]
- Updated dependencies [a89d6e0]
- Updated dependencies [a84f37a]
- Updated dependencies [f2f9c3d]
- Updated dependencies [a763058]
- Updated dependencies [581f4a5]
  - fumadocs-core@15.0.0
  - fumadocs-ui@15.0.0

## 5.11.8

### Patch Changes

- Updated dependencies [4f2538a]
- Updated dependencies [191012a]
- Updated dependencies [fb6b168]
  - fumadocs-ui@14.7.7
  - fumadocs-core@14.7.7

## 5.11.7

### Patch Changes

- b9601fb: Update Shiki
- Updated dependencies [b9601fb]
  - fumadocs-core@14.7.6
  - fumadocs-ui@14.7.6

## 5.11.6

### Patch Changes

- Updated dependencies [5d41bf1]
- Updated dependencies [777188b]
- Updated dependencies [900eb6c]
- Updated dependencies [a959374]
  - fumadocs-ui@14.7.5
  - fumadocs-core@14.7.5

## 5.11.5

### Patch Changes

- Updated dependencies [26d9ccb]
- Updated dependencies [036f8e1]
- Updated dependencies [bb73a72]
- Updated dependencies [69bd4fe]
  - fumadocs-ui@14.7.4
  - fumadocs-core@14.7.4

## 5.11.4

### Patch Changes

- 056ab2c: Add `showResponseSchema` option to show the full response schema
- Updated dependencies [041f230]
- Updated dependencies [ca1cf19]
  - fumadocs-core@14.7.3
  - fumadocs-ui@14.7.3

## 5.11.3

### Patch Changes

- 35a12cd: Add code sample generation support for variable url

## 5.11.2

### Patch Changes

- 60fe635: Support variable server url
- Updated dependencies [14b280c]
  - fumadocs-core@14.7.2
  - fumadocs-ui@14.7.2

## 5.11.1

### Patch Changes

- Updated dependencies [72dc093]
- Updated dependencies [18b00c1]
  - fumadocs-core@14.7.1
  - fumadocs-ui@14.7.1

## 5.11.0

### Minor Changes

- 0e8be0e: Support XML request body

### Patch Changes

- 698b385: Fix switcher default value being ignored
- Updated dependencies [a557bb4]
- Updated dependencies [97ed36c]
  - fumadocs-ui@14.7.0
  - fumadocs-core@14.7.0

## 5.10.6

### Patch Changes

- Updated dependencies [e95be52]
- Updated dependencies [f3298ea]
  - fumadocs-ui@14.6.8
  - fumadocs-core@14.6.8

## 5.10.5

### Patch Changes

- Updated dependencies [5474343]
  - fumadocs-core@14.6.7
  - fumadocs-ui@14.6.7

## 5.10.4

### Patch Changes

- Updated dependencies [9c930ea]
  - fumadocs-ui@14.6.6
  - fumadocs-core@14.6.6

## 5.10.3

### Patch Changes

- Updated dependencies [969da26]
  - fumadocs-core@14.6.5
  - fumadocs-ui@14.6.5

## 5.10.2

### Patch Changes

- Updated dependencies [b71064a]
- Updated dependencies [67124b1]
- Updated dependencies [1810868]
  - fumadocs-core@14.6.4
  - fumadocs-ui@14.6.4

## 5.10.1

### Patch Changes

- Updated dependencies [abc3677]
  - fumadocs-ui@14.6.3
  - fumadocs-core@14.6.3

## 5.10.0

### Minor Changes

- 8aff7f4: Support Route Handler Proxy

### Patch Changes

- 1a2597a: Expose `--fd-tocnav-height` CSS variable
- Updated dependencies [9908922]
- Updated dependencies [2357d40]
- Updated dependencies [ece734f]
- Updated dependencies [1a2597a]
  - fumadocs-ui@14.6.2
  - fumadocs-core@14.6.2

## 5.9.0

### Minor Changes

- ec5fb2e: Replace `@apidevtools/json-schema-ref-parser` with `@scalar/openapi-parser`

### Patch Changes

- Updated dependencies [9532855]
  - fumadocs-ui@14.6.1
  - fumadocs-core@14.6.1

## 5.8.2

### Patch Changes

- 4766292: Support React 19
- Updated dependencies [010da9e]
- Updated dependencies [bebb16b]
- Updated dependencies [9585561]
- Updated dependencies [4dfde6b]
- Updated dependencies [bebb16b]
- Updated dependencies [4766292]
- Updated dependencies [050b326]
  - fumadocs-ui@14.6.0
  - fumadocs-core@14.6.0

## 5.8.1

### Patch Changes

- Updated dependencies [b7745f4]
- Updated dependencies [9a18c14]
  - fumadocs-ui@14.5.6
  - fumadocs-core@14.5.6

## 5.8.0

### Minor Changes

- 2d0501f: Support webhooks & callbacks
- 2d0501f: Support OpenAPI 3.1

### Patch Changes

- Updated dependencies [06f66d8]
- Updated dependencies [2d0501f]
  - fumadocs-ui@14.5.5
  - fumadocs-core@14.5.5

## 5.7.5

### Patch Changes

- Updated dependencies [8e2cb31]
  - fumadocs-ui@14.5.4
  - fumadocs-core@14.5.4

## 5.7.4

### Patch Changes

- Updated dependencies [c5a5ba0]
- Updated dependencies [f34e895]
- Updated dependencies [4c82a3d]
- Updated dependencies [f8e5157]
- Updated dependencies [ad00dd3]
  - fumadocs-ui@14.5.3
  - fumadocs-core@14.5.3

## 5.7.3

### Patch Changes

- Updated dependencies [072e349]
  - fumadocs-ui@14.5.2
  - fumadocs-core@14.5.2

## 5.7.2

### Patch Changes

- Updated dependencies [6fd480f]
  - fumadocs-ui@14.5.1
  - fumadocs-core@14.5.1

## 5.7.1

### Patch Changes

- Updated dependencies [66c70ec]
- Updated dependencies [05d224c]
  - fumadocs-ui@14.5.0
  - fumadocs-core@14.5.0

## 5.7.0

### Minor Changes

- c66df64: OpenAPI: Display the server selector only when more than one server is defined in the OpenAPI schema
  OpenAPI: Improve APIInfo position for better visibility on smaller screens

## 5.6.2

### Patch Changes

- Updated dependencies [0f1603a]
  - fumadocs-ui@14.4.2
  - fumadocs-core@14.4.2

## 5.6.1

### Patch Changes

- Updated dependencies [07474cb]
- Updated dependencies [48a2c15]
  - fumadocs-ui@14.4.1
  - fumadocs-core@14.4.1

## 5.6.0

### Minor Changes

- 196b78b: OpenAPI: Server selector to allow interacting with different API environments

## 5.5.11

### Patch Changes

- 47fc20e: Fix custom name in `apiKey` type authorization being ignored

## 5.5.10

### Patch Changes

- Updated dependencies [5fd4e2f]
- Updated dependencies [5fd4e2f]
- Updated dependencies [5145123]
- Updated dependencies [64defe0]
- Updated dependencies [8a3f5b0]
  - fumadocs-ui@14.4.0
  - fumadocs-core@14.4.0

## 5.5.9

### Patch Changes

- Updated dependencies [e7443d7]
  - fumadocs-ui@14.3.1
  - fumadocs-core@14.3.1

## 5.5.8

### Patch Changes

- 4e76165: Fix rendering of OpenAPI nullable defined with `allOf`.
- Updated dependencies [80655b3]
- Updated dependencies [b8a12ed]
  - fumadocs-ui@14.3.0
  - fumadocs-core@14.3.0

## 5.5.7

### Patch Changes

- Updated dependencies [ca94bfd]
- Updated dependencies [2949da3]
  - fumadocs-core@14.2.1
  - fumadocs-ui@14.2.1

## 5.5.6

### Patch Changes

- Updated dependencies [e248a0f]
- Updated dependencies [7a5393b]
  - fumadocs-core@14.2.0
  - fumadocs-ui@14.2.0

## 5.5.5

### Patch Changes

- Updated dependencies [1573d63]
  - fumadocs-core@14.1.1
  - fumadocs-ui@14.1.1

## 5.5.4

### Patch Changes

- d6d290c: Upgrade Shiki
- d50750b: Improved UI design
- Updated dependencies [b262d99]
- Updated dependencies [d6d290c]
- Updated dependencies [4a643ff]
- Updated dependencies [b262d99]
- Updated dependencies [90725c1]
  - fumadocs-core@14.1.0
  - fumadocs-ui@14.1.0

## 5.5.3

### Patch Changes

- 35695be: Support multiple tags in OpenAPI `groupBy: tag` file generation

## 5.5.2

### Patch Changes

- Updated dependencies [bfc2bf2]
  - fumadocs-ui@14.0.2
  - fumadocs-core@14.0.2

## 5.5.1

### Patch Changes

- Updated dependencies [1a7d78a]
  - fumadocs-ui@14.0.1
  - fumadocs-core@14.0.1

## 5.5.0

### Minor Changes

- 129923e: Support custom `shiki` options
- 160e52e: Support `disableCache` prop on APIPage

### Patch Changes

- 61a3d14: Support `x-displayName` on tags
- e612f2a: Make compatible with Next.js 15
- 8a32f79: Fix header name in code samples
- be820c4: Bump deps
- 42c9701: Fix TypeScript schema generation
- Updated dependencies [e45bc67]
- Updated dependencies [34cf456]
- Updated dependencies [d9e908e]
- Updated dependencies [d9e908e]
- Updated dependencies [d9e908e]
- Updated dependencies [f949520]
- Updated dependencies [ad47fd8]
- Updated dependencies [9a0b09f]
- Updated dependencies [9a0b09f]
- Updated dependencies [d9e908e]
- Updated dependencies [367f4c3]
- Updated dependencies [87063eb]
- Updated dependencies [367f4c3]
- Updated dependencies [64f0653]
- Updated dependencies [e1ee822]
- Updated dependencies [d9e908e]
- Updated dependencies [d9e908e]
- Updated dependencies [e612f2a]
- Updated dependencies [3d0369a]
- Updated dependencies [9a0b09f]
- Updated dependencies [d9e908e]
- Updated dependencies [9a10262]
- Updated dependencies [d9e908e]
- Updated dependencies [3d054a8]
- Updated dependencies [8ef00dc]
- Updated dependencies [979e301]
- Updated dependencies [d9e908e]
- Updated dependencies [979e301]
- Updated dependencies [15781f0]
- Updated dependencies [be820c4]
- Updated dependencies [be53a0e]
- Updated dependencies [d9e908e]
  - fumadocs-core@14.0.0
  - fumadocs-ui@14.0.0

## 5.4.14

### Patch Changes

- Updated dependencies [6231ad3]
- Updated dependencies [4cb74d5]
  - fumadocs-core@13.4.10
  - fumadocs-ui@13.4.10

## 5.4.13

### Patch Changes

- Updated dependencies [083f04a]
- Updated dependencies [bcf51a6]
  - fumadocs-core@13.4.9
  - fumadocs-ui@13.4.9

## 5.4.12

### Patch Changes

- Updated dependencies [5581733]
- Updated dependencies [78e59e7]
- Updated dependencies [1a327cc]
  - fumadocs-ui@13.4.8
  - fumadocs-core@13.4.8

## 5.4.11

### Patch Changes

- Updated dependencies [6e1923e]
- Updated dependencies [6e1923e]
- Updated dependencies [6e1923e]
  - fumadocs-core@13.4.7
  - fumadocs-ui@13.4.7

## 5.4.10

### Patch Changes

- Updated dependencies [b33aff0]
- Updated dependencies [afb697e]
- Updated dependencies [6bcd263]
- Updated dependencies [daa66d2]
  - fumadocs-ui@13.4.6
  - fumadocs-core@13.4.6

## 5.4.9

### Patch Changes

- 5bca46f: Support removing all code samples
- Updated dependencies [d46a3f1]
  - fumadocs-ui@13.4.5
  - fumadocs-core@13.4.5

## 5.4.8

### Patch Changes

- Updated dependencies [729928e]
  - fumadocs-core@13.4.4
  - fumadocs-ui@13.4.4

## 5.4.7

### Patch Changes

- fumadocs-core@13.4.3
- fumadocs-ui@13.4.3

## 5.4.6

### Patch Changes

- 0cff470: Enable group id on tabs by default
- 0c251e5: Bump deps
- Updated dependencies [7dabbc1]
- Updated dependencies [0c251e5]
- Updated dependencies [3b56170]
- Updated dependencies [0c251e5]
- Updated dependencies [0c251e5]
  - fumadocs-core@13.4.2
  - fumadocs-ui@13.4.2

## 5.4.5

### Patch Changes

- Updated dependencies [95dbba1]
  - fumadocs-core@13.4.1
  - fumadocs-ui@13.4.1

## 5.4.4

### Patch Changes

- Updated dependencies [26f5360]
  - fumadocs-ui@13.4.0
  - fumadocs-core@13.4.0

## 5.4.3

### Patch Changes

- Updated dependencies [f8cc167]
  - fumadocs-core@13.3.3
  - fumadocs-ui@13.3.3

## 5.4.2

### Patch Changes

- 3d1ec96: Improve schema fields margins

## 5.4.1

### Patch Changes

- 029a156: Fix `display` on property components
- eb922e1: Support adding `description` to generated document body

## 5.4.0

### Minor Changes

- 6cf5535: Persist `authorization` field

## 5.3.2

### Patch Changes

- 0b93a31: Support `required` in `allOf` schemas

## 5.3.1

### Patch Changes

- 5660e1e: Fix `allOf` schema display problem
- 28bb673: Fix fields styles

## 5.3.0

### Minor Changes

- 3fa2436: Support Python code sample

### Patch Changes

- 3e4627a: Show required label on body parameters
- 10f6f39: Fix common parameters
- Updated dependencies [17746a6]
- Updated dependencies [0e0ef8c]
  - fumadocs-ui@13.3.2
  - fumadocs-core@13.3.2

## 5.2.2

### Patch Changes

- Updated dependencies [7258c4b]
  - fumadocs-ui@13.3.1
  - fumadocs-core@13.3.1

## 5.2.1

### Patch Changes

- 81d0887: Support disabling code sample with undefined source
- Updated dependencies [8f5b19e]
- Updated dependencies [4916f84]
- Updated dependencies [fd46eb6]
- Updated dependencies [fd46eb6]
- Updated dependencies [fd46eb6]
- Updated dependencies [fd46eb6]
- Updated dependencies [32ca37a]
- Updated dependencies [9aae448]
- Updated dependencies [c542561]
  - fumadocs-ui@13.3.0
  - fumadocs-core@13.3.0

## 5.2.0

### Minor Changes

- 70172f1: Change default value of `per` to `operation`

### Patch Changes

- 61b91fa: Improve Fumadocs OpenAPI support
- Updated dependencies [36b771b]
- Updated dependencies [61b91fa]
  - fumadocs-core@13.2.2
  - fumadocs-ui@13.2.2

## 5.1.0

### Minor Changes

- c7aa090: Generate `document` field on output MDX files

### Patch Changes

- Updated dependencies [17fa173]
  - fumadocs-core@13.2.1
  - fumadocs-ui@13.2.1

## 5.0.3

### Patch Changes

- 96c9dda: Change Heading scroll margins
- c094fef: Fix compatibility issues on other content sources
- Updated dependencies [96c9dda]
- Updated dependencies [ba588a2]
- Updated dependencies [96c9dda]
- Updated dependencies [ec983a3]
  - fumadocs-core@13.2.0
  - fumadocs-ui@13.2.0

## 5.0.2

### Patch Changes

- 22549cd: Add authorization properties to examples

## 5.0.1

### Patch Changes

- 444af27: Fix self-referencing schema types
- 90af678: Reduce initial loaded bundle size

## 5.0.0

### Major Changes

- 971817c: **Migrate to React Server Component**

  The API reference page is now a server component.
  The MDX generator will only generate a small MDX file, and the rest will be handled by our `APIPage` component.

  ```mdx
  ---
  title: Delete Api
  full: true
  method: POST
  route: /v1/apis.deleteApi
  ---

  <APIPage
    operations={[{ path: "/v1/apis.deleteApi", method: "post" }]}
    hasHead={false}
  />
  ```

  - Markdown/MDX content is still supported, but will be processed in the server component (during runtime) instead.
  - Your Remark/Rehype plugins (e.g. Rehype Code) configured in Fumadocs MDX or other source providers, will **not** be shared. Fumadocs OpenAPI uses a separate MDX processor instance.
  - `APIPage` component will fetch the OpenAPI Schema when being rendered. **On Vercel**, if it relies on the file system, ensure the page **will not** be re-rendered after build.

  Please refer to documentation for the new usage.

### Minor Changes

- 480d211: Change output path logic
- 4bf9851: Support to group pages by tags
- 3874ab5: Support Go Sample Request
- 3874ab5: Replace Response Table of Tabs

### Patch Changes

- 4bf9851: Improve Curl example generator
- Updated dependencies [f280191]
- Updated dependencies [61ef42c]
- Updated dependencies [deae4dd]
- Updated dependencies [c8910c4]
- Updated dependencies [c8910c4]
- Updated dependencies [6c42960]
  - fumadocs-core@13.1.0
  - fumadocs-ui@13.1.0

## 4.4.2

### Patch Changes

- Updated dependencies [37bbfff]
- Updated dependencies [e7c52f2]
  - fumadocs-core@13.0.7
  - fumadocs-ui@13.0.7

## 4.4.1

### Patch Changes

- Updated dependencies [1622e36]
  - fumadocs-ui@13.0.6
  - fumadocs-core@13.0.6

## 4.4.0

### Minor Changes

- b109e44: Improve generated sample requests

### Patch Changes

- Updated dependencies [2cf65f6]
  - fumadocs-core@13.0.5
  - fumadocs-ui@13.0.5

## 4.3.1

### Patch Changes

- d987912: Show current request pathname in Playground
- 0146572: Fix empty params

## 4.3.0

### Minor Changes

- 5acebdd: Support grouping output by folders (per operation)
- 744bd24: Support accessing context information on custom frontmatter
- 6bb9d2d: Support integration with Fumadocs Source API

### Patch Changes

- 744bd24: Fix generate files on `operation` mode
- Updated dependencies [5355391]
  - fumadocs-core@13.0.4
  - fumadocs-ui@13.0.4

## 4.2.2

### Patch Changes

- Updated dependencies [978342f]
  - fumadocs-core@13.0.3
  - fumadocs-ui@13.0.3

## 4.2.1

### Patch Changes

- Updated dependencies [4819820]
  - fumadocs-core@13.0.2
  - fumadocs-ui@13.0.2

## 4.2.0

### Minor Changes

- dfcc61f: Implement multipart form data

### Patch Changes

- f2b540a: Fix `fetch` problems on API Playground

## 4.1.1

### Patch Changes

- fumadocs-core@13.0.1
- fumadocs-ui@13.0.1

## 4.1.0

### Minor Changes

- abf84bb: Support to customize/disable TypeScript Response generation
- 40728a1: Support custom fields (auth, query, header, path and body)

### Patch Changes

- Updated dependencies [89190ae]
- Updated dependencies [b02eebf]
- Updated dependencies [09c3103]
- Updated dependencies [f868018]
- Updated dependencies [8aebeab]
- Updated dependencies [c684c00]
- Updated dependencies [8aebeab]
- Updated dependencies [0377bb4]
- Updated dependencies [e8e6a17]
- Updated dependencies [c8964d3]
- Updated dependencies [c901e6b]
- Updated dependencies [daa7d3c]
- Updated dependencies [c714eaa]
- Updated dependencies [89190ae]
- Updated dependencies [b02eebf]
- Updated dependencies [b02eebf]
- Updated dependencies [4373231]
  - fumadocs-ui@13.0.0
  - fumadocs-core@13.0.0

## 4.0.6

### Patch Changes

- Updated dependencies [a332bee]
  - fumadocs-ui@12.5.6
  - fumadocs-core@12.5.6

## 4.0.5

### Patch Changes

- Updated dependencies [3519e6c]
  - fumadocs-ui@12.5.5
  - fumadocs-core@12.5.5

## 4.0.4

### Patch Changes

- Updated dependencies [fccdfdb]
- Updated dependencies [2ffd5ea]
  - fumadocs-core@12.5.4
  - fumadocs-ui@12.5.4

## 4.0.3

### Patch Changes

- Updated dependencies [5d963f4]
  - fumadocs-ui@12.5.3

## 4.0.2

### Patch Changes

- 0c8eddf: Fix overlap of navbar and api info
- Updated dependencies [a5c34f0]
  - fumadocs-ui@12.5.2

## 4.0.1

### Patch Changes

- Updated dependencies [c5d20d0]
- Updated dependencies [3d8f6cf]
  - fumadocs-ui@12.5.1

## 4.0.0

### Major Changes

- ad143e1: Move UI implementation from `fumadocs-ui` to `fumadocs-openapi`.

  **why:** Allow a better organization of packages.

  **migrate:**

  This package is now Tailwind CSS only, you need to use it in conjunction with the official Tailwind CSS plugin.

  Add the package to `content` under your Tailwind CSS configuration.

  ```js
  import { createPreset, presets } from "fumadocs-ui/tailwind-plugin";

  /** @type {import('tailwindcss').Config} */
  export default {
    content: [
      "./node_modules/fumadocs-ui/dist/**/*.js",
      "./node_modules/fumadocs-openapi/dist/**/*.js",
    ],
    presets: [createPreset()],
  };
  ```

  Re-generate MDX files if needed.

### Minor Changes

- ad143e1: Implement OpenAPI playground
- ad143e1: Support passing base url to Root component

### Patch Changes

- ad143e1: Combine `allOf` into one object schema
- Updated dependencies [b9fa99d]
- Updated dependencies [a4bcaa7]
- Updated dependencies [d1c7405]
  - fumadocs-ui@12.5.0

## 3.3.0

### Minor Changes

- b1b154e: Display object types mentioned in schema
- 81fde3f: Support complex types & self-referencing types

## 3.2.0

### Minor Changes

- 0e420cb: Support generating custom code examples

## 3.1.3

### Patch Changes

- 464e44c: Improve example request URL generation

## 3.1.2

### Patch Changes

- 78acd55: Use full mode on docs pages by default on OpenAPI generated pages

## 3.1.1

### Patch Changes

- 318eaf9: Support generating files per operation

## 3.1.0

### Minor Changes

- 3bdc786: Support JavaScript request example
- 3bdc786: Support generating Authorization (`security`) section

## 3.0.0

### Major Changes

- 284a571: **Renew Generate API.**

  **why:** Improve flexibility.

  **migrate:**

  Removed the `render` option from `generate`, `generateFiles` and `generateTags`, use `frontmatter` to customize frontmatter, `imports` to customize imports.

- 284a571: **Support Custom MDX Renderer.**

  **why:** Allow people to customize how the MDX file is generated.

  **migrate:**

  Changed the output of MDX files, the new structure requires components:
  - Root
  - API
  - APIInfo
  - APIExample
  - Responses
  - Response
  - ExampleResponse
  - TypeScriptResponse
  - Property
  - ObjectCollapsible
  - ResponseTypes

  ````mdx
  <API>

  <APIInfo method={"GET"} route={"/pets/{petId}"}>

  ## Info for a specific pet

  ### Path Parameters

  <Property name={"petId"} type={"string"} required={true} deprecated={false}>

  The id of the pet to retrieve

  </Property>

  | Status code | Description                          |
  | ----------- | ------------------------------------ |
  | `200`       | Expected response to a valid request |
  | `default`   | unexpected error                     |

  </APIInfo>

  <APIExample>

  ```bash title="curl"
  curl -X GET "http://petstore.swagger.io/pets/string"
  ```

  <Responses items={["200","default"]}>

  <Response value={"200"}>

  <ResponseTypes>

  <ExampleResponse>

  ```json
  {
    "id": 0,
    "name": "string",
    "tag": "string"
  }
  ```

  </ExampleResponse>

  <TypeScriptResponse>

  ```ts
  export interface Response {
    id: number;
    name: string;
    tag?: string;
  }
  ```

  </TypeScriptResponse>

  </ResponseTypes>

  </Responses>

  </APIExample>

  </API>
  ````

## 2.0.5

### Patch Changes

- bcc05d6: Fix docs typo

## 2.0.4

### Patch Changes

- 310e0ab: Fix multi-line frontmatter

## 2.0.3

### Patch Changes

- 1d3917f: Fix nullable types cannot be detected

## 2.0.2

### Patch Changes

- 9681cc3: Add put method key

## 2.0.1

### Patch Changes

- 8ef2b68: Bump deps

## 2.0.0

### Major Changes

- eacd7b0b: **Remove support for bin usages**

  why: It is more flexible and faster to write a script directly.

  migrate: Create a script named `scripts/generate-docs.mjs`:

  ```js
  import { generateFiles } from "fumadocs-openapi";

  void generateFiles({
    input: ["./petstore.yaml"],
    output: "./content/docs",
  });
  ```

  Execute it with `node ./scripts/generate-docs.mjs`.

## 1.1.0

### Minor Changes

- 8665888: Added patterns support to config Inputs.

## 1.0.1

### Patch Changes

- 6c5a39a: Rename Git repository to `fumadocs`

## 1.0.0

### Major Changes

- 2b11c20: **Rename to Fumadocs**

  `next-docs-zeta` -> `fumadocs-core`

  `next-docs-ui` -> `fumadocs-ui`

  `next-docs-mdx` -> `fumadocs-mdx`

  `@fuma-docs/openapi` -> `fumadocs-openapi`

  `create-next-docs-app` -> `create-fumadocs-app`

## 0.1.0

### Minor Changes

- 45a52ae: **Support generating docs for OpenAPI schema**

  In `openapi.config.js`:

  ```js
  /**
   * @type {import("@fuma-docs/openapi").Config}
   */
  module.exports = {
    input: ["./petstore.yaml"],
    output: "./content/docs",
    per: "tag",
    render: (title, description) => {
      return {
        frontmatter: [
          "---",
          `title: ${title}`,
          `description: ${description}`,
          "toc: false",
          "---",
        ].join("\n"),
      };
    },
  };
  ```

  Run `fuma-docs-openapi` to generate.
