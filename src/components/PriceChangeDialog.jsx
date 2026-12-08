import { useState } from 'react';
import { FileSpreadsheet, Save } from 'lucide-react';
import { useT } from '../i18n';
import { rpc, useRpc, addMonths, currentPeriod, money, todayIso } from '../lib';
import { Button, Field, Loading, Modal, useAction, useClub } from './ui';
import { useAuth } from './Auth';

// Special fee shown as a discount on the new price, e.g. 12 500 of 25 000 = 50 %.
const discountNow = (fee, price) => Math.round(100 - (fee * 100) / price);

function Section({ title, children }) {
  return (
    <div style={{ marginTop: 14 }}>
      <div className="strong" style={{ marginBottom: 6 }}>{title}</div>
      <div className="table-wrap" style={{ maxHeight: 220, overflow: 'auto' }}>
        <table className="table">{children}</table>
      </div>
    </div>
  );
}

// Asks "from which month", shows what a price change would do, then schedules it (the main PC applies it).
// kind: 'training' | 'championship'. onDone(appliedNow) after a saved change; onClose when left without saving.
export default function PriceChangeDialog({ kind, oldPrice, newPrice, onClose, onDone }) {
  const t = useT();
  const act = useAction();
  const club = useClub();
  const auth = useAuth();
  const now = currentPeriod();
  const [from, setFrom] = useState(addMonths(now, 1));
  const [saving, setSaving] = useState(false);
  const validFrom = /^\d{4}-(0[1-9]|1[0-2])$/.test(from) && from >= now;
  const { data, loading, error } = useRpc('prices.preview', { kind, oldPrice, newPrice, from }, { skip: !validFrom });
  const cur = (n) => money(n, club.currency);
  const ready = validFrom && !!data && !loading && !error;

  const rows = data?.students || [];
  const by = (rule) => rows.filter((s) => s.rule === rule);
  const changed = rows.filter((s) => s.rule === 'price' || s.rule === 'share');
  const special = by('special');
  const above = by('above');
  const free = by('free');
  const ruleText = (s) => t(`prices.rule.${s.rule}`);

  const save = async () => {
    if (!ready || saving) return;
    setSaving(true);
    const appliedNow = from === now;
    const ok = await act(
      () => rpc('prices.schedule', { kind, oldPrice, newPrice, from }),
      appliedNow ? t('prices.applied') : t('prices.scheduled', { from })
    );
    setSaving(false);
    if (ok) onDone(appliedNow);
  };

  // Same pattern as the other screens (see ActivityLog): saveXlsx names the Excel tick of the user.
  const exportFile = () =>
    act(async () => {
      const r = await window.fc.saveXlsx({
        perm: 'payments.excel',
        kind: 'table',
        defaultName: `${t('prices.tab')} ${todayIso()}.xlsx`.replace(/[\\/:*?"<>|]/g, '_'),
        sheetName: t('prices.tab'),
        title: `${club.club_name || 'FC Manager'} — ${t('prices.changeTitle', { kind: t(`prices.${kind}`) })}`,
        subtitle: `${cur(oldPrice)} → ${cur(newPrice)} · ${from}`,
        columns: [
          { key: 'name', header: t('students.name'), width: 30 },
          { key: 'group', header: t('students.group'), width: 22 },
          { key: 'oldFee', header: t('prices.oldFee'), width: 14 },
          { key: 'newFee', header: t('prices.newFee'), width: 14 },
          { key: 'rule', header: t('prices.rule'), width: 20 },
        ],
        rows: rows.map((s) => ({ name: s.name, group: s.group || '', oldFee: s.oldFee, newFee: s.newFee, rule: ruleText(s) })),
        currencySymbol: money(0, club.currency).replace(/[\d,.\s]/g, '') || club.currency,
      });
      if (!r.ok) throw Object.assign(new Error(r.detail || r.error), { code: r.error, detail: r.detail });
      return r;
    }, t('reports.saved'));

  const feeTable = (list, withNew, withDiscount) => (
    <>
      <thead>
        <tr>
          <th>{t('students.name')}</th>
          <th>{t('students.group')}</th>
          <th className="num">{t('prices.oldFee')}</th>
          {withNew && <th className="num">{t('prices.newFee')}</th>}
        </tr>
      </thead>
      <tbody>
        {list.map((s) => (
          <tr key={s.id}>
            <td>{s.name}</td>
            <td>{s.group}</td>
            <td className="num">
              {cur(s.oldFee)}
              {withDiscount && s.oldFee > 0 && <span className="muted small"> · {t('prices.discountNow', { n: discountNow(s.oldFee, newPrice) })}</span>}
            </td>
            {withNew && <td className="num">{cur(s.newFee)}</td>}
          </tr>
        ))}
      </tbody>
    </>
  );

  return (
    <Modal
      title={t('prices.changeTitle', { kind: t(`prices.${kind}`) })}
      onClose={saving ? undefined : onClose}
      width={760}
      footer={
        <>
          {ready && auth.can('payments.excel') && rows.length > 0 && (
            <Button icon={FileSpreadsheet} onClick={exportFile} style={{ marginRight: 'auto' }}>
              Excel
            </Button>
          )}
          <Button onClick={onClose} disabled={saving}>
            {t('common.cancel')}
          </Button>
          <Button variant="primary" icon={Save} disabled={!ready || saving} onClick={save}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <div className="strong">
        {cur(oldPrice)} → {cur(newPrice)}
      </div>
      <Field label={t('prices.from')} hint={t('prices.fromHint')}>
        <input className="input" type="month" min={now} value={from} onChange={(e) => setFrom(e.target.value)} style={{ maxWidth: 200 }} />
      </Field>

      {validFrom && loading && <Loading />}
      {validFrom && !loading && error && <div className="small" style={{ color: 'var(--danger, #c0392b)' }}>{t('prices.previewFailed')}</div>}

      {ready && (
        <>
          <div style={{ marginTop: 10 }}>{t('prices.summary', { changed: changed.length, special: special.length, above: above.length, free: free.length })}</div>
          <div className="small muted">{t('prices.inactiveNote')}</div>

          {changed.length === 0 && <div className="small muted" style={{ marginTop: 10 }}>{t('prices.noChange')}</div>}
          {changed.length > 0 && <Section title={t('prices.secChanged')}>{feeTable(changed, true, false)}</Section>}
          {special.length > 0 && <Section title={t('prices.secSpecial')}>{feeTable(special, false, true)}</Section>}
          {above.length > 0 && <Section title={t('prices.secAbove')}>{feeTable(above, false, false)}</Section>}
          {free.length > 0 && <Section title={t('prices.secFree')}>{feeTable(free, false, false)}</Section>}

          {data.paid.length > 0 && (
            <Section title={t('prices.secPaid')}>
              <tbody>
                {data.paid.map((p, i) => (
                  <tr key={i}>
                    <td>{p.name}</td>
                    <td>{p.period}</td>
                    <td className="num">{cur(p.amount)}</td>
                    <td>{t('prices.statusPaid')}</td>
                  </tr>
                ))}
              </tbody>
            </Section>
          )}
          {data.excused?.length > 0 && (
            <Section title={t('prices.secExcused')}>
              <tbody>
                {data.excused.map((p, i) => (
                  <tr key={i}>
                    <td>{p.name}</td>
                    <td>{p.period}</td>
                    <td className="num">{cur(p.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </Section>
          )}
          {data.otherGroups.length > 0 && (
            <Section title={t('prices.secGroups')}>
              <tbody>
                {data.otherGroups.map((g) => (
                  <tr key={g.id}>
                    <td>{g.name}</td>
                    <td className="num">{cur(g.monthly_fee)}</td>
                  </tr>
                ))}
              </tbody>
            </Section>
          )}
          {data.automations.length > 0 && (
            <Section title={t('prices.secAutomations')}>
              <tbody>
                {data.automations.map((a) => (
                  <tr key={a.id}>
                    <td>{a.name}</td>
                    <td className="num">{cur(a.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </Section>
          )}
        </>
      )}
    </Modal>
  );
}
