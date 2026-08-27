import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { API_URL } from '../api/client';
import type { Conversation, DeletedMessage, EditedMessage, SentMessage } from '../types/api';

interface Handlers { onCreated: (message: SentMessage) => void; onEdited: (message: EditedMessage) => void; onDeleted: (message: DeletedMessage) => void; onConversationCreated: (conversation: Conversation) => void; onAuthError: () => void }
export function useMessagingSocket(token: string | null, handlers: Handlers) {
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    if (!token) return;
    const socket = io(`${API_URL}/messaging`, { auth: { token }, transports: ['websocket', 'polling'] });
    socket.on('connect', () => setConnected(true)); socket.on('disconnect', () => setConnected(false));
    socket.on('message.created', handlers.onCreated); socket.on('message.edited', handlers.onEdited); socket.on('message.deleted', handlers.onDeleted); socket.on('conversation.created', handlers.onConversationCreated); socket.on('auth.error', handlers.onAuthError);
    return () => { socket.disconnect(); };
  }, [token, handlers.onCreated, handlers.onEdited, handlers.onDeleted, handlers.onConversationCreated, handlers.onAuthError]);
  return connected;
}
