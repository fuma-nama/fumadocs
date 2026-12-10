# Configure features

The CLI sets up a feature: it adds the routes and components, and connects them to the app. Run it instead of writing the setup yourself. The list below marks the features the project already has.

- Add what the site needs, not everything. `llms` fits every public site, and `og` gives shared pages a preview image.
- Search works out of the box. Run `search` only to move to a hosted provider.
- `ai` and hosted search need an account or an API key. Ask the user before adding them.

The command prints what is left to do under "What is Next?", like an environment variable to set. Do those steps, then run `{build}`.

The CLI doesn't set up these:

| Feature                                 | Guide                                                         |
| --------------------------------------- | ------------------------------------------------------------- |
| An API reference from an OpenAPI schema | https://fumadocs.dev/docs/{framework}/integrations/openapi.md |
| Internationalization                    | https://fumadocs.dev/docs/{framework}/internationalization.md |
| Anything else, like a blog or changelog | Find its page in https://fumadocs.dev/llms.txt                |
