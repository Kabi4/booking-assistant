import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BookingController } from './booking.controller.js';
import { BookingTools } from './booking.tools.js';
import { Booking } from './entities/booking.entity.js';
import { Provider } from './entities/provider.entity.js';
import { Slot } from './entities/slot.entity.js';

@Module({
  imports: [TypeOrmModule.forFeature([Provider, Slot, Booking])],
  controllers: [BookingController],
  providers: [BookingTools],
  exports: [BookingTools],
})
export class BookingModule {}
