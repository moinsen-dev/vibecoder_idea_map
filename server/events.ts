import type { Response } from 'express';
import type { IdeaDatabase, PublicationEvent } from './database.js';

function writeEvent(response: Response, event: PublicationEvent): void {
  response.write(`id: ${event.id}\n`);
  response.write(`event: ${event.type}\n`);
  response.write(`data: ${JSON.stringify(event.data)}\n\n`);
  response.flush?.();
}

export class EventStream {
  private readonly clients = new Set<Response>();

  constructor(private readonly database: IdeaDatabase) {}

  connect(response: Response, lastEventId: number): () => void {
    response.status(200);
    response.set({
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    response.flushHeaders();
    for (const event of this.database.eventsAfter(lastEventId)) writeEvent(response, event);
    response.write(': connected\n\n');
    this.clients.add(response);
    const heartbeat = setInterval(() => {
      if (!response.writableEnded) response.write(': heartbeat\n\n');
    }, 20_000);
    return () => {
      clearInterval(heartbeat);
      this.clients.delete(response);
    };
  }

  publish(event: PublicationEvent): void {
    for (const response of this.clients) {
      if (!response.writableEnded) writeEvent(response, event);
    }
  }

  close(): void {
    for (const response of this.clients) response.end();
    this.clients.clear();
  }
}
