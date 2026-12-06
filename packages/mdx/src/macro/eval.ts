import path from 'node:path';
import fs from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { parseMacroId, transformMacroConfigModule } from './transform';
import { buildCollection, type CollectionItem } from '@/config/build';
import { defineDocs, type AnyCollection } from '@/config/define';
import { slash } from '@/utils/codegen';
import type { Evaluator } from '@/core';

export interface MacroCollectorOptions {
  root: string;
  isDev: boolean;
  evaluate: Evaluator;
}

interface MacroRegistration {
  fn: 'defineDocs' | 'defineCollections';
  options: Record<string, unknown> | undefined;
}

interface MacroModule {
  /**
   * collections declared by the module, keyed by macro id
   */
  collections: Map<string, CollectionItem>;

  /**
   * absolute paths of modules involved in the evaluation
   */
  inputs: string[];

  stamp: string;
}

export interface ResolvedMacroCollection {
  collection: CollectionItem;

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
  private readonly stampChecks = new Map<string, Promise<string>>();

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

    return { collection, inputs: mod.inputs };
  }

  private async load(abs: string): Promise<MacroModule> {
    const cached = this.modules.get(abs);

    if (cached) {
      if (!this.isDev) return await cached;

      const prev = await cached.catch(() => undefined);
      if (prev && (await this.stamp(abs, prev.inputs)) === prev.stamp) return prev;

      if (this.modules.get(abs) !== cached) return await this.load(abs);
    }

    const result = this.collect(abs);
    this.modules.set(abs, result);
    result.catch(() => {
      if (this.modules.get(abs) === result) this.modules.delete(abs);
    });

    return await result;
  }

  private async computeStamp(inputs: string[]): Promise<string> {
    if (!this.isDev) return 'static';

    const stats = await Promise.all(
      inputs.map((file) =>
        fs.stat(file).then(
          (stat) => stat.mtimeMs,
          () => -1,
        ),
      ),
    );
    return stats.join(',');
  }

  /**
   * Concurrent resolves of the same module share one `stat` pass: a rebuild loads many content
   * files at once, and each would otherwise re-stat the module's entire graph.
   */
  private stamp(abs: string, inputs: string[]): Promise<string> {
    const inFlight = this.stampChecks.get(abs);
    if (inFlight) return inFlight;

    const check = this.computeStamp(inputs).finally(() => {
      if (this.stampChecks.get(abs) === check) this.stampChecks.delete(abs);
    });
    this.stampChecks.set(abs, check);
    return check;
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
      registrations.set(id, { fn, options });
      return {};
    };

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

    const collections = new Map<string, CollectionItem>();
    for (const [id, def] of registrations) {
      const collection =
        def.fn === 'defineDocs'
          ? defineDocs((def.options ?? {}) as never)
          : (def.options as unknown as AnyCollection);

      collections.set(id, buildCollection(id, collection as AnyCollection, this.root));
    }

    return {
      collections,
      inputs,
      stamp: await this.computeStamp(inputs),
    };
  }
}
