import { Module } from '@nestjs/common';
import Anthropic from '@anthropic-ai/sdk';
import { BookingModule } from '../booking/booking.module.js';
import { ChatController } from './chat.controller.js';
import { ANTHROPIC, ChatService } from './chat.service.js';

@Module({
  imports: [BookingModule],
  controllers: [ChatController],
  providers: [{ provide: ANTHROPIC, useFactory: () => new Anthropic() }, ChatService],
})
export class ChatModule {}
