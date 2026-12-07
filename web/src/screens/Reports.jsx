import { useEffect, useRef, useState } from 'react';
import { LayoutDashboard, ChevronDown } from 'lucide-react';
import { useT } from '../../../src/i18n';
import { DataVersion } from '../../../src/lib';
import { ClubCtx } from '../../../src/components/ui';
import { AuthCtx } from '../../../src/components/Auth';
import { setPlatform } from '../../../src/platform';
import { makeWebSaveXlsx } from '../../../src/webXlsx';
import Dashboard from '../../../src/pages/Dashboard';
import ChangePassword from './ChangePassword';
import { errorKey, fmtMadeAt } from '../errorText.mjs';

// The app's report calls answer {ok, data}; the shared screens read {ok, result}.
const adaptRpc = (session) => async (method, params) => {
  try {
    const r = session.rpc(method, params);
    return r.ok ? { ok: true, result: r.data } : { ok: false, error: r.error };
  } catch (err) {
    return { ok: false, error: err.code || 'ERROR' };
  }
};

// Every export is written to the club's activity log; a refusal there (rate limit, session) is not the user's problem.
const auditTo = (api) => (kind, report, params) => {
  api.audit({ kind, report: String(report || '').slice(0, 40), params: params || {} }).catch(() => {});
};

// The signed-in screen: top bar, a menu with the one entry «Հաշվետվություններ», and the app's own Dashboard
// (with its Reports button) over the opened extract. Read-only: the platform says so.
export default function Reports({ session, api, club, version, onLogout, onRefresh, onFatal }) {
  const t = useT();
  const [menu, setMenu] = useState(false);
  const [changing, setChanging] = useState(false);
  const [note, setNote] = useState('');
  const menuRef = useRef(null);

  // Installed before the first render of the shared screens, which call platform() while rendering.
  useState(() => {
    setPlatform({ rpc: adaptRpc(session), saveXlsx: makeWebSaveXlsx({ onExport: auditTo(api) }), readOnly: true });
    return true;
  });

  useEffect(() => {
    if (!menu) return undefined;
    const close = (e) => { if (menuRef.current && !menuRef.current.contains(e.target)) setMenu(false); };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [menu]);

  useEffect(() => {
    if (!note) return undefined;
    const id = setTimeout(() => setNote(''), 3000);
    return () => clearTimeout(id);
  }, [note]);

  const meta = session.meta;
  const account = meta?.account || {};
  const perms = new Set(account.perms || []);
  const can = (p) => !!account.is_admin || perms.has(p);
  const auth = { required: true, user: { ...meta?.user, perms: [...perms], is_admin: !!account.is_admin }, can, canAny: (...l) => l.some(can), groups: account.is_admin ? null : account.groups ?? null };
  const clubName = meta?.clubName || club?.name || '';
  const person = meta?.user?.fullName || meta?.user?.username || session.username || '';

  async function refresh() {
    setMenu(false);
    try {
      const r = await session.refresh();
      if (r.state !== 'ready') return onRefresh(r);
      setNote(t(r.changed ? 'web.page.updated' : 'web.page.upToDate'));
      return onRefresh(r);
    } catch (err) {
      if (err.code === 'EXTRACT_BAD') return onFatal(err);
      if (err.code === 'RELOGIN') return onLogout();
      return setNote(t(errorKey(err)));
    }
  }

  return (
    <ClubCtx.Provider value={{ currency: meta?.currency || 'AMD', club_name: clubName }}>
      <AuthCtx.Provider value={auth}>
        <DataVersion.Provider value={version}>
          <div className="wb-shell">
            <div className="wb-top">
              <div className="wb-logo small">
                {club?.hasLogo ? <img src={club.logoUrl} alt="" /> : (clubName || 'FC').slice(0, 1).toUpperCase()}
              </div>
              <div className="wb-club">{clubName}</div>
              <span className="badge info">{t('web.page.readOnly')}</span>
              <div className="wb-spacer" />
              <div className="wb-meta">{t('web.page.dataAsOf', { date: fmtMadeAt(meta?.madeAt) })}</div>
              <div className="wb-usermenu" ref={menuRef}>
                <button type="button" className="btn" onClick={() => setMenu((v) => !v)} aria-haspopup="menu" aria-expanded={menu}>
                  {person} <ChevronDown size={15} />
                </button>
                {menu && (
                  <div className="wb-menu" role="menu">
                    <button type="button" role="menuitem" onClick={() => { setMenu(false); setChanging(true); }}>{t('web.page.changePassword')}</button>
                    <button type="button" role="menuitem" onClick={refresh}>{t('web.page.refresh')}</button>
                    <button type="button" role="menuitem" onClick={onLogout}>{t('web.page.logout')}</button>
                  </div>
                )}
              </div>
              <button type="button" className="btn" onClick={onLogout}>{t('web.page.logout')}</button>
            </div>
            <div className="wb-body">
              <aside className="sidebar">
                <nav className="nav">
                  <div className="nav-block">
                    <button type="button" className="nav-item active"><LayoutDashboard size={18} />{t('web.page.reports')}</button>
                  </div>
                </nav>
              </aside>
              <main className="main">
                <div className="page">
                  <Dashboard nav={() => {}} route={{}} />
                </div>
              </main>
            </div>
            <div className="wb-foot">{t('web.page.footerNote')}</div>
            {note && <div className="wb-toast wb-ok" role="status">{note}</div>}
            {changing && <ChangePassword session={session} onClose={() => setChanging(false)} />}
          </div>
        </DataVersion.Provider>
      </AuthCtx.Provider>
    </ClubCtx.Provider>
  );
}
