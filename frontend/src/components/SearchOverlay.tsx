import { useEffect, useState } from 'react';
import { apiFetch } from '../api/client';
import { useI18n } from '../i18n';
import type { SearchResult } from '../types/api';
export function SearchOverlay({ open, onClose, onSelect }: { open: boolean; onClose: () => void; onSelect: (result: SearchResult) => void }) {
  const { t, locale } = useI18n(); const [query, setQuery] = useState(''); const [results, setResults] = useState<SearchResult[]>([]); const [loading, setLoading] = useState(false);
  useEffect(() => { if (!open) { setQuery(''); setResults([]); } }, [open]);
  useEffect(() => { if (query.trim().length < 2) { setResults([]); return; } const controller = new AbortController(); const timer = setTimeout(() => { setLoading(true); apiFetch<SearchResult[]>(`/messages/search?q=${encodeURIComponent(query.trim())}&limit=30`, { signal: controller.signal }).then(setResults).catch((error) => { if (error.name !== 'AbortError') setResults([]); }).finally(() => setLoading(false)); }, 300); return () => { clearTimeout(timer); controller.abort(); }; }, [query]);
  if (!open) return null;
  return <div className="overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}><section className="search-dialog"><header><input autoFocus placeholder={t('searchPlaceholder')} value={query} onChange={(e) => setQuery(e.target.value)}/><button className="icon-button" onClick={onClose}>×</button></header><h3>{t('searchResults')}</h3>{loading && <p className="muted">{t('loading')}</p>}{!loading && query.length >= 2 && results.length === 0 && <p className="muted">{t('noResults')}</p>}<div className="search-results">{results.map((result) => <button key={result.messageId} onClick={() => onSelect(result)}><span><strong>{result.authorName}</strong><time>{new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(result.createdAt))}</time></span><p dangerouslySetInnerHTML={{ __html: sanitizeHighlight(result.highlightedContent) }}/></button>)}</div></section></div>;
}
function sanitizeHighlight(value: string) { const template = document.createElement('template'); template.textContent = value; return template.innerHTML.replaceAll('&lt;b&gt;', '<mark>').replaceAll('&lt;/b&gt;', '</mark>'); }
