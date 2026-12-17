import fs from 'node:fs/promises';
import path from 'node:path';
import { asSchema, generateText, tool, type ToolResultPart, type ToolSet } from 'ai';
import { x } from 'tinyexec';
import { z } from 'zod';
import type { Round, ToolCalls } from './agent';
import { loadConfig } from './config';
import { openGit } from './git';

/** characters that a tool returns */
const maxOutput = 30_000;

/** runs a shell command, and ends everything that it started */
export async function bash(
  command: string,
  {
    cwd,
    timeout,
    signal,
    args = [],
    input,
  }: { cwd: string; timeout?: number; signal?: AbortSignal; args?: string[]; input?: string },
): Promise<{ failure?: string; output: string }> {
  const run = x('bash', ['-c', `exec 2>&1\n${command}`, 'bash', ...args], {
    // a process group, to end it as a whole. The folder is absolute, for `node_modules/.bin` of the ones above it.
    nodeOptions: { cwd: path.resolve(cwd), detached: true, stdio: ['pipe', 'pipe', 'ignore'] },
  });
  const child = run.process!;
  // it can end before it reads all
  child.stdin!.on('error', () => {}).end(input);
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
    // a process that left the group can keep it open
    child.stdout!.destroy();
  };
  const timer = timeout && setTimeout(stop, timeout * 1000, `stopped after ${timeout} seconds`);
  const abort = () => stop('stopped, the time of the run was up');
  signal?.addEventListener('abort', abort);
  // it can be up before the command starts
  if (signal?.aborted) abort();
  process.once('exit', kill);
  // what still runs in the background keeps the output open
  child.once('exit', kill);
  try {
    const { stdout, exitCode } = await run;
    if (exitCode !== 0) failure ??= `exit code ${exitCode ?? run.signalCode}`;
    const left = stdout.length - maxOutput;
    const half = maxOutput / 2;
    return {
      failure,
      output:
        left > 0
          ? `${stdout.slice(0, half)}\n[${left} characters left out]\n${stdout.slice(-half)}`
          : stdout,
    };
  } finally {
    clearTimeout(timer);
    process.off('exit', kill);
    signal?.removeEventListener('abort', abort);
  }
}

/** the tools of common coding agents, by the names that models know from Claude Code, and those of the docs, by the names in `fumadocs-core/mcp` */
export function createTools(root: string): ToolSet {
  const file_path = z.string().describe('relative to the root of the repository');
  const answer = ({ failure, output }: { failure?: string; output: string }) =>
    [failure, output].filter(Boolean).join('\n') || '(no output)';
  // a process of its own has the current files and packages, and can be stopped
  const site = async (args: string[], signal?: AbortSignal, input?: string) =>
    answer(
      await bash('npx --no --loglevel=error @fumadocs/factory "$@"', {
        cwd: '.',
        timeout: 120,
        signal,
        args,
        input,
      }),
    );

  return {
    list_pages: tool({
      description:
        'List the pages of the docs like in their sidebar, with their titles, URLs, descriptions and files.',
      inputSchema: z.object({
        url: z.string().optional().describe('only the pages below it, like `/docs/guides`'),
      }),
      execute: ({ url }, { abortSignal }) => site(url ? ['pages', url] : ['pages'], abortSignal),
    }),
    get_page: tool({
      description:
        'Get a page of the docs by its URL: the data, the headings with their ids, and the text that readers see. Generated pages have no file, this is how to read them.',
      inputSchema: z.object({ url: z.string() }),
      execute: ({ url }, { abortSignal }) => site(['page', url], abortSignal),
    }),
    eval: tool({
      description: `Run a TypeScript module in the docs site, for questions about all pages, or about what they can use: \`getMDXComponents()\` of the \`components/mdx\` in most sites has the components. It can import every module and package of the site, with paths relative to \`${process.cwd()}\`, and prints with \`console.log\`. The \`source\` of \`import config from './factory.config'\` is the output of Fumadocs \`loader()\`, with \`getPages()\`, \`getPageByUrl()\` and \`getPageTree()\`. https://fumadocs.dev/docs/headless/source-api.md describes it.`,
      inputSchema: z.object({ code: z.string() }),
      execute: ({ code }, { abortSignal }) => site(['eval'], abortSignal, code),
    }),
    bash: tool({
      description: `Run a shell command in \`${root}\`, the root of the repository: search files, read the history, run scripts and checks. Each call is a new shell without input, and what it starts in the background ends with it.`,
      inputSchema: z.object({
        command: z.string(),
        timeout: z.number().optional().describe('in seconds, 120 by default'),
      }),
      async execute({ command, timeout = 120 }, { abortSignal: signal }) {
        return answer(await bash(command, { cwd: root, timeout, signal }));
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
