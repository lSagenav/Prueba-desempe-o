import { useState, type FormEvent } from 'react';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n';

export function Login() {
  const { login } = useAuth();
  const { locale, setLocale, t } = useI18n();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault(); setSubmitting(true); setError(false);
    try { await login(email.trim(), password); } catch { setError(true); } finally { setSubmitting(false); }
  }

  return <main className="login-page">
    <section className="login-visual" aria-hidden="true">
      <div className="brand-mark">R</div>
      <div><p className="overline">RIWI</p><h1>{t('brand')}</h1><p>Conecta. Colabora. Crece.</p></div>
      <div className="orb orb-one"/><div className="orb orb-two"/>
    </section>
    <section className="login-panel">
      <div className="login-card">
        <div className="mobile-brand"><span className="brand-mark small">R</span> {t('brand')}</div>
        <h2>{t('signInTitle')}</h2><p className="muted">{t('signInSubtitle')}</p>
        <form onSubmit={submit}>
          <label>{t('email')}<input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
          <label>{t('password')}<input type="password" autoComplete="current-password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
          {error && <p className="form-error" role="alert">{t('invalidCredentials')}</p>}
          <button className="primary-button" disabled={submitting}>{submitting ? t('signingIn') : t('signIn')}</button>
        </form>
        <select className="language-select" aria-label={t('language')} value={locale} onChange={(e) => setLocale(e.target.value as 'es' | 'en')}>
          <option value="es">{t('spanish')}</option><option value="en">{t('english')}</option>
        </select>
      </div>
    </section>
  </main>;
}
