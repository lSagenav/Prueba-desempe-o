import {
  AiUsage,
  Conversation,
  DeletedMessage,
  EditedMessage,
  MessagePage,
  MessageSearchResult,
  SentMessage,
  UserSearchResult,
} from '../../domain/models/messaging.models';

export const MESSAGING_REPOSITORY = Symbol('MESSAGING_REPOSITORY');

export interface MessagingRepository {
  getConversations(actorId: string): Promise<Conversation[]>;
  searchUsers(actorId: string, query: string, limit: number): Promise<UserSearchResult[]>;
  openDirectConversation(actorId: string, targetUserId: string): Promise<Conversation>;
  getHistory(
    actorId: string,
    channelId: string,
    limit: number,
    before: number | null,
  ): Promise<MessagePage>;
  searchMessages(
    actorId: string,
    query: string,
    limit: number,
  ): Promise<MessageSearchResult[]>;
  getAiUsage(actorId: string): Promise<AiUsage>;
  sendMessage(actorId: string, channelId: string, content: string): Promise<SentMessage>;
  editMessage(actorId: string, messageId: string, content: string): Promise<EditedMessage>;
  deleteMessage(actorId: string, messageId: string): Promise<DeletedMessage>;
}
