# BL-29 Plan 4 — The web page (login, invite, read-only Reports in the browser) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A static page bundle, served by our server on `https://<client>.cortixsoft.com`, that lets a web user accept
an invite, log in with password + 2FA, unlock their own extract in the browser and see the app's own
«Հաշվետվություններ» page read-only, with the same Excel exports.

**Architecture:** A second Vite entry `web/` in the FC Manager repo. Pure modules (`web/src/crypto.mjs`,
`web/src/extractDb.mjs`, `web/src/api.mjs`, `web/src/session.mjs`) carry all logic and are tested under Node's own
WebCrypto / `@sqlite.org/sqlite-wasm`. The screens reuse `src/pages/Dashboard.jsx`, `src/components/Reports.jsx`,
`ReportExport.jsx`, `GroupsExport.jsx` through a small platform layer (`src/platform.js`: rpc, file save, read-only
flag) so the app keeps its behaviour and the web gets a read-only twin — one copy of the screens.

**Tech Stack:** React 19 + Vite 8 (existing), `@sqlite.org/sqlite-wasm` (new, Apache-2.0), `qrcode` (added in Plan 3),
`exceljs` (existing; now also bundled for the browser), WebCrypto (PBKDF2, HKDF, X25519, AES-GCM),
`DecompressionStream('gzip')`.

**Spec:** `docs/superpowers/specs/2026-12-07-bl29-web-reports-design.md` sections 1, 4, 5 (+ Goals / Non-goals /
Anti-goals). Server API as built: server repo `src/web/auth.js`, `src/web/routes.js` (summary in Task 3 below). Copy
format: server repo `docs/copies-format.md` (v1). Plan 1 shared report code: `electron/extractRpc.mjs`,
`electron/extractMeta.mjs`, `electron/reportQueries.mjs`, `electron/reportAccess.mjs`.

## Global Constraints

- The server never receives the password or `unlockKey`; the private key and data key never leave the tab's memory;
  nothing is written to `localStorage`, `sessionStorage`, IndexedDB, cookies (other than the server's own `cx_web`) or
  the Cache API. Logout / tab close forgets everything (logout reloads the page).
- KDF (exact): `master = PBKDF2-SHA256(password UTF-8, salt 16 bytes, rounds, 32 bytes)`; `authKey = HKDF-SHA256(master,
  salt = empty, info = "fcm-web-auth-v1", 32 bytes)`; `unlockKey = HKDF-SHA256(master, salt = empty, info =
  "fcm-web-unlock-v1", 32 bytes)`. Rounds **always 600000** for new keys (fake kdf replies use it too).
- Key pair: X25519 (WebCrypto). `pub` = raw 32 bytes. `lockedPriv` = `nonce(12) || AES-256-GCM(unlockKey, pkcs8 private
  key)` (ct+tag), 60–128 bytes total. `pubMac = HMAC-SHA256(key = secret bytes from the link's `#`, data = pub)`.
- All binary fields base64url without padding (sizes as the server checks: authKey 43 chars, salt 22, pub/pubMac 43,
  lockedPriv ≤ 171, wrappedDk 135).
- Extract: copy format v1 exactly as `docs/copies-format.md`; `x-wrapped-dk` from `GET /api/extract`; check
  `dkIdOf(wrappedDk)` = header `dkId`, `kid` = first 8 bytes of SHA-256(own pub), KCV, every frame tag, order, trailer
  SHA-256 and size. Any failure → a plain error screen, never partial data.
- Page CSP is fixed by the server: `default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self';
  img-src 'self' data:; connect-src 'self'; font-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors
  'none'`. So: no inline `<script>`/`<style>` in any HTML, no workers, no eval, no third-party URLs, QR codes as
  `data:` images. Every `<script>` and stylesheet `<link>` in `index.html` carries `integrity` (SRI sha384).
- No polling on a timer (every signed-in request extends the 5-min idle timer). Idle = 5 min without mouse / key /
  touch in the tab → logout; a notice «Դեռ այստե՞ղ եք» one minute before. Any 401 `SESSION` → back to login.
- Read-only: no editing, no sending, no opening a student / payment / contract from a list, no «Տեսնել բոլորը», no
  «Հիշեցնել բոլորին», no «Գրել ծնողին». Side menu: only «Հաշվետվություններ». Top bar: club name (+ logo), «Միայն
  դիտում», user, «Ելք». Line «Տվյալները՝ {date} դրությամբ» from the extract's made-at.
- Each Excel export / print posts `POST /api/audit {kind, report (≤ 40 chars), params (≤ 1 KB JSON)}`; a 429 there is
  not an error for the user.
- hy + en, the app's own texts; new strings in `electron/locales.mjs` (both languages). Language: the browser's
  language if `hy`, else `hy` by default with an hy/en switch on the login screen (kept in memory only).
- The app (Electron) must behave exactly as before: all existing tests pass; `npm run build` and `npm run dist` unchanged
  in output except shared modules.
- Edit files only with the editor tools. Commit + push after each task with
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. A wrong password, a tampered extract, a wrapped key for another user, or a truncated download → a clear error and
   no data shown; never a crash with half-rendered numbers (tests in Task 1).
2. The web numbers differ from the app's for the same user and moment (time zone of the browser ≠ Asia/Yerevan,
   group-limited user, user without `payments.view`) → equivalence test over the role matrix in Task 2.
3. Something writes the extract, keys or password to browser storage, or keeps them after logout (test in Task 5:
   storage spies + a check that logout reloads).
4. A shared screen in read-only mode still shows a sending / navigating control (test in Task 4).
5. The built `index.html` breaks the CSP (inline code, missing SRI, worker) → white page in production (test in Task 6).

---

### Task 1: Browser crypto (`web/src/crypto.mjs`)

**Files:** Create `web/src/crypto.mjs`; Test `tests/web.crypto.test.js`.

**Interfaces (produces; all async, Uint8Array in/out, WebCrypto via `globalThis.crypto.subtle` so Node tests run it):**
```js
deriveKeys(password: string, salt: Uint8Array, rounds: number) -> { authKey: Uint8Array(32), unlockKey: CryptoKey(AES-GCM) }
newKeyPair() -> { pub: Uint8Array(32), privateKey: CryptoKey(X25519, extractable for locking only) }
lockPrivate(privateKey, unlockKey) -> Uint8Array            // nonce||ct+tag
unlockPrivate(lockedPriv, unlockKey) -> CryptoKey (X25519, non-extractable)   // throws WRONG_PASSWORD on tag failure
macPub(secret: Uint8Array, pub: Uint8Array) -> Uint8Array(32)
unwrapDataKey(wrappedDk: Uint8Array(101), privateKey, ownPub: Uint8Array) -> Uint8Array(32)  // throws BAD_WRAP
openExtract(fileBytes: Uint8Array, dataKey, { wrappedDk, ownPub }) -> Uint8Array   // plain SQLite bytes; throws one of
  // BAD_MAGIC, BAD_VERSION, KID, DKID, KCV, AUTH, TRUNCATED, REORDERED, SIZE, SHA
b64u.encode(bytes) / b64u.decode(str)                       // strict, no padding
```

- [ ] **Step 1: Failing tests** (Node 24, `globalThis.crypto`):
  - `deriveKeys is deterministic and authKey ≠ unlockKey bytes` (fixed vector: password "correct horse", salt 16×0x01,
    rounds 600000 → pin the authKey hex in the test after first green run is NOT allowed: compute the expected value
    independently with `node:crypto` pbkdf2Sync + hkdfSync in the test).
  - `lock/unlock round-trip; wrong password → WRONG_PASSWORD; lockedPriv length within 60..128`.
  - `macPub equals node:crypto createHmac('sha256', secret).update(pub)`.
  - `app-encrypted extract opens in the browser code`: in the test, build a small SQLite file, encrypt it with the app's
    `electron/copies/format.js` (`makeDataKey`, `wrapDataKey(dataKey, pub)`, `encryptDatabaseFile`) to a key pair made by
    `newKeyPair()`; `unwrapDataKey` + `openExtract` → bytes equal the original file.
  - Tampering: flip one byte in header / a frame / trailer; truncate; swap two frames; wrappedDk for another pub → each
    throws its code; never returns bytes.
- [ ] **Step 2:** `node --test tests/web.crypto.test.js` → FAIL.
- [ ] **Step 3:** Implement (gunzip with `DecompressionStream('gzip')`; frames processed in order, nothing returned
  before the trailer verifies).
- [ ] **Step 4:** Test → PASS; `npm test` → all pass.
- [ ] **Step 5:** Commit + push.

### Task 2: The extract in SQLite WASM (`web/src/extractDb.mjs`)

**Files:** Create `web/src/extractDb.mjs`; modify `package.json` (`@sqlite.org/sqlite-wasm`); Test
`tests/web.extractDb.test.js` (uses `tests/helpers/richSeed.js`, `tests/helpers/extractClub.js`,
`tests/helpers/extractAdapter.js` from Plan 1).

**Interfaces:**
```js
loadSqlite() -> Promise<sqlite3>                      // once; wasm served from /assets (no worker, no OPFS)
openExtractDb(sqlite3, bytes: Uint8Array) -> adapter  // { all(sql, params), one(sql, params), fn(name, f), close() }
createWebRpc(adapter) -> { meta, call(method, params) }   // = createExtractRpc(adapter) from electron/extractRpc.mjs
```
- In-memory database deserialized from the bytes (`sqlite3_deserialize`), opened read-only in effect (no write calls
  are made; `createExtractRpc` refuses non-report methods with READ_ONLY).

- [ ] **Step 1: Failing test `web rpc equals app rpc for every role`:** for the Plan 1 role matrix (admin,
  accountant-like, no `payments.view`, no `students.personal`, no `reports.salesAll`, group-limited), build the
  extract with `buildExtract`, open it once with the Node adapter and once with `openExtractDb`, and for every method in
  `REPORT_METHODS` with the parameter sets used in `tests/extractRpc.test.js` assert deep-equal results. Run with
  `TZ=America/New_York` in one case (frozen clock from `meta.madeAt`, club time Asia/Yerevan).
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement; `npm i @sqlite.org/sqlite-wasm`.
- [ ] **Step 4:** Test → PASS; `npm test` → all pass.
- [ ] **Step 5:** Commit + push.

### Task 3: API client and session (`web/src/api.mjs`, `web/src/session.mjs`)

**Files:** Create both; Test `tests/web.session.test.js` (fake `fetch`, fake clock).

**Interfaces:**
```js
// api.mjs — thin fetch wrappers; same-origin, credentials 'same-origin', JSON, throws ApiError(status, code)
kdf(username) / inviteAccept(body) / inviteTotp({enrollTicket, code}) / login({username, authKey}) /
totp({ticket, code}) / logout() / password(body) / club() / clubLogoUrl() / me() / key() /
extract() -> { bytes, madeAt, reportApi, wrappedDk } / audit({kind, report, params})
// session.mjs — the whole flow, no UI
createSession({ api, crypto, sqlite, now, onState }) -> {
  acceptInvite({ inviteId, secret, username?, password }) -> { totpUri, enrollTicket },
  finishEnrol({ enrollTicket, code }) -> { waitingForClub: true },
  login({ username, password }) -> { needCode: true },
  code(code) -> { state: 'ready'|'waiting'|'noExtract' },     // ready: extract opened
  rpc(method, params),                                      // web rpc on the opened extract
  changePassword({ oldPassword, newPassword }),
  touch(),                                                  // user activity → idle timer
  logout() }
```
- `onState` events: `idleWarning` (4 min), `loggedOut` (idle 5 min, 401 SESSION, logout).
- Password rules on invite: at least 12 characters (as the panel).
- `key_pending` user → state `waiting` («Սպասում ենք ակումբի համակարգչին»); no extract yet → `noExtract`.
- After `code()` the password-derived keys are dropped; the private key stays as a non-extractable CryptoKey for
  re-fetching a newer extract on the user's «Թարմացնել» click (HEAD-free: `me()` then `extract()` if `madeAt` changed).

- [ ] **Step 1: Failing tests:** full invite → enrol → login → code → ready flow against a fake server that uses the real
  Task 1 crypto and a real encrypted extract; wrong code; wrong password (login fails or unlock fails →
  same message «Սխալ օգտանուն, գաղտնաբառ կամ կոդ»); `waiting` and `noExtract`; idle warning at 4 min and logout at
  5 min with fake clock, `touch()` resets; 401 SESSION → loggedOut; `changePassword` re-locks the same private key
  (unlock with the new password works, old fails) and sends `oldAuthKey`; **storage spy**: `localStorage`,
  `sessionStorage`, `indexedDB`, `caches` stubs never touched (Review Focus 3); kdf rounds sent are always 600000.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Test → PASS; `npm test` → all pass.
- [ ] **Step 5:** Commit + push.

### Task 4: Shared screens get a platform layer and a read-only mode

**Files:** Create `src/platform.js`; modify `src/lib.js` (`rpc`/`useRpc` go through the platform),
`src/pages/Dashboard.jsx`, `src/components/Reports.jsx`, `src/components/ReportExport.jsx`,
`src/components/GroupsExport.jsx`; move `electron/xlsx.js` → `electron/xlsx.mjs` (no Node APIs; `exceljs`
`writeBuffer`) with `electron/xlsx.js` re-exporting it via `require(esm)` so `main.js` is unchanged; Test
`tests/web.platform.test.js`, existing xlsx tests keep passing.

**Interfaces:**
```js
// src/platform.js
setPlatform({ rpc(method, params), saveXlsx(report) -> Promise<{ok}|{ok:false,error}>, readOnly: boolean,
              onExport?(kind, report, params) })
platform() -> the current one; default = the Electron one (window.fc.rpc / window.fc.saveXlsx, readOnly false)
useReadOnly() -> boolean
```
- Read-only hides / disables, when `useReadOnly()`: `DebtorsMessageButton` («Հիշեցնել բոլորին»), every
  `MessageButton` («Գրել ծնողին»), «Տեսնել բոլորը», take-attendance / any write button, and turns every row / card
  `nav(...)` click into plain text (no pointer cursor).
- Web `saveXlsx(report)` builds the workbook in the browser with the same `electron/xlsx.mjs` builders and downloads it
  as a Blob (`<a download>`), then calls `onExport('export', report.kind, {from,to,…})`.

- [ ] **Step 1: Failing tests:** `xlsx.mjs builds the same workbook as before` (for `table` and `workbook` kinds: sheet
  names, cell values equal to a workbook built through the old CommonJS path — load both with exceljs and compare);
  `read-only list`: a static check that every component listed above imports `useReadOnly` and that the strings
  `messenger.remindAll`, `messenger.button`, `common.viewAll` are only rendered inside a `!readOnly` branch (parse the
  JSX source with a regex-free approach: build the web bundle in Task 6 and assert those label keys are absent from
  the read-only render output in Task 6's smoke test — here assert the import + branch exist);
  `platform default = electron`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement. The app's screens must look and behave the same (readOnly false).
- [ ] **Step 4:** `npm test` → all pass; `npm run build` OK.
- [ ] **Step 5:** Commit + push.

### Task 5: The web app screens (`web/`)

**Files:** Create `web/index.html`, `web/updating.html`, `web/src/main.jsx`, `web/src/App.jsx`,
`web/src/screens/{Login,Code,Invite,Waiting,Reports,ChangePassword,IdleNotice,ErrorScreen}.jsx`, `web/src/web.css`,
`web/favicon.ico` (copy of the app icon); modify `electron/locales.mjs` (new `web.*` keys, hy + en); Test
`tests/web.texts.test.js`.

**Interfaces:** consumes Task 3 `createSession`, Task 4 `setPlatform`, Task 2 `loadSqlite`.
- Routes (client-side, by `location.pathname`): `/` → Login (club name + logo from `GET /api/club`); `/invite/<id>`
  with `#<secret>` → Invite (username shown from the server reply after accept; password + repeat, min 12; then QR of
  `totpUri` via `qrcode` → data URL, plus the secret text for manual entry; code → «Ավարտ․ սպասում ենք ակումբի
  համակարգչին»). The `#secret` is read once and removed from the address bar (`history.replaceState`).
- Reports screen: top bar per Global Constraints, side menu with only «Հաշվետվություններ», the app's `Dashboard` +
  the green «Հաշվետվություններ» button (ReportsModal) under `setPlatform({ rpc: session.rpc, saveXlsx: web download,
  readOnly: true, onExport })`; user menu: «Փոխել գաղտնաբառը», «Թարմացնել», «Ելք».
- Error texts (hy + en), Claude's wording: wrong login «Սխալ օգտանուն, գաղտնաբառ կամ կոդ»; locked «Չափազանց շատ
  փորձեր, փորձեք 15 րոպեից»; invite invalid «Հրավերը անվավեր է կամ արդեն օգտագործված․ խնդրեք ակումբից նորը»; broken
  file «Տվյալները հնարավոր չեղավ բացել․ փորձեք ավելի ուշ»; session ended «Մուտքի ժամանակը ավարտվեց».
  Spec texts verbatim: «Միայն դիտում», «Տվյալները՝ {date} դրությամբ», «Սպասում ենք ակումբի համակարգչին», «Դեռ
  այստե՞ղ եք».
- `updating.html`: static page, own CSS file, text «Էջը թարմացվում է, փորձեք ավելի ուշ» + en line; no script.

- [ ] **Step 1: Failing tests** `every web.* key exists in en and hy and no value is empty`; `invite reads #secret once
  and clears it` (pure helper `takeInviteFromLocation(location, history)`).
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm test` → pass.
- [ ] **Step 5:** Commit + push.

### Task 6: Build, SRI, package

**Files:** Create `web/vite.config.mjs`, `tools/build-web.mjs`; modify `package.json` (scripts `build:web`, `dist`
unchanged, electron-builder `files` must not include `dist-web/**`); Test `tests/web.build.test.js`.

**Interfaces:**
- `npm run build:web` → `dist-web/<REPORT_API>/` containing `index.html`, `updating.html`, `favicon.ico`,
  `assets/*` (hashed names, incl. the sqlite `.wasm`), and `dist-web/web-reports-<version>.zip` (that folder) +
  `dist-web/web-reports-<version>.sha256.json` (`{ "<path>": "<sha256 hex>" }` for every file).
- `tools/build-web.mjs` runs Vite, then rewrites `index.html` to add `integrity="sha384-…"` and
  `crossorigin="anonymous"` to every script / stylesheet tag, then writes the hash list and the zip.

- [ ] **Step 1: Failing tests** (run the build once in the test, ~seconds): `no inline script or style in any html`
  (no `<script>` without `src`, no `<style>`, no `style=` attribute, no `on*=` attribute); `every script/link has a
  valid sha384 integrity matching the file`; `no worker / importScripts / eval / new Function in assets` (string scan);
  `no http(s) URL to another origin in assets except the w3.org / schema namespaces used by exceljs`; `hash list
  matches files`; `app package files exclude dist-web`. Plus a smoke test: serve `dist-web/<REPORT_API>` with the
  real server (server repo `buildApp` with a temp DB, `webDomain: 'test.local'`, `webBundlesDir`) in the test and
  `fetch` `/`, an asset and the wasm with `Host: demo.test.local` → 200 with the CSP header — if requiring the server
  repo from the app tests is not possible, move this smoke to the QA step and say so.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm test` → pass; `npm run build:web` and `npm run build` both succeed.
- [ ] **Step 5:** Commit + push.

---

After Task 6: Opus review of the whole FC Manager branch (`git diff main...HEAD`, Plans 1, 3, 4 together) and of the
server branch since Plan 2's review, focused on data loss, power-cut safety, double saves, leaks to the server or the
browser storage, and read-only gaps. Then QA (qa-tester / in-app browser): run the server locally on a free port
(not 47800) with the built bundle, the app from source as host + a LAN client on a copy of data, and walk: tick →
invite link → accept in the browser → 2FA → key check on the PC → extract upload → login → Reports equal to the app
for that user → Excel export → idle logout → untick → access gone. No merge, release or deploy without the owner.

## Result (2026-12-08)

Tasks 1–6 done subagent-driven, each reviewed and fixed. Notable review fixes: KDF floor refused below 600000 rounds;
logout/idle race closes a late extract; code-step keys expire after 5 min; activity keeps the server session alive
(at most once a minute, never a timer); post-2FA failure ends the session; one SRI-covered script (no lazy chunks) and
the wasm fetched with a build-time sha384; the page refuses an extract for another report API; xlsx parity checked
against a committed snapshot of all 8 builders. Whole-branch Opus review: no Critical. QA (qa-shots/bl29-qa-report.md):
36/41 PASS; the web session (real web/src code) matched the app's numbers for 3 users. Browser look checked by the
controller on a local server.
