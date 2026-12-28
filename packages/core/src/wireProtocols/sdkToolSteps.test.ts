// The steps the Vercel AI SDK builds from the wallet's chat completions through AiConnect.fetch: a step that only calls
// a tool holds the call and its result, with no empty text part before them, as on the other protocols (#1891).

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createOpenAI } from '@ai-sdk/openai';
import { jsonSchema, stepCountIs, streamText, tool } from 'ai';
import { scriptedWallet, textReply, toolReply } from './scriptedWallet.testing.ts';

const weather = tool({
  description: 'Weather of a city',
  inputSchema: jsonSchema<{ city: string }>({ type: 'object', properties: { city: { type: 'string' } } }),
  execute: async ({ city }) => `22 degrees in ${city}`,
});

test('a step that only calls a tool holds no empty text on chat completions', async () => {
  const wallet = scriptedWallet(
    toolReply({ id: 'call_1', name: 'weather', arguments: { city: 'Paris' } }),
    textReply('It is sunny in Paris'),
  );
  const openai = createOpenAI({ apiKey: 'aiwallet', fetch: wallet.fetch });
  const result = streamText({
    model: openai.chat('gpt-anything'), prompt: 'Weather?', tools: { weather }, stopWhen: stepCountIs(3),
  });
  const parts = (await result.steps).map((step) => step.content.map((part) => part.type));
  assert.deepEqual(parts, [['tool-call', 'tool-result'], ['text']]);
  assert.equal(await result.text, 'It is sunny in Paris');
});

test('a text answer on chat completions is one text part with the whole answer', async () => {
  const wallet = scriptedWallet(textReply('Try Piranesi.'));
  const openai = createOpenAI({ apiKey: 'aiwallet', fetch: wallet.fetch });
  const result = streamText({ model: openai.chat('gpt-anything'), prompt: 'A calm book?' });
  const steps = await result.steps;
  assert.deepEqual(steps.map((step) => step.content.map((part) => part.type)), [['text']]);
  assert.equal(await result.text, 'Try Piranesi.');
});
