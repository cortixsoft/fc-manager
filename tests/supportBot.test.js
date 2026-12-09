// Support bot link helper (src/supportBot.mjs).
const test = require('node:test');
const assert = require('node:assert');

test('supportBotUrl builds the t.me link only for a valid bot username', async () => {
  const { supportBotUrl } = await import('../src/supportBot.mjs');
  assert.strictEqual(supportBotUrl('CortixSoftSupportBot'), 'https://t.me/CortixSoftSupportBot');
  assert.strictEqual(supportBotUrl(' cortix_support_bot '), 'https://t.me/cortix_support_bot');
  for (const bad of ['', '   ', null, undefined, 42, 'Bot', 'abc', 'NotABotName', '1abcbot', 'a b_bot', 'x/../evilbot', 'a'.repeat(40) + 'bot']) {
    assert.strictEqual(supportBotUrl(bad), null, String(bad));
  }
});
