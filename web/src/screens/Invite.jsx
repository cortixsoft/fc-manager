import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { useT } from '../../../src/i18n';
import { errorKey } from '../errorText.mjs';

const MIN = 12;
// The secret key text inside the otpauth link, shown for people who cannot scan.
const secretOf = (uri) => (/[?&]secret=([^&]+)/.exec(uri || '') || [])[1] || '';

// Invite: step 1 password (+ repeat), step 2 QR + code. The server decides the username; it comes back with the
// reply. The password is kept only while this screen lives.
export default function Invite({ session, invite, club, lang, setLang, onDone, onBack }) {
  const t = useT();
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [enrol, setEnrol] = useState(null); // { totpUri, enrollTicket, username }
  const [qr, setQr] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [invalid, setInvalid] = useState(false);

  useEffect(() => {
    if (!enrol) return undefined;
    let live = true;
    QRCode.toDataURL(enrol.totpUri, { margin: 1, width: 168 }).then((u) => live && setQr(u)).catch(() => {});
    return () => { live = false; };
  }, [enrol]);

  const fail = (err) => {
    if (err.code === 'INVITE_INVALID') setInvalid(true);
    setError(t(errorKey(err)));
  };

  async function accept(e) {
    e.preventDefault();
    if (busy) return;
    if ([...pw].length < MIN) return setError(t('web.page.passwordShort'));
    if (pw !== pw2) return setError(t('web.page.passwordMismatch'));
    setBusy(true);
    setError('');
    try {
      setEnrol(await session.acceptInvite({ inviteId: invite.inviteId, secret: invite.secret, password: pw }));
      setPw('');
      setPw2('');
    } catch (err) { fail(err); } finally { setBusy(false); }
  }

  async function finish(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await session.finishEnrol({ enrollTicket: enrol.enrollTicket, code: code.replace(/\s+/g, '') });
      onDone();
    } catch (err) { fail(err); } finally { setBusy(false); }
  }

  const secret = enrol ? secretOf(enrol.totpUri) : '';
  return (
    <div className="wb-center">
      <form className="wb-card wide" onSubmit={enrol ? finish : accept}>
        <h1 className="wb-title">{t('web.page.inviteWelcome')}{club?.name ? ` · ${club.name}` : ''}</h1>
        <p className="wb-sub">{t('web.page.inviteIntro')}</p>
        {invalid && <div className="wb-sub">{t('web.page.errInviteStarted')}</div>}
        {!enrol && !invalid && (
          <div className="wb-col">
            <div className="wb-step">{t('web.page.inviteStep1')}</div>
            <div className="field">
              <label htmlFor="wb-pw">{t('web.page.newPassword')}</label>
              <input id="wb-pw" className="input wb-input" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus />
            </div>
            <div className="field">
              <label htmlFor="wb-pw2">{t('web.page.repeatPassword')}</label>
              <input id="wb-pw2" className="input wb-input" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
            </div>
            <div className="wb-warn">{t('web.page.noRecovery')}</div>
          </div>
        )}
        {enrol && (
          <div className="wb-cols">
            <div className="wb-col">
              <div className="wb-ok">{t('web.page.inviteUser', { name: enrol.username })}</div>
              <div className="wb-step">{t('web.page.inviteStep2')}</div>
              {qr && <img className="wb-qr" src={qr} alt={t('web.page.qrAlt')} />}
              <div className="wb-note">{t('web.page.qrHint')}</div>
            </div>
            <div className="wb-col">
              {secret && (
                <>
                  <div className="wb-note">{t('web.page.secretLabel')}</div>
                  <div className="wb-secret">{secret}</div>
                </>
              )}
              <div className="field">
                <label htmlFor="wb-ecode">{t('web.page.inviteStep3')}</label>
                <input id="wb-ecode" className="input wb-input wb-code" type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={10}
                  value={code} onChange={(e) => setCode(e.target.value)} autoFocus />
              </div>
            </div>
          </div>
        )}
        {error && <div className="wb-error" role="alert">{error}</div>}
        <div className="wb-actions">
          <button type="button" className="btn wb-btn" onClick={onBack} disabled={busy}>{t('web.page.back')}</button>
          {!invalid && (
            <button type="submit" className="btn primary wb-btn"
              disabled={busy || (enrol ? code.replace(/\s+/g, '').length < 6 : !pw || !pw2)}>
              {enrol ? t('web.page.finish') : t('web.page.next')}
            </button>
          )}
        </div>
        <div className="wb-lang">
          <button type="button" className={lang === 'hy' ? 'on' : ''} onClick={() => setLang('hy')}>Հայերեն</button>
          <button type="button" className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')}>English</button>
        </div>
      </form>
    </div>
  );
}
