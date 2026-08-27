import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { MessageEventPublisher } from '../../application/ports/message-event.publisher';
import { DeletedMessage, EditedMessage, SentMessage } from '../../domain/models/messaging.models';

export const REALTIME_EVENTS = {
  created: 'message.created',
  edited: 'message.edited',
  deleted: 'message.deleted',
} as const;

@Injectable()
export class NestMessageEventPublisher implements MessageEventPublisher {
  constructor(private readonly events: EventEmitter2) {}

  created(message: SentMessage): void {
    this.events.emit(REALTIME_EVENTS.created, message);
  }

  edited(message: EditedMessage): void {
    this.events.emit(REALTIME_EVENTS.edited, message);
  }

  deleted(message: DeletedMessage): void {
    this.events.emit(REALTIME_EVENTS.deleted, message);
  }
}
