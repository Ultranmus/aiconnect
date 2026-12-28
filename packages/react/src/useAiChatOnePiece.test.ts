// An answer a session returns in one piece, without streaming it through `onText`, read from `useAiChat` on the
// stand-ins of React (chatHook.testing.ts): the turn shows it once, as it shows a streamed answer (#1890).

import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ChatMessage, ChatResponse, ProviderSession, ToolSource } from '@tensorpass/aiconnect';
import type { ChatTurn } from './useAiChat.ts';
import { cells, connect, useAiChat } from './chatHook.testing.ts';

const SEARCH = { id: 's1', name: 'search_books', arguments: {} };

// The bookshop's chat on a session that answers `answers` in turn, each streamed when its `streams` is true.
function useBookshop(...answers: { response: ChatResponse; streams: boolean }[]) {
  const left = [...answers];
  const session: ProviderSession = { providerId: 'aiwallet', model: 'm', chat: async (request) => {
    const { response, streams } = left.shift()!;
    if (streams && typeof response.message.content === 'string') {
      request.onText?.(response.message.content);
    }
    return response;
  } };
  const tools: ToolSource = {
    listTools: async () => [{ name: SEARCH.name, description: 'Find books', inputSchema: { type: 'object' } }],
    callTool: async () => '["Piranesi"]',
  };
  connect(session);
  const chat = useAiChat({ system: 'You sell books.', tools });
  const shown = () => (cells.values[5] as ChatTurn[]).at(-1)!.answer;
  const saved = () => (cells.values[1] as { current: ChatMessage[] }).current.at(-1)!.content;
  return { chat, shown, saved };
}

const concluding = (content: string): ChatResponse => (
  { message: { role: 'assistant', content }, finishReason: 'stop', model: 'm' });
const searching = (content: string): ChatResponse => (
  { message: { role: 'assistant', content, toolCalls: [SEARCH] }, finishReason: 'toolCalls', model: 'm' });

test('an answer the session returns in one piece shows in the turn', async () => {
  const shop = useBookshop({ response: concluding('Try Piranesi.'), streams: false });
  await shop.chat.send('A calm book');
  assert.equal(shop.shown(), 'Try Piranesi.');
  assert.equal(shop.saved(), 'Try Piranesi.');
});

test('an answer in one piece after a streamed introduction and a tool call opens its own paragraph', async () => {
  const shop = useBookshop(
    { response: searching('Let me look.'), streams: true },
    { response: concluding('Try Piranesi.'), streams: false },
  );
  await shop.chat.send('A calm book');
  assert.equal(shop.shown(), 'Let me look.\n\nTry Piranesi.');
});

test('a streamed answer shows once', async () => {
  const shop = useBookshop(
    { response: searching('Let me look.'), streams: true },
    { response: concluding('Try Piranesi.'), streams: true },
  );
  await shop.chat.send('A calm book');
  assert.equal(shop.shown(), 'Let me look.\n\nTry Piranesi.');
});
