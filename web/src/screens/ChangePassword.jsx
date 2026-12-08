import { useState } from 'react';
import { useT } from '../../../src/i18n';
import { errorKey } from '../errorText.mjs';

// Same private key, locked again under the new password (session.changePassword). Memory only.
export default function ChangePassword({ session, onClose }) {
  const t = useT();
  const [oldPw, setOld] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [sawNetwork, setSawNetwork] = useState(false); // a dropped answer may hide a change that did go through

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    if ([...pw].length < 12) return setError(t('web.page.passwordShort'));
    if (pw !== pw2) return setError(t('web.page.passwordMismatch'));
    if (pw === oldPw) return setError(t('web.page.passwordSame'));
    setBusy(true);
    setError('');
    try {
      await session.changePassword({ oldPassword: oldPw, newPassword: pw });
      setOld('');
      setPw('');
      setPw2('');
      setDone(true);
    } catch (err) {
      // A wrong old password: the session says PASSWORD, the server LOGIN_FAILED.
      if (err.code === 'NETWORK') setSawNetwork(true);
      const wrongOld = err.code === 'LOGIN_FAILED' || err.code === 'PASSWORD';
      setError(t(wrongOld ? (sawNetwork ? 'web.page.oldWrongMaybeDone' : 'web.page.oldWrong') : errorKey(err)));
    } finally { setBusy(false); }
  }

  return (
    <div className="overlay">
      <form className="wb-card" onSubmit={submit} role="dialog" aria-modal="true">
        <h2 className="wb-title">{t('web.page.changePassword')}</h2>
        {done ? <div className="wb-ok">{t('web.page.passwordChanged')}</div> : (
          <>
            <div className="field">
              <label htmlFor="wb-old">{t('web.page.oldPassword')}</label>
              <input id="wb-old" className="input wb-input" type="password" autoComplete="current-password" value={oldPw} onChange={(e) => setOld(e.target.value)} autoFocus />
            </div>
            <div className="field">
              <label htmlFor="wb-new">{t('web.page.newPassword')}</label>
              <input id="wb-new" className="input wb-input" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="wb-new2">{t('web.page.repeatPassword')}</label>
              <input id="wb-new2" className="input wb-input" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
            </div>
            {error && <div className="wb-error" role="alert">{error}</div>}
          </>
        )}
        <div className="wb-actions">
          <button type="button" className="btn wb-btn" onClick={onClose}>{done ? t('web.page.back') : t('web.page.cancel')}</button>
          {!done && <button type="submit" className="btn primary wb-btn" disabled={busy || !oldPw || !pw || !pw2}>{t('web.page.save')}</button>}
        </div>
      </form>
    </div>
  );
}
