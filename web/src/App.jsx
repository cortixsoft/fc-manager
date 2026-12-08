import { useCallback, useEffect, useRef, useState } from 'react';
import { I18nProvider, useT } from '../../src/i18n';
import { ToastProvider, ConfirmProvider } from '../../src/components/ui';
import { createApi } from './api.mjs';
import { createSession } from './session.mjs';
import * as cryptoMod from './crypto.mjs';
import { loadSqlite } from './extractDb.mjs';
import wasmUrl from '@sqlite.org/sqlite-wasm/sqlite3.wasm?url';
import { errorKey } from './errorText.mjs';
import Login from './screens/Login';
import Code from './screens/Code';
import Invite from './screens/Invite';
import Waiting from './screens/Waiting';
import Reports from './screens/Reports';
import IdleNotice from './screens/IdleNotice';
import ErrorScreen from './screens/ErrorScreen';

import { fetchWasm as fetchWasmBytes } from './wasmFetch.mjs';

// wheel / scroll count too: reading a long report with the wheel must not end the session as idle.
const ACTIVITY_EVENTS = ['mousemove', 'keydown', 'pointerdown', 'touchstart', 'wheel', 'scroll'];
const THROTTLE_MS = 1000;
// «?err=CODE» comes from the reload after a session ended; only a plain code is accepted.
function noticeFromLocation() {
  const q = new URLSearchParams(window.location.search);
  const code = q.get('err') || (q.has('ended') ? 'SESSION' : '');
  return /^[A-Z_]{1,30}$/.test(code) ? code : '';
}
const locateFile = (name) => (name.endsWith('.wasm') ? wasmUrl : name);
const fetchWasm = () => fetchWasmBytes((...a) => fetch(...a), wasmUrl, __SQLITE_WASM_SHA384__);

// Language: hy by default, a switch on the login / invite screens; kept in memory only.
export default function App({ invite }) {
  const [lang, setLang] = useState('hy');
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  return (
    <I18nProvider lang={lang}>
      <ToastProvider>
        <ConfirmProvider>
          <Pages invite={invite} lang={lang} setLang={setLang} />
        </ConfirmProvider>
      </ToastProvider>
    </I18nProvider>
  );
}

function Pages({ invite, lang, setLang }) {
  const t = useT();
  const api = useRef(null);
  const session = useRef(null);
  if (!api.current) {
    api.current = createApi();
    session.current = createSession({
      api: api.current,
      crypto: cryptoMod,
      sqlite: () => loadSqlite({ locateFile, wasmBinary: fetchWasm }),
      onState: (name, info) => onSessionState(name, info),
    });
  }
  const [view, setView] = useState(invite ? 'invite' : 'login'); // login | code | invite | inviteDone | waiting | reports | fatal
  const [club, setClub] = useState(null);
  const [notice, setNotice] = useState(noticeFromLocation);
  const [idle, setIdle] = useState(false);
  const [waitKind, setWaitKind] = useState('waiting');
  const [fatal, setFatal] = useState(null);
  const [version, setVersion] = useState(0);
  const [waitError, setWaitError] = useState('');

  // The server forgot us, or we logged out / idled: reload so every key and the extract are gone from memory.
  function onSessionState(name, info) {
    if (name === 'idleWarning') setIdle(true);
    else if (name === 'idleCleared') setIdle(false);
    else if (name === 'loggedOut') {
      if (info && info.reason === 'logout') window.location.reload();
      // A reload is the cure here, so stay on a screen with a Reload button instead of bouncing to the login form.
      else if (info && info.code === 'PAGE_OUTDATED') { setFatal({ code: info.code }); setView('fatal'); }
      // The message survives the reload as a plain error code in the address (never a secret).
      else window.location.replace(`/?err=${info?.code || 'SESSION'}`);
    }
  }

  useEffect(() => {
    if (window.location.search) window.history.replaceState(null, '', window.location.pathname);
    api.current.club().then((c) => setClub({ ...c, logoUrl: api.current.clubLogoUrl() })).catch(() => {});
  }, []);

  // Any mouse / key / touch / scroll moves the idle timer (throttled); the session ignores it before sign-in.
  useEffect(() => {
    let last = 0;
    const on = () => {
      const now = Date.now();
      if (now - last < THROTTLE_MS) return;
      last = now;
      session.current.touch();
    };
    ACTIVITY_EVENTS.forEach((e) => window.addEventListener(e, on, { passive: true, capture: true }));
    return () => ACTIVITY_EVENTS.forEach((e) => window.removeEventListener(e, on, { capture: true }));
  }, []);

  const toReady = useCallback((res) => {
    if (res.state === 'ready') return setView('reports');
    setWaitKind(res.state);
    return setView('waiting');
  }, []);

  const failToLogin = (err) => {
    if (err.code === 'EXTRACT_BAD' || err.code === 'PAGE_OUTDATED') { setFatal(err); return setView('fatal'); }
    setNotice(err.code || 'ERROR');
    return setView('login');
  };
  const toFatal = (err) => { setFatal(err); setView('fatal'); };
  const logout = () => session.current.logout();
  const home = () => window.location.assign('/');
  const stay = () => { session.current.touch(); setIdle(false); };

  async function refreshWaiting() {
    setWaitError('');
    try {
      toReady(await session.current.refresh());
    } catch (err) {
      if (err.code === 'EXTRACT_BAD') toFatal(err);
      else if (err.code === 'RELOGIN') logout();
      else setWaitError(t(errorKey(err)));
    }
  }

  let body;
  if (view === 'invite' && !invite.secret) {
    body = <ErrorScreen text={t('web.page.errInvite')} buttonLabel={t('web.page.back')} onButton={home} />;
  } else if (view === 'invite') {
    body = <Invite session={session.current} invite={invite} club={club} lang={lang} setLang={setLang} onDone={() => setView('inviteDone')} onBack={home} />;
  } else if (view === 'inviteDone') {
    body = <ErrorScreen tone="info" title={t('web.page.inviteDone')} text={t('web.page.inviteDoneText')} buttonLabel={t('web.page.back')} onButton={home} />;
  } else if (view === 'code') {
    body = <Code session={session.current} onDone={toReady} onFail={failToLogin} onBack={() => { setNotice(''); setView('login'); }} />;
  } else if (view === 'waiting') {
    body = <Waiting kind={waitKind} error={waitError} onRefresh={refreshWaiting} onLogout={logout} />;
  } else if (view === 'fatal') {
    const outdated = fatal && fatal.code === 'PAGE_OUTDATED';
    body = outdated
      ? <ErrorScreen text={t(errorKey(fatal))} buttonLabel={t('web.page.reload')} onButton={() => window.location.reload()} />
      : <ErrorScreen text={t(errorKey(fatal))} buttonLabel={t('web.page.logout')} onButton={logout} />;
  } else if (view === 'reports') {
    body = (
      <Reports session={session.current} api={api.current} club={club} version={version} onLogout={logout}
        onRefresh={(r) => { if (r.state !== 'ready') toReady(r); else if (r.changed) setVersion((v) => v + 1); }} onFatal={toFatal} />
    );
  } else {
    body = (
      <Login session={session.current} club={club} lang={lang} setLang={setLang}
        notice={notice ? t(errorKey({ code: notice })) : ''} onNeedCode={() => { setNotice(''); setView('code'); }} />
    );
  }

  return (
    <>
      {body}
      {idle && view === 'reports' && <IdleNotice onStay={stay} onLogout={logout} />}
    </>
  );
}
