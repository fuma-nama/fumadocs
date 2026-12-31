import {
  defineMdastPlugin,
  markdownToJs,
  mdxToJs,
  type Data,
  type HastPluginDefinition,
  type MdastPluginDefinition,
  type MdxCompileOptions,
  type MdxToJsResult,
} from 'satteri';
import { pathToFileURL } from 'node:url';
import { toJs } from 'estree-util-to-js';
import { valueToEstree } from 'estree-util-value-to-estree';
import { createStringifier } from './stringifier';

export type DocumentFormat = 'md' | 'mdx';

export interface CompileMdxOptions {
  source: string;
  filePath: string;
  /**
   * Which parser to use.
   *
   * Defaults to the `filePath` extension, so a `.md` file is not silently given
   * MDX semantics.
   */
  format?: DocumentFormat;
  frontmatter?: Record<string, unknown>;
  isDevelopment?: boolean;
  environment?: 'bundler' | 'runtime';
  options: MdxCompileOptions;
}

export type CompileMdxResult = MdxToJsResult;

export type OutputFormat = 'program' | 'function-body';

export interface AfterToJsContext {
  result: MdxToJsResult;
  outputFormat: OutputFormat;
}

export interface CollectExportsContext {
  data: Data;
  /** declare `export const <name> = <valueCode>`, a repeated name replaces the earlier one */
  addExport: (name: string, valueCode: string) => void;
}

export interface ExtraPluginHooks {
  /**
   * Declare module exports. Runs after every plugin has seen the document, so
   * `data` is final. Exports go into the tree as an ESM node, so the compiler
   * emits them correctly for either output format.
   */
  collectExports?: (opts: CollectExportsContext) => void;
  /** post-process the generated code, use {@link collectExports} for exports */
  afterToJs?: (opts: AfterToJsContext) => void;
}

export async function compileMdx({
  source,
  filePath,
  format = filePath.endsWith('.mdx') ? 'mdx' : 'md',
  frontmatter,
  isDevelopment = false,
  environment = 'bundler',
  options: { mdastPlugins = [], hastPlugins = [], ...satteriOptions },
}: CompileMdxOptions): Promise<CompileMdxResult> {
  const features = { gfm: true, frontmatter: false, directive: true, ...satteriOptions.features };
  const data: Data = { ...satteriOptions.data, _features: features };
  if (frontmatter) data.frontmatter = frontmatter;
  const plugins = [...mdastPlugins, ...hastPlugins] as ExtraPluginHooks[];

  const outputFormat: OutputFormat =
    environment === 'runtime' ? 'function-body' : (satteriOptions.outputFormat ?? 'program');

  const compileOptions: MdxCompileOptions = {
    ...satteriOptions,
    // ordered last so it only sees the directives that no plugin handled
    mdastPlugins: features.directive ? [...mdastPlugins, textDirectivePlugin()] : mdastPlugins,
    // ordered last so it runs after the plugins whose exports it collects
    hastPlugins: [...hastPlugins, exportsPlugin(plugins)],
    development: isDevelopment,
    outputFormat,
    fileURL: satteriOptions.fileURL ?? pathToFileURL(filePath),
    data,
    features,
  };

  const result = await (format === 'md'
    ? markdownToJs(source, compileOptions)
    : mdxToJs(source, compileOptions));

  for (const plugin of plugins) {
    plugin.afterToJs?.({ result, outputFormat });
  }

  return {
    code: result.code,
    data: result.data,
    frontmatter: result.frontmatter,
  };
}

/** Sätteri drops directives without an element, which also match text like `10:30` or `localhost:3000` */
function textDirectivePlugin(): MdastPluginDefinition {
  return defineMdastPlugin({
    name: 'fd-text-directive',
    options: { position: true },
    textDirective(node, ctx) {
      if ((node.data as { hName?: string } | undefined)?.hName) return;
      const { source, range } = createStringifier(ctx);
      const outer = range(node);
      if (!outer) return;

      const text = (start: number, end: number) =>
        ({ type: 'text', value: source.slice(start, end) }) as const;
      const first = node.children[0] && range(node.children[0]);
      const last = first && range(node.children[node.children.length - 1]);
      ctx.replaceNode(
        node,
        last
          ? [text(outer.start, first.start), ...node.children, text(last.end, outer.end)]
          : text(outer.start, outer.end),
      );
    },
  });
}

/** Emits the exports declared via {@link ExtraPluginHooks.collectExports} once
 *  per document, as an ESM node prepended to the tree. */
function exportsPlugin(hooks: ExtraPluginHooks[]): HastPluginDefinition {
  return {
    name: 'fd-exports',
    after(root, ctx) {
      // name -> statement, so a later export of the same name replaces an earlier one
      const statements = new Map<string, string>();
      const addExport = (name: string, valueCode: string) => {
        statements.set(name, `export const ${name} = ${valueCode};`);
      };

      const { frontmatter, _valueToExport } = ctx.data;
      // the frontmatter passed in can hold values that JSON can't, like a `Date` from a schema
      if (frontmatter) addExport('frontmatter', toJs(valueToEstree(frontmatter) as never).value);
      if (Array.isArray(_valueToExport)) {
        for (const name of _valueToExport) {
          if (!(name in ctx.data)) continue;
          addExport(name, JSON.stringify(ctx.data[name as keyof Data]));
        }
      }

      // after the data, so plugins can replace its exports
      for (const hook of hooks) {
        hook.collectExports?.({ data: ctx.data, addExport });
      }

      if (statements.size > 0) {
        ctx.prependChild(root, {
          type: 'mdxjsEsm',
          value: Array.from(statements.values()).join('\n'),
        });
      }
    },
  };
}
