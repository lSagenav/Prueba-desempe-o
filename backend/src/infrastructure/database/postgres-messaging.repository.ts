import { Injectable } from '@nestjs/common';
import { MessagingRepository } from '../../application/ports/messaging.repository';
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
import { PostgresService } from './postgres.service';

type DbRow = Record<string, unknown>;

@Injectable()
export class PostgresMessagingRepository implements MessagingRepository {
  constructor(private readonly database: PostgresService) {}

  async searchUsers(actorId: string, query: string, limit: number): Promise<UserSearchResult[]> {
    return this.database.withActor(actorId, async (client) => {
      const { rows } = await client.query<DbRow>(
        'select * from rw_search_users($1::text, $2::integer)',
        [query, limit],
      );
      return rows.map((row) => ({
        id: String(row.rw_user_id),
        email: String(row.rw_email),
        displayName: String(row.rw_display_name),
        jobTitle: String(row.rw_job_title),
      }));
    });
  }

  async openDirectConversation(actorId: string, targetUserId: string): Promise<Conversation> {
    return this.database.withActor(actorId, async (client) => {
      const { rows } = await client.query<DbRow>(
        'select * from rw_open_direct_channel($1::uuid)',
        [targetUserId],
      );
      const channelId = String(PostgresService.first(rows, 'direct conversation').rw_channel_id);
      const conversation = await client.query<DbRow>(
        'select * from rw_user_conversations where rw_channel_id = $1::uuid',
        [channelId],
      );
      return mapConversation(PostgresService.first(conversation.rows, 'direct conversation'));
    });
  }

  async getConversations(actorId: string): Promise<Conversation[]> {
    return this.database.withActor(actorId, async (client) => {
      const { rows } = await client.query<DbRow>(`
        select *
        from rw_user_conversations
        order by rw_last_message_at desc nulls last, rw_channel_id
      `);
      return rows.map(mapConversation);
    });
  }

  async getHistory(
    actorId: string,
    channelId: string,
    limit: number,
    before: number | null,
  ): Promise<MessagePage> {
    return this.database.withActor(actorId, async (client) => {
      const { rows } = await client.query<DbRow>(
        'select * from rw_get_channel_history($1::uuid, $2::integer, $3::bigint)',
        [channelId, limit, before],
      );
      const items = rows.map((row) => ({
        id: String(row.rw_message_id),
        sequenceNumber: Number(row.rw_sequence_number),
        authorId: String(row.rw_author_id),
        authorName: String(row.rw_author_name),
        content: nullableString(row.rw_content),
        deliveryStatus: row.rw_delivery_status as 'pending' | 'sent' | 'failed',
        createdAt: new Date(String(row.rw_created_at)),
        editedAt: nullableDate(row.rw_edited_at),
        deletedAt: nullableDate(row.rw_deleted_at),
        isDeleted: Boolean(row.rw_is_deleted),
      }));
      return { items, nextCursor: items.length === limit ? items.at(-1)!.sequenceNumber : null };
    });
  }

  async searchMessages(actorId: string, query: string, limit: number) {
    return this.database.withActor(actorId, async (client): Promise<MessageSearchResult[]> => {
      const { rows } = await client.query<DbRow>(
        'select * from rw_search_messages($1::text, $2::integer)',
        [query, limit],
      );
      return rows.map((row) => ({
        messageId: String(row.rw_message_id),
        channelId: String(row.rw_channel_id),
        sequenceNumber: Number(row.rw_sequence_number),
        authorName: String(row.rw_author_name),
        highlightedContent: String(row.rw_highlighted_content),
        rank: Number(row.rw_rank),
        createdAt: new Date(String(row.rw_created_at)),
      }));
    });
  }

  async getAiUsage(actorId: string): Promise<AiUsage> {
    return this.database.withActor(actorId, async (client) => {
      const { rows } = await client.query<DbRow>('select * from rw_get_ai_usage()');
      const row = PostgresService.first(rows, 'AI usage');
      return {
        userId: String(row.rw_user_id),
        displayName: String(row.rw_display_name),
        interactionCount: Number(row.rw_interaction_count),
        inputTokens: Number(row.rw_input_tokens),
        outputTokens: Number(row.rw_output_tokens),
        totalTokens: Number(row.rw_total_tokens),
      };
    });
  }

  async sendMessage(actorId: string, channelId: string, content: string): Promise<SentMessage> {
    return this.database.withActor(actorId, async (client) => {
      const { rows } = await client.query<DbRow>(
        'select * from rw_send_message($1::uuid, $2::text)',
        [channelId, content],
      );
      const row = PostgresService.first(rows, 'sent message');
      return {
        id: String(row.rw_message_id),
        channelId,
        authorId: actorId,
        content,
        sequenceNumber: Number(row.rw_sequence_number),
        deliveryStatus: 'sent',
        createdAt: new Date(String(row.rw_created_at)),
      };
    });
  }

  async editMessage(actorId: string, messageId: string, content: string): Promise<EditedMessage> {
    return this.database.withActor(actorId, async (client) => {
      const { rows } = await client.query<DbRow>(
        'select * from rw_edit_message($1::uuid, $2::text)',
        [messageId, content],
      );
      const channelResult = await client.query<{ rw_channel_id: string }>(
        'select rw_channel_id from rw_messages where rw_message_id = $1::uuid',
        [messageId],
      );
      const row = PostgresService.first(rows, 'edited message');
      return {
        id: String(row.rw_message_id),
        channelId: PostgresService.first(channelResult.rows, 'message channel').rw_channel_id,
        content,
        versionNumber: Number(row.rw_version_number),
        editedAt: new Date(String(row.rw_edited_at)),
      };
    });
  }

  async deleteMessage(actorId: string, messageId: string): Promise<DeletedMessage> {
    return this.database.withActor(actorId, async (client) => {
      const { rows } = await client.query<{ rw_deleted_at: Date }>(
        'select rw_delete_message($1::uuid) as rw_deleted_at',
        [messageId],
      );
      const channelResult = await client.query<{ rw_channel_id: string }>(
        'select rw_channel_id from rw_messages where rw_message_id = $1::uuid',
        [messageId],
      );
      return {
        id: messageId,
        channelId: PostgresService.first(channelResult.rows, 'message channel').rw_channel_id,
        deletedAt: new Date(PostgresService.first(rows, 'deleted message').rw_deleted_at),
      };
    });
  }
}

function mapConversation(row: DbRow): Conversation {
  return {
    id: String(row.rw_channel_id),
    type: row.rw_channel_type as Conversation['type'],
    displayName: String(row.rw_display_name),
    archivedAt: nullableDate(row.rw_archived_at),
    lastMessageId: nullableString(row.rw_last_message_id),
    lastMessageContent: nullableString(row.rw_last_message_content),
    lastMessageAt: nullableDate(row.rw_last_message_at),
    unreadCount: Number(row.rw_unread_count),
  };
}

function nullableString(value: unknown): string | null {
  return value == null ? null : String(value);
}

function nullableDate(value: unknown): Date | null {
  return value == null ? null : new Date(String(value));
}
