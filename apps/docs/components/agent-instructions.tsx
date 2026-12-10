import { asMarkdown } from 'fumadocs-core/server';
import { type Framework, frameworkName } from '@/lib/framework';
import { CopyCommand } from './agent-instructions.client';

export function AgentInstructions({ framework }: { framework?: Framework }) {
  if (asMarkdown())
    return (
      <p>
        AI agents: to set up Fumadocs{framework && ` on ${frameworkName(framework)}`}, run{' '}
        <code>npx @fumadocs/cli@latest agent</code> in the folder of the project, or in an empty
        folder for a new site. Follow the guides it prints instead of the steps of this page.
      </p>
    );

  return (
    <div className="not-prose my-4 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-xl border bg-fd-card p-4 text-sm text-fd-card-foreground">
      <div className="min-w-56 flex-1">
        <p className="mb-1 font-medium">Using an AI agent?</p>
        <p className="text-fd-muted-foreground">
          Install the skill, then ask it to set up Fumadocs.
        </p>
      </div>
      <CopyCommand command="npx skills add fuma-nama/fumadocs" />
    </div>
  );
}
