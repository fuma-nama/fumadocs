import fs from 'node:fs/promises';
import path from 'node:path';
import { parseExpression } from '@babel/parser';
import type { Identifier, Node, ObjectExpression, ObjectProperty, Statement } from '@babel/types';
import MagicString from 'magic-string';
import type { Migration, MigrationContext, MigrationNote } from '@/migrations';
import {
  addElements,
  descendants,
  filterElements,
  getProperty,
  getStringValue,
  parseSourceFile,
  type SourceFile,
} from '@/codemod';

const section = (name: string, text: string, test?: RegExp) => ({ section: name, text, test });
const page = 'page-content';
const removed = 'removed-apis';

/** raised by the edits, or in each code file whose new content matches `test` */
const notes: Record<string, MigrationNote & { test?: RegExp }> = {
  collections: section(
    'collections',
    'collections no longer come from the config or `.source`.',
    /['"][\w@#:./-]*(\.source(\/server)?|collections\/server)(\.[cm]?[jt]s)?['"]/,
  ),
  entries: section('collections', '`defineCollections()` returns `{ entries }`, not an array.'),
  script: section('collections', 'the `fumadocs-mdx` command is removed.'),
  async: section(page, 'doc collections are now async by default.'),
  browser: section(page, '`collections/browser` is removed.', /(\.source|collections)\/browser\b/),
  register: section('requirements', '`register()` needs `rolldown`.', /fumadocs-mdx\/node['"]/),
  config: section(removed, 'some exports of `fumadocs-mdx/config` are removed.'),
  postInstall: section(removed, '`postInstall()` is removed.', /\bpostInstall\b/),
  runtime: section(removed, '`fumadocs-mdx/runtime/*` is removed.', /mdx\/runtime\/(?!macro)/),
  loader: section(removed, '`fumadocs-mdx/node/loader` is removed.', /mdx\/node\/loader/),
  dynamic: section(removed, 'dynamic mode is removed.', /\bdynamic\s*:\s*true/),
  workspaces: section(removed, 'the `workspaces` option is removed.', /\bworkspaces\s*:/),
  index: section(removed, 'the `index` option is removed.', /mdx\/(next|vite)\b[^]*\bindex:/),
  plugins: section(removed, '`fumadocs-mdx/plugins/*` is removed.', /mdx\/plugins\/(?!last-)/),
  lastModified: section(
    'collection-options',
    '`lastModified` is an option of doc collections, and `load()` no longer returns it.',
    /mdx\/plugins\/last-modified|\blastModified\b[^;]*\bload\(\)|\blastModified\s*:\s*(\(|async\b|function\b|\w+\s*=>)/,
  ),
  mdast: section(removed, '`includeMDAST` and `getMDAST()` are removed.', /MDAST\b/),
  components: section(removed, '`getText()` has no `components` option.', /getText\(.processed.,/),
  schemas: section(
    'schemas',
    'schema and `mdxOptions` functions receive other arguments.',
    /\b(schema|mdxOptions|satteriOptions)\s*(:\s*(async\s+)?(\(\s*[\w{[]|\w+\s*=>)|\(\s*[\w{[])/,
  ),
  pluginApi: section(
    'plugin-api',
    'hooks of the plugin API are removed.',
    /\bconfigureServer\b|\bgetCompiledConfigPath\b|\bPlugin\b[^;]*['"]fumadocs-mdx['"]/,
  ),
};

const configExports =
  /^(defineConfig|GlobalConfig|SatteriPresetOptions|DefaultMDXOptions|MDXPresetOptions|applyMdxPreset|remarkInclude|PostprocessOptions)$/;

type Alias = { node: ObjectProperty; key: string; targets: string[]; used?: boolean };
type Edit = { file: SourceFile; drops: Set<Node> };

export default {
  package: 'fumadocs-mdx',
  major: 16,
  guide: 'https://fumadocs.dev/blog/mdx-v16',
  async apply({ project: { cwd }, note }) {
    const tsconfig = await readJson(cwd, 'tsconfig.json');
    const pkg = (await readJson(cwd, 'package.json'))!;
    const aliases: Alias[] = [];
    const cleanups: (() => void)[] = [];
    // `paths` relative to a `baseUrl` other than the project are left to the notes
    const options = tsconfig && getObject(tsconfig.root, 'compilerOptions');
    const baseUrl = options && getProperty(options, 'baseUrl');
    const local = !baseUrl || path.posix.relative('.', getStringValue(baseUrl.value) ?? '/') === '';
    for (const { json, parent, name } of [
      { json: tsconfig, parent: local ? options : undefined, name: 'paths' },
      { json: pkg, parent: pkg.root, name: 'imports' },
    ]) {
      const map = parent && getObject(parent, name);
      if (!json || !map) continue;
      for (const node of map.properties as ObjectProperty[]) {
        const targets: string[] = [];
        for (const item of [node.value, ...descendants(node.value)])
          if (item.type === 'StringLiteral') targets.push(path.posix.normalize(item.value));
        if (targets.length > 0) aliases.push({ node, key: getStringValue(node.key)!, targets });
      }
      cleanups.push(() => {
        const stale = new Set<Node>();
        for (const { node, used, targets } of aliases)
          if (!used && targets.every(isSource)) stale.add(node);
        if (map.properties.every((property) => stale.has(property)))
          filterElements(json, parent!, (property) => getProperty(parent!, name) !== property);
        else filterElements(json, map, (property) => !stale.has(property));
      });
    }

    // the code that may refer to Fumadocs MDX, outside dependencies, build output and hidden folders
    const prefixes = ['fumadocs-mdx', '.source', 'source.config'];
    for (const { key, targets } of aliases)
      if (targets.some(isSource)) prefixes.push(key.split('*')[0]);
    const contents = new Map<string, string>();
    const edits: Edit[] = [];
    const imports: { file: SourceFile; node: Node & { value: string } }[] = [];
    const exclude = ['**/node_modules', 'dist', 'build', 'out'];
    const glob = fs.glob('**/*.{js,jsx,ts,tsx,mjs,cjs,mts,cts}', { cwd, exclude });
    for (const name of (await Array.fromAsync(glob)).sort()) {
      const file = name.replaceAll(path.sep, '/');
      const code = await fs.readFile(path.join(cwd, file), 'utf-8');
      contents.set(file, code);
      if (!prefixes.some((prefix) => code.includes(prefix))) continue;
      const source = parseSourceFile(file, code);
      edits.push({ file: source, drops: new Set() });
      for (const node of descendants(source.program))
        if ('source' in node && node.source?.type === 'StringLiteral')
          imports.push({ file: source, node: node.source });
    }

    // not `.mts` or `.mjs`, as TypeScript resolves no such module of an import without extension
    const config = edits.find(({ file }) => /^source\.config\.[jt]s$/.test(file.path));
    const factories = config ? importsOf(config.file, ['fumadocs-mdx/config'], factory) : new Map();
    const moved = new Set<Node>();
    const left = new Set<string>();
    let uses = 0;
    // code that runs at the top level, like `setup()`, belongs to neither file alone
    let runs = false;
    for (const node of config?.file.program.body ?? []) {
      if (node.type === 'ImportDeclaration') continue;
      if (!node.type.endsWith('Declaration')) runs = true;
      const mentions = names(node);
      // each use of a factory, and each re-export as it may be a collection
      for (const name of mentions) if (factories.has(name)) uses++;
      if ('source' in node && node.source) uses++;
      const call = node.type === 'ExportNamedDeclaration' ? collection(node) : undefined;
      if (factories.has((call?.callee as Identifier)?.name) && compilable(call!.arguments[0]))
        moved.add(node);
      else for (const name of mentions) left.add(name);
    }
    const importers = imports.filter(({ node }) => /\bsource\.config(\.\w+)?$/.test(node.value));
    const taken = (await fs.readdir(cwd)).some((name) => /^collections(\.|$)/i.test(name));
    let movable = !runs && !taken && uses > 0 && uses === moved.size && importers.length === 0;
    for (const node of moved)
      if (declared(node as Statement).some((id) => left.has(id))) movable = false;
    if (uses > 0 && !movable)
      for (const { file } of [config!, ...importers]) note(notes.collections, file.path);

    let target: Edit | undefined;
    if (config && movable) {
      // what was unused before is not ours to remove
      const before = new Set(unreferenced(config));
      for (const node of moved) config.drops.add(node);
      prune(config, (node) => !before.has(node) && node.type !== 'ExportNamedDeclaration');
      const { code, path: from, program } = config.file;
      const file = parseSourceFile(`collections${path.extname(from)}`, code);
      target = { file, drops: new Set() };
      const { body } = file.program;
      for (const node of body) if (node.type === 'ExportDefaultDeclaration') target.drops.add(node);
      prune(target, (node) => !moved.has(program.body[body.indexOf(node as Statement)]));
    }

    for (const edit of target ? [target, ...edits] : edits) {
      const module = edit === target ? 'fumadocs-mdx/config' : 'fumadocs-mdx/macro';
      keepSync(edit.file, importsOf(edit.file, [module], factory), note);
      removePostInstall(edit);
      rewriteImports(edit, edit === target, note);
    }

    for (const { file, node } of imports) {
      const source = resolve(node.value, file.path, aliases).find(isSource);
      if (source && entryOf(source) === 'server' && target) {
        let specifier = path.posix.relative(path.posix.dirname(file.path), target.file.path);
        specifier = specifier.replace(/\.\w+$/, /\.[cm]?[jt]sx?$/.exec(node.value)?.[0] ?? '');
        file.s.overwrite(node.start! + 1, node.end! - 1, specifier.replace(/^(?!\.)/, './'));
      } else if (source) note(noteOf(source), file.path);
    }

    const scripts = getObject(pkg.root, 'scripts');
    const words = scripts ? pkg.code.slice(scripts.start!, scripts.end!).split(/[^\w:.-]+/) : [];
    if (scripts)
      filterElements(pkg, scripts, (property) => {
        const { key, value } = property as ObjectProperty;
        const [name, script] = [getStringValue(key)!, getStringValue(value) ?? ''];
        const rest = script.replace(standalone, '');
        if (!command.test(script)) return true;
        // its name is in the scripts once, as a key
        if (command.test(rest) || (!rest && words.indexOf(name) !== words.lastIndexOf(name)))
          note(notes.script, pkg.path);
        else if (!rest) return false;
        else pkg.s.overwrite(value.start!, value.end!, JSON.stringify(rest));
        return true;
      });
    const files = new Map<string, string>();
    for (const file of [target?.file, ...edits.map((edit) => edit.file)])
      if (file?.s.hasChanged()) files.set(file.path, file.s.toString());
    const results = new Map([...contents, ...files]);
    // a reference that no edit rewrote, like an import or `require()`, keeps its alias
    for (const alias of aliases) {
      if (!alias.targets.every(isSource)) continue;
      const reference = new RegExp(`['"\`](${escape(alias.key.split('*')[0])}[^'"\`]*)`, 'g');
      for (const [file, code] of results)
        for (const [, specifier] of code.matchAll(reference)) {
          alias.used = true;
          note(noteOf(resolve(specifier, file, [alias])[0] ?? ''), file);
        }
    }
    for (const cleanup of cleanups) cleanup();
    for (const file of [tsconfig, pkg])
      if (file?.s.hasChanged()) files.set(file.path, file.s.toString());

    for (const [file, code] of new Map([...results, [pkg.path, pkg.s.toString()], ...files]))
      for (const entry of Object.values(notes)) if (entry.test?.test(code)) note(entry, file);
    return files;
  },
} satisfies Migration;

const factory = /^define(Docs|Collections)$/;
const command = /(^|[\s;&|(])fumadocs-mdx($|[\s;&|)])/;
const standalone = /^\s*fumadocs-mdx\s*(&&\s*|$)|\s*&&\s*fumadocs-mdx(?=\s*(&&|$))/;
const isSource = (target: string) => /^\.source(\/|$)/.test(target);
const entryOf = (target: string) => /^\.source\/(\w+)(\.[cm]?[jt]s)?$/.exec(target)?.[1];
const noteOf = (target: string) => {
  const entry = entryOf(target);
  return notes[entry === 'browser' || entry === 'dynamic' ? entry : 'collections'];
};
const escape = (text: string) => text.replaceAll(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** a JSON file to edit in place, so it keeps its formatting and comments */
async function readJson(cwd: string, file: string) {
  const code = await fs.readFile(path.join(cwd, file), 'utf-8').catch(() => '');
  const root = code ? parseExpression(code) : undefined;
  if (root?.type === 'ObjectExpression')
    return { path: file, code, s: new MagicString(code), root };
}

function getObject(object: ObjectExpression, name: string) {
  const value = getProperty(object, name)?.value;
  if (value?.type === 'ObjectExpression') return value;
}

/** the paths that a module specifier may refer to */
function resolve(specifier: string, from: string, aliases: Alias[]): string[] {
  if (specifier.startsWith('.')) return [path.posix.join(path.posix.dirname(from), specifier)];
  const out: string[] = [];
  for (const { key, targets } of aliases) {
    const match = new RegExp(`^${escape(key).replace('\\*', '(.*)')}$`).exec(specifier);
    for (const to of match ? targets : [])
      out.push(path.posix.normalize(to.replace('*', match![1] ?? '')));
  }
  return out;
}

const importedName = (specifier?: Node) =>
  specifier?.type === 'ImportSpecifier'
    ? (getStringValue(specifier.imported) ?? (specifier.imported as Identifier).name)
    : undefined;

function importsOf(file: SourceFile, modules: string[], names: RegExp): Map<string, Node> {
  const out: Map<string, Node> = new Map();
  for (const node of file.program.body)
    if (node.type === 'ImportDeclaration' && modules.includes(node.source.value))
      for (const specifier of node.specifiers)
        if (names.test(importedName(specifier) ?? '')) out.set(specifier.local.name, specifier);
  return out;
}

/** the names that a node mentions: a shadowed name or a property key counts too */
function names(node: Node): string[] {
  const out: string[] = [];
  for (const child of [node, ...descendants(node)])
    if (child.type === 'Identifier' || child.type === 'JSXIdentifier') out.push(child.name);
  return out;
}

function declared(node: Statement): string[] {
  const declaration = node.type === 'ExportNamedDeclaration' ? node.declaration : node;
  if (declaration?.type === 'VariableDeclaration')
    return declaration.declarations.flatMap((item) => names(item.id));
  return declaration && 'id' in declaration && declaration.id ? names(declaration.id) : [];
}

function unreferenced({ file, drops }: Edit): Node[] {
  const count = new Map<string, number>();
  for (const node of file.program.body)
    if (node.type !== 'ImportDeclaration' && !drops.has(node))
      for (const name of new Set(names(node))) count.set(name, (count.get(name) ?? 0) + 1);
  const out: Node[] = [];
  for (const node of file.program.body) {
    if (drops.has(node)) continue;
    const ids = declared(node);
    if (ids.length > 0 && ids.every((id) => count.get(id) === 1)) out.push(node);
    if (node.type !== 'ImportDeclaration') continue;
    for (const specifier of node.specifiers)
      if (!drops.has(specifier) && !count.has(specifier.local.name)) out.push(specifier);
  }
  return out;
}

function prune(edit: Edit, droppable: (node: Node) => boolean) {
  const found = unreferenced(edit).filter(droppable);
  for (const node of found) edit.drops.add(node);
  if (found.length > 0) prune(edit, droppable);
}

/** keep doc collections loading every page upfront like in v15, with `async: false` */
function keepSync(file: SourceFile, factories: Map<string, Node>, note: MigrationContext['note']) {
  for (const statement of file.program.body) {
    const node = collection(statement);
    const factory = node && importedName(factories.get((node.callee as Identifier).name));
    if (!factory) continue;
    const [options] = node.arguments;
    const docs = isLiteral(options) ? getProperty(options, 'docs')?.value : undefined;
    const call = file.code.slice(node.start!, node.end!);
    if (factory === 'defineCollections' && !/\btype\s*:\s*['"]meta['"]|\basync\s*:/.test(call))
      note(notes.async, file.path);
    if (factory !== 'defineDocs') continue;
    if (!options) file.s.appendLeft(node.end! - 1, '{ docs: { async: false } }');
    else if (isLiteral(options) && !docs) addElements(file, options, ['docs: { async: false }']);
    else if (!isLiteral(docs)) note(notes.async, file.path);
    else if (!getProperty(docs, 'async')) addElements(file, docs, ['async: false']);
  }
}

const isLiteral = (node?: Node | null): node is ObjectExpression =>
  node?.type === 'ObjectExpression' && node.properties.every((p) => p.type !== 'SpreadElement');

/** the call of `const name = fn(...)` at the top level, the only form that the macro compiles */
function collection(node: Statement) {
  const declaration = node.type === 'ExportNamedDeclaration' ? node.declaration : node;
  if (declaration?.type !== 'VariableDeclaration' || declaration.kind !== 'const') return;
  const [{ id, init }, other] = declaration.declarations;
  if (!other && id.type === 'Identifier' && init?.type === 'CallExpression') return init;
}

/** inline options, with literals where the macro reads them */
function compilable(node?: Node | null): boolean {
  if (!isLiteral(node)) return !node;
  for (const { key, value, computed } of node.properties as ObjectProperty[]) {
    // the macro reads no computed key
    if (computed) return false;
    const name = getStringValue(key) ?? (key as Identifier).name;
    if (/^(docs|meta)$/.test(name) && !compilable(value)) return false;
    if (/^(dir|files|async|type)$/.test(name) && !isStatic(value)) return false;
  }
  return true;
}

const isStatic = (node?: Node): boolean =>
  /^(String|Boolean)Literal$/.test(node?.type ?? '') ||
  (node?.type === 'ArrayExpression' && node.elements.every((item) => isStatic(item ?? undefined)));

function removePostInstall(edit: Edit) {
  const found = importsOf(edit.file, ['fumadocs-mdx/next', 'fumadocs-mdx/vite'], /^postInstall$/);
  for (const statement of edit.file.program.body) {
    let call = statement.type === 'ExpressionStatement' ? statement.expression : undefined;
    if (call?.type === 'AwaitExpression') call = call.argument;
    const callee = call?.type === 'CallExpression' ? (call.callee as Identifier).name : '';
    if (found.has(callee)) edit.drops.add(statement);
  }
  prune(edit, (node) => [...found.values()].includes(node));
}

function rewriteImports({ file, drops }: Edit, macro: boolean, note: MigrationContext['note']) {
  const { code, s, program } = file;
  for (const node of program.body) {
    if (drops.has(node)) removeStatement(file, node);
    if (node.type === 'ExportNamedDeclaration' && node.source?.value === 'fumadocs-mdx/config')
      for (const specifier of node.specifiers)
        if (!configExports.test(names(specifier)[0])) note(notes.config, file.path);
    if (drops.has(node) || node.type !== 'ImportDeclaration') continue;
    const from = node.source.value;
    const head: string[] = [];
    const named = new Map<string, string[]>([[from, []]]);
    for (const specifier of node.specifiers) {
      const name = importedName(specifier) ?? '';
      let module = from;
      let text = code.slice(specifier.start!, specifier.end!);
      if (drops.has(specifier)) continue;
      if (from === 'fumadocs-mdx/config' && !configExports.test(name)) {
        if (/^(frontmatter|meta)Schema$/.test(name)) module = 'fumadocs-core/source/schema';
        else if (macro && factory.test(name)) module = 'fumadocs-mdx/macro';
        else note(factory.test(name) ? notes.collections : notes.config, file.path);
        if (name === 'frontmatterSchema') text = `pageSchema as ${specifier.local.name}`;
        if (macro && name === 'defineCollections') note(notes.entries, file.path);
      }
      if (name) named.set(module, [...(named.get(module) ?? []), text]);
      else head.push(text);
    }
    if (named.size === 1 && head.length + named.get(from)!.length === node.specifiers.length)
      continue;
    const statements: string[] = [];
    for (const [module, list] of named) {
      const parts = module === from ? head : [];
      if (list.length > 0) parts.push(`{ ${list.join(', ')} }`);
      const type = node.importKind === 'type' ? 'type ' : '';
      const rest = code.slice(node.source.start!, node.end!).replace(from, module);
      if (parts.length > 0) statements.push(`import ${type}${parts.join(', ')} from ${rest}`);
    }
    if (statements.length > 0) s.overwrite(node.start!, node.end!, statements.join('\n'));
    else removeStatement(file, node);
  }
}

/** remove a statement with its comments, but not the header of the file, and its lines when no other code is on them */
function removeStatement({ code, s, program }: SourceFile, node: Statement) {
  const leading = node.leadingComments?.find(
    ({ start }) => !code.slice(code.lastIndexOf('\n', start!) + 1, start!).trim(),
  );
  const start = (node !== program.body[0] && leading?.start) || node.start!;
  const from = code.lastIndexOf('\n', start - 1) + 1;
  const to = code.indexOf('\n', node.end!) + 1 || code.length;
  if (code.slice(from, start).trim() || !/^\s*(\/\/.*)?\s*$/.test(code.slice(node.end!, to)))
    return s.remove(start, node.end!);
  // one of the blank lines around it, or the one after it at the start of the file
  const before = from > 1 && code[from - 2] === '\n' && (code[to] === '\n' || to === code.length);
  s.remove(before ? from - 1 : from, from === 0 && code[to] === '\n' ? to + 1 : to);
}
