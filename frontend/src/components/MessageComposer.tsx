import { useState, type FormEvent, type KeyboardEvent } from 'react';
import { useI18n } from '../i18n';

export function MessageComposer({ disabled, onSend }: { disabled?: boolean; onSend: (content: string) => void }) {
  const { t } = useI18n(); const [content, setContent] = useState('');
  function submit(event?: FormEvent) { event?.preventDefault(); const value = content.trim(); if (!value || disabled) return; onSend(value); setContent(''); }
  function keyDown(event: KeyboardEvent<HTMLTextAreaElement>) { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); submit(); } }
  return <form className="composer" onSubmit={submit}><textarea rows={1} maxLength={10000} placeholder={t('composerPlaceholder')} value={content} onChange={(e) => setContent(e.target.value)} onKeyDown={keyDown} disabled={disabled}/><button className="send-button" disabled={disabled || !content.trim()} aria-label={t('send')}>↑</button></form>;
}
