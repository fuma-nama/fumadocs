import { createHmac } from 'node:crypto';
import {
  convertToModelMessages,
  createGateway,
  createUIMessageStreamResponse,
  isStepCount,
  streamText,
  tool,
  toUIMessageStream,
  type UIMessage,
  validateUIMessages,
} from 'ai';
import { z } from 'zod';
import type { Awaitable } from './config';
import { type KnowledgeSource, toolsOf } from './knowledge';

export interface ChatOptions {
  /** The sources that it answers from, by name. Readers can get everything out of them, so pass only what is public. */
  knowledge: Record<string, KnowledgeSource>;
  /** What else it should know or do, like the name of the product. */
  instructions?: string;
  /** Gets each question that the sources have no answer to, like for a knowledge source that a job reads. */
  onUnanswered?: (question: string) => Awaitable<unknown>;
  /**
   * Tells readers apart for their daily limit, like by an IP address. Factory Cloud only gets a hash of it.
   *
   * Set it if your host passes on the `x-real-ip` and `x-forwarded-for` headers of a reader, who can then make them up.
   *
   * @defaultValue the address in `x-real-ip` or `x-forwarded-for`
   */
  reader?: (request: Request) => string;
}

function addressOf({ headers }: Request): string {
  return headers.get('x-real-ip') ?? headers.get('x-forwarded-for')?.split(',')[0] ?? '';
}

const rules = `You answer the questions of readers on a documentation site.

- Look the answer up with your tools before you give it, and answer only from what they return.
- Link the pages that you used, with the URLs from the tools.
- When they have no answer, say so instead of guessing.
- A message can start with the page that its reader is on.`;

/** characters of a conversation */
const maxLength = 200_000;

/** @returns `undefined` for anything but the messages of a reader and the chat */
async function readMessages(body: string): Promise<UIMessage[] | undefined> {
  try {
    const { messages } = JSON.parse(body);
    const valid = await validateUIMessages({ messages });
    // it would replace the rules
    if (!valid.some(({ role }) => role === 'system')) return valid;
  } catch {
    return;
  }
}

/** answers a request of `useChat()`. The tools run here, and Factory Cloud only calls the model. */
export async function answer(
  request: Request,
  { knowledge, instructions, onUnanswered, reader = addressOf }: ChatOptions,
  { apiKey, baseURL }: { apiKey: string; baseURL: string },
): Promise<Response> {
  const body = await request.text();
  if (body.length > maxLength) return new Response('This chat is too long.', { status: 413 });
  const messages = await readMessages(body);
  if (!messages) return new Response('Expected the messages of a chat.', { status: 400 });

  const tools = toolsOf(knowledge, 'Readers can see all of it.');
  if (onUnanswered)
    tools.report_unanswered = tool({
      description:
        'Tell the authors of the docs about a question on their product that the docs have no answer to, before you say so to the reader.',
      inputSchema: z.object({
        question: z.string().describe('without names and other personal data of the reader'),
      }),
      async execute({ question }) {
        await onUnanswered(question);
        return 'reported';
      },
    });
  const factory = createGateway({
    apiKey,
    baseURL,
    headers: { 'x-reader': createHmac('sha256', apiKey).update(reader(request)).digest('hex') },
  });
  const { stream } = streamText({
    // Factory Cloud chooses the model
    model: factory('factory'),
    instructions: instructions ? `${rules}\n\n${instructions}` : rules,
    messages: await convertToModelMessages(messages, {
      convertDataPart: ({ type, data }) =>
        type === 'data-client'
          ? { type: 'text', text: `[The reader is on this page: ${JSON.stringify(data)}]` }
          : undefined,
    }),
    tools,
    stopWhen: isStepCount(8),
    abortSignal: request.signal,
  });
  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream,
      onError(error) {
        console.error(error);
        return 'The chat can’t answer right now.';
      },
    }),
  });
}
