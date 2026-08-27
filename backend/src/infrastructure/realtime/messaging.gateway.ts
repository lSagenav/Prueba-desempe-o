import { Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { OnGatewayConnection, OnGatewayDisconnect, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { DeletedMessage, EditedMessage, SentMessage } from '../../domain/models/messaging.models';
import { JwtTokenService } from '../auth/jwt-token.service';
import { PostgresMessagingRepository } from '../database/postgres-messaging.repository';
import { REALTIME_EVENTS } from './nest-message-event.publisher';
import { CONVERSATION_EVENTS } from './nest-conversation-event.publisher';

interface SocketData {
  userId?: string;
  expiresTimer?: NodeJS.Timeout;
}

interface ConversationCreatedEvent {
  conversation: import('../../domain/models/messaging.models').Conversation;
  userIds: string[];
}

@WebSocketGateway({
  namespace: '/messaging',
  cors: {
    origin: (process.env.FRONTEND_URL ?? 'http://localhost:5173')
      .split(',')
      .map((origin) => origin.trim()),
    credentials: true,
  },
})
export class MessagingGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(MessagingGateway.name);

  @WebSocketServer()
  private readonly server!: Server;

  constructor(
    private readonly tokens: JwtTokenService,
    private readonly messages: PostgresMessagingRepository,
  ) {}

  async handleConnection(socket: Socket<Record<string, never>, Record<string, (...args: any[]) => void>, Record<string, never>, SocketData>): Promise<void> {
    try {
      const token = socket.handshake.auth?.token;
      if (typeof token !== 'string' || !token) throw new Error('Access token is required');

      const claims = await this.tokens.verifyAccess(token);
      const conversations = await this.messages.getConversations(claims.sub);
      const rooms = conversations.map((conversation) => room(conversation.id));
      if (rooms.length) await socket.join(rooms);

      socket.data.userId = claims.sub;
      if (claims.exp) {
        const remaining = Math.max(0, claims.exp * 1000 - Date.now());
        socket.data.expiresTimer = setTimeout(() => socket.disconnect(true), remaining);
      }

      socket.emit('session.ready', {
        userId: claims.sub,
        channelIds: conversations.map((conversation) => conversation.id),
      });
    } catch {
      socket.emit('auth.error', { code: 'INVALID_ACCESS_TOKEN' });
      socket.disconnect(true);
    }
  }

  handleDisconnect(socket: Socket<Record<string, never>, Record<string, (...args: any[]) => void>, Record<string, never>, SocketData>): void {
    if (socket.data.expiresTimer) clearTimeout(socket.data.expiresTimer);
    if (socket.data.userId) this.logger.debug(`Realtime disconnected: ${socket.data.userId}`);
  }

  @OnEvent(REALTIME_EVENTS.created)
  onCreated(message: SentMessage): void {
    this.server.to(room(message.channelId)).emit(REALTIME_EVENTS.created, message);
  }

  @OnEvent(REALTIME_EVENTS.edited)
  onEdited(message: EditedMessage): void {
    this.server.to(room(message.channelId)).emit(REALTIME_EVENTS.edited, message);
  }

  @OnEvent(REALTIME_EVENTS.deleted)
  onDeleted(message: DeletedMessage): void {
    this.server.to(room(message.channelId)).emit(REALTIME_EVENTS.deleted, message);
  }

  @OnEvent(CONVERSATION_EVENTS.created)
  onConversationCreated(event: ConversationCreatedEvent): void {
    for (const socket of this.server.sockets.sockets.values()) {
      if (!event.userIds.includes(socket.data.userId ?? '')) {
        continue;
      }
      void socket.join(room(event.conversation.id));
      socket.emit(CONVERSATION_EVENTS.created, event.conversation);
    }
  }

}

function room(channelId: string): string {
  return `channel:${channelId}`;
}
