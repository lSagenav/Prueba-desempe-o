import { useEffect, useState } from 'react';
import { apiFetch } from '../api/client';
import { useI18n } from '../i18n';

interface UserOption {
  id: string;
  email: string;
  displayName: string;
  jobTitle: string;
}

interface Props {
  open: boolean;
  onClose: () => void;
  onSelect: (user: UserOption) => void;
}

export function NewConversationOverlay({ open, onClose, onSelect }: Props) {
  const { t } = useI18n();
  const [users, setUsers] = useState<UserOption[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setLoading(true);
    apiFetch<UserOption[]>('/users/search?limit=100')
      .then(setUsers)
      .finally(() => setLoading(false));
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      setLoading(true);
      void apiFetch<UserOption[]>(`/users/search?q=${encodeURIComponent(query)}&limit=100`)
        .then(setUsers)
        .finally(() => setLoading(false));
    }, 200);
    return () => window.clearTimeout(timer);
  }, [open, query]);

  if (!open) return null;
  return <div className="overlay" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
    <section className="search-dialog new-conversation-dialog" role="dialog" aria-modal="true" aria-labelledby="new-conversation-title">
      <header>
        <div>
          <p className="overline">RIWI</p>
          <h2 id="new-conversation-title">{t('newConversation')}</h2>
        </div>
        <button className="popover-close" onClick={onClose} aria-label={t('cancel')}>×</button>
      </header>
      <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('userSearchPlaceholder')} autoFocus />
      <div className="user-options">
        {loading && <p className="dialog-message">{t('loading')}</p>}
        {!loading && users.length === 0 && <p className="dialog-message">{t('noUsers')}</p>}
        {!loading && users.map((user) => <button key={user.id} className="user-option" onClick={() => onSelect(user)}>
          <span className="avatar avatar-direct">{initials(user.displayName)}</span>
          <span><strong>{user.displayName}</strong><small>{user.jobTitle || user.email}</small><small>{user.email}</small></span>
        </button>)}
      </div>
    </section>
  </div>;
}

function initials(name: string) {
  return name.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
}
