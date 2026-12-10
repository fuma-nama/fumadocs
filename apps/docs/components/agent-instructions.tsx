import Link from 'fumadocs-core/link';
import { asMarkdown } from 'fumadocs-core/server';
import { type Framework, frameworkName } from '@/lib/framework';
import { CopyButton } from './agent-instructions.client';

const command = 'npx @fumadocs/cli@latest agent';

export function AgentInstructions({ framework }: { framework?: Framework }) {
  const task = framework ? `Set up Fumadocs on ${frameworkName(framework)}` : 'Set up Fumadocs';

  if (asMarkdown())
    return (
      <p>
        AI agents: to {task.charAt(0).toLowerCase() + task.slice(1)}, run <code>{command}</code> in
        the folder of the project, or in an empty folder for a new site. Follow the guides it prints
        instead of the steps of this page.
      </p>
    );

  return (
    <div className="my-4 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-xl border bg-fd-card p-4 text-fd-card-foreground">
      <div className="min-w-56 flex-1">
        <p className="not-prose mb-1 text-sm font-medium">Using an AI agent?</p>
        <p className="my-0! text-sm text-fd-muted-foreground">
          Give it this prompt to set up Fumadocs, or install the{' '}
          <Link href="/docs/cli#agent">skill</Link>.
        </p>
      </div>
      <CopyButton text={`${task}. Run \`${command}\` first, and follow the guides it prints.`} />
    </div>
  );
}
