export type Locale = 'es' | 'en';

export interface User {
  id: string;
  email: string;
  displayName: string;
  jobTitle: string;
  preferredLocale: Locale;
}

export interface AuthResponse {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  user: User;
}

export interface Conversation {
  id: string;
  type: 'direct' | 'group';
  displayName: string;
  archivedAt: string | null;
  lastMessageId: string | null;
  lastMessageContent: string | null;
  lastMessageAt: string | null;
  unreadCount: number;
}

export type DeliveryStatus = 'pending' | 'sent' | 'failed';

export interface Message {
  id: string;
  sequenceNumber: number;
  authorId: string;
  authorName: string;
  content: string | null;
  deliveryStatus: DeliveryStatus;
  createdAt: string;
  editedAt: string | null;
  deletedAt: string | null;
  isDeleted: boolean;
  clientId?: string;
}

export interface MessagePage {
  items: Message[];
  nextCursor: number | null;
}

export interface SentMessage {
  id: string;
  channelId: string;
  authorId: string;
  content: string;
  sequenceNumber: number;
  deliveryStatus: 'sent';
  createdAt: string;
}

export interface EditedMessage {
  id: string;
  channelId: string;
  content: string;
  versionNumber: number;
  editedAt: string;
}

export interface DeletedMessage {
  id: string;
  channelId: string;
  deletedAt: string;
}

export interface SearchResult {
  messageId: string;
  channelId: string;
  sequenceNumber: number;
  authorName: string;
  highlightedContent: string;
  rank: number;
  createdAt: string;
}

export interface ApiErrorBody {
  statusCode?: number;
  code?: string;
  message?: string | string[];
  correlationId?: string;
}

export type CopilotOutcome = 'answered' | 'insufficient_context' | 'forbidden' | 'out_of_scope';
export interface CopilotCitation { messageId: string; channelId: string; authorName: string; excerpt: string; createdAt: string; similarity: number; rank: number }
export interface CopilotResponse { interactionId: string; outcome: CopilotOutcome; answer: string | null; citations: CopilotCitation[] }
