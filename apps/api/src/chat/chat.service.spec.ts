import type Anthropic from '@anthropic-ai/sdk';
import type { BookingTools } from '../booking/booking.tools.js';
import { ChatService, MAX_TOOL_ROUNDS } from './chat.service.js';

const text = (t: string) => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: t }] });
const toolUse = (id: string, name: string, input: unknown) => ({
  stop_reason: 'tool_use',
  content: [{ type: 'tool_use', id, name, input }],
});

type FakeMessage = { stop_reason: string; content: { type: string; text?: string }[] };
// Mimics the SDK stream: async-iterable text deltas plus finalMessage().
function fakeStream(message: FakeMessage) {
  return {
    async *[Symbol.asyncIterator]() {
      for (const b of message.content) {
        if (b.type === 'text') yield { type: 'content_block_delta', delta: { type: 'text_delta', text: b.text } };
      }
    },
    finalMessage: async () => message,
  };
}

function setup(responses: unknown[]) {
  const create = vi.fn();
  for (const r of responses) create.mockReturnValueOnce(fakeStream(r as FakeMessage));
  const execute = vi.fn().mockResolvedValue({ ok: true, slots: [] });
  const service = new ChatService({ beta: { messages: { stream: create } } } as unknown as Anthropic, { execute } as unknown as BookingTools);
  return { service, create, execute };
}

describe('ChatService tool loop', () => {
  it('runs the tool the model asks for and sends the result back', async () => {
    const { service, create, execute } = setup([
      toolUse('t1', 'check_availability', { date: '2026-12-22' }),
      text('Dr. Rao is free at 14:00.'),
    ]);

    const reply = await service.reply([], 'Any slots on the 22nd?', 'user-1');

    expect(reply).toBe('Dr. Rao is free at 14:00.');
    expect(execute).toHaveBeenCalledWith('check_availability', { date: '2026-12-22' }, 'user-1');
    const secondCall = create.mock.calls[1][0];
    expect(secondCall.messages.at(-1)).toEqual({
      role: 'user',
      content: [{ type: 'tool_result', tool_use_id: 't1', content: '{"ok":true,"slots":[]}', is_error: false }],
    });
  });

  it('can chain check_availability into create_booking', async () => {
    const { service, execute } = setup([
      toolUse('t1', 'check_availability', { date: '2026-12-22' }),
      toolUse('t2', 'create_booking', { slot_id: 's', customer_name: 'A', customer_email: 'a@x.com' }),
      text('Booked!'),
    ]);

    await expect(service.reply([], 'book it')).resolves.toBe('Booked!');
    expect(execute.mock.calls.map((c) => c[0])).toEqual(['check_availability', 'create_booking']);
  });

  it('returns a failing tool as an error result instead of crashing the chat', async () => {
    const { service, create, execute } = setup([toolUse('t1', 'create_booking', {}), text('Sorry, try again.')]);
    execute.mockRejectedValueOnce(new Error('connection lost'));

    await expect(service.reply([], 'book')).resolves.toBe('Sorry, try again.');
    const result = create.mock.calls[1][0].messages.at(-1).content[0];
    expect(result.is_error).toBe(true);
    expect(result.content).not.toContain('connection lost');
  });

  it('stops after the maximum number of tool rounds', async () => {
    const { service, create } = setup(Array.from({ length: MAX_TOOL_ROUNDS }, (_, i) => toolUse(`t${i}`, 'check_availability', {})));

    await expect(service.reply([], 'loop')).resolves.toMatch(/too many steps/);
    expect(create).toHaveBeenCalledTimes(MAX_TOOL_ROUNDS);
  });

  it('does not let the model run tools on a refusal', async () => {
    const { service, execute } = setup([{ stop_reason: 'refusal', content: [] }]);

    await expect(service.reply([], 'hi')).resolves.toMatch(/can't help/);
    expect(execute).not.toHaveBeenCalled();
  });
});
