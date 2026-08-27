import { InvalidInputError } from '../../domain/errors/application.error';
import { MessageEventPublisher } from '../ports/message-event.publisher';
import { ConversationEventPublisher } from '../ports/conversation-event.publisher';
import { MessagingRepository } from '../ports/messaging.repository';

export class GetConversationsUseCase {
  constructor(private readonly repository: MessagingRepository) {}
  execute(actorId: string) {
    return this.repository.getConversations(actorId);
  }
}

export class SearchUsersUseCase {
  constructor(private readonly repository: MessagingRepository) {}
  execute(actorId: string, query: string, limit: number) {
    return this.repository.searchUsers(actorId, query.trim(), limit);
  }
}

export class OpenDirectConversationUseCase {
  constructor(
    private readonly repository: MessagingRepository,
    private readonly events: ConversationEventPublisher,
  ) {}
  async execute(actorId: string, targetUserId: string) {
    if (actorId === targetUserId) throw new InvalidInputError('You cannot start a conversation with yourself');
    const conversation = await this.repository.openDirectConversation(actorId, targetUserId);
    this.events.created(conversation, [actorId, targetUserId]);
    return conversation;
  }
}

export class GetHistoryUseCase {
  constructor(private readonly repository: MessagingRepository) {}
  execute(actorId: string, channelId: string, limit: number, before: number | null) {
    return this.repository.getHistory(actorId, channelId, limit, before);
  }
}

export class SearchMessagesUseCase {
  constructor(private readonly repository: MessagingRepository) {}
  execute(actorId: string, query: string, limit: number) {
    if (!query.trim()) throw new InvalidInputError('Search query is required');
    return this.repository.searchMessages(actorId, query.trim(), limit);
  }
}

export class GetAiUsageUseCase {
  constructor(private readonly repository: MessagingRepository) {}
  execute(actorId: string) {
    return this.repository.getAiUsage(actorId);
  }
}

export class SendMessageUseCase {
  constructor(
    private readonly repository: MessagingRepository,
    private readonly events: MessageEventPublisher,
  ) {}
  async execute(actorId: string, channelId: string, content: string) {
    if (!content.trim()) throw new InvalidInputError('Message content is required');
    const message = await this.repository.sendMessage(actorId, channelId, content.trim());
    this.events.created(message);
    return message;
  }
}

export class EditMessageUseCase {
  constructor(
    private readonly repository: MessagingRepository,
    private readonly events: MessageEventPublisher,
  ) {}
  async execute(actorId: string, messageId: string, content: string) {
    if (!content.trim()) throw new InvalidInputError('Message content is required');
    const message = await this.repository.editMessage(actorId, messageId, content.trim());
    this.events.edited(message);
    return message;
  }
}

export class DeleteMessageUseCase {
  constructor(
    private readonly repository: MessagingRepository,
    private readonly events: MessageEventPublisher,
  ) {}
  async execute(actorId: string, messageId: string) {
    const message = await this.repository.deleteMessage(actorId, messageId);
    this.events.deleted(message);
  }
}
