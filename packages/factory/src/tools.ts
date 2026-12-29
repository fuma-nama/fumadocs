import { once } from 'node:events';
import fs from 'node:fs/promises';
import path from 'node:path';
import { asSchema, generateText, tool, type ToolResultPart, type ToolSet } from 'ai';
import { x } from 'tinyexec';
import { z } from 'zod';
import type { Round, ToolCalls } from './agent';
import { loadConfig } from './config';
import { openGit } from './git';

/** characters that a tool returns */
export const maxOutput = 30_000;

/** how Node.js, then curl and Git, then Turbopack name a host that a firewall blocks */
const blocked =
  /(?:EAI_AGAIN |Could not resolve host: |establishing a connection while requesting https?:\/\/)([\w.-]+\.[a-z]+)/gi;

/** Says which hosts a command couldn't reach. Its own errors look like an outage, which agents try again or work around. */
function explainBlocked(output: string): string {
  const hosts = new Set<string>();
  for (const [, host] of output.matchAll(blocked)) hosts.add(host);
  if (hosts.size === 0) return output;
  return `${output.trimEnd()}\n\n[This run can't reach ${[...hosts].join(', ')}, and trying again won't help. If the docs site needs it, a maintainer can allow it: https://fumadocs.dev/docs/integrations/factory/config#network-access]\n`;
}

/** runs a shell command, and ends everything that it started */
export async function bash(
  command: string,
  { cwd, timeout, signal }: { cwd: string; timeout?: number; signal?: AbortSignal },
): Promise<{ failure?: string; output: string }> {
  const late = 'stopped, the time of the run was up';
  if (signal?.aborted) return { failure: late, output: '' };
  const run = x('bash', ['-c', `exec 2>&1\n${command}`], {
    // a process group, to end it as a whole. The folder is absolute, for `node_modules/.bin` of the ones above it.
    nodeOptions: { cwd: path.resolve(cwd), detached: true, stdio: ['ignore', 'pipe', 'ignore'] },
  });
  const child = run.process!;
  let failure: string | undefined;
  const kill = () => {
    try {
      process.kill(-child.pid!, 'SIGKILL');
    } catch {
      // it ended already
    }
  };
  const stop = (reason: string) => {
    failure = reason;
    kill();
  };
  const timer = timeout && setTimeout(stop, timeout * 1000, `stopped after ${timeout} seconds`);
  const abort = () => stop(late);
  signal?.addEventListener('abort', abort);
  process.once('exit', kill);
  child.once('exit', () => {
    // what still runs in the background keeps the output open
    kill();
    // a process that left the group too, the second is for the output before it
    setTimeout(() => child.stdout!.destroy(), 1000).unref();
  });
  try {
    const half = maxOutput / 2;
    let start = '';
    let end = '';
    let left = -maxOutput;
    // it can be endless, so only what the agent gets stays in memory
    child.stdout!.setEncoding('utf8').on('data', (text: string) => {
      left += text.length;
      const room = half - start.length;
      start += text.slice(0, room);
      end = (end + text.slice(room)).slice(-half);
    });
    await once(child, 'close');
    if (child.exitCode !== 0) failure ??= `exit code ${child.exitCode ?? child.signalCode}`;
    const output = left > 0 ? `${start}\n[${left} characters left out]\n${end}` : start + end;
    // providers refuse half an emoji
    return { failure, output: explainBlocked(output.toWellFormed()) };
  } finally {
    clearTimeout(timer);
    process.off('exit', kill);
    signal?.removeEventListener('abort', abort);
  }
}

/** The tools of common coding agents, by the names that models know from Claude Code. Others have to prove in runs that they are better than a shell. */
export function createTools(root: string): ToolSet {
  const file_path = z.string().describe('relative to the root of the repository');

  return {
    bash: tool({
      description: `Run a shell command: search files, read the history, run scripts and checks. Each one starts in \`${root}\`, the root of the repository, so it needs no \`cd\`. It gets no input, and what it starts in the background ends with it.`,
      inputSchema: z.object({
        command: z.string(),
        timeout: z.number().min(1).max(600).optional().describe('in seconds, 120 by default'),
      }),
      async execute({ command, timeout = 120 }, { abortSignal: signal }) {
        const { failure, output } = await bash(command, { cwd: root, timeout, signal });
        return [failure, output].filter(Boolean).join('\n') || '(no output)';
      },
    }),
    read: tool({
      description: 'Read a text file with line numbers, 2000 lines by default.',
      inputSchema: z.object({
        file_path,
        offset: z.number().int().min(1).optional().describe('the first line'),
        limit: z.number().int().min(1).optional().describe('how many lines'),
      }),
      async execute({ file_path, offset = 1, limit = 2000 }) {
        const lines = (await fs.readFile(path.resolve(root, file_path), 'utf8')).split('\n');
        let out = '';
        let i = offset - 1;
        for (; i < Math.min(lines.length, offset - 1 + limit) && out.length < maxOutput; i++)
          out += `${i + 1}\t${lines[i].slice(0, 5000)}\n`;
        return (i < lines.length ? `${out}(line ${i} of ${lines.length})` : out).toWellFormed();
      },
    }),
    edit: tool({
      description:
        'Replace text in a file. `old_string` is the exact text without line numbers, with enough lines around it to be in the file once.',
      inputSchema: z.object({
        file_path,
        old_string: z.string().min(1),
        new_string: z.string(),
        replace_all: z.boolean().optional(),
      }),
      async execute({ file_path, old_string, new_string, replace_all }) {
        const file = path.resolve(root, file_path);
        const content = await fs.readFile(file, 'utf8');
        const eol = content.includes('\r\n') ? '\r\n' : '\n';
        const parts = content.split(old_string.replace(/\r?\n/g, eol));
        if (parts.length === 1)
          throw new Error(`\`old_string\` is not in ${file_path}, read the file again`);
        if (parts.length > 2 && !replace_all)
          throw new Error(
            `\`old_string\` is ${parts.length - 1} times in ${file_path}, add lines around it or set \`replace_all\``,
          );
        await fs.writeFile(file, parts.join(new_string.replace(/\r?\n/g, eol)));
        return `edited ${file_path}`;
      },
    }),
    write: tool({
      description: 'Create a file, or replace its whole content.',
      inputSchema: z.object({ file_path, content: z.string() }),
      async execute({ file_path, content }) {
        const file = path.resolve(root, file_path);
        await fs.mkdir(path.dirname(file), { recursive: true });
        await fs.writeFile(file, content);
        return `wrote ${file_path}`;
      },
    }),
  };
}

/** the tools as plain data */
export async function describeTools(tools: ToolSet): Promise<Round['tools']> {
  const out: Round['tools'] = {};
  for (const [name, { description: about, inputSchema }] of Object.entries(tools)) {
    const description = typeof about === 'function' ? about({ context: undefined }) : about;
    out[name] = { description, inputSchema: { ...(await asSchema(inputSchema).jsonSchema) } };
  }
  return out;
}

/** runs tools in a process of their own, only those of the config need it */
export async function callTools(
  ownTools: string[],
  calls: ToolCalls['calls'],
): Promise<Record<string, ToolResultPart['output']>> {
  const tools = createTools((await openGit()).root);
  if (calls.some(({ toolName }) => ownTools.includes(toolName)))
    Object.assign(tools, await (await loadConfig()).tools());
  const none = { total: 0, noCache: 0, cacheRead: 0, cacheWrite: 0, text: 0, reasoning: 0 };
  // the AI SDK checks the inputs and formats the outputs, for a model that only asks for these calls
  const { response } = await generateText({
    model: {
      specificationVersion: 'v4',
      provider: 'fumadocs-factory',
      modelId: 'calls',
      supportedUrls: {},
      doGenerate: async () => ({
        content: calls.map(({ toolCallId, toolName, input }) => ({
          type: 'tool-call',
          toolCallId,
          toolName,
          input: JSON.stringify(input),
        })),
        finishReason: { unified: 'tool-calls', raw: undefined },
        usage: { inputTokens: none, outputTokens: none },
        warnings: [],
      }),
      doStream: () => Promise.reject(new Error('it has no streams')),
    },
    tools,
    toolCallConcurrency: 1,
    prompt: 'go',
  });
  const outputs: Record<string, ToolResultPart['output']> = {};
  for (const { role, content } of response.messages)
    if (role === 'tool')
      for (const part of content)
        if (part.type === 'tool-result') outputs[part.toolCallId] = part.output;
  return outputs;
}
