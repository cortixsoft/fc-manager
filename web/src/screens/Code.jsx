import { useState } from 'react';
import { useT } from '../../../src/i18n';
import { errorKey } from '../errorText.mjs';

// Authenticator code step. A wrong code keeps this screen (the session asks for a fresh ticket itself);
// every other failure ends the attempt and goes back to the login form via onFail(err).
export default function Code({ session, onDone, onFail, onBack }) {
  const t = useT();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await session.code(code.replace(/\s+/g, ''));
      onDone(res);
    } catch (err) {
      if (err.code === 'LOGIN_FAILED') { setError(t(errorKey(err))); setCode(''); setBusy(false); } else onFail(err);
    }
  }

  return (
    <div className="wb-center">
      <form className="wb-card" onSubmit={submit}>
        <h1 className="wb-title">{t('web.page.codeTitle')}</h1>
        <p className="wb-sub">{t('web.page.codeHint')}</p>
        <div className="field">
          <label htmlFor="wb-code">{t('web.page.code')}</label>
          <input id="wb-code" className="input wb-input wb-code" type="text" inputMode="numeric" autoComplete="one-time-code"
            maxLength={10} value={code} onChange={(e) => setCode(e.target.value)} autoFocus />
        </div>
        {busy && <div className="wb-note">{t('web.page.loading')}</div>}
        {error && <div className="wb-error" role="alert">{error}</div>}
        <button type="submit" className="btn primary wb-btn" disabled={busy || code.replace(/\s+/g, '').length < 6}>{t('web.page.confirm')}</button>
        <button type="button" className="btn wb-btn" onClick={onBack} disabled={busy}>{t('web.page.back')}</button>
      </form>
    </div>
  );
}
