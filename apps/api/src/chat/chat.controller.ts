import { Body, Controller, HttpCode, Logger, Post, UseGuards } from '@nestjs/common';
import { AuthGuard, CurrentUser, type AuthUser } from '../auth/auth.guard.js';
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

const encoder = new TextEncoder();
const sse = (event: string, data: unknown) => encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);

@Controller('chat')
@UseGuards(AuthGuard)
export class ChatController {
  private readonly logger = new Logger(ChatController.name);

  constructor(private readonly chat: ChatService) {}

  /** Server-sent events: `text` chunks as they are written, then `done`, or `error`. */
  @Post()
  @HttpCode(200)
  send(@Body({ schema: chatSchema }) body: ChatBody, @CurrentUser() user: AuthUser) {
    const chunks = this.chat.replyStream(body.history, body.message, user.id);
    const stream = new ReadableStream<Uint8Array>({
      pull: async (controller) => {
        try {
          const next = await chunks.next();
          if (next.done) {
            controller.enqueue(sse('done', {}));
            controller.close();
          } else {
            controller.enqueue(sse('text', { text: next.value }));
          }
        } catch (err) {
          this.logger.error('Chat stream failed', err instanceof Error ? err.stack : String(err));
          controller.enqueue(sse('error', { message: 'Something went wrong. Please try again.' }));
          controller.close();
        }
      },
      cancel: () => void chunks.return(undefined),
    });
    return new Response(stream, {
      headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive' },
    });
  }
}
