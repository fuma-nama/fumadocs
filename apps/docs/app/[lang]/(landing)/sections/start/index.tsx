import { asMarkdown } from 'fumadocs-core/server';
import { frameworks } from '@/lib/framework';
import { docsSource, row, shell } from '../../markdown';
import { fine, heavy, Section, text } from '../../ui/story';
import { Stage } from '../../ui/stage';
import { command, copy } from '../../content';
import { Command } from '../../ui/command';
import { pose } from './pose';
import { Starter, type Template } from './starter';

const { title } = copy.start;

const guide = '/docs/cli/create-fumadocs-app';

async function countFeatures() {
  const raw = await docsSource('/docs/cli');
  const table = raw.slice(raw.indexOf('### Features'), raw.indexOf('### Components'));
  const count = table.match(/^\| `[a-z]+` +\|/gm)?.length;
  if (!count) throw new Error('no features table in /docs/cli');
  return count;
}

async function readGuide() {
  const raw = await docsSource(guide);
  const table = raw.slice(raw.indexOf('### Templates'));
  const rows: { value: string; description: string }[] = [];
  for (const [, value, description] of table.matchAll(/^\| `([^`]+)` +\| ([^|]+?) +\|$/gm))
    rows.push({ value, description });
  if (rows.length === 0) throw new Error(`no templates in ${guide}`);
  return rows;
}

export async function Start() {
  const [rows, features] = await Promise.all([readGuide(), countFeatures()]);

  if (asMarkdown()) return row(copy.start, shell(command));

  const templates: Template[] = [];
  for (const framework of frameworks) {
    const row = rows.find((item) => item.description.startsWith(framework.name));
    if (!row) throw new Error(`no template for ${framework.name} in ${guide}`);
    templates.push({ framework: framework.name, value: row.value });
  }

  return (
    <Section
      id="start"
      title={title}
      metrics={[
        { value: rows.length, label: 'templates', href: `${guide}#templates` },
        { value: features, label: 'features to add', href: '/docs/cli#features' },
      ]}
      emblem={
        <>
          <defs>
            <clipPath id="emblem-start-risen">
              <rect width={104} height={64} />
            </clipPath>
          </defs>
          <circle cx={52} cy={56} r={34} fill="currentColor" clipPath="url(#emblem-start-risen)" />
          <path d="M85.05 64A34 34 0 0 1 18.95 64" {...heavy} />
          <path d="M4 64H100" {...fine} />
        </>
      }
      marks={{ under: 'my-docs', sides: ['--template', '--yes'] }}
      closure={
        <p className={text.prose}>
          <Command command={command} />
        </p>
      }
    >
      <Stage set="start">
        <Starter templates={templates} wide={pose.wide} tall={pose.tall} />
      </Stage>
    </Section>
  );
}
