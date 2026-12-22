import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from 'vitest';
import { mentions } from '../src/markdown';

const workflow = readFileSync(
  path.resolve(import.meta.dirname, '../../../.github/workflows/factory.yml'),
  'utf8',
);

// it can't use the package before it accepts a request
test('the workflow finds the same mentions as the package', () => {
  const [script] = /perl -0777.+?<<< "\$BODY"/s.exec(workflow)!;
  const fence = '```';
  for (const body of [
    '@fumadocs',
    'hey @Fumadocs, document `retries`',
    '`@fumadocs`',
    '``a ` @fumadocs``',
    '`a` @fumadocs `b`',
    'a ` b\r\n\r\n@fumadocs\r\n\r\nc `',
    'Escape \\` here @fumadocs please, see `x`.',
    '> @fumadocs do\r\n\r\nno',
    '> old @fumadocs\r\n\r\n@fumadocs yes',
    '@fumadocs/cli is broken',
    'x@fumadocs',
    '@fumadocs-bot',
    `${fence}md\r\n@fumadocs\r\n${fence}`,
    `${fence}\r\ncode\r\n${fence}\r\n@fumadocs fix`,
    `${fence}\n@fumadocs`,
    '~~~ a`b\n@fumadocs\n~~~\n',
    `${fence}npm run docs${fence}\n\n@fumadocs update it`,
    `text ${fence}@fumadocs${fence} end`,
  ]) {
    const { status, stderr } = spawnSync('bash', ['-c', script], {
      env: { ...process.env, BODY: body },
      encoding: 'utf8',
    });
    expect(stderr).toBe('');
    expect(status === 0, body).toBe(mentions(body));
  }
});
