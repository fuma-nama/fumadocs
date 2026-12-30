import { expect, test } from 'vitest';
import { getAgentGuide } from '@/commands/agent';

test('the guide has the commands of the features', () => {
  const guide = getAgentGuide();
  expect(guide).toContain('- `studio`: a full landing page');
  expect(guide).toContain('feature search --provider <orama-cloud|');
  expect(guide).toContain('feature factory [--workflow] [--model <provider/model>]');
  expect(guide).not.toMatch(/\{[a-z]+\}|feature docs/);
});
