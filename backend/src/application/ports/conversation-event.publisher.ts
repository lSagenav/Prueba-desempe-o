import { Conversation } from '../../domain/models/messaging.models';

export const CONVERSATION_EVENT_PUBLISHER = Symbol('CONVERSATION_EVENT_PUBLISHER');

export interface ConversationEventPublisher {
  created(conversation: Conversation, userIds: string[]): void;
}
