import { useState, type FormEvent } from 'react';
import { apiFetch } from '../api/client';
import { useI18n } from '../i18n';
import type { CopilotResponse } from '../types/api';

export function CopilotPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, locale } = useI18n(); const [question, setQuestion] = useState(''); const [response, setResponse] = useState<CopilotResponse | null>(null); const [loading, setLoading] = useState(false); const [error, setError] = useState(false);
  async function ask(event: FormEvent) { event.preventDefault(); const value = question.trim(); if (!value || loading) return; setLoading(true); setError(false); try { setResponse(await apiFetch<CopilotResponse>('/ai/ask', { method: 'POST', body: JSON.stringify({ question: value }) })); } catch { setError(true); } finally { setLoading(false); } }
  const negative = response?.outcome === 'insufficient_context' ? t('insufficientContext') : response?.outcome === 'forbidden' ? t('forbiddenQuestion') : response?.outcome === 'out_of_scope' ? t('outOfScope') : null;
  return <aside className={`copilot-panel ${open ? 'open' : ''}`} aria-hidden={!open}>
    <header><div><span className="sparkle">✦</span><strong>{t('copilot')}</strong></div><button className="icon-button" onClick={onClose} aria-label={t('cancel')}>×</button></header>
    <div className="copilot-chat">
      {!response && !loading && <div className="copilot-intro"><div className="copilot-orb">✦</div><h2>{t('copilotTitle')}</h2><p>{t('copilotDescription')}</p><span className="soon-label">{t('copilotEmpty')}</span></div>}
      {loading && <div className="copilot-loading"><span className="copilot-orb small">✦</span><p>{t('copilotThinking')}</p></div>}
      {error && <p className="copilot-negative" role="alert">{t('copilotError')}</p>}
      {response && !loading && <div className="copilot-answer"><div className="answer-mark">✦</div><p>{response.answer ?? negative}</p>{response.citations.length > 0 && <section className="citations"><h3>{t('sources')}</h3>{response.citations.map((citation) => <article key={citation.messageId}><span className="citation-rank">{citation.rank}</span><div><strong>{citation.authorName}</strong><time>{new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(citation.createdAt))}</time><p>{citation.excerpt}</p></div></article>)}</section>}</div>}
    </div>
    <form className="copilot-form" onSubmit={ask}><textarea maxLength={1000} rows={3} value={question} onChange={(event) => setQuestion(event.target.value)} placeholder={t('copilotPlaceholder')} disabled={loading}/><button className="primary-button" disabled={loading || !question.trim()}>{loading ? t('copilotThinking') : t('copilotAsk')}</button></form>
  </aside>;
}
