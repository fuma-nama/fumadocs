import fs from 'node:fs/promises';
import path from 'node:path';
import { resolveCommand } from 'package-manager-detector/commands';
import { detect } from 'package-manager-detector/detect';
import { x } from 'tinyexec';
import type { RegistryConnector } from 'fuma-cli/registry/connector';
import type { Project } from '@/project';
import { createSourceFile, type SourceFile } from '@/codemod';
import { FumadocsComponentInstaller } from '@/registry/installer';
import { exists } from '@/utils/fs';

export interface SelectOption<T> {
  message: string;
  choices: { value: T; label: string; hint?: string }[];
}

export interface ConfirmOption {
  message: string;
  initialValue?: boolean;
}

export interface TextOption {
  message: string;
  /** the value's name in flags, shown in the empty field and never used as the value */
  placeholder: string;
  /** @returns what is wrong with the value, nothing when it is valid */
  validate?: (value: string) => string | undefined;
}

/** a select for values of a union, a select or a text for any string */
export type FeatureOption<T> = [T] extends [boolean]
  ? ConfirmOption
  : SelectOption<T> | (string extends T ? TextOption : never);

export interface Feature<Options extends object = Record<never, never>> {
  id: string;
  title: string;
  description: string;
  /** asked in order, an option with `when` only when it returns `true` for the values before it */
  options?: {
    [K in keyof Options]-?: FeatureOption<NonNullable<Options[K]>> & {
      when?(values: Partial<Options>): boolean;
    };
  };
  /** features that must be applied first */
  requires?: AnyFeature[];
  /** whether the feature is already applied to the project */
  detect?: (project: Project) => Promise<boolean>;
  /** @returns `true` if supported, otherwise the reason */
  supports?: (project: Project) => true | string;
  apply(ctx: FeatureContext, options: Options): Promise<void>;
}

export type AnyFeature = Omit<Feature<Record<string, unknown>>, 'options'> & {
  options?: Record<
    string,
    (SelectOption<unknown> | ConfirmOption | TextOption) & {
      when?(values: Record<string, unknown>): boolean;
    }
  >;
};

export interface PackageJson {
  scripts?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}

export interface FeatureContext {
  project: Project;
  /** write a file (relative to project root), asks before overwriting */
  write: (file: string, content: string) => Promise<void>;
  /** edit a file with codemods, `false` if the file doesn't exist */
  source: (file: string, edit: (file: SourceFile) => void) => Promise<boolean>;
  /** append lines to a text file, skip lines already present */
  append: (file: string, lines: string[]) => Promise<void>;
  remove: (file: string) => Promise<void>;
  packageJson: (edit: (data: PackageJson) => void) => Promise<void>;
  /** install a registry component */
  install: (name: string, subRegistry?: string) => Promise<void>;
  /** `null` to install the latest version */
  addDependencies: (deps: Record<string, string | null>, dev?: boolean) => void;
  env: (key: string, value: string) => void;
  /** instructions to show after the feature is applied */
  note: (text: string) => void;
  log: (message: string) => void;
}

export interface FeatureIO {
  log: (message: string) => void;
  confirmOverwrite: (file: string) => Promise<boolean>;
  /** run package manager to install dependencies, otherwise only write them into `package.json` */
  installDependencies: boolean;
}

export interface RunOptions {
  project: Project;
  connector: RegistryConnector;
  io: FeatureIO;
  /** preferred versions of dependencies, when a feature doesn't specify one */
  versions?: Record<string, string>;
}

/** throws when the feature or what it requires is unavailable on the project */
export function assertSupported(
  feature: Pick<AnyFeature, 'id' | 'requires' | 'supports'>,
  project: Project,
) {
  for (const item of [...(feature.requires ?? []), feature]) {
    const supported = item.supports?.(project) ?? true;
    if (supported !== true) throw new Error(`"${feature.id}" is unavailable: ${supported}`);
  }
}

export async function runFeature<O extends object>(
  feature: Omit<Feature<O>, 'options'>,
  options: O,
  { project, connector, io, versions }: RunOptions,
): Promise<{ notes: string[] }> {
  assertSupported(feature, project);
  for (const dep of feature.requires ?? []) {
    if (dep.detect && !(await dep.detect(project)))
      throw new Error(
        `"${feature.id}" requires "${dep.id}", run \`fumadocs feature ${dep.id}\` first.`,
      );
  }

  const { cwd } = project;
  const deps: Record<string, string | null> = {};
  const devDeps: Record<string, string | null> = {};
  const env: string[] = [];
  const notes: string[] = [];
  const installer = new FumadocsComponentInstaller(connector, project.config, cwd, {
    confirmFileOverride: (file) => io.confirmOverwrite(path.relative(cwd, file.output)),
    onFileWritten: (file) => io.log(`installed ${path.relative(cwd, file.output)}`),
  });

  const ctx: FeatureContext = {
    project,
    log: io.log,
    note: (text) => notes.push(text),
    env: (key, value) => env.push(`${key}=${value}`),
    addDependencies(input, dev) {
      Object.assign(dev ? devDeps : deps, input);
    },
    async write(file, content) {
      const target = path.join(cwd, file);
      const current = await fs.readFile(target, 'utf-8').catch(() => null);
      if (current !== null) {
        if (current.trim() === content.trim()) return;
        if (!(await io.confirmOverwrite(file))) return;
      }
      await fs.mkdir(path.dirname(target), { recursive: true });
      await fs.writeFile(target, content);
      io.log(`${current === null ? 'created' : 'updated'} ${file}`);
    },
    async source(file, edit) {
      const target = path.join(cwd, file);
      if (!(await exists(target))) return false;
      const source = await createSourceFile(target);
      edit(source);
      if (source.s.hasChanged()) {
        await source.save();
        io.log(`updated ${file}`);
      }
      return true;
    },
    async append(file, lines) {
      const target = path.join(cwd, file);
      const current = await fs.readFile(target, 'utf-8').catch(() => '');
      const missing = lines.filter((line) => !current.includes(line));
      if (missing.length === 0) return;
      const separator = current.length === 0 || current.endsWith('\n') ? '' : '\n';
      await fs.mkdir(path.dirname(target), { recursive: true });
      await fs.writeFile(target, `${current}${separator}${missing.join('\n')}\n`);
      io.log(`updated ${file}`);
    },
    async remove(file) {
      await fs.rm(path.join(cwd, file), { force: true });
      io.log(`removed ${file}`);
    },
    async packageJson(edit) {
      const target = path.join(cwd, 'package.json');
      const data = JSON.parse(await fs.readFile(target, 'utf-8'));
      edit(data);
      await fs.writeFile(target, `${JSON.stringify(data, null, 2)}\n`);
      io.log('updated package.json');
    },
    async install(name, subRegistry) {
      const result = await installer.install(name, subRegistry);
      const manager = await result.deps();
      Object.assign(deps, manager.required);
      Object.assign(devDeps, manager.requiredDev);
    },
  };

  await feature.apply(ctx, options);

  if (env.length > 0) await ctx.append('.env.local', env);
  await installDependencies(project, deps, devDeps, io, versions);
  return { notes };
}

async function installDependencies(
  project: Project,
  deps: Record<string, string | null>,
  devDeps: Record<string, string | null>,
  io: FeatureIO,
  versions: Record<string, string> = {},
) {
  const { dependencies = {}, devDependencies = {} } = project.packageJson;
  const filter = (input: Record<string, string | null>) =>
    Object.entries(input).filter(([name]) => !(name in dependencies) && !(name in devDependencies));
  const missing = filter(deps);
  const missingDev = filter(devDeps);
  if (missing.length === 0 && missingDev.length === 0) return;

  if (io.installDependencies) {
    const agent = (await detect({ cwd: project.cwd }))?.agent ?? project.packageManager;
    const run = async (flags: string[], entries: [string, string | null][]) => {
      if (entries.length === 0) return;
      const specs = entries.map(([name, version]) => (version ? `${name}@${version}` : name));
      const resolved = resolveCommand(agent, 'add', [...flags, ...specs], {
        ignoreWorkspaceRootCheck: true,
      })!;
      io.log(`${resolved.command} ${resolved.args.join(' ')}`);
      await x(resolved.command, resolved.args, {
        nodeOptions: { cwd: project.cwd, stdio: 'inherit' },
        throwOnError: true,
      });
    };
    await run([], missing);
    await run(['-D'], missingDev);
    return;
  }

  const file = path.join(project.cwd, 'package.json');
  const json = JSON.parse(await fs.readFile(file, 'utf-8'));
  const write = (field: string, entries: [string, string | null][]) => {
    if (entries.length === 0) return;
    const target = (json[field] ??= {});
    for (const [name, version] of entries) target[name] = version ?? versions[name] ?? 'latest';
  };
  write('dependencies', missing);
  write('devDependencies', missingDev);
  await fs.writeFile(file, `${JSON.stringify(json, null, 2)}\n`);
  io.log('updated package.json');
}
