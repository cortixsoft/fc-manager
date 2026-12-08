import { useState } from 'react';
import { useT } from '../../../src/i18n';
import { errorKey } from '../errorText.mjs';

// Password step. `notice` is a message from a previous step (code expired, session ended).
export default function Login({ session, club, lang, setLang, notice, onNeedCode }) {
  const t = useT();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await session.login({ username: username.trim(), password });
      setPassword('');
      onNeedCode(username.trim());
    } catch (err) {
      setError(t(errorKey(err)));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="wb-center">
      <form className="wb-card" onSubmit={submit}>
        <div className="wb-head">
          <div className="wb-logo">
            {club?.hasLogo ? <img src={club.logoUrl} alt="" /> : (club?.name || 'FC').slice(0, 1).toUpperCase()}
          </div>
          <h1 className="wb-title">{club?.name || t('web.page.title')}</h1>
          <p className="wb-sub">{t('web.page.subtitle')}</p>
        </div>
        {notice && <div className="wb-error" role="alert">{notice}</div>}
        <div className="field">
          <label htmlFor="wb-user">{t('web.page.username')}</label>
          <input id="wb-user" className="input wb-input" type="text" autoComplete="username" autoCapitalize="none" spellCheck={false}
            value={username} onChange={(e) => setUsername(e.target.value)} autoFocus />
        </div>
        <div className="field">
          <label htmlFor="wb-pass">{t('web.page.password')}</label>
          <input id="wb-pass" className="input wb-input" type="password" autoComplete="current-password"
            value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        {error && <div className="wb-error" role="alert">{error}</div>}
        <button type="submit" className="btn primary wb-btn" disabled={busy || !username.trim() || !password}>{t('web.page.login')}</button>
        <div className="wb-note">{t('web.page.firstTime')}</div>
        <div className="wb-lang">
          <button type="button" className={lang === 'hy' ? 'on' : ''} onClick={() => setLang('hy')}>Հայերեն</button>
          <button type="button" className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')}>English</button>
        </div>
      </form>
    </div>
  );
}
