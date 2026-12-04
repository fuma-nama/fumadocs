import { asMarkdown } from 'fumadocs-core/server';
import { createCodeUsageGeneratorRegistry } from 'fumadocs-openapi/requests/generators';
import { registerDefault } from 'fumadocs-openapi/requests/generators/all';
import { docsPage, row } from '../../markdown';
import { fine, Go, heavy, Section } from '../../ui/story';
import { Stage } from '../../ui/stage';
import { copy } from '../../content';
import { field, file, path } from './demo';
import { Monitor } from './monitor';

const { title, body } = copy.generate;

export async function Generate() {
  if (asMarkdown()) return row(copy.generate);

  const formats = ['openapi', 'asyncapi', 'graphql'].map(
    (format) => docsPage(`/docs/next/integrations/${format}`).url,
  );

  return (
    <Section
      id="generate"
      layout="panorama"
      title={title}
      body={body}
      metrics={[
        { value: formats.length, label: 'schema formats', href: formats[0] },
        {
          value: registerDefault(createCodeUsageGeneratorRegistry()).map().size,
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
      marks={{ under: `GET ${path}`, sides: [file, field] }}
      closure={<Go href="/docs/next/integrations/openapi">OpenAPI</Go>}
    >
      <Stage set="generate">
        <Monitor />
      </Stage>
    </Section>
  );
}
