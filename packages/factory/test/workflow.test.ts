import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from 'vitest';
import { mentions } from '../src/markdown';

const workflow = readFileSync(
  path.resolve(import.meta.dirname, '../../../.github/workflows/factory.yml'),
  'utf8',
);

/** whether the job that can't install the package lets a comment through */
function accepts(body: string): boolean {
  const [script] = /if \[ -n "\$BODY" \].+?; fi$/m.exec(workflow)!;
  const { status, stderr } = spawnSync('bash', ['-ec', `${script}\nexit 10`], {
    env: { ...process.env, BODY: body },
    encoding: 'utf8',
  });
  expect(stderr).toBe('');
  expect([0, 10]).toContain(status);
  return status === 10;
}

const fence = '```';

test('the workflow never misses a request', () => {
  for (const body of [
    '@fumadocs',
    'hey @Fumadocs, document `retries`',
    '`a` @fumadocs `b`',
    'a ` b\r\n\r\n@fumadocs\r\n\r\nc `',
    'Escape \\` here @fumadocs please, see `x`.',
    '> old @fumadocs\r\n\r\n@fumadocs yes',
    `${fence}\r\ncode\r\n${fence}\r\n@fumadocs fix`,
    `${fence}npm run docs${fence}\n\n@fumadocs update it`,
    '@fumadocs/cli is broken, @fumadocs document it',
    '_@fumadocs please_',
    '__@fumadocs__ do it',
    '_a_@fumadocs',
    '[@fumadocs](https://fumadocs.dev) do it',
    '| a |\n| - |\n|@fumadocs|',
    '文档@fumadocs更新',
    'indented text\n    > @fumadocs, still in its paragraph',
  ]) {
    expect(mentions(body), body).toBe(true);
    expect(accepts(body), body).toBe(true);
  }
});

test('the workflow installs nothing for packages and quotes', () => {
  for (const body of [
    '@fumadocs/cli is broken',
    '@fumadocs-bot',
    '> @fumadocs do\r\n\r\nno',
    '- a\n  > @fumadocs do\n\n  no',
  ]) {
    expect(mentions(body), body).toBe(false);
    expect(accepts(body), body).toBe(false);
  }
});

test('the workflow leaves what only a parser can tell to the package', () => {
  for (const body of [
    '`@fumadocs`',
    '``a ` @fumadocs``',
    'x@fumadocs',
    `${fence}md\r\n@fumadocs\r\n${fence}`,
    `${fence}\n@fumadocs`,
    '~~~ a`b\n@fumadocs\n~~~\n',
    `text ${fence}@fumadocs${fence} end`,
  ]) {
    expect(mentions(body), body).toBe(false);
    expect(accepts(body), body).toBe(true);
  }
});
