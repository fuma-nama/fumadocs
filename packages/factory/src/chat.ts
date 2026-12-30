import { createHmac } from 'node:crypto';
import {
  convertToModelMessages,
  createGateway,
  createUIMessageStreamResponse,
  isStepCount,
  streamText,
  tool,
  toUIMessageStream,
  validateUIMessages,
} from 'ai';
import { z } from 'zod';
import type { Awaitable } from './config';
import { docsOf } from './docs';
import { type KnowledgeSource, toolsOf } from './knowledge';
import type { SourceInput } from './source';

export interface ChatOptions {
  /** The pages of the docs that it answers from, or a function that returns them, like `source` in `factory.config.ts`. */
  source?: SourceInput | SourceInput[];
  /** What else it can look things up in, by name. Readers can get everything out of it, so pass only what is public. */
  knowledge?: Record<string, KnowledgeSource>;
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
async function readMessages(body: string) {
  try {
    const { messages: sent } = JSON.parse(body);
    const messages = await validateUIMessages({ messages: sent });
    // it would replace the rules
    if (messages.some(({ role }) => role === 'system')) return;
    /** the language of the reader */
    let locale: string | undefined;
    const converted = await convertToModelMessages(messages, {
      convertDataPart({ type, data }) {
        if (type !== 'data-client') return;
        locale = clientSchema.safeParse(data).data?.locale;
        return { type: 'text', text: `[The reader is on this page: ${JSON.stringify(data)}]` };
      },
    });
    return { messages: converted, locale };
  } catch {
    return;
  }
}

const clientSchema = z.object({ locale: z.string() });

const reportTool = (onUnanswered: NonNullable<ChatOptions['onUnanswered']>) =>
  tool({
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

/** answers the requests of `useChat()`. The tools run here, and Factory Cloud only calls the model. */
export function createChat({
  source,
  knowledge = {},
  instructions,
  onUnanswered,
  reader = addressOf,
}: ChatOptions) {
  const docs = source && docsOf(source);

  return async (
    request: Request,
    { apiKey, baseURL }: { apiKey: string; baseURL: string },
  ): Promise<Response> => {
    const body = await request.text();
    if (body.length > maxLength) return new Response('This chat is too long.', { status: 413 });
    const conversation = await readMessages(body);
    if (!conversation) return new Response('Expected the messages of a chat.', { status: 400 });
    const { messages, locale } = conversation;

    const tools = toolsOf(
      docs ? { docs: docs(locale), ...knowledge } : knowledge,
      'Readers can see all of it.',
    );
    if (onUnanswered) tools.report_unanswered = reportTool(onUnanswered);
    const factory = createGateway({
      apiKey,
      baseURL,
      headers: { 'x-reader': createHmac('sha256', apiKey).update(reader(request)).digest('hex') },
    });
    const { stream } = streamText({
      // Factory Cloud chooses the model
      model: factory('factory'),
      instructions: instructions ? `${rules}\n\n${instructions}` : rules,
      messages,
      tools,
      stopWhen: isStepCount(8),
      abortSignal: request.signal,
    });
    return createUIMessageStreamResponse({
      stream: toUIMessageStream({
        stream,
        // also of a tool, the model only says that it can't answer
        onError(error) {
          console.error(error);
          return 'The chat can’t answer right now.';
        },
      }),
    });
  };
}
