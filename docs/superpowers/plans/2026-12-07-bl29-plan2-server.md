# BL-29 Plan 2 — Server: web users, extracts, per-client web addresses (cortixsoft-server)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `cortixsoft-server` stores each club's web users and their locked keys and extracts, lets the club's main PC
sync them, and serves `https://<client>.<domain>` with login + 2FA and download-only routes. The server never sees a
password, an unlock key or any club data.

**Architecture:** New folder `src/web/` with one Fastify plugin per surface: club-PC sync (`/v1/web/*`, PC Bearer token,
active host only), web routes (`/api/*` on `<client>.<domain>`, chosen by the Host header), and the bundle server.
Accounts are created only by the club PC's sync. The browser derives `authKey` (sent) and `unlockKey` (never sent) from
the password. The server keeps `scrypt(authKey)`, the TOTP seed, the locked private key and the encrypted extract file.
The panel gets a "Web reports" section on the club page.

**Tech Stack:** Node ≥ 24 CommonJS, Fastify 5, `@fastify/cookie`, `@fastify/rate-limit`, `@fastify/static`, `otpauth`,
`node:sqlite`, `node:test` + `app.inject`. Panel: React 18 + Vite (English only).

**Spec:** `docs/superpowers/specs/2026-12-07-bl29-web-reports-design.md` (FC Manager repo), sections 1, 2, 5, 6.
Plan 1 (done) fixed the extract: `REPORT_API = 1`, file format = copy format v1 (`FCMBAK`), locked to the user's X25519
key, roughly 1.8 MB (0.4 MB gzip).

**Repo / branch:** `C:\Temp\ArzakanyanProjects\fcmanager-server`, new branch `bl-29-web-reports` from `origin/main`
(`ad39a15`; local `main` is 15 commits behind, so do not branch from it).

## Global Constraints
- The server never receives a password, `unlockKey`, private key or plaintext club data. Logs never contain `authKey`,
  TOTP seeds or codes, tokens, cookies, `lockedPriv`, `pub` or `pubMac`.
- Every file write uses tmp, fsync, rename (reuse `createCopyStore` in `src/copies/store.js`). A power cut leaves either
  the old file or the new one, never a half file. DB changes are single transactions.
- A web user of club A can never read, log in or fetch anything through club B's address. Every web query filters by the
  club taken from the Host header.
- On a web host, only the routes listed in Task 5 and Task 6 exist. Nothing changes club data, and there is no other
  write route.
- Unknown or reserved subdomain → plain 404 `not found` (same body as any 404, no hint which clients exist).
- Reserved names: `www panel api reports mail admin app static cdn status help support docs blog shop smtp imap pop ftp
  ns ns1 ns2 vpn test staging dev demo`.
- Web name format: `^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$`.
- Session: idle **5 min**, absolute **1 h** (owner, 2026-12-07). Cookie `cx_web`: httpOnly, secure, sameSite strict,
  path `/`, host-only (no `Domain` attribute).
- Lockout: 5 failed logins per 15 min, per (club, username) and per IP. Failures are logged as `WEB_LOGIN_FAIL` for
  fail2ban (same style as `ADMIN_LOGIN_FAIL`).
- Invite valid **7 days**, single use. Password minimum is enforced in the browser (12 chars, Plan 4). The server checks
  sizes:
  - `authKey` 32 bytes
  - `kdf.salt` 16 bytes
  - `kdf.rounds` integer from 600 000 to 5 000 000
  - `pub` 32 bytes, `pubMac` 32 bytes
  - `lockedPriv` 60–128 bytes
  - all base64url, no padding
- Extract upload: ≤ 50 MB, at most 1 per 3 min per web user, active host PC only, club approved and `web_enabled`.
- Panel text is English (the existing panel is English only). The app's hy/en rule does not apply here.
- `npm test` (all of `test/**/*.test.js`) passes after every task. Commit and push after every task (branch
  `bl-29-web-reports`). Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus
1. **Host header tricks** such as `fcpyunik.cortixsoft.com:443`, upper case, a trailing dot, `x.fcpyunik.cortixsoft.com`,
   or `fcpyunik.cortixsoft.com.evil.com`. The first three resolve to the club. The others get a 404. → Task 1 test
   `parseWebHost edge cases`.
2. **Sync re-sends the same list** after a power cut (the same request twice). Nothing is reset twice, nothing is
   duplicated, the audit cursor does not skip events. → Task 2 test `sync is idempotent`.
3. **Reset while a session is open:** the user's session dies at once, the old extract and key are deleted, and the old
   invite link is refused. → Task 2 test `reset kills sessions and data`.
4. **Upload cut midway** (connection drops at 50%): the old extract is still served whole, and no `.tmp` file is left
   after the request ends. → Task 3 test `interrupted upload keeps the previous extract`.
5. **Username enumeration:** `GET /api/kdf` for an unknown user returns a stable fake salt in the same shape, and a
   wrong password for a real user and an unknown user give the same error and similar timing. → Task 4 test
   `kdf does not reveal users`.

---

### Task 1: Schema, web-host routing and the club-host gate

**Files:**
- Modify: `src/db.js` (append migration 15 before `];` at ~244)
- Create: `src/web/host.js`
- Modify: `src/server.js` (buildApp option `webDomain`, decorate `app.webDomain`; register the gate before other routes),
  `src/panel.js` (panel/api hosts must 404 web `/api/*` paths that are not `/api/admin/*`; keep existing behaviour)
- Modify: `src/main.js` (env `CX_WEB_DOMAIN`, e.g. `cortixsoft.com`; unset means the web feature is off and every web
  host gets a 404)
- Test: `test/web-host.test.js`

**Interfaces:**
- Produces:
  ```js
  // src/web/host.js
  const RESERVED;                                   // Set of the names in Global Constraints
  function validWebName(name) -> boolean            // format + not reserved
  function parseWebHost(hostHeader, domain) -> string|null  // lower-cases, strips :port and one trailing '.', exactly one label before '.'+domain
  function clubForHost(db, hostHeader, domain) -> { id, name, web_name } | null  // approved, !removed, web_enabled=1
  async function webHostGate(request, reply)        // onRequest: on a web host only /api/* (Task 4-5) and bundle paths (Task 6); sets request.webClub; unknown → 404
  ```
- Migration 15 (one SQL string):
  - `ALTER TABLE clubs ADD COLUMN web_name TEXT`
  - `CREATE UNIQUE INDEX clubs_web_name ON clubs(web_name) WHERE web_name IS NOT NULL`
  - `ALTER TABLE clubs ADD COLUMN web_enabled INTEGER NOT NULL DEFAULT 0`
  - `ALTER TABLE clubs ADD COLUMN web_logo BLOB`
  - `ALTER TABLE clubs ADD COLUMN web_display_name TEXT`
  - `web_users`:
    - `id INTEGER PRIMARY KEY`
    - `club_id INTEGER NOT NULL REFERENCES clubs(id)`
    - `app_user_id INTEGER NOT NULL`
    - `username TEXT NOT NULL`
    - `display_name TEXT NOT NULL`
    - `state TEXT NOT NULL` — `invited` / `enrolling` / `key_pending` / `active` / `removed`
    - `invite_hash TEXT`, `invite_expires_at INTEGER`
    - `reset_count INTEGER NOT NULL DEFAULT 0`
    - `auth_hash TEXT`, `kdf_salt TEXT`, `kdf_rounds INTEGER`
    - `totp_secret TEXT`, `totp_last_counter INTEGER`
    - `pub TEXT`, `pub_mac TEXT`, `locked_priv TEXT`
    - `key_ok_at INTEGER`, `last_login_at INTEGER`
    - `created_at INTEGER NOT NULL`, `updated_at INTEGER NOT NULL`
    - `UNIQUE(club_id, app_user_id)`, `UNIQUE(club_id, username)`
  - `web_sessions`:
    - `token_hash TEXT PRIMARY KEY`
    - `web_user_id INTEGER NOT NULL`
    - `created_at INTEGER NOT NULL`, `last_seen_at INTEGER NOT NULL`
    - `ip TEXT`, `ua TEXT`
  - `web_tickets`: `ticket_hash TEXT PRIMARY KEY`, `web_user_id`, `purpose TEXT`, `expires_at INTEGER`
  - `web_extracts`:
    - `web_user_id INTEGER PRIMARY KEY`
    - `file TEXT NOT NULL`, `size INTEGER NOT NULL`, `sha256 TEXT NOT NULL`
    - `made_at TEXT NOT NULL`, `report_api INTEGER NOT NULL`, `received_at INTEGER NOT NULL`
  - `web_audit`:
    - `id INTEGER PRIMARY KEY`
    - `club_id INTEGER NOT NULL`, `web_user_id INTEGER`
    - `kind TEXT NOT NULL`, `ip TEXT`, `ua TEXT`, `meta TEXT`, `at INTEGER NOT NULL`
  - index `web_audit(club_id, id)`
  - `web_server_secret`: one row, `secret BLOB NOT NULL`, generated on first use; it makes the fake salts.

- [ ] **Step 1: Write failing tests** in `test/web-host.test.js`:
  - `parseWebHost edge cases`: with domain `cortixsoft.com`:
    - `'FCPyunik.cortixsoft.com:443'` → `'fcpyunik'`
    - `'fcpyunik.cortixsoft.com.'` → `'fcpyunik'`
    - `'x.fcpyunik.cortixsoft.com'` → `null`
    - `'fcpyunik.cortixsoft.com.evil.com'` → `null`
    - `'cortixsoft.com'` → `null`
    - `'panel.cortixsoft.com'` → `null` (reserved)
  - `validWebName`: `'fc-pyunik'` true; `'-x'`, `'a_b'`, `'www'`, a 33-char name → false.
  - `unknown club host is a plain 404`: `app.inject({ url:'/api/club', headers:{ host:'nobody.cortixsoft.com' } })` gives
    404 with the same body as `/nope` on `panel.cortixsoft.com`.
  - `web routes are not reachable on panel/api hosts`: `/api/club` on `panel.cortixsoft.com` and `api.cortixsoft.com`
    → 404.
  - `migration 15 applied`: `PRAGMA user_version` = 15; the tables above exist.
- [ ] **Step 2: Run** `node --test test/web-host.test.js`. Expect FAIL.
- [ ] **Step 3: Implement** the migration, host.js, the gate and the env wiring.
- [ ] **Step 4: Run** `npm test`. Expect all PASS.
- [ ] **Step 5: Commit** `BL-29: web schema, per-client host routing and gate`, then push.

### Task 2: Club-PC sync — club info, web users, keys, audit feed

**Files:**
- Create: `src/apps/hostAuth.js` (shared active-host check moved out of `src/apps/copies.js:104-123` `authorise()`;
  copies keeps its behaviour)
- Create: `src/web/sync.js` (plugin `webSyncRoutes`)
- Modify: `src/apps/copies.js` (use hostAuth), `src/server.js` (register)
- Test: `test/web-sync.test.js` (own `setup`/`makeClub` like `test/copies-admin.test.js:34,64`, with `web_enabled`
  instead of `copies_enabled`)

**Interfaces:**
- Produces:
  ```js
  // src/apps/hostAuth.js
  function authoriseHost(app, request, { feature: 'copies'|'web' }) -> { club, pc } | sends 403/503 and returns null
  // errors as today plus 403 WEB_OFF when feature 'web' and clubs.web_enabled != 1
  ```
- Routes (all `onRequest: [requirePc]`, then `authoriseHost(..., {feature:'web'})`):
  - `PUT /v1/web/club` with body `{ displayName: string ≤ 80, logoPng: base64 ≤ 100 KB | null }`.
    - Stores `web_display_name` and `web_logo`. A non-PNG logo is refused with 400 BAD_LOGO.
    - Reply `{ ok:true, webName }`; the app shows the address.
  - `PUT /v1/web/users`. Body:
    ```
    { users: [ { appUserId:int, username:string ≤ 64, displayName:string ≤ 80,
                 state:'invited'|'active'|'removed', inviteHash: hex64|null, inviteExpiresAt: ms|null,
                 resetCount:int } ],
      auditAfter: int }
    ```
    One transaction, declarative:
    - **New `appUserId`:** create the row in state `invited`.
    - **Higher `resetCount`, or a new `inviteHash` on an existing user = reset:**
      - delete the extract file and row, the sessions and tickets
      - clear `auth_hash`, kdf, totp, `pub`, `pub_mac`, `locked_priv`, `key_ok_at`
      - store the new invite, state `invited`
    - **`removed`, or missing from the list:** same deletion, plus remove the row.
    - **Same values again:** no change; idempotent.
    - **Username or displayName changed:** update.
    - Reply:
      ```
      { pendingKeys: [ { appUserId, pub, pubMac } ],                     // state key_pending
        audit: [ { id, appUserId|null, kind, at, ip, meta } ],           // id > auditAfter, ≤ 500, ascending
        webName, webEnabled }
      ```
  - `PUT /v1/web/users/:appUserId/key` with body `{ pub, ok: boolean }`.
    - `ok` and `pub` matches → state `active`, set `key_ok_at`, audit `key_ok`.
    - Not ok → do the reset deletion and set state `invited` with no usable invite (`invite_hash` NULL), audit
      `key_refused`. The club must send a new invite.
    - A `pub` that doesn't match → 409 PUB_CHANGED.
- Extract files are deleted through Task 3's `deleteExtract(app, webUserId)`. In this task, define it in
  `src/web/extracts.js` with the delete only. Task 3 adds the writer.

- [ ] **Step 1: Failing tests:**
  - `refused unless active host of an approved club with web on`: secondary PC → 403 NOT_ACTIVE_HOST; `web_enabled=0`
    → 403 WEB_OFF.
  - `copies still authorise as before` (an existing copies test still passes).
  - `creates, updates, removes declaratively`.
  - `sync is idempotent`: the same body twice gives the same DB state; audit returns the same events for the same
    `auditAfter`.
  - `reset kills sessions and data`: create an `active` user with a session row, a ticket and an extract file, then
    sync with `resetCount+1`. Expect: sessions, tickets and extract gone; file gone from disk; state `invited`; new
    `invite_hash` stored.
  - `pendingKeys lists key_pending users only`.
  - `key ok activates; key refused wipes`.
  - `another club's PC cannot touch this club's users` (club B's token with club A's appUserId only affects club B
    rows).
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4:** `npm test` → PASS.
- [ ] **Step 5: Commit** `BL-29: club-PC web sync (users, keys, audit feed)` and push.

### Task 3: Extract upload and storage

**Files:**
- Modify: `src/web/extracts.js`, `src/web/sync.js` (route)
- Test: `test/web-extracts.test.js`

**Interfaces:**
- Consumes: `app.copyStore.writeCopyStream(clubId, readable, { maxBytes, expectBytes, expectSha256, idleMs,
  deadlineMs, finalize })` from `src/copies/store.js`.
- Produces:
  ```js
  // src/web/extracts.js
  async function saveExtract(app, { club, webUser, readable, size, sha256, madeAt, reportApi }) -> { size, sha256 }
  // writes <copiesDir>/<clubId>/web/<webUserId>.fcmrpt via tmp+fsync+rename (finalize = rename over the fixed name), then upserts web_extracts in one transaction
  function extractPath(app, clubId, webUserId) -> string
  async function deleteExtract(app, clubId, webUserId) -> void   // file + row; missing file is fine
  ```
- Route `PUT /v1/web/extract/:appUserId`:
  - Headers: `content-length`, `x-sha256` (hex), `x-made-at` (`YYYY-MM-DDTHH:MM:SS`), `x-report-api` (int ≥ 1).
  - Body is the raw file (`application/octet-stream`). The first 6 bytes must be `FCMBAK`, otherwise 400 BAD_FORMAT.
  - Only for a user in state `active`; otherwise 409 NOT_ACTIVE.
  - Limits: ≤ 50 MB (413), 1 per 3 min per user (429 with `Retry-After`).
  - Audit `extract_received` with meta `{size, madeAt}`.

- [ ] **Step 1: Failing tests:**
  - `stores and replaces the extract`: two uploads; only the second file exists; row updated.
  - `interrupted upload keeps the previous extract`: second upload aborted after half the bytes (readable that
    errors). The first file is byte-identical and no `*.tmp-*` file is in the club's `web/` dir.
  - `sha mismatch refused (400 BAD_SHA)`.
  - `wrong magic refused`.
  - `only active users`.
  - `rate limited per user`.
  - `size cap`.
- [ ] **Step 2–4:** run → FAIL, implement, `npm test` → PASS.
- [ ] **Step 5: Commit** `BL-29: extract upload and power-safe storage` and push.

### Task 4: Web accounts — enrolment, login, 2FA, sessions, password change

**Files:**
- Create: `src/web/auth.js` (plugin `webAuthRoutes` + `requireWebSession`)
- Modify: `src/admin/auth.js` only to export already-shared helpers if needed (`hashPassword`, `checkPassword`,
  `matchTotp` are already exported; do not change admin behaviour)
- Test: `test/web-auth.test.js`

**Interfaces:**
- Consumes: `request.webClub` (Task 1), `hashPassword`, `checkPassword`, `matchTotp` (`src/admin/auth.js`),
  `hashToken` (`src/tokens.js`).
- Routes. All are on a web host, under `/api/`, and rate-limited.
  - `GET /api/kdf?u=<username>` → `{ salt, rounds }`.
    - Unknown or not-enrolled user: `salt = base64url(HMAC-SHA256(web_server_secret, clubId + ':' + lower(username)))`
      cut to 16 bytes, `rounds = 600000`. Stable, same shape.
  - `POST /api/invite/accept`. Body:
    ```
    { inviteId: base64url (the part before '#'; the server compares sha256 hex with invite_hash),
      authKey, kdf: { salt, rounds }, pub, pubMac, lockedPriv }
    ```
    - User must be `invited`, the invite unexpired and unused. On success: state `enrolling`, store fields
      (`auth_hash = hashPassword(authKey)`), mark the invite used (`invite_hash` NULL).
    - Make a TOTP secret. Reply `{ enrollTicket, totpUri, username }` (ticket purpose `enroll`, 10 min).
  - `POST /api/invite/totp` with `{ enrollTicket, code }`.
    - Valid → state `key_pending`, `totp_last_counter`, audit `enrolled`.
    - Reply `{ ok:true, waitingForClub:true }`.
  - `POST /api/login` with `{ username, authKey }`.
    - Lockout check first.
    - Success: user `active` (or `key_pending`), `checkPassword` passes. Reply `{ ticket }` (purpose `login`, 5 min).
    - Failure: one error `{ error:'LOGIN_FAILED' }` for unknown user, wrong key or wrong state. An unknown user still
      runs `checkPassword` against a dummy hash.
    - Audit `login_fail` (meta `{username}`) and write the `WEB_LOGIN_FAIL` log line.
  - `POST /api/totp` with `{ ticket, code }`.
    - Replay guard via `totp_last_counter`.
    - Success: create session, `Set-Cookie cx_web`, audit `login` (ip, ua), set `last_login_at`.
    - New device (ua+ip /24 not seen in this user's last 20 `login` rows) → audit `login_new_device` too.
  - `POST /api/logout` → delete session, clear cookie, audit `logout`.
  - `POST /api/password` (session) with `{ oldAuthKey, authKey, kdf, lockedPriv }`.
    - `checkPassword(oldAuthKey)` must pass. One transaction: store the new `auth_hash`, kdf, `locked_priv`.
    - Delete all other sessions of the user. Audit `password_changed`.
- `requireWebSession(request, reply)`:
  - Reads the cookie and finds the session.
  - Refuses (401 SESSION) when `now - last_seen_at > 5 min` or `now - created_at > 60 min`, or when the user is not
    `active` / `key_pending`, or belongs to another club than `request.webClub`.
  - Updates `last_seen_at` and sets `request.webUser`.

- [ ] **Step 1: Failing tests** (fake clock via buildApp `now`):
  - `enrol → login → totp → session`.
  - `invite single use and 7-day expiry`.
  - `kdf does not reveal users`: unknown user returns a stable 16-byte salt and 600000; a second call is equal; the
    shape equals a real user's.
  - `login errors are identical`: same status and body for an unknown user and a wrong key.
  - `lockout after 5 failures per user and per IP within 15 min`.
  - `totp replay refused`.
  - `idle 5 min and absolute 1 h`: request at 4:59 is OK; the next at +5:01 idle → 401. Activity every 4 min still
    expires at 60 min.
  - `session of club A refused on club B host`.
  - `password change re-locks and drops other sessions`.
  - `logs never contain secrets`: capture the Fastify logger during the flow and assert none of `authKey`,
    `lockedPriv`, the TOTP code or the cookie value appear.
- [ ] **Step 2–4:** run → FAIL, implement, `npm test` → PASS.
- [ ] **Step 5: Commit** `BL-29: web accounts — enrolment, login, 2FA, sessions` and push.

### Task 5: Web read-only routes — club, me, key, extract, audit

**Files:**
- Create: `src/web/routes.js` (plugin `webRoutes`)
- Test: `test/web-routes.test.js`

**Interfaces:**
- Consumes: `requireWebSession`, `extractPath`, `request.webClub`.
- Routes on a web host:
  - `GET /api/club` (public) → `{ name: web_display_name || clubs.name, hasLogo }`.
  - `GET /api/club/logo` (public) → PNG or 404.
  - `GET /api/me` (session) → `{ username, displayName, state, extract: { madeAt, reportApi, size } | null }`.
  - `GET /api/key` (session, `active` only) → `{ lockedPriv, kdf:{salt,rounds}, pub }`.
  - `GET /api/extract` (session, `active` only):
    - Streams the file as `application/octet-stream`.
    - Headers `x-made-at`, `x-report-api`, `x-sha256`, `cache-control: no-store`.
    - 404 NO_EXTRACT when there is none.
    - Audit `extract_fetched`.
  - `POST /api/audit` (session) with `{ kind:'export'|'print', report: string ≤ 40, params: object ≤ 1 KB }`
    → audit row. Rate limit 60/min/session.
- Every `/api/*` response: `cache-control: no-store`.

- [ ] **Step 1: Failing tests:**
  - `only the listed routes exist on a web host`: enumerate `app.printRoutes()` (or the route table) for
    method+path pairs reachable on a web host. It must equal exactly the set from Tasks 4–6, so no `PUT` / `DELETE`
    and no other `POST`.
  - `key and extract need an active session`.
  - `extract streams the stored bytes unchanged` (sha256 equal).
  - `club B user cannot fetch club A's extract` (session on B, host A → 401).
  - `audit size limits`.
- [ ] **Step 2–4:** run → FAIL, implement, `npm test` → PASS.
- [ ] **Step 5: Commit** `BL-29: web read-only routes` and push.

### Task 6: Serving the web page bundle

**Files:**
- Create: `src/web/bundle.js` (plugin `webBundleRoutes`)
- Modify: `src/main.js` (env `CX_WEB_BUNDLES`, default `<dirname(CX_DB)>/web-bundles`)
- Test: `test/web-bundle.test.js`

**Interfaces:**
- Layout: `<bundlesDir>/<REPORT_API>/` holds `index.html` and assets. The bundle is built by FC Manager Plan 4 and
  installed by Plan 5.
- Which bundle a club gets: the `report_api` of the club's latest extract. With no extract, the highest installed
  version.
  - If that version isn't installed → serve `<bundlesDir>/updating.html`, status 503 (plain text fallback if missing),
    plus a Telegram alert once per club per day.
- `GET /` and `GET /invite/*` → `index.html`. `GET /assets/*` → static files from that version's folder. Anything else
  → 404.
- Headers on HTML:
  - `content-security-policy: default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; img-src 'self' data:; connect-src 'self'; font-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`
  - `x-content-type-options: nosniff`
  - `referrer-policy: no-referrer`
  - `cache-control: no-store`
  - Assets: `cache-control: public, max-age=31536000, immutable`.

- [ ] **Step 1: Failing tests:**
  - `serves the bundle matching the latest extract's REPORT_API`: install fake bundles 1 and 2, extract with
    `reportApi=1` → bundle 1.
  - `missing version → 503 updating page`.
  - `CSP and no-store on HTML`.
  - `path traversal refused` (`/assets/../../db`).
- [ ] **Step 2–4:** run → FAIL, implement, `npm test` → PASS.
- [ ] **Step 5: Commit** `BL-29: serve the web reports bundle per REPORT_API` and push.

### Task 7: Panel — web name, switch, users, audit

**Files:**
- Create: `src/admin/web.js` (plugin `adminWebRoutes`)
- Create: `panel/src/pages/WebReports.jsx`
- Modify: `panel/src/pages/Club.jsx` (render it next to `Copies` at ~88)
- Test: `test/web-admin.test.js`

**Interfaces:**
- `GET /api/admin/clubs/:id/web` (`requireAdmin`) → `{ webName, webEnabled, address, users:[{ username, displayName,
  state, lastLoginAt, extract:{ madeAt, receivedAt, size }|null }], audit:[last 50] }`.
  - `address` is `https://<webName>.<webDomain>` or null.
- `POST /api/admin/clubs/:id/web` with `{ webName?: string|null, enabled?: boolean }`.
  - `webName` is checked with `validWebName`; 409 NAME_TAKEN if unique fails.
  - Changing the name or turning the switch off kills that club's web sessions.
  - `admin_audit` rows (`web_name_set`, `web_enabled`, `web_disabled`), ids only in `detail`.
- Panel section "Web reports":
  - Address field + Save, and the switch.
  - Users table: name, state, last login, extract age. Extract age is red when > 24 h.
  - Audit list.
  - English texts.

- [ ] **Step 1: Failing tests:**
  - `set name validates and is unique`.
  - `disable kills sessions`.
  - `admin only` (401 without a session).
- [ ] **Step 2–4:** run → FAIL, implement, `npm test` → PASS.
- [ ] **Step 5:** `npm run build:panel` succeeds. Then commit `BL-29: panel web reports section` and push.

### Task 8: Alerts and housekeeping

**Files:**
- Create: `src/web/jobs.js`
- Modify: `src/jobs.js` (schedule hourly), `src/web/auth.js` (burst alert hook)
- Test: `test/web-jobs.test.js`

**Interfaces:**
- `app.telegram(text)` alerts. Texts in English, with club id and name and no usernames:
  - ≥ 10 `login_fail` for one club within 15 min → one alert per club per hour.
  - A club with `web_enabled` and at least one `active` user whose newest extract `received_at` is older than 24 h
    → one alert per club per day.
- Housekeeping, hourly:
  - delete expired sessions and tickets
  - delete `web_audit` rows older than 400 days
  - expire invites past `invite_expires_at` (keep the row, set `invite_hash` NULL)
  - remove orphan files in `<copiesDir>/*/web/` with no `web_extracts` row, older than 1 day

- [ ] **Step 1: Failing tests:** `burst alert once per hour`, `stale extract alert once per day`,
  `housekeeping removes expired rows and orphan files only`.
- [ ] **Step 2–4:** run → FAIL, implement, `npm test` → PASS.
- [ ] **Step 5: Commit** `BL-29: web alerts and housekeeping` and push.

---
**After Plan 2:** an Opus review of `git diff origin/main...HEAD` in cortixsoft-server, focused on:
- cross-club isolation
- secrets in logs
- power-cut safety of extract files
- the "no write route" rule

No deploy in this plan: deploy, DNS (Cloudflare), wildcard cert and Caddy are Plan 5, and each needs the owner's OK.
Merge to `main` needs the owner's OK.

**Choices Claude made in this plan:**
- Web routes live under `/api/` on the client host, separate from the page files.
- Login is a two-step ticket, as in the panel.
- A key the club refuses means a new invite.
- Fake salts for unknown users.
- Version choice by the latest extract's `REPORT_API`.
- Alert thresholds: 10 failures in 15 min; 24 h stale.
- Audit kept for 400 days.

---

## Result (2026-12-07) and items carried to later plans

Done on branch `bl-29-web-reports` of the server repo (from origin/main ad39a15), last commit d3e099c, pushed, **not merged,
not deployed**. 594 server tests pass. Every task reviewed; final Opus review → 3 Important (username swap blocked sync,
id reuse in audit, usernames in request log) + minors, all fixed in d3e099c.

Changes from the plan (accepted):
- Extract uploads get a unique file name each time (`<webExtractsDir>/<clubId>/<webUserId>-<random>.fcmrpt`), row switch +
  rename in one transaction, old file removed after COMMIT, startup sweep removes orphans. Files live in their own
  `web-extracts/` folder next to the server DB (`CX_WEB_EXTRACTS_DIR`), not under `copies/`.
- Migration 16: `web_login_fails` (lockout counters, pruned after 1 day) + unique `lower(username)` per club.
- Club hosts answer only an exact allow-list of web API paths + the page paths (`/`, `/invite/*`, `/assets/*`, `/favicon.ico`).
- Panel shows the club's web user events too, not only admin changes. Clearing the web name switches web off.

Carried to **Plan 3 (app)**:
- Bump `resetCount` on EVERY new invite (incl. re-invite after the club refused a key); the server resets only on a higher count.
- A retried key refusal can get 409 NOT_PENDING → treat as done.
- Audit `report`/`params` from the web are user-controlled → show only as plain text in the activity log.
- Plus the Plan 1 carried items.

Carried to **Plan 4 (web page)**:
- KDF rounds always 600000 (other values let someone tell real users apart).
- Never poll on a timer (every signed-in call extends the 5-min idle timer); 429 on `/api/audit` is not an error.
- A lost reply on invite accept / enrol code leaves the user "enrolling" until the club re-invites — say so in the page text.
- `/api/audit` has no idempotency key (a retry logs an export twice) — acceptable or add one.
- The bundle is chosen per club (latest extract); handle a user whose own extract has an older REPORT_API.

Carried to **Plan 5 (deploy)**:
- `updating.html` must have no inline style/script (CSP). Keep old bundle folders until no club's extract uses them.
- Set `CX_WEB_DOMAIN`; ensure `web-extracts/` and `web-bundles/` are inside the service's writable paths.
