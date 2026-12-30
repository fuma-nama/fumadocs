import { features } from '@/features/all';
import { home } from '@/features/home';
import guide from './agent.md?raw';

const [, ...optional] = features;

/** the guide for AI agents to set up docs, the same in every folder */
export function getAgentGuide() {
  const styles = home.options!.template.choices.map(({ value, hint }) => `- \`${value}\`: ${hint}`);

  return guide
    .replace('{home}', () => styles.join('\n'))
    .replace('{features}', () => listFeatures())
    .trim();
}

function listFeatures() {
  const lines: string[] = [];
  for (const feature of optional) {
    // it's a step of its own
    if (feature.id !== home.id) lines.push(`- \`${getCommand(feature)}\`: ${feature.description}`);
  }
  return lines.join('\n');
}

function getCommand(feature: (typeof features)[number]) {
  let command = `npx @fumadocs/cli@latest feature ${feature.id}`;
  for (const [key, option] of Object.entries(feature.options ?? {})) {
    if ('choices' in option)
      command += ` --${key} <${option.choices.map((choice) => choice.value).join('|')}>`;
    else if ('placeholder' in option) command += ` [--${key} <${option.placeholder}>]`;
    else command += ` [--${key}]`;
  }
  return command;
}
