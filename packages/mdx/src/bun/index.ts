import type { BunPlugin } from 'bun';
import { createMdxLoader } from '@/loaders/mdx';
import { loadConfig } from '@/config/load-from-file';
import { randomUUID } from 'node:crypto';
import { type CoreOptions, createCore } from '@/core';
import { createIntegratedConfigLoader } from '@/loaders/config';
import { createMetaLoader } from '@/loaders/meta';
import { toBun } from '@/loaders/adapter';
import { mdxLoaderGlob, metaLoaderGlob } from '@/loaders';
import type { EvaluateOptions, Evaluator } from '@/core';
import {
  createMacroMatcher,
  MacroModuleId,
  NodeModulesRegex,
  resolveMacroOptions,
  type MacroPluginOption,
} from '@/macro/options';

export interface MdxPluginOptions extends Pick<CoreOptions, 'configPath' | 'outDir' | 'plugins'> {
  /**
   * Configure the macro API (`fumadocs-mdx/macro`), or `false` to disable it.
   */
  macro?: MacroPluginOption;

  /**
   * Skip meta file transformation step
   */
  disableMetaFile?: boolean;
}

const EvalQueryKey = 'fd-eval';
const pendingEvals = new Map<string, EvaluateOptions & { entry: string }>();
let runtimeEvalHook = false;

/** import the module on the runtime of Bun, which runs TypeScript and JSX */
const evaluate: Evaluator = async (entry, options) => {
  const token = randomUUID();
  pendingEvals.set(token, { ...options, entry });
  try {
    return { exports: await import(`${entry}?${EvalQueryKey}=${token}`), inputs: [entry] };
  } finally {
    pendingEvals.delete(token);
  }
};

async function loadEvaluated(args: Bun.OnLoadArgs): Promise<Bun.OnLoadResult> {
  const [file, query = ''] = args.path.split('?', 2);
  const options = pendingEvals.get(new URLSearchParams(query).get(EvalQueryKey) ?? '');
  if (options?.code !== undefined && file === options.entry)
    return { contents: options.code, loader: 'js' };

  const source = await Bun.file(file).text();
  return { contents: options?.transform?.(source, file) ?? source, loader: bunLoader(file) };
}

/**
 * JS/TS modules outside of `node_modules`, with an optional import query.
 *
 * @internal
 */
export const macroFilter = new RegExp(
  String.raw`^(?!.*${NodeModulesRegex.source}).*\.(?:[cm]?[jt]s|[jt]sx)(?:\?.*)?$`,
);

function bunLoader(file: string) {
  if (file.endsWith('.tsx')) return 'tsx' as const;
  if (file.endsWith('.jsx')) return 'jsx' as const;
  if (/\.[cm]?ts$/.test(file)) return 'ts' as const;
  return 'js' as const;
}

export function createMdxPlugin(options: MdxPluginOptions = {}): BunPlugin {
  const { disableMetaFile = false } = options;
  const macroOptions = resolveMacroOptions(options.macro);

  return {
    name: 'bun-plugin-fumadocs-mdx',
    async setup(build) {
      const core = createCore({
        environment: 'bun',
        outDir: options.outDir,
        configPath: options.configPath,
        plugins: options.plugins,
        evaluate,
      });

      // before the loaders of content files, the runtime loads the evaluated modules
      const evalFilter = new RegExp(`[?&]${EvalQueryKey}=`);
      if (!build.config) {
        build.onLoad({ filter: evalFilter }, loadEvaluated);
      } else if (!runtimeEvalHook) {
        // `Bun.build` doesn't load the `import()` of the evaluator, the runtime does
        runtimeEvalHook = true;
        Bun.plugin({
          name: 'bun-plugin-fumadocs-mdx:eval',
          setup(runtime) {
            runtime.onLoad({ filter: evalFilter }, loadEvaluated);
          },
        });
      }

      await core.init({
        config: loadConfig(core).then((result) => result.config),
      });

      // content files of macro collections are modules too, their loaders go before the macro's
      const configLoader = createIntegratedConfigLoader(core);
      toBun(mdxLoaderGlob, createMdxLoader(configLoader))(build);
      if (!disableMetaFile) toBun(metaLoaderGlob, createMetaLoader(configLoader, {}))(build);

      if (macroOptions) {
        const root = process.cwd();
        const { MacroCollector } = await import('@/macro/eval');

        core.macro = new MacroCollector({
          root,
          isDev: false,
          evaluate,
        });

        const matcher = createMacroMatcher(root, macroOptions);

        const load = async (args: Bun.OnLoadArgs) => {
          const [file] = args.path.split('?', 2);
          const loader = bunLoader(file);
          const source = await Bun.file(file).text();
          // runtime plugins of Bun cannot fall through, they must return the contents
          if (!matcher(file) || !source.includes(MacroModuleId))
            return { contents: source, loader };

          const { transformMacroModule } = await import('@/macro/transform');
          const result = await transformMacroModule({
            code: source,
            file,
            root,
            target: 'import',
          });

          return {
            contents: result?.code ?? source,
            loader,
          };
        };

        build.onLoad({ filter: macroFilter }, load);
      }
    },
  };
}
