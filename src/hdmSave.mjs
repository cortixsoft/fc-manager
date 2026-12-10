// Saves a payment whose ՀԴՄ receipt is printed, with the receipt number in the same save.
// save: { method, params, full } (full: see «withReceipt» in electron/service.js); result: the ՀԴՄ's answer.
// again: it may be saved already (a repeat); at: when it was printed, for a payment left over from before a restart.
const pad = (n) => String(n).padStart(2, '0');
const dayOf = (at) => {
  const d = new Date(at);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export async function savePrinted(rpc, save, result, { again = false, at = null } = {}) {
  const receipt = { receipt: result.receiptNo, crn: result.crn, fiscal: result.fiscalNo, line: result.line };
  const r = await rpc(save.method, { ...(at ? { paidAt: dayOf(at) } : {}), ...save.params, hdm: { ...receipt, full: save.full, again, at } });
  if (r.receiptSaved) return r;
  // An older main computer saved only the payment.
  const ids = r.ids || [r.id];
  const full = Object.fromEntries(ids.map((id, i) => [id, typeof save.full === 'object' ? save.full?.[r.periods ? r.periods[i] : id] : save.full]));
  if (ids.length) await rpc('charges.setReceipt', { ids, ...receipt, full }).catch(() => {});
  return r;
}
