import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n';
import type { Conversation, Message } from '../types/api';
import { MessageComposer } from './MessageComposer';

interface Props { conversation: Conversation | null; messages: Message[]; loading: boolean; loadingOlder: boolean; hasOlder: boolean; connected: boolean; onBack: () => void; onLoadOlder: () => void; onSend: (content: string) => void; onRetry: (message: Message) => void; onEdit: (messageId: string, content: string) => Promise<void>; onDelete: (messageId: string) => Promise<void>; onCopilot: () => void; onProfile: () => void }
export function MessagePane(props: Props) {
  const { user } = useAuth(); const { t, locale } = useI18n(); const scrollRef = useRef<HTMLDivElement>(null); const bottomRef = useRef<HTMLDivElement>(null); const previousHeight = useRef<number | null>(null); const previousConversation = useRef<string | null>(null); const [editingId, setEditingId] = useState<string | null>(null); const [editText, setEditText] = useState('');

  useLayoutEffect(() => { const node = scrollRef.current; if (node && previousHeight.current !== null) { node.scrollTop += node.scrollHeight - previousHeight.current; previousHeight.current = null; } }, [props.messages.length]);
  useEffect(() => { if (props.conversation?.id !== previousConversation.current) { previousConversation.current = props.conversation?.id ?? null; requestAnimationFrame(() => bottomRef.current?.scrollIntoView()); } }, [props.conversation?.id, props.loading]);
  function loadOlder() { if (scrollRef.current) previousHeight.current = scrollRef.current.scrollHeight; props.onLoadOlder(); }
  function beginEdit(message: Message) { setEditingId(message.id); setEditText(message.content ?? ''); }
  async function saveEdit() { if (!editingId || !editText.trim()) return; await props.onEdit(editingId, editText.trim()); setEditingId(null); }

  if (!props.conversation) return <section className="message-pane empty-pane"><div><span className="brand-mark">R</span><h2>{t('selectConversation')}</h2></div></section>;
  return <section className="message-pane">
    <header className="chat-header"><button className="icon-button back-button" onClick={props.onBack} aria-label={t('conversations')}>‹</button><span className="avatar avatar-group">{props.conversation.displayName.slice(0,2).toUpperCase()}</span><div className="chat-title"><strong>{props.conversation.displayName}</strong><span className={props.connected ? 'presence online' : 'presence'}>{props.connected ? t('online') : t('offline')}</span></div><button className="copilot-button" onClick={props.onCopilot}>✦ <span>{t('copilot')}</span></button><button className="avatar avatar-user header-profile" onClick={props.onProfile}>{user?.displayName.slice(0,1)}</button></header>
    <div className="messages-scroll" ref={scrollRef}>
      {props.hasOlder && <button className="load-older" onClick={loadOlder} disabled={props.loadingOlder}>{props.loadingOlder ? t('loading') : t('loadOlder')}</button>}
      {props.loading && <div className="message-loading"><span/><span/><span/></div>}
      {!props.loading && props.messages.length === 0 && <div className="empty-state messages-empty"><span>✉</span><p>{t('noMessages')}</p></div>}
      {props.messages.map((message, index) => {
        const own = message.authorId === user?.id; const showAuthor = !own && (index === 0 || props.messages[index - 1]?.authorId !== message.authorId);
        return <article key={message.clientId ?? message.id} className={`message-row ${own ? 'own' : ''}`}>
          <div className={`message-bubble ${message.deliveryStatus}`}>
            {showAuthor && <strong className="message-author">{message.authorName}</strong>}
            {editingId === message.id ? <div className="edit-box"><textarea value={editText} onChange={(e) => setEditText(e.target.value)} autoFocus/><div><button onClick={() => setEditingId(null)}>{t('cancel')}</button><button onClick={() => void saveEdit()}>{t('save')}</button></div></div> : <p>{message.isDeleted ? <em>{t('deleted')}</em> : message.content}</p>}
            <footer><time>{new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(new Date(message.createdAt))}</time>{message.editedAt && !message.isDeleted && <span>{t('edited')}</span>}{own && <span>{message.deliveryStatus === 'pending' ? '◷' : message.deliveryStatus === 'failed' ? '!' : '✓✓'}</span>}</footer>
            {own && !message.isDeleted && message.deliveryStatus === 'sent' && <div className="message-actions"><button onClick={() => beginEdit(message)}>{t('edit')}</button><button onClick={() => { if (confirm(t('confirmDelete'))) void props.onDelete(message.id); }}>{t('remove')}</button></div>}
            {message.deliveryStatus === 'failed' && <button className="retry-button" onClick={() => props.onRetry(message)}>{t('retry')}</button>}
          </div>
        </article>;
      })}<div ref={bottomRef}/>
    </div>
    <MessageComposer onSend={props.onSend}/>
  </section>;
}
