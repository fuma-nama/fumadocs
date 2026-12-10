import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { parseMacroId, transformMacroConfigModule } from './transform';
import { slash } from '@/utils/codegen';
import { cached, type Evaluator } from '@/core';
import type { CompilerOptions } from '@/loaders/mdx/build';
import type { PostprocessOptions } from '@/loaders/mdx/remark-postprocess';
import type {
  DefineDocCollectionsOptions,
  DefineDocsOptions,
  DefineMetaCollectionsOptions,
  DocMacroOptions,
} from './index';

/** the doc collection of a macro, with the options that its files compile with */
export interface DocCollectionItem extends Omit<DocMacroOptions, 'postprocess'> {
  /** the macro id */
  name: string;
  cwd: string;
  /** content directory (absolute) */
  dir: string;
  postprocess: Partial<PostprocessOptions>;
}

export interface MacroCollectorOptions {
  root: string;
  isDev: boolean;
  evaluate: Evaluator;
}

type MacroRegistration =
  | { fn: 'defineDocs'; options: DefineDocsOptions | undefined }
  | {
      fn: 'defineCollections';
      options: DefineDocCollectionsOptions | DefineMetaCollectionsOptions;
    };

/** the doc collections declared by a module, keyed by macro id */
type MacroModule = Map<string, DocCollectionItem>;

/**
 * Collects macro collections declared across the app, keyed by macro id
 * (`<module path relative to root>#<variable name>`).
 *
 * Content files reference their collection by macro id alone: resolving an unknown id evaluates
 * the module it points at — like `source.config.ts`, but discovered from macro call sites — and
 * registers every collection the module declares.
 */
export class MacroCollector {
  readonly root: string;
  readonly isDev: boolean;

  private readonly evaluate: Evaluator;

  /**
   * evaluated modules keyed by absolute path
   */
  private readonly modules = new Map<string, (compiler: CompilerOptions) => Promise<MacroModule>>();

  constructor({ root, isDev, evaluate }: MacroCollectorOptions) {
    this.root = root;
    this.isDev = isDev;
    this.evaluate = evaluate;
  }

  /**
   * Resolve a macro collection from the `macro_id` query of a content file, `compiler` depends on the modules that
   * declare it.
   */
  async resolve(id: string, compiler: CompilerOptions): Promise<DocCollectionItem> {
    const parsed = parseMacroId(id);
    if (!parsed) {
      throw new Error(`[MDX] invalid macro id "${id}".`);
    }

    const { cfg, name } = parsed;
    const abs = path.resolve(this.root, cfg);
    let load = this.modules.get(abs);
    if (!load) {
      load = cached(this.isDev, (deps) => this.collect(abs, deps));
      this.modules.set(abs, load);
    }

    const collection = (await load(compiler)).get(id);
    if (!collection) {
      throw new Error(
        `[MDX] cannot find macro collection \`${name}\` in "${cfg}", make sure it is declared as a top-level \`const\`.`,
      );
    }

    return collection;
  }

  private async collect(abs: string, compiler: CompilerOptions): Promise<MacroModule> {
    const registerKey = `fumadocs-mdx:macro:${randomUUID()}`;
    const key = Symbol.for(registerKey);
    const registrations = new Map<string, MacroRegistration>();

    (globalThis as Record<symbol, unknown>)[key] = (
      id: string,
      fn: MacroRegistration['fn'],
      options: MacroRegistration['options'],
    ) => {
      registrations.set(id, { fn, options } as MacroRegistration);
      return {};
    };

    try {
      await this.evaluate(abs, {
        compiler,
        transform: (code, file) =>
          transformMacroConfigModule({
            code,
            file,
            cfg: slash(path.relative(this.root, file)),
            registerKey,
          }),
      });
    } finally {
      delete (globalThis as Record<symbol, unknown>)[key];
    }

    const collections = new Map<string, DocCollectionItem>();
    for (const [id, { fn, options }] of registrations) {
      let dir: string;
      let docs: DocMacroOptions;
      if (fn === 'defineDocs') {
        dir = options?.dir ?? 'content/docs';
        docs = options?.docs ?? {};
      } else if (options.type === 'doc') {
        dir = options.dir;
        docs = options;
      } else {
        // meta files compile without their collection
        continue;
      }

      collections.set(id, {
        ...docs,
        name: id,
        cwd: this.root,
        dir: path.resolve(this.root, dir),
        postprocess: { includeProcessedMarkdown: true, ...docs.postprocess },
      });
    }

    return collections;
  }
}
