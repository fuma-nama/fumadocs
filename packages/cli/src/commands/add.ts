import { autocompleteMultiselect, outro, spinner, type Option } from '@clack/prompts';
import { canPrompt, isCancel } from '@/utils/prompt';
import { styleText } from 'node:util';
import { UIRegistries } from '@/commands/shared';
import type { RegistryConnector } from 'fuma-cli/registry/connector';
import type { InstallTarget } from 'fuma-cli/registry/installer';
import type { ManifestComponent } from 'fuma-cli/registry/schema';
import type { LoadedConfig } from '@/config';
import { FumadocsComponentInstaller } from '@/registry/installer';

interface Component extends InstallTarget {
  info: ManifestComponent;
}

export async function add(input: string[], connector: RegistryConnector, config: LoadedConfig) {
  const installer = new FumadocsComponentInstaller(connector, config);
  const spin = spinner();
  spin.start('fetching registry');
  const components = await getComponents(installer, config);
  spin.stop(styleText(['bold', 'greenBright'], 'registry fetched'));

  const options: Option<Component>[] = [];
  for (const [name, component] of Array.from(components).sort(([a], [b]) => a.localeCompare(b))) {
    if (component.info.unlisted) continue;
    options.push({ label: name, value: component, hint: component.info.description });
  }
  const available = () => options.map((option) => option.label).join(', ');

  let targets: Component[] = [];
  if (input.length > 0) {
    for (const name of input) {
      const component = components.get(name);
      if (!component) throw new Error(`Unknown component "${name}", available: ${available()}`);
      targets.push(component);
    }
  } else {
    if (!canPrompt)
      throw new Error(
        `Pass the components to install, like \`fumadocs add <name>\`: ${available()}`,
      );
    const value = await autocompleteMultiselect({
      message: 'Select components to install',
      options,
    });
    if (isCancel(value)) {
      outro('Ended');
      return;
    }
    targets = value;
  }

  for (const target of targets) {
    await installer.installInteractive(target.name, target.registry);
  }

  outro(styleText(['bold', 'greenBright'], 'Successful'));
}

/**
 * Components by their names in `fumadocs add`: the root and UI registries by their own names, other registries prefixed like `openapi/page`.
 */
async function getComponents(
  installer: FumadocsComponentInstaller,
  config: LoadedConfig,
): Promise<Map<string, Component>> {
  const ui = UIRegistries[config.uiLibrary];
  const registries: (string | undefined)[] = [undefined, ui];
  for (const registry of (await installer.fetchManifest()).registries ?? []) {
    // a project has one UI library
    if (!Object.values(UIRegistries).includes(registry)) registries.push(registry);
  }

  const manifests = await Promise.all(
    registries.map((registry) => installer.fetchManifest(registry)),
  );
  const out = new Map<string, Component>();
  for (let i = 0; i < registries.length; i++) {
    const registry = registries[i];
    for (const info of manifests[i].components) {
      const name =
        registry === undefined || registry === ui ? info.name : `${registry}/${info.name}`;
      if (!out.has(name)) out.set(name, { name: info.name, registry, info });
    }
  }
  return out;
}
