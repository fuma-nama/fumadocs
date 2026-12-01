import Link from 'next/link';
import { asMarkdown } from 'fumadocs-core/server';
import type { Document } from 'fumadocs-openapi';
import { createCodeUsageGeneratorRegistry } from 'fumadocs-openapi/requests/generators';
import { registerDefault } from 'fumadocs-openapi/requests/generators/all';
import { docsPage, row } from '../../markdown';
import { fine, heavy, Section } from '../../ui/story';
import { Stage } from '../../ui/stage';
import { copy } from '../../content';
import spec from './openapi.json';
import { Monitor } from './monitor';
import { pose } from './pose';

const { title, body } = copy.generate;

const formats = ['openapi', 'asyncapi', 'graphql'].map(
  (format) => docsPage(`/docs/next/integrations/${format}`).url,
);

const samples = registerDefault(createCodeUsageGeneratorRegistry()).map().size;

const FIELD = 'rings';
const path = '/planets';
const { get } = spec.paths[path];
const before = {
  ...spec,
  paths: {
    [path]: { get: { ...get, parameters: get.parameters.filter((p) => p.name !== FIELD) } },
  },
};

export async function Generate() {
  if (asMarkdown()) return row(copy.generate);

  return (
    <Section
      id="generate"
      layout="panorama"
      title={title}
      body={body}
      metrics={[
        { value: formats.length, label: 'schema formats', href: formats[0] },
        {
          value: samples,
          label: 'code sample languages',
          href: '/docs/next/integrations/openapi/api-page',
        },
      ]}
      emblem={
        <>
          <circle cx={56} cy={52} r={36} fill="currentColor" />
          <path d="M10 98V86H22V74H34" {...fine} />
          <path d="M34 74V62H46V50H58V38H70V26" {...heavy} stroke="var(--paper)" />
        </>
      }
      marks={{ under: `GET ${path}`, sides: ['openapi.json', FIELD] }}
      closure={
        <Link
          href="/docs/next/integrations/openapi"
          prefetch={false}
          className="hover:underline hover:underline-offset-4"
        >
          fumadocs-openapi
        </Link>
      }
    >
      <Stage set="generate">
        <Monitor
          wide={pose.wide}
          tall={pose.tall}
          file="openapi.json"
          path={path}
          field={FIELD}
          before={before as Document}
          after={spec as Document}
        />
      </Stage>
    </Section>
  );
}
