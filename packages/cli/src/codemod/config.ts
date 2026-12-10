import type { Expression, Node, ObjectExpression } from '@babel/types';
import {
  addElements,
  addImport,
  find,
  getDefaultExport,
  getDefaultImport,
  getProperty,
  getStringValue,
  type SourceFile,
} from './shared';

/**
 * The options object of a config file, e.g. the argument of `defineConfig({ ... })`, or the object in `export default { ... }`
 */
export function getConfigObject(file: SourceFile): ObjectExpression | undefined {
  const exported = getDefaultExport(file);
  if (!exported) return;
  let expr = exported.declaration as Expression;

  while (true) {
    if (expr.type === 'ObjectExpression') return expr;
    if (expr.type === 'TSSatisfiesExpression' || expr.type === 'TSAsExpression') {
      expr = expr.expression;
    } else if (expr.type === 'CallExpression' && expr.arguments.length > 0) {
      const arg = expr.arguments[0];
      if (arg.type === 'SpreadElement' || arg.type === 'ArgumentPlaceholder') return;
      expr = arg;
    } else if (expr.type === 'Identifier') {
      const { name } = expr;
      const init = find(
        file.program,
        'VariableDeclarator',
        (node) => node.id.type === 'Identifier' && node.id.name === name,
      )?.init;
      if (!init) return;
      expr = init;
    } else {
      return;
    }
  }
}

/** the options object of `fumadocs()` from `@fumadocs/astro` in the Astro config */
export function getAstroIntegrationOptions(file: SourceFile): ObjectExpression | undefined {
  const name = getDefaultImport(file, '@fumadocs/astro');
  if (!name) return;
  const options = find(
    file.program,
    'CallExpression',
    ({ callee }) => callee.type === 'Identifier' && callee.name === name,
  )?.arguments[0];
  if (options?.type === 'ObjectExpression') return options;
}

/** the name of an item in a plugin array: `plugin()`, `[plugin, options]`, `plugin` or `'package'` */
function itemName(node: Node): string | undefined {
  if (node.type === 'CallExpression') return itemName(node.callee);
  if (node.type === 'ArrayExpression')
    return node.elements[0] ? itemName(node.elements[0]) : undefined;
  if (node.type === 'Identifier') return node.name;
  return getStringValue(node);
}

export interface ConfigItem {
  /** identifies the item in the array: the name of a plugin, or the string itself */
  name: string;
  /** the module to import `name` from, nothing is imported when unset */
  from?: string;
  /** the item, `name()` by default */
  call?: string;
  /** imported as the default export */
  default?: boolean;
  /** items before it when the array is created, like the defaults that the array replaces */
  init?: string;
}

/**
 * Add an item to an array of a config file, like the `plugins` of Vite, the `integrations` of Astro or `serverExternalPackages` of Next.js, skip if the same item is already added.
 *
 * @param path - property path to the array, e.g. `['vite', 'plugins']` for Waku, missing objects on it are created
 * @param object - the object `path` starts from, the options of the config by default
 */
export function addConfigItem(
  file: SourceFile,
  plugin: ConfigItem,
  path: string[] = ['plugins'],
  object: ObjectExpression | undefined = getConfigObject(file),
): boolean {
  let depth = 0;
  for (; object && depth < path.length - 1; depth++) {
    let value = getProperty(object, path[depth])?.value;
    if (!value) break;
    // e.g. `vite: { ... } satisfies UserConfig as Config['vite']`
    while (value.type === 'TSSatisfiesExpression' || value.type === 'TSAsExpression')
      value = value.expression;
    object = value.type === 'ObjectExpression' ? value : undefined;
  }
  if (!object) return false;

  const call = plugin.call ?? `${plugin.name}()`;
  const plugins = getProperty(object, path[depth])?.value;
  if (!plugins) {
    // e.g. `vite: {\n  plugins: [tailwindcss()],\n}`
    let item = plugin.init ? `[\n  ${plugin.init},\n  ${call},\n]` : `[${call}]`;
    for (let i = path.length - 1; i > depth; i--)
      item = `{\n  ${path[i]}: ${item.replaceAll('\n', '\n  ')},\n}`;
    addElements(file, object, [`${path[depth]}: ${item}`]);
  } else if (plugins.type === 'ArrayExpression') {
    for (const element of plugins.elements) {
      if (element && itemName(element) === plugin.name) return true;
    }
    addElements(file, plugins, [call]);
  } else {
    return false;
  }

  if (plugin.from)
    addImport(
      file,
      plugin.default
        ? { from: plugin.from, default: plugin.name }
        : { from: plugin.from, named: [plugin.name] },
    );
  return true;
}

/**
 * Wrap the default export of `next.config.*` with `createMDX()`
 */
export function wrapNextConfig(file: SourceFile): boolean {
  if (file.code.includes('fumadocs-mdx/next')) return true;
  const exported = getDefaultExport(file);
  if (!exported) return false;
  const { declaration, start } = exported;
  if (declaration.type === 'FunctionDeclaration' || declaration.type === 'ClassDeclaration')
    return false;

  file.s.prependLeft(start!, `const withMDX = createMDX();\n\n`);
  file.s.appendLeft(declaration.start!, 'withMDX(');
  file.s.appendRight(declaration.end!, ')');
  addImport(file, { from: 'fumadocs-mdx/next', named: ['createMDX'] });
  return true;
}

/**
 * Add rewrites to a Next.js config, skip if `rewrites` is already defined
 */
export function addNextRewrites(
  file: SourceFile,
  rewrites: { source: string; destination: string }[],
): boolean {
  const config = getConfigObject(file);
  if (!config) return false;
  if (getProperty(config, 'rewrites', ['ObjectProperty', 'ObjectMethod'])) return false;

  const items = rewrites.map(
    ({ source, destination }) =>
      `    {\n      source: '${source}',\n      destination: '${destination}',\n    },`,
  );
  addElements(file, config, [`async rewrites() {\n  return [\n${items.join('\n')}\n  ];\n}`]);
  return true;
}
