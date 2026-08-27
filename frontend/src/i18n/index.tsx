import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import en from './locales/en';
import es from './locales/es';
import type { Locale } from '../types/api';

const dictionaries = { es, en };
export type TranslationKey = keyof typeof es;

interface I18nValue { locale: Locale; setLocale: (locale: Locale) => void; t: (key: TranslationKey) => string }
const I18nContext = createContext<I18nValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(() => {
    const saved = localStorage.getItem('rw_locale');
    return saved === 'en' || saved === 'es' ? saved : navigator.language.startsWith('es') ? 'es' : 'en';
  });
  const setLocale = useCallback((next: Locale) => { localStorage.setItem('rw_locale', next); setLocaleState(next); }, []);
  const t = useCallback((key: TranslationKey) => dictionaries[locale][key], [locale]);
  const value = useMemo<I18nValue>(() => ({ locale, setLocale, t }), [locale, setLocale, t]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const value = useContext(I18nContext);
  if (!value) throw new Error('useI18n must be used inside I18nProvider');
  return value;
}
