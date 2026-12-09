// Talks to our licence server (Plan 2): activates a key for this PC and refreshes the activation file.
// Every answer is verified with the public key; a bad network, a timeout or a 5xx is just OFFLINE, never a crash.
const { readActivation } = require('./format');
const { PUBLIC_KEY_PEM } = require('./publicKey');

const TIMEOUT_MS = 10000;

function createLicenceClient({ baseUrl, fetch = globalThis.fetch, machineId, machineName = '', publicKeyPem = PUBLIC_KEY_PEM }) {
  const base = String(baseUrl || '').replace(/\/+$/, '');

  async function post(path, body) {
    if (!base) return { ok: false, error: 'OFFLINE' };
    let res;
    let json;
    try {
      res = await fetch(`${base}${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      json = await res.json();
    } catch {
      return { ok: false, error: 'OFFLINE' };
    }
    // An answer counts only with our server's own error code: a proxy or firewall page with the same status is just "offline".
    const code = json && typeof json === 'object' ? json.error : null;
    if (res.status === 409) return code === 'ALREADY_ACTIVATED' ? { ok: false, error: 'ALREADY_ACTIVATED', detail: { machineName: json.machineName ?? null, activatedAt: json.activatedAt ?? null } } : { ok: false, error: 'OFFLINE' };
    if (res.status === 403) return { ok: false, error: code === 'REVOKED' ? 'REVOKED' : 'OFFLINE' };
    if (res.status === 404) return { ok: false, error: code === 'UNKNOWN_KEY' ? 'UNKNOWN_KEY' : 'OFFLINE' };
    if (!res.ok) return { ok: false, error: 'OFFLINE' };
    const text = json?.activation;
    const r = readActivation(text, publicKeyPem);
    if (!r.ok) return { ok: false, error: r.error === 'BAD_SIGNATURE' ? 'BAD_SIGNATURE' : 'BAD_RESPONSE' };
    if (r.payload.machineId !== machineId) return { ok: false, error: 'WRONG_MACHINE' };
    return { ok: true, activation: text, payload: r.payload, serverTime: typeof json.serverTime === 'string' ? json.serverTime : null };
  }

  return {
    activate: (keyText) => post('/api/licence/activate', { key: keyText, machineId, machineName }),
    check: (activationText) => post('/api/licence/check', { activation: activationText, machineId }),
  };
}

module.exports = { createLicenceClient };
