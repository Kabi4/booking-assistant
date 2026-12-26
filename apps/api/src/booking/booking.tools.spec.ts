import { QueryFailedError, type Repository } from 'typeorm';
import { BookingTools, TOOL_DEFINITIONS } from './booking.tools.js';
import type { Booking } from './entities/booking.entity.js';
import type { Slot } from './entities/slot.entity.js';

const SLOT_ID = '0b9f4e0e-6c1b-4f2e-8a47-2f6f1c8f9a11';
const HOUR = 3_600_000;

const openSlot = (overrides: Partial<Slot> = {}) =>
  ({
    id: SLOT_ID,
    startsAt: new Date(Date.now() + 24 * HOUR),
    endsAt: new Date(Date.now() + 25 * HOUR),
    provider: { name: 'Dr. Rao', specialty: 'GP' },
    ...overrides,
  }) as Slot;

/** A query builder whose every method returns itself and records its arguments. */
function fakeQueryBuilder(result: Slot[]) {
  const calls: { method: string; args: unknown[] }[] = [];
  const qb: object = new Proxy(
    {},
    {
      get: (_target, method: string) =>
        method === 'getMany'
          ? async () => result
          : (...args: unknown[]) => {
              calls.push({ method, args });
              return qb;
            },
    },
  );
  return {
    qb,
    calls,
    /** Every named parameter passed to any where/join call, merged. */
    params: () => Object.assign({}, ...calls.flatMap((c) => c.args.filter((a) => typeof a === 'object' && a !== null))),
    conditions: () => calls.filter((c) => c.method === 'where' || c.method === 'andWhere').map((c) => String(c.args[0])),
  };
}

function setup({ slots = [openSlot()], found = openSlot() as Slot | null } = {}) {
  const builder = fakeQueryBuilder(slots);
  const slotRepo = { createQueryBuilder: vi.fn(() => builder.qb), findOne: vi.fn().mockResolvedValue(found) };
  const bookingRepo = { insert: vi.fn().mockResolvedValue({ identifiers: [{ id: 'booking-1' }] }) };
  const tools = new BookingTools(slotRepo as unknown as Repository<Slot>, bookingRepo as unknown as Repository<Booking>);
  return { tools, builder, slotRepo, bookingRepo };
}

const pgError = (code: string) => new QueryFailedError('INSERT ...', [], Object.assign(new Error('pg error'), { code }));

describe('check_availability', () => {
  it('returns open slots with provider and local times', async () => {
    const slot = openSlot({ startsAt: new Date('2026-12-22T14:00:00Z'), endsAt: new Date('2026-12-22T14:30:00Z') });
    const { tools } = setup({ slots: [slot] });

    const result = await tools.execute('check_availability', { date: '2026-12-22' });

    expect(result).toEqual({
      ok: true,
      timezone: 'UTC',
      slots: [{ slot_id: SLOT_ID, provider: 'Dr. Rao', specialty: 'GP', starts_at: '2026-12-22 14:00', ends_at: '2026-12-22 14:30' }],
    });
  });

  it('only looks at slots with no confirmed booking', async () => {
    const { tools, builder } = setup();

    await tools.execute('check_availability', { date: '2026-12-22' });

    const join = builder.calls.find((c) => c.method === 'leftJoin');
    expect(join?.args.slice(0, 3)).toEqual(['slot.bookings', 'booking', 'booking.status = :confirmed']);
    expect(builder.conditions()).toContain('booking.id IS NULL');
  });

  it('filters by date in the booking timezone', async () => {
    const { tools, builder } = setup();

    await tools.execute('check_availability', { date: '2026-12-22' });

    expect(builder.params()).toMatchObject({ date: '2026-12-22', tz: 'UTC' });
  });

  it('binds the provider name as a parameter, never into the SQL text', async () => {
    const { tools, builder } = setup();

    await tools.execute('check_availability', { date: '2026-12-22', provider_name: "Rao'; DROP TABLE bookings;--" });

    expect(builder.conditions().join(' ')).not.toContain('DROP TABLE');
    expect(builder.params().name).toBe("%Rao'; DROP TABLE bookings;--%");
  });

  it('escapes LIKE wildcards in the provider name', async () => {
    const { tools, builder } = setup();

    await tools.execute('check_availability', { date: '2026-12-22', provider_name: '100%_sure' });

    expect(builder.params().name).toBe('%100\\%\\_sure%');
  });

  it('turns part_of_day into an hour range', async () => {
    const { tools, builder } = setup();

    await tools.execute('check_availability', { date: '2026-12-22', part_of_day: 'afternoon' });

    expect(builder.params()).toMatchObject({ from: 12, to: 17 });
  });

  it('adds no provider or hour filter when none are given', async () => {
    const { tools, builder } = setup();

    await tools.execute('check_availability', { date: '2026-12-22' });

    expect(builder.params()).not.toHaveProperty('name');
    expect(builder.params()).not.toHaveProperty('from');
  });

  it('returns at most 20 slots', async () => {
    const { tools, builder } = setup();

    await tools.execute('check_availability', { date: '2026-12-22' });

    expect(builder.calls.find((c) => c.method === 'take')?.args).toEqual([20]);
  });

  it('returns an empty list when nothing is open', async () => {
    const { tools } = setup({ slots: [] });

    await expect(tools.execute('check_availability', { date: '2026-12-22' })).resolves.toMatchObject({ ok: true, slots: [] });
  });

  it.each([
    ['a malformed date', { date: 'next Tuesday' }],
    ['a missing date', {}],
    ['an unknown part of day', { date: '2026-12-22', part_of_day: 'midnight' }],
    ['a non-object input', 'hello'],
  ])('rejects %s without touching the database', async (_label, input) => {
    const { tools, slotRepo } = setup();

    await expect(tools.execute('check_availability', input)).resolves.toMatchObject({ ok: false, error: 'invalid_input' });
    expect(slotRepo.createQueryBuilder).not.toHaveBeenCalled();
  });
});

describe('create_booking', () => {
  const input = { slot_id: SLOT_ID, customer_name: 'Asha Verma', customer_email: 'asha@example.com' };

  it('inserts the booking and returns its details', async () => {
    const slot = openSlot({ startsAt: new Date(Date.now() + 24 * HOUR) });
    const { tools, bookingRepo } = setup({ found: slot });

    const result = await tools.execute('create_booking', input, 'user-1');

    expect(result).toMatchObject({ ok: true, booking_id: 'booking-1', provider: 'Dr. Rao', timezone: 'UTC' });
    expect(bookingRepo.insert).toHaveBeenCalledWith({ slotId: SLOT_ID, userId: 'user-1', customerName: 'Asha Verma', customerEmail: 'asha@example.com' });
  });

  it('reports slot_taken when the unique constraint blocks a double-booking', async () => {
    const { tools, bookingRepo } = setup();
    bookingRepo.insert.mockRejectedValueOnce(pgError('23505'));

    await expect(tools.execute('create_booking', input)).resolves.toMatchObject({ ok: false, error: 'slot_taken' });
  });

  it('reports slot_unavailable when the slot does not exist', async () => {
    const { tools, bookingRepo } = setup({ found: null });

    await expect(tools.execute('create_booking', input)).resolves.toMatchObject({ ok: false, error: 'slot_unavailable' });
    expect(bookingRepo.insert).not.toHaveBeenCalled();
  });

  it('reports slot_unavailable when the slot is in the past', async () => {
    const { tools, bookingRepo } = setup({ found: openSlot({ startsAt: new Date(Date.now() - HOUR) }) });

    await expect(tools.execute('create_booking', input)).resolves.toMatchObject({ ok: false, error: 'slot_unavailable' });
    expect(bookingRepo.insert).not.toHaveBeenCalled();
  });

  it('reports slot_unavailable when the slot is deleted before the insert', async () => {
    const { tools, bookingRepo } = setup();
    bookingRepo.insert.mockRejectedValueOnce(pgError('23503'));

    await expect(tools.execute('create_booking', input)).resolves.toMatchObject({ ok: false, error: 'slot_unavailable' });
  });

  it('lets unexpected database errors propagate', async () => {
    const { tools, bookingRepo } = setup();
    bookingRepo.insert.mockRejectedValueOnce(pgError('08006'));

    await expect(tools.execute('create_booking', input)).rejects.toBeInstanceOf(QueryFailedError);
  });

  it.each([
    ['a slot_id that is not a uuid', { ...input, slot_id: "1'; DROP TABLE slots;--" }],
    ['an invalid email', { ...input, customer_email: 'not-an-email' }],
    ['an empty name', { ...input, customer_name: '   ' }],
    ['a missing email', { slot_id: SLOT_ID, customer_name: 'Asha' }],
  ])('rejects %s without touching the database', async (_label, bad) => {
    const { tools, slotRepo, bookingRepo } = setup();

    await expect(tools.execute('create_booking', bad)).resolves.toMatchObject({ ok: false, error: 'invalid_input' });
    expect(slotRepo.findOne).not.toHaveBeenCalled();
    expect(bookingRepo.insert).not.toHaveBeenCalled();
  });
});

describe('tool dispatch', () => {
  it('rejects tools the model invents', async () => {
    const { tools, slotRepo, bookingRepo } = setup();

    await expect(tools.execute('delete_all_bookings', {})).resolves.toMatchObject({ ok: false, error: 'unknown_tool' });
    expect(slotRepo.createQueryBuilder).not.toHaveBeenCalled();
    expect(bookingRepo.insert).not.toHaveBeenCalled();
  });

  it('exposes exactly the two tools to the model, with closed schemas', () => {
    expect(TOOL_DEFINITIONS.map((t) => t.name)).toEqual(['check_availability', 'create_booking']);
    for (const tool of TOOL_DEFINITIONS) expect(tool.input_schema.additionalProperties).toBe(false);
  });
});
