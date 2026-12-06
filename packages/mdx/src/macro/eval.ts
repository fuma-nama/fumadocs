import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { parseMacroId, transformMacroConfigModule } from './transform';
import { slash } from '@/utils/codegen';
import type { Evaluator } from '@/core';
import { mtime, stamp } from '@/loaders/mdx/code';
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

interface MacroModule {
  /**
   * the doc collections declared by the module, keyed by macro id
   */
  collections: Map<string, DocCollectionItem>;

  /**
   * absolute paths of modules involved in the evaluation, with their modification times
   */
  inputs: [string, number][];
}

export interface ResolvedMacroCollection {
  collection: DocCollectionItem;

  /**
   * absolute paths of modules involved, add them as dependencies for invalidation
   */
  inputs: string[];
}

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
  private readonly modules = new Map<string, Promise<MacroModule>>();

  constructor({ root, isDev, evaluate }: MacroCollectorOptions) {
    this.root = root;
    this.isDev = isDev;
    this.evaluate = evaluate;
  }

  /**
   * Resolve a macro collection from the `macro_id` query of a content file.
   */
  async resolve(id: string): Promise<ResolvedMacroCollection> {
    const parsed = parseMacroId(id);
    if (!parsed) {
      throw new Error(`[MDX] invalid macro id "${id}".`);
    }

    const { cfg, name } = parsed;
    const mod = await this.load(path.resolve(this.root, cfg));
    const collection = mod.collections.get(id);
    if (!collection) {
      throw new Error(
        `[MDX] cannot find macro collection \`${name}\` in "${cfg}", make sure it is declared as a top-level \`const\`.`,
      );
    }

    return { collection, inputs: Array.from(mod.inputs, ([file]) => file) };
  }

  private async load(abs: string): Promise<MacroModule> {
    const cached = this.modules.get(abs);

    if (cached) {
      if (!this.isDev) return await cached;

      const prev = await cached.catch(() => undefined);
      if (prev && prev.inputs.every(([file, time]) => mtime(file) === time)) return prev;

      if (this.modules.get(abs) !== cached) return await this.load(abs);
    }

    const result = this.collect(abs);
    this.modules.set(abs, result);
    result.catch(() => {
      if (this.modules.get(abs) === result) this.modules.delete(abs);
    });

    return await result;
  }

  private async collect(abs: string): Promise<MacroModule> {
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

    const started = Date.now();
    let inputs: string[];
    try {
      inputs = (
        await this.evaluate(abs, {
          transform: (code, file) =>
            transformMacroConfigModule({
              code,
              file,
              cfg: slash(path.relative(this.root, file)),
              registerKey,
            }),
        })
      ).inputs;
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

    return {
      collections,
      inputs: stamp(inputs, started),
    };
  }
}
