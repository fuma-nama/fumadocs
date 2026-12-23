import {
  createGateway,
  isLoopFinished,
  type LanguageModel,
  type ModelMessage,
  type StepResult,
  streamText,
  tool,
  ToolLoopAgent,
  type ToolSet,
} from 'ai';
import {
  type Answer,
  brokeOff,
  callSettings,
  delegate,
  delegateTasks,
  helperShare,
  notesFor,
  reached,
  readAnswer,
  searchWeb,
  webSearch,
} from './agent';
import type { AgentSettings } from './config';
import { finish, type Log, start, until, within } from './round';
import type { PreparedTask, Result } from './task';

export interface RunOptions {
  /** replaces the one of the config */
  model?: LanguageModel;
  log?: Log;
}

/** lets an agent do a task in the current checkout, and returns its edits */
export async function run(
  task: PreparedTask,
  { model: override, log = () => {} }: RunOptions = {},
): Promise<Result> {
  const started = await start(task, log);
  let { state } = started;
  if (!state.prompt) return state.result;

  const model = override ?? started.config.model;
  if (!model) throw new Error('set `model` in `factory.config.ts`, or pass `--model`');
  using time = until(state.end);
  const usage = createUsage(task.limits);
  const create = (tools: ToolSet, share: number, signal: AbortSignal) =>
    createAgent(started, tools, model, usage, share, signal, log);
  const help = async (prompt: string) => {
    using time = until(state.end - task.limits.minutes * 60_000 * (1 - helperShare));
    return await create(started.tools, helperShare, time.signal)(prompt);
  };
  const ask = create(
    {
      ...started.tools,
      [delegate.name]: tool({
        ...delegate,
        execute: ({ tasks }) => delegateTasks(tasks, help),
      }),
    },
    1,
    time.signal,
  );
  while (state.prompt) state = await finish(state, await ask(state.prompt), log);
  return { ...state.result, tokens: usage.tokens };
}

/** a proxy that keeps the key, AI Gateway doesn't read this variable itself */
function connect(model: LanguageModel): LanguageModel {
  const baseURL = process.env.AI_GATEWAY_BASE_URL;
  return typeof model === 'string' && baseURL ? createGateway({ baseURL })(model) : model;
}

/** what the model used in all rounds and conversations, with their notes */
function createUsage(limits: PreparedTask['limits']) {
  let spent = 0;
  let steps = 0;
  const usage = {
    tokens: { input: 0, cached: 0, output: 0 },
    count({ usage: step, providerMetadata }: StepResult<ToolSet>) {
      const { cost, marketCost = cost } = providerMetadata?.gateway ?? {};
      spent += Number(marketCost ?? 0);
      usage.tokens.input += step.inputTokens ?? 0;
      usage.tokens.cached += step.inputTokenDetails?.cacheReadTokens ?? 0;
      usage.tokens.output += step.outputTokens ?? 0;
    },
    /**
     * Counts a request before it is sent, because helpers work at the same time. Its price is only known after the answer.
     *
     * @returns the limit that forbids the request, if this share of one is reached. The signal of an agent ends it at `minutes`.
     */
    start(share: number): 'steps' | 'spend' | undefined {
      if (steps >= Math.floor(limits.steps * share)) return 'steps';
      if (spent >= limits.spend * share) return 'spend';
      steps++;
    },
  };
  return usage;
}

const isOfGateway = (model: LanguageModel) =>
  typeof model === 'string' || model.provider === 'gateway';

/** an agent that keeps its conversation between the prompts, and ends at the limits */
function createAgent(
  { state, config }: Awaited<ReturnType<typeof start>>,
  tools: ToolSet,
  model: LanguageModel,
  usage: ReturnType<typeof createUsage>,
  share: number,
  time: AbortSignal,
  log: Log,
) {
  const calls = new AbortController();
  const signal = AbortSignal.any([time, calls.signal]);
  const settings: AgentSettings = {
    ...callSettings,
    model: connect(model),
    instructions: state.instructions,
    tools,
    toolCallConcurrency: 1,
    // it ends at the limits below
    stopWhen: isLoopFinished(),
    async prepareStep({ steps: done, messages, model, instructions }) {
      const notes = notesFor(messages, done.at(-1)?.usage.totalTokens ?? 0);
      // the run ends now
      if (!notes || usage.start(share)) return;
      log('write notes, the context is full');
      // another request than the one of the steps misses the cache, and Claude can refuse it
      const write = (toolChoice?: 'none') =>
        readAnswer(
          streamText({
            ...callSettings,
            model,
            instructions,
            tools: own.tools,
            toolChoice,
            toolApproval: () => 'denied',
            reasoning: own.reasoning,
            providerOptions: own.providerOptions,
            messages: notes.request,
            abortSignal: signal,
            onStepEnd: usage.count,
          }),
        );
      let answer = await write();
      // it called a tool
      if (answer.incomplete && !usage.start(share)) answer = await write('none');
      if (answer.incomplete) return;
      return {
        messages: notes.compact(answer.text, typeof model === 'string' ? model : model.modelId),
      };
    },
    providerOptions: {
      gateway: { caching: 'auto' },
      ...(typeof model === 'string' ? {} : { anthropic: { cacheControl: { type: 'ephemeral' } } }),
    },
    onToolExecutionStart({ toolCall }) {
      const { command, file_path } = toolCall.input as { command?: string; file_path?: string };
      const detail = command ?? file_path ?? JSON.stringify(toolCall.input);
      log(`${toolCall.toolName}: ${detail.split('\n')[0].slice(0, 200)}`);
    },
  };
  const own = config.agent?.(settings) ?? settings;
  // the config can choose another model, and which hosts get the data
  own.model = connect(own.model);
  if (isOfGateway(own.model))
    own.tools = {
      [webSearch.name]: tool({
        ...webSearch,
        execute({ query }) {
          const limit = usage.start(share);
          if (limit) throw new Error(reached(limit));
          return searchWeb(query, {
            model: own.model,
            providerOptions: { gateway: own.providerOptions?.gateway ?? {} },
            abortSignal: signal,
            onStepEnd: usage.count,
          });
        },
      }),
      ...own.tools,
    };
  const agent = new ToolLoopAgent(own);

  let messages: ModelMessage[] = [];
  /** whether the current step was asked for twice */
  let failed = false;
  // a stream, because Node.js gives up on an answer that takes 5 minutes to start
  const send = async (): Promise<Answer> => {
    try {
      signal.throwIfAborted();
      const stream = await agent.stream({
        messages,
        abortSignal: signal,
        onStepStart(step) {
          messages = step.messages;
          const limit = usage.start(share);
          if (limit) calls.abort(new Error(reached(limit)));
        },
        onStepEnd(step) {
          usage.count(step);
          if (brokeOff(step.finishReason)) return;
          failed = false;
          messages = [...messages, ...step.response.messages];
        },
      });
      return await readAnswer(stream);
    } catch (error) {
      // the AI SDK only asks again for an answer that didn't start
      if (signal.aborted || failed) throw error;
      failed = true;
      return send();
    }
  };

  return (prompt: string): Promise<Answer> => {
    messages.push({ role: 'user', content: prompt });
    return within(time, send()).catch((error: Error) =>
      signal.aborted ? { stopped: (signal.reason as Error).message } : { failed: error.message },
    );
  };
}
