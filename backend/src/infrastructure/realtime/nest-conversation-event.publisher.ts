import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ConversationEventPublisher } from '../../application/ports/conversation-event.publisher';
import { Conversation } from '../../domain/models/messaging.models';

export const CONVERSATION_EVENTS = { created: 'conversation.created' } as const;

@Injectable()
export class NestConversationEventPublisher implements ConversationEventPublisher {
  constructor(private readonly events: EventEmitter2) {}

  created(conversation: Conversation, userIds: string[]): void {
    this.events.emit(CONVERSATION_EVENTS.created, { conversation, userIds });
  }
}
