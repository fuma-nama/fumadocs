import fs from 'node:fs/promises';
import path from 'node:path';
import type { ResolvedCommand } from 'package-manager-detector';
import type { ObjectExpression } from '@babel/types';
import type { Project } from '@/project';
import type { FormattedRoute } from '@/project/route';
import type { FeatureContext, PackageJson } from '@/features';
import {
  addElements,
  addImport,
  addProxyMatcher,
  addReactRouterRoute,
  addVitePlugin,
  type ConfigItem,
  find,
  formatImport,
  getAstroIntegrationOptions,
  getConfigObject,
  getDefaultExport,
  getDefaultImport,
  type ImportSpec,
  type SourceFile,
} from '@/codemod';
import { exists } from '@/utils/fs';

/** the shallowest `.ts`/`.tsx` file under `dir` whose content includes or matches `needle`, relative to `cwd` */
export async function findSource(
  cwd: string,
  dir: string,
  needle: string | RegExp,
  match: (file: string) => boolean = () => true,
) {
  const entries = await fs
    .readdir(path.join(cwd, dir), { recursive: true, withFileTypes: true })
    .catch(() => []);
  const depth = (dir: string) => dir.split(path.sep).length;
  entries.sort((a, b) => depth(a.parentPath) - depth(b.parentPath));

  for (const entry of entries) {
    if (!entry.isFile() || !/\.tsx?$/.test(entry.name) || entry.parentPath.includes('node_modules'))
      continue;
    const file = path.join(entry.parentPath, entry.name);
    if (!match(file)) continue;
    const content = await fs.readFile(file, 'utf-8');
    if (typeof needle === 'string' ? content.includes(needle) : content.search(needle) !== -1)
      return path.relative(cwd, file);
  }
}

export function scripts(json: PackageJson, scripts: Record<string, string>) {
  Object.assign((json.scripts ??= {}), scripts);
}

/** a command to show or to write in a config */
export const formatCommand = ({ command, args }: ResolvedCommand) => [command, ...args].join(' ');

/** POSIX path for generated code and route configs */
export const posix = (file: string) => file.split(path.sep).join('/');

/** add an export to a source file, unless a declaration with the same name exists */
export async function addExport(ctx: FeatureContext, file: string, name: string, code: string) {
  const current = await fs.readFile(path.join(ctx.project.cwd, file), 'utf-8').catch(() => '');
  if (new RegExp(`export (async )?(const|function) ${name}\\b`).test(current)) return false;
  await ctx.append(file, [code]);
  return true;
}

/** add a page URL helper to `lib/shared.ts`, where the route constants live */
export async function addPageUrl(ctx: FeatureContext, name: string, code: string) {
  const file = path.join(ctx.project.baseDir, 'lib/shared.ts');
  if (!(await addExport(ctx, file, name, code))) return false;

  await ctx.source(file, (source) =>
    addImport(source, { from: 'fumadocs-core/source', named: ['createGetUrl'] }),
  );
  // a second pass, so the import lands after the one above instead of before it
  if (ctx.project.i18n) {
    await ctx.source(file, (source) => addImport(source, { from: './i18n', named: ['i18n'] }));
  }
  return true;
}

/** the value of a route constant in `lib/shared.ts`, defined with `value` when missing */
export async function sharedRoute(ctx: FeatureContext, name: string, value: string) {
  const file = path.join(ctx.project.baseDir, 'lib/shared.ts');
  const current = await fs.readFile(path.join(ctx.project.cwd, file), 'utf-8').catch(() => '');
  const existing = new RegExp(`export const ${name}\\s*=\\s*['"]([^'"]*)['"]`).exec(current)?.[1];
  if (existing !== undefined) return existing;
  // keep a blank line after the declarations already in the file
  const separator = current.trimEnd().endsWith(';') || current.length === 0 ? '' : '\n';
  await ctx.append(file, [`${separator}export const ${name} = '${value}';`]);
  return value;
}

/** add routes to `routes.ts`, or tell the user when the config isn't an array (e.g. file-based routes) */
export async function registerReactRouterRoutes(
  ctx: FeatureContext,
  routes: (FormattedRoute | string)[],
): Promise<boolean> {
  const { baseDir } = ctx.project;
  const entries = routes.map((item) =>
    typeof item === 'string' ? item : { path: item.path, entry: item.file },
  );
  let added = false;
  const edited = await ctx.source(path.join(baseDir, 'routes.ts'), (file) => {
    const first = entries[0];
    if (file.code.includes(typeof first === 'string' ? first : first.entry)) {
      added = true;
      return;
    }
    added = addReactRouterRoute(file, entries);
  });

  if (!edited || !added) {
    const list = entries.map((item) =>
      typeof item === 'string' ? item : `route('${item.path}', '${item.entry}')`,
    );
    ctx.note(`Register the routes in your route config:\n  ${list.join('\n  ')}`);
  }
  return added;
}

/** features reading page Markdown need the collections of Fumadocs MDX or `@fumadocs/astro`, or a runtime source exposing `page.data.content` */
export function requiresMarkdown({ source }: Project): true | string {
  if (source.dynamic) return true;
  if (source.collections === null)
    return 'requires Fumadocs MDX, `@fumadocs/astro` or a runtime content source';
  return (
    source.processedMarkdown ||
    `requires processed Markdown, remove \`includeProcessedMarkdown: false\` in ${source.collections}`
  );
}

/** how generated code refers to the loader of `lib/source.ts` */
export interface SourceRef {
  /** resolved on demand, `lib/source.ts` exports `getSource()` instead of `source` */
  dynamic: boolean;
  /** passed to Fumadocs APIs, which accept a loader or a function resolving one */
  ref: string;
  /** reads the loader inside an async function */
  resolved: string;
}

export function sourceRef(dynamic: boolean): SourceRef {
  return dynamic
    ? { dynamic: true, ref: 'getSource', resolved: '(await getSource())' }
    : { dynamic: false, ref: 'source', resolved: 'source' };
}

/** the Next.js proxy (middleware) file of the project, relative to cwd */
export async function findNextProxy({ cwd, baseDir }: Project) {
  for (const file of ['proxy.ts', 'middleware.ts']) {
    for (const dir of new Set([baseDir, ''])) {
      const target = path.join(dir, file);
      if (await exists(path.join(cwd, target))) return target;
    }
  }
}

/** edit a file with codemods, otherwise tell the user: the file is missing or `edit` returns `false` */
export async function editOrNote(
  ctx: FeatureContext,
  file: string | undefined,
  edit: (file: SourceFile) => boolean | void,
  note: string,
) {
  const edited =
    file !== undefined &&
    (await ctx
      .source(file, (source) => {
        if (edit(source) === false) throw new Error(note);
      })
      .catch(() => false));
  if (!edited) ctx.note(note);
}

/** add paths to the matcher of the Next.js i18n middleware */
export async function extendNextProxy(ctx: FeatureContext, patterns: string[]) {
  await editOrNote(
    ctx,
    await findNextProxy(ctx.project),
    (file) => addProxyMatcher(file, patterns),
    `Add ${patterns.map((p) => `\`${p}\``).join(', ')} to the matcher of your i18n middleware.`,
  );
}

/** resolve the global CSS file imported by the root file */
export async function findCssEntry({ cwd, baseDir, info }: Project): Promise<string | undefined> {
  const rootFile = path.join(baseDir, info.rootFile);
  const content = await fs.readFile(path.join(cwd, rootFile), 'utf-8').catch(() => '');
  const match = /import\s+(?:\w+\s+from\s+)?['"]([^'"]+\.css)(?:\?url)?['"]/.exec(content);
  if (!match) {
    // some setups load it without importing it
    const file = path.join(baseDir, 'app.css');
    return (await exists(path.join(cwd, file))) ? file : undefined;
  }
  const specifier = match[1];

  if (specifier.startsWith('@/')) return path.join(baseDir, specifier.slice(2));
  if (specifier.startsWith('.')) return path.join(path.dirname(rootFile), specifier);
}

/** import a package or a file, relative to `cwd`, in the global CSS file after its other imports, `false` if there is no such file */
export async function addCssImport({ project }: FeatureContext, target: string): Promise<boolean> {
  const { cwd } = project;
  const entry = await findCssEntry(project);
  const styles = entry && (await fs.readFile(path.join(cwd, entry), 'utf-8').catch(() => null));
  if (!entry || typeof styles !== 'string') return false;
  const isFile = await exists(path.join(cwd, target));
  const from = isFile ? posix(path.relative(path.dirname(entry), target)) : target;
  const line = `@import '${isFile && !from.startsWith('.') ? `./${from}` : from}';`;
  if (styles.includes(line)) return true;
  // `@import` is only valid before the other rules
  const last = styles.lastIndexOf('@import ');
  const at = last === -1 ? 0 : styles.indexOf('\n', last) + 1 || styles.length;
  await fs.writeFile(path.join(cwd, entry), `${styles.slice(0, at)}${line}\n${styles.slice(at)}`);
  return true;
}

/** features adding MDX plugins edit the config of Fumadocs MDX or `@fumadocs/astro` */
export function requiresMdxConfig({ source }: Project): true | string {
  return (
    source.collections !== null ||
    'requires Fumadocs MDX or `@fumadocs/astro`, other content sources take MDX plugins in their own compile options'
  );
}

/** the MDX options of docs: the options of `fumadocs()` in the Astro config, or the global config of Fumadocs MDX */
function mdxOptions({ framework, configFile, source }: Project) {
  if (framework === 'astro')
    return { file: configFile ?? 'astro.config.mjs', path: [], owner: '`fumadocs()`' };
  return {
    file: 'source.config.ts',
    path: [source.satteri ? 'satteriOptions' : 'mdxOptions'],
    owner: '`defineConfig()`',
  };
}

/** whether the MDX options include `code` */
export async function mdxOptionsInclude(project: Project, code: string) {
  const content = await fs
    .readFile(path.join(project.cwd, mdxOptions(project).file), 'utf-8')
    .catch(() => '');
  return content.includes(code);
}

export interface MdxPlugin extends ConfigItem {
  /** imports of the added code, unused ones are skipped */
  imports: ImportSpec[];
}

/**
 * Add a plugin to an array of the MDX options, or tell the user
 *
 * @param key - property path to the array in the MDX options
 */
export async function addMdxPlugin(ctx: FeatureContext, key: string[], plugin: MdxPlugin) {
  const { framework } = ctx.project;
  const options = mdxOptions(ctx.project);
  const target = [...options.path, ...key];
  if (framework !== 'astro') {
    // the global config is optional, e.g. with the collections of the macro API
    if (!(await exists(path.join(ctx.project.cwd, options.file))))
      await ctx.write(options.file, '');
    await ctx.source(options.file, (file) => {
      if (getDefaultExport(file)) return;
      file.s.append(`${file.code.trim() ? '\n' : ''}export default defineConfig({});\n`);
      addImport(file, { from: 'fumadocs-mdx/config', named: ['defineConfig'] });
    });
  }

  const setup = plugin.imports.map(formatImport).join('\n');
  await editOrNote(
    ctx,
    options.file,
    (file) => {
      const object =
        framework === 'astro' ? getAstroIntegrationOptions(file) : getConfigObject(file);
      if (!object || !addVitePlugin(file, plugin, target, object)) return false;
      if (!file.s.hasChanged()) return;
      const code = file.s.toString();
      for (const spec of plugin.imports) {
        const names = [spec.default, spec.namespace, ...(spec.named ?? [])];
        if (names.some((name) => name && code.includes(name))) addImport(file, spec);
      }
    },
    `Add \`${plugin.call}\` to \`${target.join('.')}\` of ${options.owner} in ${options.file}${plugin.init ? `, after \`${plugin.init}\`` : ''}:\n${setup}`,
  );
}

/** add MDX components after the defaults of Fumadocs UI in `components/mdx.tsx`, or tell the user */
export async function addMdxComponents(ctx: FeatureContext, items: string[], spec: ImportSpec) {
  const file = path.join(ctx.project.baseDir, 'components/mdx.tsx');
  await editOrNote(
    ctx,
    file,
    (source) => {
      if (source.code.includes(`'${spec.from}'`)) return;
      const defaults = getDefaultImport(source, 'fumadocs-ui/mdx');
      let spread: ObjectExpression['properties'][number] | undefined;
      const components = find(source.program, 'ObjectExpression', ({ properties }) => {
        spread = properties.find(
          (item) =>
            item.type === 'SpreadElement' &&
            item.argument.type === 'Identifier' &&
            item.argument.name === defaults,
        );
        return spread !== undefined;
      });
      if (!components) return false;
      addElements(source, components, items, spread);
      addImport(source, spec);
    },
    `Add ${items.map((item) => `\`${item}\``).join(', ')} to your MDX components in ${file}:\n${formatImport(spec)}`,
  );
}
