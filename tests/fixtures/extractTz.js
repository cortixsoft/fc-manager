// Run as a child with TZ=UTC: prints the dashboard period and the debts the extract shows (argv[2] = extract file).
(async () => {
  const { openAdapter } = require('../helpers/extractAdapter');
  const { createExtractRpc } = await import('../../electron/extractRpc.mjs');
  const rpc = createExtractRpc(await openAdapter(process.argv[2], { readOnly: true }));
  const summary = rpc.call('dashboard.summary', {});
  const debts = rpc.call('reports.sheet', { kind: 'debts' });
  console.log(JSON.stringify({ tz: process.env.TZ, period: summary.data.collections.at(-1).period, debts: debts.data.map((d) => d.debt) }));
})();
