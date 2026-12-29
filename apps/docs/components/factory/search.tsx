'use client';
import type { ReactNode } from 'react';
import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport, type UIMessage } from 'ai';
import { type AIChatClientData, AIChatProvider, AIChatSearch } from '@fumadocs/ai-chat';

export { AIChatPanel, AIChatTrigger, useAIChat } from '@fumadocs/ai-chat';

export type ChatUIMessage = UIMessage<
  never,
  { client: AIChatClientData },
  // named after the `docs` source in the chat route
  { search_docs: { input: { query: string }; output: string } }
>;

export function AIChat({ children }: { children: ReactNode }) {
  const chat = useChat<ChatUIMessage>({
    id: 'search',
    throttle: 40,
    transport: new DefaultChatTransport({
      api: '/api/chat',
    }),
  });

  return (
    <AIChatProvider chat={chat} renderPart={renderPart}>
      {children}
    </AIChatProvider>
  );
}

function renderPart(part: ChatUIMessage['parts'][number], live: boolean) {
  if (part.type === 'tool-search_docs')
    return <AIChatSearch part={{ state: part.state, input: part.input }} live={live} />;
}
