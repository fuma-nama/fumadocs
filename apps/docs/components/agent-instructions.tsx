import type { ReactNode } from 'react';
import Link from 'fumadocs-core/link';
import { asMarkdown } from 'fumadocs-core/server';
import { type Framework, frameworkName } from '@/lib/framework';
import { CopyButton } from './agent-instructions.client';

const command = 'npx @fumadocs/cli@latest agent';
const skill = 'npx skills add fuma-nama/fumadocs';

export function AgentInstructions({ framework }: { framework?: Framework }) {
  const task = framework ? `Set up Fumadocs on ${frameworkName(framework)}.` : 'Set up Fumadocs.';

  if (asMarkdown())
    return (
      <p>
        AI agents: to {task.charAt(0).toLowerCase() + task.slice(1, -1)}, run <code>{command}</code>{' '}
        in the folder of the project, or in an empty folder for a new site. Follow the guides it
        prints instead of the steps of this page.
      </p>
    );

  return (
    <div className="not-prose my-4! rounded-xl border bg-fd-card text-sm leading-normal text-fd-card-foreground">
      <div className="px-4 py-3">
        <p className="font-medium">Using an AI agent?</p>
        <p className="mt-1 text-fd-muted-foreground">
          Paste the prompt into your agent (Claude Code, Cursor, Codex, etc.), or install the skill
          to skip the prompt in later projects. Your agent then follows the{' '}
          <Link href="/docs/cli#agent" className="font-medium text-fd-foreground underline">
            guides of the Fumadocs CLI
          </Link>{' '}
          to set up the site, write its pages and apply your brand.
        </p>
      </div>
      <dl className="grid grid-cols-[auto_1fr_auto] gap-x-4">
        <Row
          name="Prompt"
          text={`${task} Run \`${command}\` first, and follow the guides it prints.`}
        >
          {task} Run <code className="font-mono text-[0.8125rem]">{command}</code> first, and follow
          the guides it prints.
        </Row>
        <Row name="Skill" text={skill}>
          <code className="font-mono text-[0.8125rem]">{skill}</code>
        </Row>
      </dl>
    </div>
  );
}

function Row({ name, text, children }: { name: string; text: string; children: ReactNode }) {
  return (
    <div className="col-span-full grid grid-cols-subgrid items-start border-t px-4 py-2.5">
      <dt className="text-fd-muted-foreground max-sm:col-span-2">{name}</dt>
      <dd className="max-sm:col-span-full max-sm:row-start-2 max-sm:mt-1">{children}</dd>
      <CopyButton name={name} text={text} />
    </div>
  );
}
