import { useEffect, useRef, useState } from 'react';
import { Copy, FileUp } from 'lucide-react';
import { useT } from '../i18n';
import { useRpc } from '../lib';
import { Button, useToast } from './ui';

// Settings → Licence: what the club's licence allows, and where an admin pastes a new key (an upgrade, a renewal) or
// imports a licence file made for this computer's code (no internet). Only the main computer can change it; the other
// computers show what the main one reports (rpc licence.status).
export function LicenceSettings({ appState }) {
  const t = useT();
  const toast = useToast();
  const { data: st, reload } = useRpc('licence.status');
  const isHost = appState?.config?.mode === 'host';
  const [text, setText] = useState('');
  const [problem, setProblem] = useState(null);
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState('');
  const file = useRef(null);

  useEffect(() => {
    if (isHost) window.fc.licence.machineCode().then((r) => r?.ok && setCode(r.result.code), () => {});
  }, [isHost]);

  const errorText = (e, detail) => t(`licence.err.${e}`, { name: detail?.machineName || '' });
  const run = async (fn) => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      const r = await fn();
      if (r?.ok) {
        setText('');
        toast.success(t('licence.activated'));
      } else if (r?.pending) setProblem(t('licence.pending'));
      else setProblem(errorText(r?.error || 'OFFLINE', r?.detail));
      reload();
    } finally {
      setBusy(false);
    }
  };
  const importKey = () => run(() => window.fc.licence.importKey(text));
  const importFile = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (f) await run(async () => window.fc.licence.importFile(await f.text()));
  };

  if (!st) return <div className="card settings-section"><div className="card-pad muted">…</div></div>;
  const pending = st.status === 'unactivated' && st.pending;
  const row = (label, value) => (
    <div style={{ display: 'flex', gap: 12, padding: '6px 0' }}>
      <span className="muted" style={{ width: 220, flex: 'none' }}>{label}</span>
      <span className="strong" style={{ minWidth: 0 }}>{value}</span>
    </div>
  );
  const limit = (n) => (n == null ? t('licence.unlimited') : n);
  const features = st.features === '*' ? t('licence.allFeatures') : st.features.length ? st.features.join(', ') : t('licence.noFeatures');

  return (
    <div className="card settings-section">
      <div className="card-pad">
        <div className="muted">{t('licence.intro')}</div>
        {!st.enforce && <div className="muted small" style={{ marginTop: 8 }}>{t('licence.notEnforced')}</div>}
        {!isHost && <div className="muted small" style={{ marginTop: 8 }}>{t('licence.hostOnly')}</div>}

        <div style={{ marginTop: 16 }}>
          <div className="strong">{t(`licence.s.${st.status}`)}</div>
          {st.warnings.map((w) => <div key={w} className="muted small">{t(`licence.w.${w}`)}</div>)}
          {st.error && <div className="muted small">{errorText(st.error.code, st.error.detail)}</div>}
          {pending && <div className="muted small">{t('licence.pending')}</div>}
        </div>

        {st.club && (
          <div style={{ marginTop: 12 }}>
            {row(t('licence.club'), st.club)}
            {row(t('licence.type'), t(`licence.type.${st.type}`))}
            {row(t('licence.validUntil'), st.validUntil || t('licence.never'))}
            {st.status !== 'unactivated' && row(t('licence.features'), features)}
            {st.status !== 'unactivated' && row(t('licence.pcs'), limit(st.maxPcs))}
            {st.status !== 'unactivated' && row(t('licence.students'), limit(st.maxStudents))}
          </div>
        )}

        {isHost && (
          <div style={{ marginTop: 20, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <label className="strong" htmlFor="licence-key">{t('licence.paste')}</label>
            <textarea id="licence-key" className="textarea" rows={4} value={text} placeholder={t('licence.pastePlaceholder')} onChange={(e) => setText(e.target.value)} spellCheck={false} />
            {problem && <div className="small" role="alert">{problem}</div>}
            <div style={{ display: 'flex', gap: 8 }}>
              <Button onClick={importKey} disabled={busy || !text.trim()}>{t('licence.activate')}</Button>
              <Button variant="ghost" icon={FileUp} onClick={() => file.current?.click()} disabled={busy}>{t('licence.importFile')}</Button>
              <input ref={file} type="file" hidden onChange={importFile} />
            </div>
            {code && (
              <div style={{ marginTop: 8 }}>
                <div className="strong">{t('licence.machineCode')}</div>
                <div className="muted small">{t('licence.machineCodeHint')}</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6 }}>
                  <code style={{ wordBreak: 'break-all' }}>{code}</code>
                  <Button variant="ghost" size="sm" icon={Copy} aria-label={t('licence.copy')} title={t('licence.copy')}
                    onClick={() => navigator.clipboard?.writeText(code).then(() => toast.success(t('licence.copied')), () => {})} />
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
