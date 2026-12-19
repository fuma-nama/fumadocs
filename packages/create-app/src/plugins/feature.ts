import path from 'node:path';
import type { TemplatePlugin } from '@/index';
import { HttpRegistryConnector } from 'fuma-cli/registry/connector';
import { getDefaultConfig } from '@fumadocs/cli/config';
import { type Feature, runFeature } from '@fumadocs/cli/features';
import { loadProject } from '@fumadocs/cli/project';
import { depVersions } from '@/constants';

/** apply a Fumadocs CLI feature to the generated project */
export function feature<O extends object>(feature: Feature<O>, options: O): TemplatePlugin {
  return {
    async afterWrite() {
      const config = await getDefaultConfig(this.dest);
      // the one installing the project after the plugins, there is no lockfile to detect yet
      const project = {
        ...(await loadProject(config, this.dest)),
        packageManager: this.packageManager,
      };

      const { notes } = await runFeature(feature, options, {
        project,
        connector: new HttpRegistryConnector('https://fumadocs.dev/registry'),
        versions: depVersions,
        io: {
          log: this.log,
          installDependencies: false,
          // files around the new project, like the workflows of a monorepo, belong to the user
          confirmOverwrite: async (file) => {
            if (!path.normalize(file).startsWith(`..${path.sep}`)) return true;
            this.note(
              `Kept the existing \`${file}\`. To overwrite it, run \`npx @fumadocs/cli feature ${feature.id}\` in the project.`,
            );
            return false;
          },
        },
      });
      for (const note of notes) this.note(note);
    },
  };
}
