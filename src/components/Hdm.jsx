import { Fragment, createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Printer, RotateCcw, CheckCircle2, AlertTriangle, PlugZap, FileText, Copy, Receipt, Wallet, ListOrdered, ChevronDown, ChevronRight } from 'lucide-react';
import { useT } from '../i18n';
import { rpc, money, khNo } from '../lib';
import { Badge, Button, Field, Modal, useClub, useConfirm, useToast } from './ui';
import { SERVICES } from '../clubLists';
import { savePrinted } from '../hdmSave.mjs';

// Services with a receipt line of their own unless changed (as in electron/hdm.js).
const DEFAULT_SERVICE_LINES = { 'Դարպասապահ 4': { name: 'Դարպասապահների ամսական 4 մարզում', code: '2005' } };

// ՀԴՄ (fiscal receipt) around a payment. Settings live per computer (appState.config.hdm).
// Test mode: the payment is saved first, then a simulated receipt is shown (afterPayment).
// Device mode: the receipt goes to the real ՀԴՄ first — for a card the customer pays on the device —
// and the payment is saved at the moment the ՀԴՄ confirms, together with the receipt number (beforePayment). The job is
// on disk from before the printing until it is saved (electron/hdmPending.js): what a power cut left is asked about here.
const HdmCtx = createContext({
  enabled: false,
  device: false,
  beforePayment: async () => undefined,
  afterPayment: async () => null,
  print: async () => null,
  returnReceipt: async () => false,
});
export const useHdm = () => useContext(HdmCtx);

const LAST_CRN = 'fc.hdm.crn';
const rememberCrn = (crn) => {
  try {
    if (crn) localStorage.setItem(LAST_CRN, crn);
  } catch {
    /* per-PC convenience only */
  }
};
const lastCrn = () => {
  try {
    return localStorage.getItem(LAST_CRN) || '';
  } catch {
    return '';
  }
};

export function HdmProvider({ settings, operator, children }) {
  const t = useT();
  const toast = useToast();
  const confirm = useConfirm();
  const [job, setJob] = useState(null);
  const device = settings?.mode === 'device';
  const needs = (method) => !!settings?.enabled && (settings.methods || []).includes(method);

  const open = useCallback((p) => new Promise((resolve) => setJob({ ...p, resolve })), []);
  // Receipts printed (or maybe printed) whose payment is not saved yet: one window each. Returns them.
  const openLeft = useCallback(async () => {
    const left = (await window.fc.hdmPending().catch(() => [])) || [];
    for (const e of left) await open({ ...e.job, before: true, left: e });
    return left;
  }, [open]);
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    openLeft();
  }, [openLeft]);
  const api = useMemo(
    () => ({
      enabled: !!settings?.enabled,
      test: !device,
      device: !!settings?.enabled && device,
      // Device mode: prints the receipt and saves the payment p.save ({ method, params, full }, see hdmSave.mjs).
      // p.studentId: whose payment it is. The receipt result with «saved» (the save's answer); false: it didn't go through, nothing is saved; null: close
      // the payment window (a receipt is waiting for its payment: paying again here would print it twice);
      // undefined: no receipt is needed, save as usual.
      beforePayment: async (p) => {
        if (!device || !needs(p.method)) return undefined;
        // Only the same student's payment stops: another student's leftover must not block the till.
        const left = await openLeft();
        if (left.some((e) => e.job.studentId === p.studentId)) return null;
        return open({ ...p, before: true });
      },
      // Test mode, after saving a payment: shows the simulated receipt.
      afterPayment: (p) => (!device && needs(p.method) ? open(p) : Promise.resolve(null)),
      // Print on request (e.g. a receipt that failed earlier, or a test receipt).
      print: (p) => (settings?.enabled ? open(p) : Promise.resolve(null)),
      // A full return receipt on the ՀԴՄ for a paid charge; its payments become unpaid again.
      returnReceipt: async (charge) => {
        if (!(await confirm({ title: t('hdm.returnTitle'), text: t('hdm.returnConfirm', { no: khNo(charge.hdm_receipt) }), confirmLabel: t('hdm.return') })))
          return false;
        const r = await window.fc.hdmAction({ kind: 'return', receiptNo: charge.hdm_receipt, crn: charge.hdm_crn || lastCrn() });
        if (!r.ok) {
          toast.error(errorText(t, r));
          return false;
        }
        await rpc('charges.receiptReturned', { receipt: charge.hdm_receipt, crn: charge.hdm_crn, returnNo: r.result.receiptNo });
        toast.success(t('hdm.returned', { no: khNo(r.result.receiptNo) }));
        return true;
      },
    }),
    [settings, open, openLeft, device, t, toast, confirm]
  );

  return (
    <HdmCtx.Provider value={api}>
      {children}
      {job && (
        <ReceiptModal
          key={job.left?.id || 'job'}
          job={job}
          test={!device && !job.left}
          operator={operator}
          onClose={(result) => {
            job.resolve(result === undefined ? (job.before ? false : null) : result);
            setJob(null);
          }}
        />
      )}
    </HdmCtx.Provider>
  );
}

// { chargeId: the full price before the discount } of a receipt's payments, saved for the sales report.
export const fullPrices = (items) =>
  Object.fromEntries(items.filter((i) => i.id).map((i) => [i.id, Math.max(Number(i.fullPrice) || 0, Number(i.amount) || 0)]));

const errorText = (t, r) => {
  const msg = t(`error.${r.error}`, r.params && typeof r.params === 'object' ? r.params : undefined);
  return `${msg === `error.${r.error}` ? r.error : msg}${r.detail && r.error !== 'HDM_CARD_FAILED' ? ` (${r.detail})` : ''}`;
};

/**
 * job: { items: [{ id?, label, amount }], method, student, practice?, before? }
 * practice: a test receipt from Settings, not tied to a payment.
 * before: device mode — nothing is saved yet; onClose(false) means «don't save the payment», onClose(null): decide later.
 * save: the payment to save when it is printed. left: a job left over from before ({ id, at, result }), not printed again.
 */
function ReceiptModal({ job, test, operator, onClose }) {
  const t = useT();
  const confirm = useConfirm();
  const left = job.left;
  // printing | saving | done | error | uncertain (printed?) | unsaved (printed, the payment is not saved)
  const [state, setState] = useState(left ? (left.result ? 'unsaved' : 'uncertain') : 'printing');
  const [result, setResult] = useState(left?.result || null);
  const noteId = useRef(left?.id || null);
  const tried = useRef(!!left); // the payment may be saved already: saving again must not add a second one
  const [error, setError] = useState(null);
  const [manualNo, setManualNo] = useState('');
  const total = job.items.reduce((s, i) => s + Number(i.amount || 0), 0);
  const viaPos = !test && job.before && job.method === 'card';
  const ids = job.items.map((i) => i.id).filter(Boolean);

  const forget = () => (noteId.current ? window.fc.hdmPendingDone(noteId.current).catch(() => {}) : null);
  const savePayment = async (res) => {
    setResult(res);
    setError(null);
    setState('saving');
    try {
      const saved = await savePrinted(rpc, job.save, res, { again: tried.current, at: left?.at });
      await forget();
      setResult({ ...res, saved });
      setState('done');
    } catch (err) {
      tried.current = true;
      setError({ error: err?.code || 'INTERNAL', detail: typeof err?.detail === 'string' ? err.detail : '', params: err?.detail });
      setState('unsaved');
    }
  };
  const dontSave = async () => {
    if (!(await confirm({ title: t('hdm.dontSave'), text: t('hdm.dontSaveConfirm', { no: khNo(result.receiptNo) }), confirmLabel: t('hdm.dontSave') }))) return;
    await forget();
    onClose(false);
  };
  const notPrinted = async () => {
    await forget();
    cancel();
  };

  const send = useCallback(async () => {
    setState('printing');
    setError(null);
    const r = await window.fc.hdmPrint({
      items: job.items.map(({ label, amount, fullPrice, part, monthPrice, holiday }) => ({
        label,
        amount: Number(amount),
        ...(Number(fullPrice) > Number(amount) ? { fullPrice: Number(fullPrice) } : {}),
        // A month's fee: printed as the monthly fee × the share of the month (30000.00 × 1.000, × 0.500), then the discount.
        ...(Number(monthPrice) > 0 ? { part: Number(part) > 0 && Number(part) <= 1 ? Number(part) : 1, monthPrice: Number(monthPrice), holiday: !!holiday } : {}),
      })),
      champ: !!job.champ,
      service: job.service || null,
      total,
      method: job.method,
      student: job.student,
      cashier: operator,
      // Printing for a payment already recorded: it was paid already, don't ask the ՀԴՄ terminal for a card.
      paidElsewhere: !job.before && !test,
      practice: !!job.practice, // a test receipt from Settings (needs «settings.hdm», not a payment's ticks)
      ...(job.before && job.save ? { pending: { items: job.items, method: job.method, student: job.student, studentId: job.studentId, champ: !!job.champ, service: job.service || null, save: job.save } } : {}),
    });
    noteId.current = r.pendingId || null;
    if (!r.ok) {
      setError(r);
      setState(r.uncertain ? 'uncertain' : 'error');
      return;
    }
    rememberCrn(r.result.crn);
    if (job.before && job.save) return savePayment(r.result);
    // After a payment (test mode, or printing later): the receipt goes onto the saved payments.
    if (ids.length)
      await rpc('charges.setReceipt', {
        ids,
        receipt: r.result.receiptNo,
        crn: r.result.crn,
        fiscal: r.result.fiscalNo,
        line: r.result.line,
        full: fullPrices(job.items),
      }).catch(() => {});
    setResult(r.result);
    setState('done');
  }, [job, total, operator, ids.join(',')]);

  // «The receipt was printed»: the number read from the paper.
  const confirmManual = async () => {
    const res = { test: false, receiptNo: manualNo.trim(), fiscalNo: '', crn: lastCrn(), printedAt: left?.at || new Date().toISOString(), manual: true };
    if (job.before && job.save) {
      // On disk first: a power cut during the save must not ask for the number again (a typo would make it another receipt).
      if (noteId.current) await window.fc.hdmPendingPrinted(noteId.current, res).catch(() => {});
      return savePayment(res);
    }
    if (ids.length) await rpc('charges.setReceipt', { ids, receipt: res.receiptNo, crn: res.crn }).catch(() => {});
    onClose(res);
  };

  useEffect(() => {
    if (!left) send();
  }, []);

  const cancel = () => onClose(job.before ? false : null);
  return (
    <Modal
      title={t('hdm.title')}
      onClose={() => {
        if (state === 'printing' || state === 'saving') return;
        if (state === 'done') onClose(result);
        else if (noteId.current) onClose(null); // still noted on disk: asked again at the next payment or start
        else cancel();
      }}
      width={480}
      footer={
        state === 'printing' || state === 'saving' ? (
          <span className="row muted small">
            <span className="spinner" style={{ width: 16, height: 16 }} /> {t(state === 'saving' ? 'hdm.savingPayment' : viaPos ? 'hdm.waitingCard' : 'hdm.sending')}
          </span>
        ) : state === 'unsaved' ? (
          <>
            <Button onClick={dontSave}>{t('hdm.dontSave')}</Button>
            <Button variant="primary" icon={CheckCircle2} onClick={() => savePayment(result)}>
              {t('hdm.savePayment')}
            </Button>
          </>
        ) : state === 'error' ? (
          <>
            <Button onClick={cancel}>{t(job.before ? 'hdm.cancelPayment' : 'hdm.skip')}</Button>
            <Button variant="primary" icon={RotateCcw} onClick={send}>
              {t('hdm.retry')}
            </Button>
          </>
        ) : state === 'uncertain' ? (
          <>
            <Button onClick={notPrinted}>{t('hdm.notPrinted')}</Button>
            <Button
              variant="primary"
              icon={CheckCircle2}
              disabled={!manualNo.trim()}
              onClick={confirmManual}
            >
              {t('hdm.wasPrinted')}
            </Button>
          </>
        ) : (
          <Button variant="primary" icon={CheckCircle2} onClick={() => onClose(result)}>
            {t('hdm.done')}
          </Button>
        )
      }
    >
      <div className="stack" style={{ alignItems: 'center' }}>
        {test && <div className="hdm-test-note">{t('hdm.testNote')}</div>}
        {state === 'printing' && viaPos && <div className="hdm-test-note">{t('hdm.payOnDevice', { amount: money(total, 'AMD') })}</div>}
        {state === 'error' && (
          <div className="row small" style={{ color: 'var(--bad)', alignSelf: 'stretch' }}>
            <AlertTriangle size={16} />
            {errorText(t, error)}
          </div>
        )}
        {state === 'error' && job.before && <div className="small muted" style={{ alignSelf: 'stretch' }}>{t('hdm.notSaved')}</div>}
        {state === 'unsaved' && (
          <div className="stack" style={{ alignSelf: 'stretch', gap: 6 }}>
            <div className="row small" style={{ color: 'var(--warn)' }}>
              <AlertTriangle size={16} />
              {t('hdm.unsaved')}
            </div>
            {error && <div className="small" style={{ color: 'var(--bad)' }}>{errorText(t, error)}</div>}
          </div>
        )}
        {state === 'uncertain' && (
          <div className="stack" style={{ alignSelf: 'stretch', gap: 10 }}>
            <div className="row small" style={{ color: 'var(--warn)' }}>
              <AlertTriangle size={16} />
              {t(left ? 'hdm.uncertainLeft' : 'hdm.uncertain')}
            </div>
            <Button size="sm" icon={Copy} onClick={() => window.fc.hdmAction({ kind: 'lastCopy' })}>
              {t('hdm.lastCopy')}
            </Button>
            <Field label={t('hdm.receiptNoFromPaper')}>
              <input className="input" value={manualNo} onChange={(e) => setManualNo(e.target.value)} placeholder="123" />
            </Field>
          </div>
        )}
        <ReceiptSlip job={job} total={total} result={result} at={left?.at} test={test} operator={operator} faded={state !== 'done' && state !== 'unsaved'} />
        {state === 'error' && !job.before && <div className="small muted">{t('hdm.laterHint')}</div>}
      </div>
    </Modal>
  );
}

function ReceiptSlip({ job, total, result, at, test, operator, faded }) {
  const t = useT();
  const club = useClub();
  const when = result ? new Date(result.printedAt) : at ? new Date(at) : new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const stamp = `${pad(when.getDate())}/${pad(when.getMonth() + 1)}/${when.getFullYear()} ${pad(when.getHours())}:${pad(when.getMinutes())}`;
  return (
    <div className={`receipt ${faded ? 'faded' : ''}`}>
      <div className="center strong">{club.club_name || 'FC Manager'}</div>
      {club.club_address && <div className="center">{club.club_address}</div>}
      <div className="center strong" style={{ marginTop: 6 }}>
        {t('hdm.receipt')}
        {test ? ` · ${t('hdm.testShort')}` : ''}
      </div>
      <div className="sep" />
      <div className="line">
        <span>{t('hdm.date')}</span>
        <span>{stamp}</span>
      </div>
      {operator && (
        <div className="line">
          <span>{t('hdm.cashier')}</span>
          <span>{operator}</span>
        </div>
      )}
      {job.student && (
        <div className="line">
          <span>{t('payments.student')}</span>
          <span>{job.student}</span>
        </div>
      )}
      <div className="sep" />
      {job.items.map((i, k) => {
        const full = Number(i.fullPrice) || 0;
        const pct = full > Number(i.amount) ? Math.round(((full - Number(i.amount)) / full) * 10000) / 100 : 0;
        if (!(pct > 0 && pct < 100))
          return (
            <div className="line" key={k}>
              <span>{i.label}</span>
              <span>{money(i.amount, club.currency)}</span>
            </div>
          );
        // As the ՀԴՄ prints it: the full price, «Զեղչ», then what is paid.
        return (
          <Fragment key={k}>
            <div className="line">
              <span>{i.label}</span>
              <span>{money(full, club.currency)}</span>
            </div>
            <div className="line muted">
              <span>
                {t('hdm.discount')} {pct}%
              </span>
              <span>−{money(full - Number(i.amount), club.currency)}</span>
            </div>
            <div className="line">
              <span />
              <span>{money(i.amount, club.currency)}</span>
            </div>
          </Fragment>
        );
      })}
      <div className="sep" />
      <div className="line total">
        <span>{t('hdm.total')}</span>
        <span>{money(total, club.currency)}</span>
      </div>
      <div className="line">
        <span>{t('payments.method')}</span>
        <span>{t(`method.${job.method}`)}</span>
      </div>
      <div className="sep" />
      <div className="line">
        <span>{t('hdm.receiptNo')}</span>
        <span>{result ? khNo(result.receiptNo) : '……'}</span>
      </div>
      <div className="line">
        <span>{t('hdm.fiscalNo')}</span>
        <span>{result ? result.fiscalNo || '—' : '……'}</span>
      </div>
      {test && <div className="center small" style={{ marginTop: 8 }}>{t('hdm.testFooter')}</div>}
    </div>
  );
}

// Settings → This computer: the ՀԴՄ section.
export function HdmSettings({ settings, onChange }) {
  const t = useT();
  const hdm = useHdm();
  const toast = useToast();
  const confirm = useConfirm();
  const [s, setS] = useState(settings || {});
  const [check, setCheck] = useState(null); // { busy } | { result } | { error }
  const [busy, setBusy] = useState(null);
  const [showServices, setShowServices] = useState(false);
  const set = (patch) => {
    const next = { ...s, ...patch };
    setS(next);
    const { testCounter, ...save } = next; // the counter is kept by the main process
    onChange(save);
  };
  const toggleMethod = (m) => {
    const methods = new Set(s.methods || []);
    methods.has(m) ? methods.delete(m) : methods.add(m);
    set({ methods: [...methods] });
  };
  const device = s.mode === 'device';
  const runCheck = async () => {
    setCheck({ busy: true });
    const r = await window.fc.hdmTest();
    setCheck(r.ok ? { result: r.result } : { error: errorText(t, r) });
  };
  const run = async (kind, ask) => {
    if (ask && !(await confirm(ask))) return;
    setBusy(kind);
    const r = await window.fc.hdmAction({ kind });
    setBusy(null);
    r.ok ? toast.success(t('hdm.sent')) : toast.error(errorText(t, r));
  };
  const input = (k, { raw, ...props } = {}) => (
    <input className="input" value={s[k] || ''} onChange={(e) => set({ [k]: raw ? e.target.value : e.target.value.trim() })} {...props} />
  );
  const serviceLines = s.serviceLines ?? DEFAULT_SERVICE_LINES;
  const ownLines = SERVICES.filter((sv) => serviceLines[sv]?.name && serviceLines[sv]?.code).length;
  return (
    <>
      {/* ---------------------------------------------------------- the device */}
      <div className="card settings-section">
        <div className="card-head">
          <Receipt size={17} />
          <h3>{t('hdm.section')}</h3>
          <div className="spacer" />
          {s.enabled && <Badge tone={device ? 'good' : 'warn'}>{t(device ? 'hdm.mode_device' : 'hdm.mode_test')}</Badge>}
        </div>
        <div className="card-pad">
          <label className="check">
            <input type="checkbox" checked={!!s.enabled} onChange={(e) => set({ enabled: e.target.checked })} />
            <span className="strong">{t('hdm.enable')}</span>
          </label>
          <div className="small muted">{t('hdm.enableHint')}</div>
          {s.enabled && (
            <>
              <div className="field">
                <label>{t('hdm.mode')}</label>
                <div className="seg" style={{ alignSelf: 'flex-start' }}>
                  {['test', 'device'].map((m) => (
                    <button key={m} className={(s.mode || 'test') === m ? 'on' : ''} onClick={() => set({ mode: m })}>
                      {t(`hdm.mode_${m}`)}
                    </button>
                  ))}
                </div>
                <div className="hint">{t(device ? 'hdm.deviceHint' : 'hdm.testHint')}</div>
              </div>
              {device ? (
                <>
                  <div className="grid-2">
                    <Field label={t('hdm.host')}>{input('host', { placeholder: '10.10.10.45' })}</Field>
                    <Field label={t('setup.port')}>{input('port', { placeholder: '1025' })}</Field>
                    <Field label={t('hdm.hdmPassword')} className="span-2">
                      {input('hdmPassword', { type: 'password', raw: true, autoComplete: 'off' })}
                    </Field>
                    <Field label={t('hdm.dep')}>{input('dep', { inputMode: 'numeric' })}</Field>
                    <div />
                    <Field label={t('hdm.cashierNo')}>{input('cashier', { inputMode: 'numeric' })}</Field>
                    <Field label={t('hdm.password')}>{input('password', { type: 'password', raw: true, autoComplete: 'off' })}</Field>
                  </div>
                  <label className="check">
                    <input type="checkbox" checked={s.devicePos !== false} onChange={(e) => set({ devicePos: e.target.checked })} />
                    {t('hdm.devicePos')}
                  </label>
                  <div className="row wrap">
                    <Button icon={PlugZap} onClick={runCheck} disabled={check?.busy}>
                      {t('hdm.check')}
                    </Button>
                  </div>
                  {check?.busy && (
                    <span className="row muted small">
                      <span className="spinner" style={{ width: 16, height: 16 }} /> {t('hdm.checking')}
                    </span>
                  )}
                  {check?.error && (
                    <div className="row small" style={{ color: 'var(--bad)' }}>
                      <AlertTriangle size={16} /> {check.error}
                    </div>
                  )}
                  {check?.result && <CheckResult r={check.result} s={s} />}
                </>
              ) : (
                <div className="row">
                  <Button
                    icon={Printer}
                    onClick={() => hdm.print({ items: [{ label: t('hdm.testItem'), amount: 100 }], method: (s.methods || ['card'])[0] || 'card', practice: true })}
                  >
                    {t('hdm.testPrint')}
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {s.enabled && (
        <>
          {/* ---------------------------------------------------------- which payments get a receipt */}
          <div className="card settings-section">
            <div className="card-head">
              <Wallet size={17} />
              <h3>{t('hdm.methodsTitle')}</h3>
            </div>
            <div className="card-pad">
              <div className="small muted">{t('hdm.methods')}</div>
              <div className="row wrap" style={{ gap: 16 }}>
                {['card', 'easypay', 'transfer'].map((m) => (
                  <label key={m} className="check">
                    <input type="checkbox" checked={(s.methods || []).includes(m)} onChange={() => toggleMethod(m)} />
                    {t(`method.${m}`)}
                  </label>
                ))}
              </div>
              {device && <div className="small muted">{t('hdm.methodsDeviceHint')}</div>}
            </div>
          </div>

          {/* ---------------------------------------------------------- what the receipt line says */}
          <div className="card settings-section">
            <div className="card-head">
              <ListOrdered size={17} />
              <h3>{t('hdm.lines')}</h3>
            </div>
            <div className="card-pad">
              <div className="hdm-lines">
                <div className="hdm-line-head" />
                <div className="hdm-line-head">{t('hdm.productName')}</div>
                <div className="hdm-line-head">{t('hdm.productCode')}</div>
                <div className="strong small">{t('hdm.lineRegular')}</div>
                <input className="input" value={s.productName ?? 'Ուսումնամարզական ծառայություն'} maxLength={50} onChange={(e) => set({ productName: e.target.value })} />
                <input className="input" value={s.productCode ?? '1.7.6'} placeholder="1.7.6" onChange={(e) => set({ productCode: e.target.value })} />
                <div className="strong small">{t('hdm.lineChamp')}</div>
                <input
                  className="input"
                  value={s.champProductName ?? 'Ուսումնամարզական ծառայություն առաջնության թիմ'}
                  maxLength={50}
                  onChange={(e) => set({ champProductName: e.target.value })}
                />
                <input className="input" value={s.champProductCode ?? '1.7.7'} placeholder="1.7.7" onChange={(e) => set({ champProductCode: e.target.value })} />
              </div>
              <div className="small muted">{t('hdm.champHint')}</div>
              <button type="button" className="hdm-fold" onClick={() => setShowServices((v) => !v)}>
                {showServices ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                <span className="strong small">{t('hdm.serviceLinesTitle')}</span>
                <span className="small muted">{t('hdm.serviceLinesCount', { n: ownLines })}</span>
              </button>
              {showServices && (
                <>
                  <div className="small muted">{t('hdm.serviceLines')}</div>
                  <div className="hdm-lines">
                    {SERVICES.map((sv) => {
                      const cur = serviceLines[sv] || {};
                      const put = (k, v) => set({ serviceLines: { ...serviceLines, [sv]: { ...cur, [k]: v } } });
                      return (
                        <Fragment key={sv}>
                          <div className="small">{sv}</div>
                          <input className="input" value={cur.name || ''} placeholder={t('hdm.serviceLineEmpty')} maxLength={50} onChange={(e) => put('name', e.target.value)} />
                          <input className="input" value={cur.code || ''} onChange={(e) => put('code', e.target.value)} />
                        </Fragment>
                      );
                    })}
                  </div>
                </>
              )}
              <div className="grid-2">
                <Field label={t('hdm.adgCode')}>{input('adgCode', { placeholder: '85.51', value: s.adgCode ?? '85.51' })}</Field>
                <Field label={t('hdm.unit')}>{input('unit', { placeholder: 'ամիս', value: s.unit ?? 'ամիս' })}</Field>
                <Field label={t('hdm.partAdgCode')} hint={t('hdm.partAdgCodeHint')}>
                  {input('partAdgCode', { placeholder: '85.60', value: s.partAdgCode ?? '85.60' })}
                </Field>
              </div>
            </div>
          </div>

          {/* ---------------------------------------------------------- the device's daily actions */}
          {device && (
            <div className="card settings-section">
              <div className="card-head">
                <FileText size={17} />
                <h3>{t('hdm.actionsTitle')}</h3>
              </div>
              <div className="card-pad">
                <div className="hdm-actions">
                  <Button icon={FileText} onClick={() => run('x')} disabled={!!busy}>
                    {t('hdm.reportX')}
                  </Button>
                  <div className="small muted">{t('hdm.reportXHint')}</div>
                  <Button
                    icon={FileText}
                    variant="danger"
                    onClick={() => run('z', { title: t('hdm.reportZ'), text: t('hdm.reportZConfirm'), confirmLabel: t('hdm.reportZ') })}
                    disabled={!!busy}
                  >
                    {t('hdm.reportZ')}
                  </Button>
                  <div className="small muted">{t('hdm.reportZHint')}</div>
                  <Button icon={Copy} onClick={() => run('lastCopy')} disabled={!!busy}>
                    {t('hdm.lastCopy')}
                  </Button>
                  <div className="small muted">{t('hdm.lastCopyHint')}</div>
                  <Button icon={Printer} onClick={() => run('sample')} disabled={!!busy}>
                    {t('hdm.sample')}
                  </Button>
                  <div className="small muted">{t('hdm.sampleHint')}</div>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </>
  );
}

// What «Ստուգել կապը» found: the device's operators and departments, and whether the operator signed in.
function CheckResult({ r, s }) {
  const t = useT();
  const good = { color: 'var(--good)' };
  const bad = { color: 'var(--bad)' };
  const op = r.operators.find((o) => String(o.id) === String(s.cashier));
  const depOk = r.deps.some((d) => String(d.id) === String(s.dep)) && (!op || !op.deps.length || op.deps.map(String).includes(String(s.dep)));
  return (
    <div className="cloud-box small">
      <div className="row" style={good}>
        <CheckCircle2 size={15} /> {t('hdm.connected')}
      </div>
      <div>
        <span className="strong">{t('hdm.operators')}:</span> {r.operators.map((o) => `${o.id} — ${o.name}`).join(', ') || '—'}
      </div>
      <div>
        <span className="strong">{t('hdm.deps')}:</span> {r.deps.map((d) => `${d.id} — ${d.name}`).join(', ') || '—'}
      </div>
      <div className="row" style={depOk ? good : bad}>
        {depOk ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />} {t(depOk ? 'hdm.depOk' : 'hdm.depMissing', { dep: s.dep || '—' })}
      </div>
      {r.login && (
        <div className="row" style={r.login === 'ok' ? good : bad}>
          {r.login === 'ok' ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}
          {r.login === 'ok' ? t('hdm.loginOk') : t(`error.${r.login}`)}
        </div>
      )}
    </div>
  );
}

