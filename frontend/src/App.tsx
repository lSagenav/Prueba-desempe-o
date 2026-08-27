import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch, refreshSession } from './api/client';
import { useAuth } from './auth/AuthContext';
import { ConversationList } from './components/ConversationList';
import { CopilotPanel } from './components/CopilotPanel';
import { Login } from './components/Login';
import { MessagePane } from './components/MessagePane';
import { NewConversationOverlay } from './components/NewConversationOverlay';
import { SearchOverlay } from './components/SearchOverlay';
import { UserProfile } from './components/UserProfile';
import { useMessagingSocket } from './hooks/useMessagingSocket';
import { useI18n } from './i18n';
import type { Conversation, DeletedMessage, EditedMessage, Message, MessagePage, SearchResult, SentMessage } from './types/api';

export default function App() {
  const { user, token, restoring } = useAuth(); const { t, setLocale } = useI18n();
  const [conversations, setConversations] = useState<Conversation[]>([]); const [selected, setSelected] = useState<Conversation | null>(null); const [messages, setMessages] = useState<Record<string, Message[]>>({}); const [cursors, setCursors] = useState<Record<string, number | null>>({});   const [loadingConversations, setLoadingConversations] = useState(false); const [loadingMessages, setLoadingMessages] = useState(false); const [loadingOlder, setLoadingOlder] = useState(false); const [error, setError] = useState(false); const [copilotOpen, setCopilotOpen] = useState(false); const [profileOpen, setProfileOpen] = useState(false); const [searchOpen, setSearchOpen] = useState(false); const [newConversationOpen, setNewConversationOpen] = useState(false);

  useEffect(() => { if (user?.preferredLocale) setLocale(user.preferredLocale); }, [user?.preferredLocale, setLocale]);
  const loadConversations = useCallback(async () => { setLoadingConversations(true); setError(false); try { setConversations(await apiFetch<Conversation[]>('/conversations')); } catch { setError(true); } finally { setLoadingConversations(false); } }, []);
  const newConversation = useCallback(async (targetUserId: string) => {
    try {
      const conversation = await apiFetch<Conversation>('/conversations/direct', { method: 'POST', body: JSON.stringify({ targetUserId }) });
      setConversations((current) => current.some((item) => item.id === conversation.id) ? current : [conversation, ...current]);
      setSelected(conversation);
      setNewConversationOpen(false);
    } catch { setError(true); }
  }, []);
  useEffect(() => { if (user) void loadConversations(); else { setConversations([]); setSelected(null); setMessages({}); } }, [user, loadConversations]);

  const loadMessages = useCallback(async (conversation: Conversation, older = false) => {
    older ? setLoadingOlder(true) : setLoadingMessages(true);
    try { const cursor = older ? cursors[conversation.id] : null; const query = cursor ? `?limit=30&before=${cursor}` : '?limit=30'; const page = await apiFetch<MessagePage>(`/channels/${conversation.id}/messages${query}`); const chronological = [...page.items].reverse(); setMessages((current) => ({ ...current, [conversation.id]: older ? [...chronological, ...(current[conversation.id] ?? [])] : chronological })); setCursors((current) => ({ ...current, [conversation.id]: page.nextCursor })); }
    catch { setError(true); } finally { setLoadingMessages(false); setLoadingOlder(false); }
  }, [cursors]);
  const selectConversation = useCallback((conversation: Conversation) => { setSelected(conversation); setProfileOpen(false); if (!messages[conversation.id]) void loadMessages(conversation); }, [messages, loadMessages]);

  const onCreated = useCallback((event: SentMessage) => { setMessages((current) => { const list = current[event.channelId] ?? []; if (list.some((item) => item.id === event.id)) return current; const optimisticIndex = list.findIndex((item) => item.deliveryStatus === 'pending' && item.authorId === event.authorId && item.content === event.content); const incoming: Message = { ...event, authorName: event.authorId === user?.id ? user.displayName : '', editedAt: null, deletedAt: null, isDeleted: false }; const next = [...list]; if (optimisticIndex >= 0) next[optimisticIndex] = { ...incoming, clientId: list[optimisticIndex].clientId }; else next.push(incoming); return { ...current, [event.channelId]: next }; }); void loadConversations(); }, [user, loadConversations]);
  const onEdited = useCallback((event: EditedMessage) => { setMessages((current) => ({ ...current, [event.channelId]: (current[event.channelId] ?? []).map((item) => item.id === event.id ? { ...item, content: event.content, editedAt: event.editedAt } : item) })); }, []);
  const onDeleted = useCallback((event: DeletedMessage) => { setMessages((current) => ({ ...current, [event.channelId]: (current[event.channelId] ?? []).map((item) => item.id === event.id ? { ...item, content: null, deletedAt: event.deletedAt, isDeleted: true } : item) })); }, []);
  const onConversationCreated = useCallback((conversation: Conversation) => { setConversations((current) => current.some((item) => item.id === conversation.id) ? current : [conversation, ...current]); }, []);
  const onAuthError = useCallback(() => { void refreshSession().catch(() => undefined); }, []);
  const connected = useMessagingSocket(token, useMemo(() => ({ onCreated, onEdited, onDeleted, onConversationCreated, onAuthError }), [onCreated, onEdited, onDeleted, onConversationCreated, onAuthError]));

  const send = useCallback(async (content: string, existing?: Message) => { if (!selected || !user) return; const clientId = existing?.clientId ?? crypto.randomUUID(); const optimistic: Message = existing ? { ...existing, deliveryStatus: 'pending' } : { id: clientId, clientId, sequenceNumber: Number.MAX_SAFE_INTEGER, authorId: user.id, authorName: user.displayName, content, deliveryStatus: 'pending', createdAt: new Date().toISOString(), editedAt: null, deletedAt: null, isDeleted: false }; setMessages((current) => ({ ...current, [selected.id]: existing ? (current[selected.id] ?? []).map((item) => item.clientId === clientId ? optimistic : item) : [...(current[selected.id] ?? []), optimistic] })); try { onCreated(await apiFetch<SentMessage>(`/channels/${selected.id}/messages`, { method: 'POST', body: JSON.stringify({ content }) })); } catch { setMessages((current) => ({ ...current, [selected.id]: (current[selected.id] ?? []).map((item) => item.clientId === clientId ? { ...item, deliveryStatus: 'failed' } : item) })); } }, [selected, user, onCreated]);
  const edit = useCallback(async (messageId: string, content: string) => { onEdited(await apiFetch<EditedMessage>(`/messages/${messageId}`, { method: 'PATCH', body: JSON.stringify({ content }) })); }, [onEdited]);
  const remove = useCallback(async (messageId: string) => { await apiFetch<void>(`/messages/${messageId}`, { method: 'DELETE' }); if (selected) { const deletedAt = new Date().toISOString(); setMessages((current) => ({ ...current, [selected.id]: (current[selected.id] ?? []).map((item) => item.id === messageId ? { ...item, content: null, deletedAt, isDeleted: true } : item) })); } }, [selected]);
  function selectSearch(result: SearchResult) { const conversation = conversations.find((item) => item.id === result.channelId); if (conversation) selectConversation(conversation); setSearchOpen(false); }

  if (restoring) return <main className="splash"><span className="brand-mark pulse">R</span></main>;
  if (!user) return <Login/>;
  return <main className="app-shell">
    {error && <div className="error-banner" role="alert"><span>{t('errorTitle')}</span><button onClick={() => { setError(false); void loadConversations(); }}>{t('tryAgain')}</button></div>}
    <ConversationList conversations={conversations} selectedId={selected?.id ?? null} loading={loadingConversations} onSelect={selectConversation} onSearch={() => setSearchOpen(true)} onNewConversation={() => setNewConversationOpen(true)}/>
    <MessagePane conversation={selected} messages={selected ? messages[selected.id] ?? [] : []} loading={loadingMessages} loadingOlder={loadingOlder} hasOlder={selected ? cursors[selected.id] != null : false} connected={connected} onBack={() => setSelected(null)} onLoadOlder={() => selected && void loadMessages(selected, true)} onSend={(content) => void send(content)} onRetry={(message) => void send(message.content ?? '', message)} onEdit={edit} onDelete={remove} onCopilot={() => setCopilotOpen(true)} onProfile={() => setProfileOpen((value) => !value)}/>
    <CopilotPanel open={copilotOpen} onClose={() => setCopilotOpen(false)}/><UserProfile open={profileOpen} onClose={() => setProfileOpen(false)}/><SearchOverlay open={searchOpen} onClose={() => setSearchOpen(false)} onSelect={selectSearch}/><NewConversationOverlay open={newConversationOpen} onClose={() => setNewConversationOpen(false)} onSelect={(target) => void newConversation(target.id)}/>
  </main>;
}
