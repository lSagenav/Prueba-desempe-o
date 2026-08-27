export interface Conversation {
  id: string;
  type: 'direct' | 'group';
  displayName: string;
  archivedAt: Date | null;
  lastMessageId: string | null;
  lastMessageContent: string | null;
  lastMessageAt: Date | null;
  unreadCount: number;
}

export interface UserSearchResult {
  id: string;
  email: string;
  displayName: string;
  jobTitle: string;
}

export interface Message {
  id: string;
  sequenceNumber: number;
  authorId: string;
  authorName: string;
  content: string | null;
  deliveryStatus: 'pending' | 'sent' | 'failed';
  createdAt: Date;
  editedAt: Date | null;
  deletedAt: Date | null;
  isDeleted: boolean;
}

export interface MessagePage {
  items: Message[];
  nextCursor: number | null;
}

export interface MessageSearchResult {
  messageId: string;
  channelId: string;
  sequenceNumber: number;
  authorName: string;
  highlightedContent: string;
  rank: number;
  createdAt: Date;
}

export interface AiUsage {
  userId: string;
  displayName: string;
  interactionCount: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
}

export interface SentMessage {
  id: string;
  channelId: string;
  authorId: string;
  content: string;
  sequenceNumber: number;
  deliveryStatus: 'sent';
  createdAt: Date;
}

export interface EditedMessage {
  id: string;
  channelId: string;
  content: string;
  versionNumber: number;
  editedAt: Date;
}

export interface DeletedMessage {
  id: string;
  channelId: string;
  deletedAt: Date;
}
