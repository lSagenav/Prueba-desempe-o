import { DeletedMessage, EditedMessage, SentMessage } from '../../domain/models/messaging.models';

export const MESSAGE_EVENT_PUBLISHER = Symbol('MESSAGE_EVENT_PUBLISHER');

export interface MessageEventPublisher {
  created(message: SentMessage): void;
  edited(message: EditedMessage): void;
  deleted(message: DeletedMessage): void;
}
