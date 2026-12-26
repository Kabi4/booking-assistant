import { Controller, Get, UseGuards } from '@nestjs/common';
import { AuthGuard, CurrentUser, type AuthUser } from '../auth/auth.guard.js';
import { BookingTools } from './booking.tools.js';

@Controller('bookings')
@UseGuards(AuthGuard)
export class BookingController {
  constructor(private readonly tools: BookingTools) {}

  @Get()
  async mine(@CurrentUser() user: AuthUser) {
    return { timezone: process.env.BOOKING_TIMEZONE ?? 'UTC', bookings: await this.tools.listForUser(user.id) };
  }
}
