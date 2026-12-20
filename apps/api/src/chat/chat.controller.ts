import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { z } from 'zod';
import { ChatService } from './chat.service.js';

// Client history is plain text only: tool_use / tool_result blocks never come from the browser.
export const chatSchema = z.object({
  message: z.string().trim().min(1).max(2000),
  history: z
    .array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().max(4000) }))
    .max(40)
    .default([]),
});
export type ChatBody = z.infer<typeof chatSchema>;

@Controller('chat')
export class ChatController {
  constructor(private readonly chat: ChatService) {}

  @Post()
  @HttpCode(200)
  async send(@Body({ schema: chatSchema }) body: ChatBody) {
    return { reply: await this.chat.reply(body.history, body.message) };
  }
}
