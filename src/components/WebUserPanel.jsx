import { useCallback, useEffect, useRef, useState } from 'react';
import { Copy, KeyRound } from 'lucide-react';
import QRCode from 'qrcode';
import { useT } from '../i18n';
import { rpc } from '../lib';
import { Badge, Button, Field, useAction, useConfirm, useToast } from './ui';
import { fmtWebDate, mayTickWeb, webTicked, webUserStatusText } from '../webUser.mjs';

// The web policy of the club (rpc web.status); null while unknown or when this PC can't tell (the tick stays hidden).
export function useWebStatus() {
  const [st, setSt] = useState(null);
  useEffect(() => {
    let live = true;
    rpc('web.status').then((r) => live && setSt(r), () => live && setSt(null));
    return () => {
      live = false;
    };
  }, []);
  return st;
}

// Small «Web» badge for the users list.
export const WebBadge = () => {
  const t = useT();
  return <Badge tone="info">{t('web.badge')}</Badge>;
};

// The invite link as a data-URL image; the link itself never leaves this window.
function Qr({ link, label }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    let live = true;
    QRCode.toDataURL(link, { margin: 1, width: 176 }).then((u) => live && setSrc(u), () => live && setSrc(''));
    return () => {
      live = false;
    };
  }, [link]);
  return src ? <img src={src} width={176} height={176} alt={label} style={{ background: '#fff', borderRadius: 'var(--radius)' }} /> : null;
}

// In the user form: give / remove web access, show the invite link and its state. Host-routed rpc (admin only).
export function WebUserPanel({ user }) {
  const t = useT();
  const act = useAction();
  const confirm = useConfirm();
  const toast = useToast();
  const status = useWebStatus();
  const [row, setRow] = useState(null);
  const [invite, setInvite] = useState(null); // { link, expiresAt }
  const [loadFailed, setLoadFailed] = useState(false);
  const linkInput = useRef(null);

  // The state is unknown after a failed read: the tick stays off until the next successful one (next open / save).
  const load = useCallback(async () => {
    if (!user.id) return;
    try {
      const mine = (await rpc('webUsers.list')).find((w) => w.userId === user.id) || null;
      setInvite(mine && mine.state === 'invited' ? await rpc('webUsers.link', { userId: user.id }) : null);
      setRow(mine);
      setLoadFailed(false);
    } catch {
      setRow(null);
      setLoadFailed(true);
    }
  }, [user.id]);
  useEffect(() => {
    load();
  }, [load]);

  if (!status || !status.enabled) return null;
  const ticked = webTicked(row);
  const can = !!user.id && !loadFailed && mayTickWeb(row, user, status);
  const name = user.full_name || user.username;

  // The follow-up read runs inside act(), so the busy guard holds until the screen shows the new state
  // (a fast second click cannot send a second invite).
  const give = (text) =>
    act(async () => {
      const r = await rpc('webUsers.invite', { userId: user.id });
      if (r && r.link) setInvite(r);
      await load();
      return r;
    }, text);
  const tick = async (on) => {
    if (on) return give(t('web.invited'));
    if (!(await confirm({ title: t('web.removeTitle'), text: t('web.removeText', { name }) + (status.online === false ? ` (${t('web.offlineNote')})` : ''), confirmLabel: t('common.delete'), danger: true }))) return;
    await act(async () => {
      await rpc('webUsers.remove', { userId: user.id });
      setInvite(null);
      await load();
      return true;
    }, t('web.removed'));
  };
  const reset = async () => {
    if (!(await confirm({ title: t('web.resetTitle'), text: t('web.resetText'), confirmLabel: t('web.reset') }))) return;
    await give(t('web.reset'));
  };
  // No clipboard access: select the link so the user can press Ctrl+C.
  const copyByHand = () => {
    linkInput.current?.select();
    toast.error(t('web.copyManual'));
  };
  const copy = () => {
    if (!navigator.clipboard?.writeText) return copyByHand();
    navigator.clipboard.writeText(invite.link).then(() => toast.success(t('web.copied')), copyByHand);
  };

  const statusText = webUserStatusText(row, Date.now(), t);
  return (
    <div className="stack" style={{ gap: 10, padding: '12px 14px', border: '1px solid var(--border)', borderRadius: 'var(--radius)', background: 'var(--surface-2)' }}>
      <label className="check" title={can || ticked ? t('web.userHint') : t(user.id ? 'web.notEligible' : 'web.saveFirst')}>
        <input type="checkbox" checked={ticked} disabled={!ticked && !can} onChange={(e) => tick(e.target.checked)} />
        <span className="strong">{t('web.user')}</span>
      </label>
      {loadFailed && <div className="small" style={{ color: 'var(--bad)' }}>{t('web.loadFailed')}</div>}
      {!ticked && !can && !loadFailed && <div className="small muted">{t(user.id ? 'web.notEligible' : 'web.saveFirst')}</div>}
      {ticked && statusText && <div className="small">{statusText}</div>}
      {ticked && invite?.link && (
        <div className="row wrap" style={{ gap: 16, alignItems: 'flex-start' }}>
          <div className="stack" style={{ flex: 1, minWidth: 260, gap: 8 }}>
            <Field label={t('web.link')} hint={t('web.validUntil', { date: fmtWebDate(invite.expiresAt) })}>
              <div className="row" style={{ gap: 6 }}>
                <input className="input" readOnly ref={linkInput} value={invite.link} onFocus={(e) => e.target.select()} />
                <Button icon={Copy} onClick={copy}>
                  {t('web.copy')}
                </Button>
              </div>
            </Field>
          </div>
          <Qr link={invite.link} label={t('web.qr')} />
        </div>
      )}
      {ticked && (
        <div className="row wrap" style={{ gap: 8 }}>
          <Button size="sm" icon={KeyRound} onClick={reset}>
            {t('web.reset')}
          </Button>
        </div>
      )}
    </div>
  );
}
