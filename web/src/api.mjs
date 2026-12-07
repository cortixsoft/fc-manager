// Thin same-origin client of the club host's web API (fcmanager-server src/web). JSON in and out, cookie 'cx_web'
// is the browser's own (httpOnly), so nothing is stored here. Errors carry the server's `error` code.
import { b64u } from './crypto.mjs';

export class ApiError extends Error {
  constructor(status, code) {
    super(code);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

// fetchImpl is injectable for tests; the page uses the global one.
export function createApi(fetchImpl = (...a) => globalThis.fetch(...a)) {
  async function send(path, { method = 'GET', body, keepalive } = {}) {
    let res;
    try {
      res = await fetchImpl(path, {
        method,
        credentials: 'same-origin',
        cache: 'no-store',
        ...(keepalive ? { keepalive: true } : {}),
        headers: body === undefined ? {} : { 'content-type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new ApiError(0, 'NETWORK');
    }
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new ApiError(res.status, (data && data.error) || 'ERROR');
    }
    return res;
  }
  const json = async (path, opts) => (await send(path, opts)).json();
  const post = (path, body, extra) => json(path, { method: 'POST', body, ...extra });

  return {
    kdf: (username) => json(`/api/kdf?u=${encodeURIComponent(username)}`),
    inviteAccept: (body) => post('/api/invite/accept', body),
    inviteTotp: ({ enrollTicket, code }) => post('/api/invite/totp', { enrollTicket, code }),
    login: ({ username, authKey }) => post('/api/login', { username, authKey }),
    totp: ({ ticket, code }) => post('/api/totp', { ticket, code }),
    // keepalive: the page reloads right after, which would cancel a plain request and leave the cookie alive
    logout: () => post('/api/logout', {}, { keepalive: true }),
    password: (body) => post('/api/password', body),
    club: () => json('/api/club'),
    clubLogoUrl: () => '/api/club/logo',
    me: () => json('/api/me'),
    key: () => json('/api/key'),
    // The bytes are only trusted after crypto.openExtract has verified every frame and the trailer.
    async extract() {
      const res = await send('/api/extract');
      const bytes = new Uint8Array(await res.arrayBuffer());
      return {
        bytes,
        madeAt: res.headers.get('x-made-at'),
        reportApi: Number(res.headers.get('x-report-api')),
        wrappedDk: b64u.decode(res.headers.get('x-wrapped-dk') || ''),
      };
    },
    audit: ({ kind, report, params }) => post('/api/audit', { kind, report, params }),
  };
}
