import { describe, expect, it } from 'vitest';
import { createFakeModelPort, pendingToolCalls } from './index';
import type { ModelMessage } from './index';

describe('fake model port', () => {
  it('returns scripted responses in order', async () => {
    const model = createFakeModelPort({
      turns: [
        { response: { text: 'one', finishReason: 'stop' } },
        { response: { text: 'two', finishReason: 'stop' } },
      ],
    });
    const ac = new AbortController();
    expect(
      (await model.generate({ modelRef: 'x', messages: [] }, ac.signal)).text,
    ).toBe('one');
    expect(
      (await model.generate({ modelRef: 'x', messages: [] }, ac.signal)).text,
    ).toBe('two');
    expect(model.calls).toHaveLength(2);
  });

  it('honors abort', async () => {
    const ac = new AbortController();
    ac.abort();
    const model = createFakeModelPort();
    const res = await model.generate(
      { modelRef: 'x', messages: [] },
      ac.signal,
    );
    expect(res.finishReason).toBe('cancelled');
  });
});

describe('pendingToolCalls', () => {
  it('detects unanswered tool calls', () => {
    const msgs: ModelMessage[] = [
      {
        role: 'assistant',
        content: '',
        toolCalls: [{ id: 'a', capabilityId: 'c', input: {} }],
      },
    ];
    expect(pendingToolCalls(msgs)).toBe(true);
    msgs.push({ role: 'tool', toolCallId: 'a', content: '{}' });
    expect(pendingToolCalls(msgs)).toBe(false);
  });
});
