import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { asSchema, generateText, tool, type ToolResultPart, type ToolSet } from 'ai';
import { z } from 'zod';
import type { Round, ToolCalls } from './agent';
import { loadConfig } from './config';
import { openGit } from './git';

const maxOutput = 30_000;

/** runs a shell command, and ends everything that it started */
export function bash(
  command: string,
  { cwd, timeout, signal }: { cwd: string; timeout?: number; signal?: AbortSignal },
): Promise<{ failure?: string; output: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn('bash', ['-c', command], {
      cwd,
      // a process group
      detached: process.platform !== 'win32',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let failure: string | undefined;
    const kill = () => {
      try {
        process.kill(process.platform === 'win32' ? child.pid! : -child.pid!, 'SIGKILL');
      } catch {
        // it ended already
      }
    };
    const stop = (reason: string) => {
      failure ??= reason;
      kill();
      // a process that left the group can keep them open
      child.stdout.destroy();
      child.stderr.destroy();
    };
    const timer = timeout && setTimeout(stop, timeout * 1000, `stopped after ${timeout} seconds`);
    const abort = () => stop('stopped, the time of the run was up');
    process.once('exit', kill);
    signal?.addEventListener('abort', abort);
    // it can be up before the command starts
    if (signal?.aborted) abort();

    let head = '';
    let tail = '';
    let length = 0;
    const add = (chunk: string) => {
      length += chunk.length;
      const room = maxOutput / 2 - head.length;
      head += chunk.slice(0, room);
      tail = (tail + chunk.slice(room)).slice(-maxOutput / 2);
    };
    child.stdout.setEncoding('utf8').on('data', add);
    child.stderr.setEncoding('utf8').on('data', add);

    child.on('error', reject);
    // what still runs in the background keeps the output open
    child.on('exit', (code, name) => {
      if (code !== 0) failure ??= `exit code ${code ?? name}`;
      kill();
    });
    child.on('close', () => {
      clearTimeout(timer);
      process.off('exit', kill);
      signal?.removeEventListener('abort', abort);
      const left = length - head.length - tail.length;
      resolve({
        failure,
        output: left > 0 ? `${head}\n[${left} characters left out]\n${tail}` : head + tail,
      });
    });
  });
}

/** the tools of common coding agents, by the names that models know from Claude Code */
export function createTools(root: string): ToolSet {
  const file_path = z.string().describe('relative to the root of the repository');

  return {
    bash: tool({
      description: `Run a shell command in \`${root}\`, the root of the repository: search files, read the history, run scripts and checks. Each call is a new shell without input, and what it starts in the background ends with it.`,
      inputSchema: z.object({
        command: z.string(),
        timeout: z.number().optional().describe('in seconds, 120 by default'),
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
        return i < lines.length ? `${out}(line ${i} of ${lines.length})` : out;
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

/** runs tools in a process of their own, only those of the config need it and its site */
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
