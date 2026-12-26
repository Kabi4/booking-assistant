import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import { QueryFailedError, Repository } from 'typeorm';
import { Booking } from './entities/booking.entity.js';
import { Slot } from './entities/slot.entity.js';

export const BOOKING_TIMEZONE = process.env.BOOKING_TIMEZONE ?? 'UTC';

const PARTS_OF_DAY = {
  morning: [0, 12],
  afternoon: [12, 17],
  evening: [17, 24],
} as const;

export const checkAvailabilitySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date must be YYYY-MM-DD'),
  provider_name: z.string().trim().min(1).max(100).optional(),
  part_of_day: z.enum(['morning', 'afternoon', 'evening']).optional(),
});

export const createBookingSchema = z.object({
  slot_id: z.uuid(),
  customer_name: z.string().trim().min(1).max(100),
  customer_email: z.email().max(200),
});

export type ToolResult = { ok: true; [key: string]: unknown } | { ok: false; error: string; message: string };

/** Tool definitions sent to the LLM. Names and schemas are the only contract it sees. */
function inputSchema(schema: z.ZodType): Anthropic.Beta.BetaTool.InputSchema {
  const { $schema: _omit, ...json } = z.toJSONSchema(schema, { io: 'input' });
  return { ...json, additionalProperties: false } as Anthropic.Beta.BetaTool.InputSchema;
}

export const TOOL_DEFINITIONS: Anthropic.Beta.BetaTool[] = [
  {
    name: 'check_availability',
    description:
      'List open appointment slots on one date, optionally for one provider and part of the day. ' +
      'Returns at most 20 slots with slot_id, provider, and local start/end time. Call this before offering times.',
    input_schema: inputSchema(checkAvailabilitySchema),
  },
  {
    name: 'create_booking',
    description:
      'Book one slot returned by check_availability. Only call after the customer has chosen a specific slot ' +
      'and given their name and email. Fails if the slot was taken in the meantime.',
    input_schema: inputSchema(createBookingSchema),
  },
];

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

const MAX_SLOTS = 20;

/** "2026-12-22 14:00" in the booking timezone. */
export function formatLocal(date: Date): string {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: BOOKING_TIMEZONE,
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(date);
}

const isPgError = (err: unknown, code: string) =>
  err instanceof QueryFailedError && (err.driverError as { code?: string } | undefined)?.code === code;

@Injectable()
export class BookingTools {
  constructor(
    @InjectRepository(Slot) private readonly slots: Repository<Slot>,
    @InjectRepository(Booking) private readonly bookings: Repository<Booking>,
  ) {}

  async checkAvailability(input: z.infer<typeof checkAvailabilitySchema>): Promise<ToolResult> {
    const startsAtLocal = 'slot.startsAt AT TIME ZONE :tz';
    const query = this.slots
      .createQueryBuilder('slot')
      .innerJoinAndSelect('slot.provider', 'provider')
      // Left join to confirmed bookings only; a slot with no match is still open.
      .leftJoin('slot.bookings', 'booking', 'booking.status = :confirmed', { confirmed: 'confirmed' })
      .where('booking.id IS NULL')
      .andWhere('slot.startsAt > now()')
      .andWhere(`CAST(${startsAtLocal} AS date) = CAST(:date AS date)`, { date: input.date, tz: BOOKING_TIMEZONE });

    if (input.provider_name) {
      query.andWhere('provider.name ILIKE :name', { name: `%${escapeLike(input.provider_name)}%` });
    }
    if (input.part_of_day) {
      const [from, to] = PARTS_OF_DAY[input.part_of_day];
      query.andWhere(`EXTRACT(HOUR FROM ${startsAtLocal}) >= :from AND EXTRACT(HOUR FROM ${startsAtLocal}) < :to`, { from, to });
    }

    const found = await query.orderBy('slot.startsAt').addOrderBy('provider.name').take(MAX_SLOTS).getMany();
    return {
      ok: true,
      timezone: BOOKING_TIMEZONE,
      slots: found.map((slot) => ({
        slot_id: slot.id,
        provider: slot.provider.name,
        specialty: slot.provider.specialty,
        starts_at: formatLocal(slot.startsAt),
        ends_at: formatLocal(slot.endsAt),
      })),
    };
  }

  async createBooking(input: z.infer<typeof createBookingSchema>, userId: string | null = null): Promise<ToolResult> {
    const slot = await this.slots.findOne({ where: { id: input.slot_id }, relations: { provider: true } });
    if (!slot || slot.startsAt <= new Date()) {
      return { ok: false, error: 'slot_unavailable', message: 'That slot does not exist or is in the past.' };
    }

    try {
      const { identifiers } = await this.bookings.insert({
        slotId: slot.id,
        userId,
        customerName: input.customer_name,
        customerEmail: input.customer_email,
      });
      return {
        ok: true,
        timezone: BOOKING_TIMEZONE,
        booking_id: identifiers[0].id,
        provider: slot.provider.name,
        starts_at: formatLocal(slot.startsAt),
      };
    } catch (err) {
      // 23505 = unique_violation: bookings_one_confirmed_per_slot caught a double-booking.
      if (isPgError(err, '23505')) {
        return { ok: false, error: 'slot_taken', message: 'Someone else just booked that slot. Offer other times.' };
      }
      // 23503 = foreign_key_violation: the slot was deleted after we loaded it.
      if (isPgError(err, '23503')) {
        return { ok: false, error: 'slot_unavailable', message: 'That slot does not exist or is in the past.' };
      }
      throw err;
    }
  }

  /** The signed-in user's bookings, latest appointment first. */
  async listForUser(userId: string) {
    const rows = await this.bookings.find({
      where: { userId },
      relations: { slot: { provider: true } },
      order: { slot: { startsAt: 'DESC' } },
    });
    return rows.map((b) => ({
      id: b.id,
      status: b.status,
      provider: b.slot.provider.name,
      specialty: b.slot.provider.specialty,
      starts_at: b.slot.startsAt.toISOString(),
      ends_at: b.slot.endsAt.toISOString(),
      customer_name: b.customerName,
    }));
  }

  /** Entry point for the LLM: validates untrusted tool input, then runs the matching tool. */
  async execute(name: string, rawInput: unknown, userId: string | null = null): Promise<ToolResult> {
    if (name === 'check_availability') {
      const parsed = checkAvailabilitySchema.safeParse(rawInput);
      return parsed.success ? this.checkAvailability(parsed.data) : invalid(parsed.error);
    }
    if (name === 'create_booking') {
      const parsed = createBookingSchema.safeParse(rawInput);
      return parsed.success ? this.createBooking(parsed.data, userId) : invalid(parsed.error);
    }
    return { ok: false, error: 'unknown_tool', message: `No tool named ${name}.` };
  }
}

function invalid(error: z.ZodError): ToolResult {
  return { ok: false, error: 'invalid_input', message: z.prettifyError(error) };
}
