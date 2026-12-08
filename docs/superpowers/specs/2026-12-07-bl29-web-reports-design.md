# BL-29 · Web Reports for the club's accountant / director — design

Date: 2026-12-07 · Branch: `bl-29-web-reports` (from `main` 1.11.7) · Repos: `cortixsoft/fc-manager` (app + web page)
and `cortixsoft/cortixsoft-server` (accounts, storage, per-client addresses).
Source of the owner's decisions: `docs/BACKLOG.md` → BL-29 on branch `backlog` (all "Decided" items there hold).
Items marked **(Claude's call)** were not decided by the owner and may be changed by him.

## Why
The club's accountant (and e.g. the director) often works away from the club. Today they can only see the reports
at the club's PC. They want the app's «Հաշվետվություններ» page from anywhere, read-only, with the same exports —
without the club's data becoming readable on our server.

## Goals
1. `https://<client>.cortixsoft.com` (e.g. `fcpyunik`) shows the club's login page (club name + logo).
2. Login = username + password + 2FA (authenticator app, TOTP). After login: **the app's own «Հաշվետվություններ»
   page as it is** (cards, «Ամսավճարներ» progress, monthly chart with both views, overdue list, last payments,
   last actions) and the green «Հաշվետվություններ» button with **all** report cards, filters and Excel / print,
   exactly as in the app. Side menu: only «Հաշվետվություններ». Top: club name, «Միայն դիտում», user, «Ելք».
   A line «Տվյալները՝ 07.12.2026 14:05 դրությամբ».
3. **Each web user sees exactly what their app permissions allow** (owner, 2026-12-07) — the same numbers, rows and
   hidden fields as when that user is signed in to the app.
4. Several web users per client, each with their own login + 2FA, each removable on its own.
5. In the app's user form: tick «☐ Վեբ օգտատեր» / "Web user" (shown only when the client has the feature), and
   «Վերականգնել վեբ գաղտնաբառը» / "Reset web password" (club admin only).
6. Every web login, failed login, export and logout is visible to the club in Մատյան / «Վերջին գործողությունները»
   and to us in the panel.
7. hy + en, the same texts as the app.

## Non-goals
- No other screens, no editing, no saving, nothing that sends messages («Հիշեցնել բոլորին», «Գրել ծնողին»), no opening
  a student / payment from a list, no «Տեսնել բոլորը». Lists stay plain lists.
- No live data: the page shows the last extract the club's PC sent (at most every ~5 min while it is on and online).
- No password recovery by CortixSoft (by design — we can't); recovery = the club's admin presses Reset.
- No mobile app, no offline storage of data on the web user's computer.

## Anti-goals (failure even if it "works")
- Our server (or someone who breaks into it, or a copy of its disk / backups) can read any club's report data or the
  key that opens it.
- A web user sees something their app permissions hide (e.g. parents' phones without `students.personal`, amounts
  the app's Reports page doesn't show them, other cashiers' sales without `reports.salesAll`) — **including in the downloaded file**,
  not only on screen.
- The extract contains data no report shows to that user (files, contracts' text, passwords, tokens…). Parents'
  document / ՀԾՀ numbers, addresses and notes are shown **exactly as in the app** for that user's permissions (owner,
  2026-12-07, «Same as the app»: the app's reports and activity log show them to admins / users with `students.personal`).
- A user of club A can log in, or fetch anything, on club B's address.
- An unticked / removed web user can still fetch the extract.
- The web page shows numbers that differ from the app for the same user and the same moment.
- Anything here can lose or corrupt the club's main database, slow the app, or break after a power cut.

## Constraints
- Club's main PC stays the source of truth (architecture decision 2026-12-02). The web side is a read-only mirror.
- Power cuts: every file / config write on the club PC uses `electron/safeFile.js` (tmp + fsync + rename); every
  server write as `copies/store.js` does (tmp, fsync, rename).
- Server stack as it is: Node 24 CommonJS, Fastify 5, `node:sqlite`, `otpauth`, scrypt, migrations by
  `PRAGMA user_version`, `node --test`. App: Electron + `node:sqlite` + React/Vite.
- Every new UI string in hy and en (`electron/locales.mjs`).
- Only clubs switched on in our panel (BL-07) get it; later tied to packages (BL-24).

## Approaches considered
1. **Small database per web user, the app's own report queries run in the browser — CHOSEN (owner, 2026-12-07).**
   The club PC makes a trimmed SQLite file per web user; the browser opens it with SQLite in WebAssembly and runs the
   same report code as the app. Exactly the app's numbers, every filter (any month / range / group), one copy of the
   report logic. Cost: the report queries move out of `electron/service.js` into a shared module.
2. Finished results only (club PC computes the reports and sends results). Simpler page, no database engine, but
   free date ranges can't all be precomputed (fixed choices only) and numbers drift when one side changes. Dropped.
3. (Earlier, BACKLOG) Way B — a copy the server can read and render. Dropped by the owner (way A+ chosen).

## Design

### 1. Who can open what (keys) — overview
```
club main PC                         our server (stores only locked things)        web user's browser
-------------                        --------------------------------------        ------------------
builds extract for user U  ──lock──► extract_U.fcmrpt (locked to U's public key) ──► download after login+2FA
                                     U's private key, locked with a key made          unlock private key with
                                     from U's password (server never sees password)   password → unlock extract
```
- **Personal key per web user.** When U accepts the invite, U's browser creates an X25519 key pair (WebCrypto).
  The private key is locked (AES-256-GCM) with an *unlock key* derived from U's password; the server stores only the
  locked private key.
- **The server never sees the password.** The browser derives from the password (PBKDF2-SHA256, 600 000 rounds,
  per-user random salt) one master secret, then with HKDF two keys: `authKey` (sent to the server as the "password",
  server stores `scrypt(authKey)` as the panel does) and `unlockKey` (never leaves the browser). **(Claude's call;**
  PBKDF2 because WebCrypto has it built in; Argon2 would need extra WebAssembly.)
- **The club PC checks the public key really is U's** (so a tampered server can't slip in its own key): the invite
  link carries a one-time secret **in the part after `#`**, which browsers never send to the server. The browser
  sends `pub` + `HMAC-SHA256(secret, pub)`; the club PC (which made the secret) checks the HMAC before it ever locks
  anything to `pub`. Wrong HMAC → the key is refused and the club sees "invite failed, send a new one".
- **Extract lock** = the existing copy format v1 (`electron/copies/format.js`, `docs/copies-format.md` in the server
  repo) with a fresh random data key per extract, wrapped with the same `wrapDataKey` to U's public key instead of
  our master key (it is X25519 too). File magic stays `FCMBAK` v1 **(Claude's call;** a separate upload route
  tells them apart; one format to keep correct). Browser side = the decrypt half in WebCrypto
  (X25519 → HKDF "fcm-v1-wrap-key" → AES-GCM frames) + gzip via `DecompressionStream`.
- Honest limit (goes in the agreement text): the page's JavaScript comes from our server, so someone who takes over
  the server *and changes the served code* could capture data the next time a user logs in. Stored data and backups
  stay unreadable. **Accepted as the residual risk (Claude's call)**, with these mitigations: the bundle is built
  from a tagged FC Manager release; its file hashes are published in the release and checked at deploy; `index.html`
  loads every script with Subresource Integrity; strict CSP (`script-src 'self'`, no inline, no third-party
  scripts); a server job compares the served files with the release hashes every hour and alerts us on Telegram on any
  difference. A separately hosted / signed bundle is not in the first version.
- TOTP seeds are stored on the server as the panel's are (not encrypted). A server break-in would expose 2FA seeds
  but still no data and no unlock key (the password never reaches the server) — accepted **(Claude's call)**.

### 2. Accounts and the app's user form (FC Manager)
- Settings → Users → user form: tick **«Վեբ օգտատեր»**, visible only when the server says the client has web reports
  on (comes in the `/v1/status` reply, like `copiesEnabled`). Enabled only if that user can see
  «Հաշվետվություններ» (`reports.view` or `reports.dashboard`, or admin); otherwise greyed with a short hint
  **(Claude's call)**.
- Ticking (saved on the main PC in a new table `web_users`: `user_id`, `state` invited/active/removed,
  `invite_id`, `invite_secret` (encrypted with the config's local secret, never shown again), `pub`, `pub_ok_at`,
  `reset_count`, timestamps) makes an **invite link**:
  `https://fcpyunik.cortixsoft.com/invite/<inviteId>#<secret>`, valid 7 days **(Claude's call)**. The app shows it
  with Copy and a QR code; the admin sends it any way they like (Telegram, e-mail). **(Claude's call:** no e-mail
  sending from the app in the first version.) Single use: once accepted, the link is dead. The user form then shows
  «Ընդունված է 07.12.2026 15:10» so the admin can see whether *their* person accepted it; if the person reports the
  link "already used", the admin presses Reset (someone else got the link first) **(Claude's call)**.
- Web login name = the app username; display name = the app full name **(Claude's call)**.
- **Unticking**: state → removed; the next sync (immediately if online) makes the server delete U's locked key, extract
  and sessions. Until the main PC reaches the server, the server still serves the old extract — the app says
  «Մուտքը կփակվի, երբ համակարգիչը կապ ունենա սերվերի հետ» when offline.
- **Reset web password** (admin only): new invite (old link and old password stop at once on the server at the next
  sync), the person sets a new password **and a new authenticator** **(Claude's call:** fresh start also covers a lost
  phone; no recovery codes for web users). On the sync that carries the reset, the server deletes the old locked key,
  the old extract and all sessions at once. Until the main PC checks the new key and sends a new extract, the page says
  «Սպասում ենք ակումբի համակարգչին».
- **Change password (by the web user, knowing the old one):** in the page's user menu. The browser unlocks the
  private key with the old password, locks it again with the new one and sends new `authKey` hash material + the
  re-locked key in one request (`POST /password`, needs a valid session + the old `authKey`). The key pair stays the
  same, so no new extract is needed **(Claude's call)**.
- Logged in Մատյան: who ticked / unticked / reset whose web access, when.
- Changing a user's role or permissions in the app → their next extract follows it (and the old one is replaced).
  A deactivated app user (`active = 0`) loses web access too.

### 3. The extract (FC Manager, main PC only)
- **One extract per web user** (not per role) **(Claude's call;** the dashboard's "today's sales" without
  `reports.salesAll` is per user, and group limits are per user; clubs have 1–3 web users, extracts are small).
- Made right after each copy cycle (BL-01 timing: at most every ~5 min when data changed, main PC on and online),
  and at once after a web user is (re)activated or their permissions change. Only on the host PC; secondary PCs
  never build or upload. Built off the main thread / in small steps so the app stays responsive.
- Content: a new SQLite file with **only the tables and columns the Reports page and report sheets read**, then
  redacted for U: e.g. `PERSONAL_FIELDS` blanked without `students.personal`, amounts exactly as the app's own
  Reports page shows them to U — a `reports.view` user without `payments.view` sees the same report amounts as in the
  app (owner, 2026-12-08); money in activity-log details/meta stays hidden without `payments.view`; other users' sales removed without `reports.salesAll`, report kinds U can't open
  (e.g. `salesAnalysis` without `reports.sales`) have no data. Personal fields (incl. document / ՀԾՀ numbers,
  addresses) and notes follow the app exactly (owner, 2026-12-07). Never in any extract: files, contracts' text,
  passwords, sessions, config secrets, tokens, Telegram links, outbox, telemetry. Plus a small `meta` table: club name,
  made-at (club time), schema version, report-API version, U's permissions and group list, club's
  time zone (Asia/Yerevan).
- **The rule the builder must meet and test:** for each data call the page uses
  (`dashboard.summary`, `dashboard.today.list`, `reports.list`, `reports.sheet`, `stats.sheet`, `individual.sheet`,
  `groups.list`, `students.list` — confirm the full list by grep), with every parameter the page can send,
  *(web result on U's extract)* deep-equals *(app result for U after `auth.filter`)* at the extract's moment; and the
  extract contains nothing beyond what those results need. Tested over a matrix of roles (admin, accountant-like,
  no `payments.view`, no `students.personal`, no `reports.salesAll`, group-limited).
- **How the two fit (Claude's call):** the browser runs the shared queries **and the same `filter()`** (moved from
  `electron/auth.js` into the shared module), so result shapes are identical to the app's. Separately, the extract
  builder removes from the file every value that `filter()` would hide for U (blanked columns, missing rows), so the
  hidden data is not in the download at all. The leak test checks that no hidden value occurs anywhere in U's file.
- **Group-limited users:** the app limits rows with the SQL functions `in_scope()` / `scope_all()` registered on the
  database (`service.js` ~line 95, set per call from `account.groups`). The browser registers the same two functions
  from U's group list in `meta`, so the queries behave the same; and the extract keeps only rows the user's groups
  can reach (a real subset), so the file holds nothing outside them. Equivalence oracle = the app's own result for U.
- Students' names stay in every extract (all reports show them); only `PERSONAL_FIELDS` are blanked without
  `students.personal`.
- **History: everything** since the club started using FC Manager (owner, 2026-12-07) — any month / range must work. Measure the extract size on a copy of Pyunik's data in
  build step 2; the browser opens it in memory. If one user's extract is over ~20 MB, stop and revisit (e.g. drop
  old activity-log rows beyond what «Վերջին գործողությունները» shows).
  **Measured 2026-12-07, on a local backup copy** of the club's data (source file 7.7 MB): admin extract 1.81 MB
  (gzip 0.38 MB), built in ~120 ms; accountant extract 1.70 MB (gzip 0.32 MB), ~100 ms. Opening an extract and
  running the 8 report calls once: ~0.25–0.4 s. Far below the 20 MB / 10 s limits (`node tools/extract-size.js <copy>`).
- Keep `reportRows` (`service.js` ~3420, used by automations, calls `methods['reports.sheet']` without a ctx) working
  after the move.
- **"Now" is frozen:** the report handlers take "today" / the current month from the JS helpers `today()` /
  `currentPeriod()` (`service.js:34-38`; corrected 2026-12-07 — the 12 SQL `'now'` places are in write methods only),
  so the service gets an injectable clock; on the web it is the extract's made-at in club time, so a browser in another time zone
  shows the same «այսօր», month and overdue as the club at that moment.
- Locked (section 1) and uploaded to `PUT /v1/web/extract/<webUserId>` with the same uploader style as copies
  (streamed, retry with backoff, tmp files in the copies dir, cleaned up; a power cut mid-way leaves only tmp files
  that the next run deletes). The upload replaces U's previous extract on the server.

### 4. Shared report code (FC Manager)
- Move the code behind those calls out of `electron/service.js` into a shared ES module (e.g.
  `electron/reportQueries.mjs`) that takes `{ all, one, now }` and runs on both `node:sqlite` (app) and SQLite
  WebAssembly (`@sqlite.org/sqlite-wasm`, browser). `service.js` calls it, so the app's behaviour is unchanged
  (all existing tests must pass untouched). `electron/reportSheets.mjs` is already shared this way.
- The web page reuses `src/pages/Dashboard.jsx`, `src/components/Reports.jsx`, `ReportExport.jsx`,
  `ReportBooks.mjs`, `GroupsExport.jsx` with a **read-only mode** that removes the controls listed in Non-goals
  (one flag from context, not a fork of the screens). `rpc()` / `useRpc()` (`src/lib.js`) get a web implementation
  that answers only the listed calls from the extract and refuses everything else.
- Excel / print in the browser: the same sheet builders; files are downloaded by the browser; each export posts an
  audit event (report kind + parameters, no data).

### 5. The web page (built in the FC Manager repo)
- Separate Vite entry `web/` → `npm run build:web` → static bundle (HTML/JS/CSS + sqlite wasm), versioned with the
  app (`web-reports-<version>.zip`, attached to the GitHub release).
- Screens: login (club name + logo, username, password) → 2FA code → Reports page. First visit via invite:
  set password (min 12 chars, as the panel) → scan QR in an authenticator → enter code → done.
- After 2FA: fetch locked private key → unlock with password → fetch extract → unlock → open in memory → show.
  Nothing is stored in localStorage / IndexedDB; logout or closing the tab forgets everything. **Idle 5 min → logged
  out; a session lasts at most 1 hour** (owner, 2026-12-07), then password + 2FA again. A short notice a minute before
  the idle logout ("still there?") **(Claude's call)**. Server enforces both limits; the browser forgets the data at
  logout.
- **Version match (Claude's call):** the shared module has a whole-number `REPORT_API` version, raised only when the
  report queries / extract layout change (not every app release). The extract's `meta` carries it; the server keeps
  one bundle per `REPORT_API` version still used by any club (installed from release assets by `deploy.sh`; old ones
  removed once no club's latest extract uses them) and serves the one matching the club's latest extract. If the
  extract is newer than any installed bundle, the page says «Էջը թարմացվում է, փորձեք ավելի ուշ» and alerts us; if
  older, the club's app updates itself soon (auto-update) and until then the old bundle is still kept.

### 6. Server (`cortixsoft-server`)
- **Tables** (new migrations): `clubs.web_name` (subdomain), `clubs.web_enabled`, `clubs.logo` (small PNG sent by the
  app); `web_users` (club_id, app_user_id, username, display_name, state, auth_hash, kdf_salt, kdf_rounds,
  totp_secret, totp_last_counter, pub, pub_mac, locked_priv, failed counters, created/updated);
  `web_invites` (sha256 of inviteId, web_user_id, expires_at, used_at); `web_sessions` (sha256 token, idle/absolute
  expiry); `web_extracts` (web_user_id, file, size, sha256, made_at); `web_audit` (club_id, web_user_id, kind, ip,
  user agent, meta, at).
- **Club PC routes** (existing Bearer PC token, host PC only, club approved and `web_enabled`):
  - `PUT /v1/web/users` — the full list of the club's web users (declarative). The server creates / updates /
    removes accordingly (removed → delete locked key, extract file, sessions at once). Reply: keys waiting for the
    club's check (`pub`, `pub_mac`) and new audit events since the last sync (ack'd so each reaches the club once —
    they go into the club's `activity_log`).
  - `PUT /v1/web/users/<id>/key-ok` — the club accepted U's public key.
  - `PUT /v1/web/extract/<id>` — upload (size cap e.g. 50 MB, rate 1 per 3 min per user, tmp + fsync + rename,
    replaces the previous file).
- **Web routes** (`<client>.cortixsoft.com`, the club comes from the Host header; nothing else accepted):
  `GET /club` (name, logo), `POST /invite/accept`, `POST /login`, `POST /totp`, `GET /key`, `GET /extract`,
  `POST /audit` (export events), `POST /password` (own password change), `POST /logout`. **No other route exists — no write to club data is possible.**
  Every query filters by the club from the Host header; a user row of another club never matches.
- Login security as the panel: scrypt on `authKey`, unknown user still runs scrypt, TOTP SHA1/6/30 s ±1 with replay
  guard, lockout 5 tries / 15 min per user and per IP, rate limits, `ADMIN_LOGIN_FAIL`-style log line for fail2ban,
  cookie httpOnly + secure + sameSite strict.
- Telegram to us (existing `app.telegram`) on: many failed logins for one club, an extract older than 24 h for a
  club with active web users **(Claude's call)**. "New device" alert to the club goes through the club's app (audit
  sync) → its existing staff notifications, optional.
- **Panel:** per client: web name (small letters, digits, `-`; reserved: `www panel api reports mail admin` …),
  switch «Վեբ հաշվետվություններ», list of web users (name, state, last login, extract age), audit list.
- Unknown subdomain → plain "not found", no hint which clients exist.

### 7. Address, DNS and HTTPS
- DNS: one wildcard record `*.cortixsoft.com` → the VPS; `www` stays on Vercel, `panel` / `api` unchanged.
- HTTPS: **one wildcard certificate** (Let's Encrypt DNS-01) — needs the DNS provider's API token and a Caddy build
  with that provider's plugin (`xcaddy`), or Cloudflare in front (BL-13). Not one certificate per client (public
  certificate logs would list our clients). Caddy: a `*.{$DOMAIN}` block that serves the web bundle and proxies only
  the web routes.
- Use a club's real name in its address only with its OK (Pyunik: owner is asking them).
- DNS of `cortixsoft.com` is at **GoDaddy** (name servers `ns71/ns72.domaincontrol.com`, checked 2026-12-07).
  GoDaddy's DNS API is limited to large accounts, so the wildcard certificate most likely needs the DNS moved to
  Cloudflare (free; domain stays registered at GoDaddy; copy all records first: www → Vercel, Zoho mail MX / SPF / DKIM,
  panel / api → VPS) — ties in with BL-13. **Decided (owner, 2026-12-07): move DNS to Cloudflare** at build step 6
  (records copied and checked before the name-server switch; the switch itself confirmed with the owner at that time,
  since it touches the live website and mail).

### 8. Build order (each step its own commits, pushed)
1. App: shared report module + frozen "now" + equivalence tests (no visible change; safe to ship on its own).
2. App: extract builder + redaction + leak tests.
3. Server: tables, club-PC routes, web routes, panel switch, tests.
4. App: user-form tick / reset, invite, key check, sync, upload, Մատյան entries, locales.
5. Web page: `build:web`, login / invite / 2FA, read-only Reports, exports.
6. Deploy: DNS + wildcard cert + Caddy + bundle install; test client first, Pyunik only after the agreement.
7. QA (qa-tester, host + client) and Opus review before asking to merge.

## Left to the builder
- Exact table / column list of the extract (from the queries), exact redaction per permission (driven by the
  equivalence + leak tests).
- How the web `rpc` maps calls; how the read-only flag hides each control.
- Server code layout (`src/web/…`), migration numbers, panel UI details.
- Bundle packaging and how `deploy.sh` installs bundle versions.

## Size
Medium–large: ~3–4 weeks over two repos. BL-17 (new fee, release before 15 Dec 2026) goes first.
