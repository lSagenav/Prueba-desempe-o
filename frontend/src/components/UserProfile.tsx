import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n';
export function UserProfile({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user, logout, updateProfile } = useAuth(); const { locale, setLocale, t } = useI18n();
  const [displayName, setDisplayName] = useState(''); const [jobTitle, setJobTitle] = useState(''); const [saving, setSaving] = useState(false); const [error, setError] = useState(false);
  useEffect(() => { if (user) { setDisplayName(user.displayName); setJobTitle(user.jobTitle); } }, [user]);
  if (!user) return null;
  async function save() { if (!displayName.trim() || !jobTitle.trim() || saving) return; setSaving(true); setError(false); try { await updateProfile({ displayName: displayName.trim(), jobTitle: jobTitle.trim(), preferredLocale: locale }); } catch { setError(true); } finally { setSaving(false); } }
  return <div className={`profile-popover ${open ? 'open' : ''}`}>
    <button className="popover-close" onClick={onClose} aria-label={t('cancel')}>×</button><span className="avatar avatar-profile">{user.displayName.slice(0, 1)}</span><strong>{user.displayName}</strong><span className="muted">{user.jobTitle}</span><span className="muted small-text">{user.email}</span>
    <label>{t('profileName')}<input value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={120} /></label>
    <label>{t('profileJobTitle')}<input value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} maxLength={120} /></label>
    <label>{t('language')}<select value={locale} onChange={(e) => setLocale(e.target.value as 'es' | 'en')}><option value="es">{t('spanish')}</option><option value="en">{t('english')}</option></select></label>
    {error && <p className="form-error">{t('profileError')}</p>}
    <button className="primary-button" onClick={() => void save()} disabled={saving}>{saving ? t('saving') : t('save')}</button>
    <button className="logout-button" onClick={() => void logout()}>{t('logout')}</button>
  </div>;
}
