# BL-29 Plan 3 — App wiring (web users, key check, sync, extract upload) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The club's main PC lets an admin tick «Վեբ օգտատեր» on a user, makes the invite link, checks the web user's
public key, keeps the server's list of web users in step, builds and uploads each web user's locked extract, and shows
web logins / exports in the club's activity log.

**Architecture:** A small server change puts the club's web policy (`enabled`, `address`) into the existing status reply.
In the app, a new `electron/web/` folder holds four parts with one job each: `users.js` (local table + service methods),
`sync.js` (talks to `/v1/web/*`, checks keys, imports audit), `extracts.js` (build → lock → upload per web user),
`wiring.js` (timers and hooks in `main.js`, host PC only). The user form gets the tick and the invite panel.

**Tech Stack:** Electron + `node:sqlite` + React/Vite (app, `npm test` = `node --test tests/`), Node 24 Fastify
(server repo `C:\Temp\ArzakanyanProjects\fcmanager-server`, branch `bl-29-web-reports`). New app dependency: `qrcode`
(pure JS, MIT) for the invite QR.

**Spec:** `docs/superpowers/specs/2026-12-07-bl29-web-reports-design.md` sections 1–3 (and 6 for the server API).
Server API as built: `docs/superpowers/plans/2026-12-07-bl29-plan2-server.md` (Task 2 sync, Task 3 extract upload,
"Result" section). Plan 1 result: `docs/superpowers/plans/2026-12-07-bl29-plan1-shared-reports-extract.md` "Result".

## Global Constraints

- Only the host (main) PC keeps `web_users` writes, talks to `/v1/web/*`, builds or uploads extracts. A LAN client sees
  the user form through the host's rpc as today; it never syncs or uploads.
- Every file / config write: `electron/safeFile.js` (tmp + fsync + rename). DB changes that belong together (web_users
  row + activity_log row; imported audit rows + the `web_audit_after` cursor) in ONE transaction.
- Nothing secret in logs or in the renderer beyond what the admin must see: `invite_secret` is shown only in the link
  right after it is made (and again on demand while the invite is still valid); stored encrypted with the existing
  `crypt` helper (`electron/main.js:523`, safeStorage, `enc:` prefix).
- Invite: `inviteId` = 16 random bytes, `secret` = 32 random bytes, both base64url without padding. Link =
  `<address>/invite/<inviteId>#<secret>` where `address` comes from the server (e.g. `https://fcpyunik.cortixsoft.com`).
  Valid 7 days. `inviteHash` sent to the server = sha256 hex of the `inviteId` string.
- `resetCount` goes up by 1 on EVERY new invite for that user (first tick, Reset, re-invite after a refused key).
- Key check: `pubMac` must equal `HMAC-SHA256(key = secret bytes, data = pub bytes)`, compared with
  `crypto.timingSafeEqual`. Wrong or undecryptable secret → refuse (`ok:false`), never accept.
- The tick is allowed only for an active user who can open Reports: admin, or `reports.view`, or `reports.dashboard`.
  A user who loses that, or is deactivated (`active = 0`), is sent to the server as `removed` at the next sync.
- Extract: `buildExtract({ snapshotPath, user, clubName, now, outPath })` from `electron/webExtract.js`, `user` in
  `publicUser` shape (with `groups` defined); locked with copy format v1 (`encryptDatabaseFile`, data key wrapped with
  `wrapDataKey(dataKey, pubRaw)` to the web user's 32-byte X25519 public key); upload only the final locked file, never a
  `*.tmp`. Headers: `x-sha256` (hex of the locked file), `x-made-at` (`YYYY-MM-DDTHH:MM:SS`, club time),
  `x-report-api` (`REPORT_API` from `electron/reportQueries.mjs`), `content-length`. Server limits: ≤ 50 MB, ≤ 1 per
  3 min per user.
- Every new UI string in hy and en in `electron/locales.mjs`; texts from the spec are used verbatim:
  «Վեբ օգտատեր» / "Web user", «Վերականգնել վեբ գաղտնաբառը» / "Reset web password",
  «Մուտքը կփակվի, երբ համակարգիչը կապ ունենա սերվերի հետ» (+ en), «Ընդունված է {date}» (+ en).
- Edit files with the editor tools only (never PowerShell `Set-Content`/`Out-File`: it corrupts Armenian text).
- `npm test` passes in both repos; commit + push after each task with
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. Power cut in the middle of an invite, a key check or an audit import → after restart the user row, its activity-log
   line and the audit cursor agree; no audit event is imported twice or lost (tests in Task 4).
2. The PC was restored from a backup or moved (safeStorage can't decrypt `invite_secret`) → a pending key is refused
   cleanly, the admin sees "invite failed, send a new one", nothing crashes (test in Task 4).
3. Web reports switched off, server without a web domain, or offline → the tick is hidden or the offline note shows,
   no error toast storm, no retries faster than the backoff (tests in Tasks 2 and 4).
4. A web user's rights change or they are deactivated → their next extract follows the new rights, or they are sent as
   `removed` and no further extract is uploaded (tests in Tasks 4 and 5).
5. Two upload triggers at once (copy cycle + "user just activated") → one build and one upload per user, never two
   in parallel, never a partial file uploaded (test in Task 5).

---

### Task 1: Server — web policy in the status reply (server repo)

**Files:**
- Modify: `C:\Temp\ArzakanyanProjects\fcmanager-server\src\apps\ingest.js:147`
- Test: `C:\Temp\ArzakanyanProjects\fcmanager-server\test\web-policy.test.js` (new)

**Interfaces:**
- Produces: status reply `{ ok:true, copies:{...}, web: { enabled: boolean, address: string|null } }`.
  `enabled` = club approved, `clubs.web_enabled = 1`, `web_name` set and `app.webDomain` set; `address` =
  `https://<web_name>.<webDomain>` when enabled, else `null`. Only this PC's own club. Secondary PCs get the same value
  (the app decides who acts).

- [ ] **Step 1: Failing tests** `status reply carries web policy`: web off → `{enabled:false,address:null}`; on with name
  `fcpyunik` and webDomain `cortixsoft.com` → `{enabled:true,address:'https://fcpyunik.cortixsoft.com'}`; webDomain null
  → disabled; club B's setting never shows in club A's reply.
- [ ] **Step 2:** `node --test test/web-policy.test.js` → FAIL (no `web` key).
- [ ] **Step 3:** Add `webPolicyFor(app, pc)` next to `copiesEnabledFor` and include it in the reply.
- [ ] **Step 4:** `npm test` → all pass.
- [ ] **Step 5:** Commit + push on the server branch `bl-29-web-reports`.

### Task 2: App — receive and keep the web policy

**Files:**
- Modify: `electron/telemetry/sender.js` (`passPolicy` ~:259, add `onWebPolicy`), `electron/main.js` (createTelemetry
  options ~:368, rpc gate list)
- Create: `electron/web/policy.js`
- Test: `tests/web.policy.test.js`, extend `tests/telemetry.sender.test.js`

**Interfaces:**
- Produces:
  ```js
  // electron/web/policy.js
  createWebPolicy({ load: () => obj|null, save: (obj) => void }) -> {
    set({ enabled, address }) -> void,   // ignores malformed input; saves only on change (power-safe via caller's save)
    get() -> { enabled: boolean, address: string|null, at: ms|null },
    onChange(fn) -> unsubscribe }
  ```
  Persisted in `config.web` via the existing `saveConfig()`. rpc `web.status` (any signed-in user, host and client) →
  `{ enabled, address, online, lastSyncAt }` (`online`/`lastSyncAt` filled by Task 4; until then `null`).
- `address` accepted only if it matches `^https://[a-z0-9-]+\.[a-z0-9.-]+$`; anything else → treated as disabled.

- [ ] **Step 1: Failing tests:** `sender passes a well-formed web policy, ignores a malformed one`;
  `policy persists and survives a restart (load)`; `bad address → disabled`; `no web key in the reply → unchanged`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement; wire `onWebPolicy: (p) => webPolicy.set(p)` in `main.js` beside `onPolicy`; add rpc
  `web.status`.
- [ ] **Step 4:** `npm test` → pass.
- [ ] **Step 5:** Commit + push.

### Task 3: App — local web users (table, service methods, activity log)

**Files:**
- Modify: `electron/db.js` (append migration v47 before `];` at :636), `electron/service.js` (register the methods)
- Create: `electron/web/users.js`
- Test: `tests/web.users.test.js`

**Interfaces:**
- Consumes: `crypt` `{ encrypt(str), decrypt(str) }` (main.js:523; tests pass a fake), web policy `get()` (Task 2).
- Produces:
  - Migration v47: `CREATE TABLE web_users (user_id INTEGER PRIMARY KEY REFERENCES users(id), state TEXT NOT NULL
    CHECK (state IN ('invited','active','refused','removed')), invite_id TEXT, invite_secret TEXT, invite_expires_at
    INTEGER, accepted_at INTEGER, pub TEXT, pub_ok_at INTEGER, reset_count INTEGER NOT NULL DEFAULT 0, synced_at INTEGER,
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)`.
  - Service methods (admin only; refused on a LAN client by the existing host routing, i.e. they run on the host):
    ```
    'webUsers.list'   () -> [{ userId, username, fullName, state, inviteExpiresAt, acceptedAt, pubOkAt, eligible }]
    'webUsers.invite' ({ userId }) -> { link, expiresAt }   // first tick, Reset, or re-invite; resetCount += 1
    'webUsers.link'   ({ userId }) -> { link, expiresAt } | { link:null }  // the still-valid link again
    'webUsers.remove' ({ userId }) -> { ok:true }           // untick: state 'removed' (row kept until the server acks)
    ```
  - `eligible(user)` = `active === 1` and (admin or `reports.view` or `reports.dashboard`). `invite` on a non-eligible
    user → error `WEB_NOT_ELIGIBLE`; when web policy is disabled → `WEB_OFF`.
  - Activity log (same transaction as the row change): `web.invite`, `web.reset`, `web.remove` with details
    `"<username>"`. Locale labels come in Task 6.
  - Helper for Task 4: `listForSync(db, now) -> [{ appUserId, username, displayName, state, inviteHash, inviteExpiresAt,
    resetCount }]` — `state` sent as: local `active` → `active`; `invited`/`refused` → `invited`; `removed`, or app user
    inactive / not eligible → `removed`. `inviteHash` only for a still-valid local `invited` row, else `null`.

- [ ] **Step 1: Failing tests:** `invite makes a link with id and #secret, 7 days, resetCount 1`;
  `reset makes a new link and resetCount 2, old link no longer returned`; `secret stored encrypted (enc: prefix), never
  in list()`; `not eligible → WEB_NOT_ELIGIBLE`; `web off → WEB_OFF`; `remove → state removed + activity row in the
  same transaction` (force a throw after the row write → neither row nor log stays); `listForSync maps states and sends
  removed for a deactivated user and for a user who lost reports rights`; `expired invite → inviteHash null`.
- [ ] **Step 2:** `node --test tests/web.users.test.js` → FAIL.
- [ ] **Step 3:** Implement `electron/web/users.js` (methods take `{ db, crypt, policy, now, log }`), register in
  `service.js`.
- [ ] **Step 4:** `npm test` → pass.
- [ ] **Step 5:** Commit + push.

### Task 4: App — sync with the server (users, key check, audit import, club info)

**Files:**
- Create: `electron/web/sync.js`
- Test: `tests/web.sync.test.js` (local fake server in the style of `tests/copies.uploader.test.js:30`)

**Interfaces:**
- Consumes: `listForSync` (Task 3), policy (Task 2), `getToken()` (as `electron/copies/wiring.js:56`), `crypt`.
- Produces:
  ```js
  createWebSync({ url, db, crypt, policy, getToken, clubInfo: () => ({ displayName, logoPng: Buffer|null }),
                  fetchImpl, now, onActivated: (userId) => void, log }) -> {
    syncOnce() -> Promise<{ ok: boolean, reason?: string }>,
    status() -> { online: boolean|null, lastSyncAt: ms|null, lastError: string|null } }
  ```
  `syncOnce`:
  1. Policy disabled → `{ok:false, reason:'WEB_OFF'}`, no request.
  2. `PUT /v1/web/club` `{ displayName, logoPng }` only when it changed since the last success (hash kept in
     settings key `web_club_hash`); logo sent only if it is a PNG ≤ 100 KB, else `null`.
  3. `PUT /v1/web/users` with `listForSync` + `auditAfter` (settings `web_audit_after`, default 0).
  4. Reply `pendingKeys`: for each, decrypt `invite_secret`; HMAC check per Global Constraints → `PUT
     /v1/web/users/<id>/key {pub, ok}`. ok → local `state='active'`, `pub`, `pub_ok_at`, `accepted_at`, clear
     `invite_secret`, activity `web.key_ok`, then `onActivated(userId)`. Not ok → `state='refused'`, clear secret,
     activity `web.key_refused`. A 409 NOT_PENDING on a refusal = done.
  5. Reply `audit` → one transaction: insert each event into `activity_log` (action `web.<kind>`, user = the web user's
     app username or `—` when `appUserId` is null, details = ip, meta = the event's `meta` stored as JSON text) and set
     `web_audit_after` to the last id. Events are rendered as plain text only.
  6. Rows in local state `removed` that the server no longer lists → delete the local row.
  7. Reply `webEnabled:false` or 403 WEB_OFF → `policy.set({enabled:false,address:null})`.
  Backoff on failure 60 s / 5 min / 15 min / 60 min (as copies), Retry-After honoured on 429/503.
- Wiring (in this task): `electron/web/wiring.js` `createWebWiring({...})` started from `main.js` on the host only:
  sync every 5 min, at once after `webUsers.invite/remove`, after a users/roles save, and when the policy turns on;
  timers `unref()`'d, stopped on quit. rpc `web.status` now fills `online` / `lastSyncAt`.

- [ ] **Step 1: Failing tests:**
  - `sends the user list and stores the audit cursor`; `same list twice → second reply has no new audit, no duplicate
    activity rows`.
  - `good pubMac → key ok, state active, secret cleared, onActivated called once`.
  - `bad pubMac → key refused, state refused, activity web.key_refused`.
  - `undecryptable secret (crypt.decrypt throws) → refused, no crash` (Review Focus 2).
  - `audit import is atomic`: make the cursor write throw → no activity rows inserted; next sync imports them once.
  - `403 WEB_OFF → policy disabled, no retry storm` (count requests over a simulated hour ≤ backoff ladder).
  - `removed row deleted locally after the server stops listing it`.
  - `secondary PC never starts the wiring` (wiring refuses when role ≠ host).
  - `deactivated user is sent as removed` (Review Focus 4).
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement `sync.js` and `wiring.js`; start the wiring in `main.js` next to `startCopies()` (host only).
- [ ] **Step 4:** `npm test` → pass.
- [ ] **Step 5:** Commit + push.

### Task 5: App — build, lock and upload each web user's extract

**Files:**
- Create: `electron/web/extracts.js`
- Modify: `electron/webExtract.js` (guard `user.groups === undefined` → throw; activity meta money rule below),
  `electron/web/wiring.js` (triggers), `electron/copies/wiring.js` (an `onCycleDone` hook, no behaviour change)
- Test: `tests/web.extracts.test.js`

**Interfaces:**
- Consumes: `buildExtract` (Plan 1), `encryptDatabaseFile`, `makeDataKey`, `wrapDataKey`, `kidOf`, `dkIdOf`
  (`electron/copies/format.js`), `snapshotQuiet` (`electron/backups.js:237`), `REPORT_API`, users' `publicUser`
  (`electron/auth.js`), local `web_users` rows in state `active` with `pub`.
- Produces:
  ```js
  createWebExtracts({ url, dir, db, getToken, snapshot, publicUserOf: (userId) => account|null, clubName: () => string,
                      clockNow: () => Date, fetchImpl, log }) -> {
    runOnce({ userIds?: number[] }) -> Promise<{ uploaded: number[], skipped: number[], failed: number[] }>,
    status() -> { lastRunAt, lastError } }
  ```
  - One run at a time (a second call while running waits for it and then runs once more if asked — never two builds in
    parallel). One snapshot per run, shared by all users of that run, deleted at the end.
  - Per user: skip if nothing changed since that user's last successful upload — change key = sha256 of (snapshot's
    `data_version` / max activity id as copies uses + the user's `rights`, role perms, groups, `is_admin`) kept in
    settings `web_extract_key_<userId>` — unless the last upload is older than 12 h (keeps the server's "older than
    24 h" alert quiet on quiet days).
  - Build to `<dir>/web-<userId>-<rand>.sqlite.tmp`, lock to `<dir>/web-<userId>-<rand>.fcmrpt`, upload that file with
    the headers in Global Constraints, delete both files in `finally`. Start of each run deletes leftovers
    `web-*.tmp` / `web-*.fcmrpt` in `dir` (power cut mid-run).
  - Responses: 2xx → store change key + time; 429 → retry after Retry-After; 403 NOT_ACTIVE / 404 → skip user (the next
    sync fixes state); other failures → backoff as copies.
  - Triggers (wiring): after each finished copy cycle (`onCycleDone`), after `onActivated(userId)` from Task 4 (that
    user only), after a users/roles save (all), and every 12 h; host only.
- **Activity meta money rule (Claude's call, owner may reverse):** in `webExtract.js`, for a user without
  `payments.view`, `activity_log.meta` keys holding money (`amount`, `paid`, `price`, `fee`, `sum`, `total`,
  `discount`) are removed from the extract (they are never shown in the app either).

- [ ] **Step 1: Failing tests:**
  - `uploads one locked file per active user with correct headers` (fake server checks sha256, size, made-at format,
    report-api, magic `FCMBAK`; decrypt with the test key pair via `tests/helpers/copiesDecrypt.js`-style helper and
    open the SQLite: `meta` user matches).
  - `no change → no upload; rights change → upload`; `12 h old → upload even without change`.
  - `two triggers at once → one build and one upload per user` (Review Focus 5).
  - `power-cut leftovers are deleted at the next run; never uploads a .tmp`.
  - `user without payments.view: no money keys in activity meta in the extract`.
  - `buildExtract refuses an account without groups`.
  - `secondary PC never runs` (wiring).
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm test` → pass (incl. Plan 1 tests `webExtract`, `webExtractLeaks`).
- [ ] **Step 5:** Commit + push.

### Task 6: App UI — the tick, the invite panel, activity labels

**Files:**
- Modify: `src/components/Auth.jsx` (`UserModal` ~:417, `UsersSettings` list ~:202), `electron/locales.mjs` (en block
  before `:2008`, hy block before `:4002`), `package.json` (`qrcode`)
- Create: `src/components/WebUserPanel.jsx`
- Test: `tests/web.ui.test.js` (render with the project's existing React test approach if any; otherwise test the pure
  helpers `webUserStatusText(row, now, t)` and `canTickWeb(user, policy)` exported from `WebUserPanel.jsx`'s helper
  module `src/webUser.js`)

**Interfaces:**
- Consumes: rpc `web.status` (Tasks 2/4), `webUsers.list/invite/link/remove` (Task 3).
- UI:
  - In the user form, only when `web.status().enabled`: checkbox «Վեբ օգտատեր» / "Web user"; disabled with hint
    «Վեբ մուտքը հասանելի է միայն հաշվետվություններ տեսնող օգտատերերին» / "Only users who can see Reports can have web
    access" when not eligible.
  - After ticking (and whenever the row is `invited` and valid): the link in a read-only field, Copy button, QR code
    (`qrcode` → data URL `<img>`), «Վավեր է մինչև {date}» / "Valid until {date}".
  - States: invited → «Հրավերն ուղարկված է» / "Invite sent"; active → «Ընդունված է {date}» / "Accepted {date}";
    refused → «Հրավերը չհաջողվեց, ուղարկեք նորը» / "Invite failed, send a new one"; expired → «Հրավերի ժամկետն
    անցել է» / "Invite expired".
  - Button «Վերականգնել վեբ գաղտնաբառը» / "Reset web password" (admin only; confirm dialog) → `webUsers.invite`.
  - Unticking → confirm → `webUsers.remove`; when `web.status().online === false` show «Մուտքը կփակվի, երբ համակարգիչը
    կապ ունենա սերվերի հետ» / "Access will close when this computer reaches the server".
  - Users list: a small "Web" badge on web users.
  - Activity labels for `web.invite`, `web.reset`, `web.remove`, `web.key_ok`, `web.key_refused`, and the server kinds
    imported by Task 4 (`web.login`, `web.login_fail`, `web.login_new_device`, `web.logout`, `web.export`,
    `web.print`, `web.extract_fetched`, `web.password_changed`, `web.enroll_fail`, `web.invite_accepted`) in hy + en.
    Confirm the server's exact kinds with `grep -n "addAudit(" src/web/*.js` in the server repo.
- Texts not fixed by the spec above are Claude's wording; keep them short.

- [ ] **Step 1: Failing tests** for `canTickWeb` (admin / reports.view / reports.dashboard / none / inactive / policy
  off) and `webUserStatusText` (each state, expired); `every new locale key exists in both en and hy`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement; `npm i qrcode`.
- [ ] **Step 4:** `npm test` → pass; `npm run build` (Vite) succeeds.
- [ ] **Step 5:** Commit + push.

---

After Task 6 (per CLAUDE.md, before asking to merge): Opus review of `git diff main...HEAD` in the app repo and
`git diff origin/main...HEAD` in the server repo focused on data loss, power-cut safety, double saves and secrets;
then qa-tester on host + LAN client from source and a packaged-build smoke (asar + require(esm), all 8 report calls,
the tick → invite → (fake) key → upload path against a local server on a port other than 47800). No merge, version
bump, installer or deploy without the owner's explicit OK.

## Result (2026-12-08)

All 6 tasks done subagent-driven with a review per task; Opus final review found 4 Important issues, all fixed
(f3c6ec9, ecb744d): deleting a user with a web row (FK, migration v48 cascade), long names blocking sync (cut / refuse),
restore of an older DB vs the server's reset counter (server reply carries resetCount/state/inviteHash; durable
restore marker bumps counters +1000 and kills old invites once), activity flood and IPs (upload/fetch events not
imported, IP only in meta). Also: deep money strip, stop aborts uploads, early refusals recognised, per-start data stamp,
rid-safe invite, currency in the extract meta. QA found the web policy was never passed to the sender (dde51ef, fixed).
Owner decision 2026-12-08 (QA F2): report amounts for a reports.view user without payments.view stay as in the app — no change.
