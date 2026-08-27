import type { Conversation } from '../types/api';
import { useI18n } from '../i18n';

interface Props { conversations: Conversation[]; selectedId: string | null; loading: boolean; onSelect: (conversation: Conversation) => void; onSearch: () => void; onNewConversation: () => void }
export function ConversationList({ conversations, selectedId, loading, onSelect, onSearch, onNewConversation }: Props) {
  const { t, locale } = useI18n();
  return <aside className={`conversation-sidebar ${selectedId ? 'mobile-hidden' : ''}`}>
    <div className="sidebar-title"><div><p className="overline">RIWI</p><h1>{t('conversations')}</h1></div><div><button className="icon-button" onClick={onNewConversation} aria-label={t('newConversation')}>＋</button><button className="icon-button" onClick={onSearch} aria-label={t('search')}>⌕</button></div></div>
    <div className="conversation-list">
      {loading && <div className="skeleton-list">{[1,2,3,4].map((item) => <div className="skeleton-row" key={item}/>)}</div>}
      {!loading && conversations.length === 0 && <div className="empty-state"><span>○</span><p>{t('noConversations')}</p></div>}
      {conversations.map((conversation) => <button key={conversation.id} className={`conversation-item ${selectedId === conversation.id ? 'active' : ''}`} onClick={() => onSelect(conversation)}>
        <span className={`avatar avatar-${conversation.type}`}>{initials(conversation.displayName)}</span>
        <span className="conversation-copy"><span className="conversation-heading"><strong>{conversation.displayName}</strong><time>{formatConversationTime(conversation.lastMessageAt, locale)}</time></span><span className="conversation-preview">{conversation.lastMessageContent ?? '—'}</span></span>
        {conversation.unreadCount > 0 && <span className="badge">{conversation.unreadCount}</span>}
      </button>)}
    </div>
  </aside>;
}

function initials(name: string) { return name.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase(); }
function formatConversationTime(value: string | null, locale: string) {
  if (!value) return '';
  const date = new Date(value); const today = new Date();
  return date.toDateString() === today.toDateString() ? new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(date) : new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' }).format(date);
}
