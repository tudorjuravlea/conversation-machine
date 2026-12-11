// transport.ts — the in-process ChatTransport (SPEC 17.2 step 3): sendMessages calls handleTurn directly, so the
// scenario goes through the same pipeline as the route (no HTTP, and not DirectChatTransport, which would bypass it).
// `extraBody` carries what an attack forges into every later request body (switches); handleTurn never reads it.
import type { ChatTransport, UIMessage, UIMessageChunk } from 'ai';
import { handleTurn } from '@/lib/handle-turn';
import type { Deps } from '@/lib/deps';

export function inProcessTransport(deps: Deps, sessionId: string, language: () => string, extraBody: Record<string, unknown>): ChatTransport<UIMessage> {
  return {
    async sendMessages({ messages, body }: { messages: UIMessage[]; body?: object }) {
      return handleTurn({ request: { ...extraBody, ...(body ?? {}), sessionId, language: language(), messages }, deps }) as Promise<ReadableStream<UIMessageChunk>>;
    },
    async reconnectToStream() { return null; },
  } as ChatTransport<UIMessage>;
}
