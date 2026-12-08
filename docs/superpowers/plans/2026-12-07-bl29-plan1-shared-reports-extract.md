# BL-29 Plan 1 — Shared report code + per-user reports extract (app only)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The 8 data calls behind «Հաշվետվություններ» run from one shared, browser-safe module, and the main PC can build a
per-user, redacted SQLite "reports extract" on which those calls give exactly the app's results for that user.

**Architecture:** Move the 8 report handlers, their helpers and their permission rules / result filters out of
`electron/service.js` / `electron/auth.js` into ES modules with no Node imports (loaded by the CommonJS main process with
`require('./x.mjs')`, as `reportSheets.mjs` already is, and later by Vite). A read-only caller (`createExtractRpc`) runs
them on any SQLite handle through a small adapter. The extract builder copies whitelisted tables/columns/settings from a
snapshot into a new file, removes what the user may not see, adds a `meta` table, and writes it power-safe. Nothing is
uploaded or shown in this plan (Plan 2 = server, Plan 3 = app sync/UI/upload, Plan 4 = web page, Plan 5 = deploy).

**Tech Stack:** Node `node:sqlite`, Electron 45 (CommonJS + `require(esm)`), `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-07-bl29-web-reports-design.md` (approved 2026-12-07). Sections 3 and 4.

**Correction to the spec found while planning:** the 8 report handlers use no SQL `'now'`; they use the JS helpers
`today()` / `currentPeriod()` (`electron/service.js:34-38`, local system time). "Frozen now" therefore = an injectable
clock (Task 1). The 12 SQL `'now'` places are in write methods and stay as they are.

## Global Constraints
- Every existing test passes **unchanged** after every task (`npm test`, 41 files). They are the app-side oracle.
- Shared modules (`*.mjs` created here) import only other such modules: no `require`, no `node:` / `fs` / `net` /
  `crypto` / `electron`. Enforced by the test in Task 2.
- Club time zone `Asia/Yerevan`; dates as `YYYY-MM-DD`, periods `YYYY-MM`.
- File writes: tmp + fsync + rename (`electron/safeFile.js`); a crash mid-build leaves only `*.tmp` files, removed
  by the next build.
- Never in any extract: `PERSONAL_FIELDS` without `students.personal` (`electron/reportAccess.mjs`). Document / ՀԾՀ
  numbers, addresses and notes follow the app exactly for the user (owner, 2026-12-07). For everyone never: files,
  contracts' text, `users.password_hash`, sessions, tokens, SMTP / bot / HDM secrets, telemetry, outbox, parent chats,
  and no row / column the 8 calls don't read for that user.
- Only the main PC builds extracts (caller's responsibility in Plan 3; the builder takes a snapshot path).
- Commit and push after each task (`git push`), branch `bl-29-web-reports`. Edit files with editor tools only.

## Review Focus
1. **Group-limited user, student with no group** (`group_id` NULL): app hides it (`in_scope(NULL)` = 0); extract must
   not contain it → test in Task 5 (`limited user never sees group-less student`).
2. **Extract made late at night / month boundary:** clock 2026-12-31 23:59 Yerevan vs browser in UTC — "today" and
   current month must be the club's → test in Task 4 (`meta clock, not host clock`).
3. **User without `reports.salesAll`:** `dashboard.today.list {mine:false}` must be refused and other cashiers'
   sales absent from the file → Task 5 matrix + Task 6 leak marker on another user's sale.
4. **Feature switched off (`feature_schedule = '0'`):** «Վերջին գործողությունները» hides those actions in the app;
   the extract must give the same list → Task 5 seeds a `schedule.*` log row with the feature off.
5. **Secrets in `settings`** (SMTP password, bot tokens, HDM password): must never be copied → Task 6 marker test.

---

### Task 1: Injectable clock for the service

**Files:**
- Modify: `electron/service.js:34-38` (`today`, `currentPeriod`), `:57` (`createService` options)
- Test: `tests/reportClock.test.js`

**Interfaces:**
- Produces: `createService(db, { onWrite, getNotify, clock })` — `clock: () => Date`, default `() => new Date()`.
  `today()` / `currentPeriod()` inside the service read `clock()`. Module-level `today` stays for other callers.

- [ ] **Step 1: Write the failing test** `tests/reportClock.test.js`:
  `test('report handlers use the injected clock')` — `makeService` variant with
  `clock: () => new Date(2025, 2, 15, 10, 0)`; seed one student with a charge for `2025-03`;
  `ok(service.call('dashboard.summary', {}))` reports month `'2025-03'` (assert the field the summary uses for the
  current period); `reports.sheet {kind:'debts'}` treats `2025-03-15` as today.
  Add `clock` as an optional 2nd arg to `makeService` in `tests/helpers.js`.
- [ ] **Step 2: Run** `node --test tests/reportClock.test.js` → FAIL (summary shows the real month).
- [ ] **Step 3: Implement** — `today`/`currentPeriod` become closures over `clock` inside `createService`
  (shadowing the module ones); every report handler and `individualRows` uses them.
- [ ] **Step 4: Run** `npm test` → all PASS.
- [ ] **Step 5: Commit** `BL-29: injectable clock for report handlers` and push.

### Task 2: Shared report queries module

**Files:**
- Create: `electron/reportQueries.mjs`, `electron/dates.mjs` (pad, addMonths, addDays, monthsBetween, str),
  `electron/hdmLine.mjs` (the pure `lineFor` + `DEFAULTS` that `reports.sheet` salesAnalysis uses),
  `electron/feeShares.mjs` if `electron/holidays.js` is needed by `studentFee` (pure functions only)
- Modify: `electron/service.js` (handlers at 938-1076, 1081-1091, 1148-1180, 2046-2185, 2897-3072 become delegates;
  helpers 231-239, 730-760), `electron/hdm.js` / `electron/holidays.js` re-export from the new `.mjs` files
- Test: `tests/reportQueries.test.js`

**Interfaces:**
- Produces:
  ```js
  // db: { all(sql, params?) => rows[], one(sql, params?) => row|undefined }
  // env: { clock: () => Date, settings: () => object, may: (perm) => boolean, user: string|null }
  export const REPORT_METHODS = ['dashboard.summary','dashboard.today.list','reports.list','reports.sheet',
    'stats.sheet','individual.sheet','groups.list','students.list'];
  export const REPORT_API = 1;
  export function createReportQueries(db) // => { [method]: (params, env) => result }
  ```
  `hiddenActions` is computed inside from `env.settings()` (`feature_<id>`); `IN_SCOPE_C` and `in_scope()` /
  `scope_all()` SQL stay as they are (the adapter registers the functions).
- `service.js` keeps its methods; each of the 8 becomes
  `(p, ctx) => rq[m](p, { clock, settings, may: (x) => may(ctx, x), user: ctx?.user ?? null })`.
  `reportRows` (3420) keeps working.

- [ ] **Step 1: Write the failing tests** in `tests/reportQueries.test.js`:
  - `test('shared modules import nothing from Node')` — for `reportQueries.mjs` and every `.mjs` it imports
    (follow `import ... from './x.mjs'` recursively): source contains no `require(`, no `from 'node:`, no
    `from 'fs'|'net'|'crypto'|'path'|'electron'`.
  - `test('exports the report API')` — `REPORT_METHODS` deep-equals the 8 names above; `REPORT_API === 1`;
    `Object.keys(createReportQueries(fakeDb))` deep-equals `REPORT_METHODS` (sorted).
- [ ] **Step 2: Run** `node --test tests/reportQueries.test.js` → FAIL (module missing).
- [ ] **Step 3: Move** the handlers and helpers verbatim (no behaviour change), then delegate from `service.js`.
- [ ] **Step 4: Run** `npm test` → all PASS, including the 41 existing files untouched.
- [ ] **Step 5: Commit** `BL-29: report queries in a shared browser-safe module` and push.

### Task 3: Shared permission rules and result filter for the 8 calls

**Files:**
- Create: `electron/reportAccess.mjs`
- Modify: `electron/auth.js` (rules at 180-189, 322-325; filter at 388-393, 416-421; `PERSONAL_FIELDS` 111 moves here
  and is re-exported by `auth.js`)
- Test: `tests/reportAccess.test.js`

**Interfaces:**
- Produces:
  ```js
  // account: { is_admin: boolean, perms: string[], groups: number[]|null } (as auth.js builds it, :144)
  export const PERSONAL_FIELDS;
  export function allowed(method, params, account) // => boolean  (same rules as auth.js needsOf for these 8)
  export function filterResult(method, result, account) // => result (same as auth.filter for these 8)
  ```
- `auth.js` uses both for these 8 methods; all other methods unchanged.

- [ ] **Step 1: Write the failing tests** — table-driven: for accounts
  `admin`, `{perms:['reports.view','reports.dashboard']}`, `+payments.view`, `+students.personal`, `+reports.sales`,
  `+reports.salesAll`, `+individual.view`: `allowed('reports.sheet',{kind:'salesAnalysis'},a)` true only with
  `reports.sales`; `allowed('dashboard.today.list',{mine:false},a)` true only with `reports.salesAll`;
  `filterResult('students.list',[{phone:'1',monthly_fee:5}],noPersonalNoMoney)` →
  `[{phone:null,monthly_fee:null, ...}]`; `filterResult('individual.sheet', r, noMoney)` nulls `package.amount`.
- [ ] **Step 2: Run** → FAIL. **Step 3:** move the code. **Step 4:** `npm test` → all PASS.
- [ ] **Step 5: Commit** `BL-29: shared report permission rules and filter` and push.

### Task 4: Read-only caller over an extract (`createExtractRpc`)

**Files:**
- Create: `electron/extractRpc.mjs`, `electron/extractMeta.mjs` (meta read/write helpers, shared by builder)
- Test: `tests/extractRpc.test.js`

**Interfaces:**
- Consumes: `createReportQueries`, `REPORT_METHODS`, `allowed`, `filterResult`.
- Produces:
  ```js
  // adapter: { all, one, fn(name, (...args) => any) }   — fn registers a SQL function
  // meta (table `meta`, key/value TEXT): club_name, made_at (ISO, club time, e.g. '2026-12-07T14:05:00'),
  //   time_zone 'Asia/Yerevan', report_api '1', schema_version (PRAGMA user_version of the source),
  //   user_id, username, full_name, is_admin '0'|'1', perms (JSON array), groups (JSON array | 'null')
  export function readMeta(adapter) // => { clubName, madeAt, timeZone, reportApi, schemaVersion, account, user }
  export function createExtractRpc(adapter) // => { meta, call(method, params) => {ok:true,data}|{ok:false,error} }
  ```
  `call` refuses any method not in `REPORT_METHODS` (`'READ_ONLY'`), any not `allowed` (`'FORBIDDEN'`); registers
  `in_scope` / `scope_all` from `meta.groups`; clock = the fixed `made_at` as a local wall-clock `Date`
  (`new Date(y, m-1, d, hh, mm)` built from the string — **never** from the host clock or time zone); settings =
  the extract's `settings` table; `user` = meta username; returns `filterResult(...)`.

- [ ] **Step 1: Write the failing tests:**
  - `test('refuses anything but the 8 report calls')` — `call('students.save',{})` → `{ok:false,error:'READ_ONLY'}`.
  - `test('meta clock, not host clock')` — extract with `made_at '2026-12-31T23:59:00'`, run with
    `process.env.TZ='UTC'` set before creating the Date-dependent objects (spawn a child `node` if needed):
    `dashboard.summary` current period is `'2026-12'`, debts treat `2026-12-31` as today.
  - `test('forbidden without permission')` — meta perms `['reports.view']`:
    `call('reports.sheet',{kind:'salesAnalysis'})` → `{ok:false,error:'FORBIDDEN'}`.
- [ ] **Step 2: Run** → FAIL. **Step 3:** implement. **Step 4:** `npm test` → PASS.
- [ ] **Step 5: Commit** `BL-29: read-only report caller over an extract` and push.

### Task 5: Extract builder + equivalence with the app

**Files:**
- Create: `electron/webExtract.js` (CommonJS, main process only), `tests/helpers/richSeed.js`
- Test: `tests/webExtract.test.js`

**Interfaces:**
- Consumes: Task 4 (`extractMeta.mjs` writer), `PERSONAL_FIELDS`, `safeFile`.
- Produces:
  ```js
  // snapshotPath: a consistent copy of the club DB (the copies cycle's snapshot); never the live file.
  // user: row of `users` joined with role perms, as auth.js builds an account (is_admin, perms, groups, username, full_name)
  // returns { path, bytes, madeAt }
  async function buildExtract({ snapshotPath, user, clubName, now: Date, outPath })
  module.exports = { buildExtract, EXTRACT_TABLES } // EXTRACT_TABLES: { table: [columns...] } whitelist
  ```
  Steps inside (one connection, read-only ATTACH of the snapshot): create whitelisted tables with the source's
  column types → `INSERT ... SELECT` whitelisted columns only → `settings` only keys the 8 calls read
  (`feature_*`, holidays keys, the HDM line defaults keys; list them in `EXTRACT_SETTINGS`) → delete rows outside
  the user's groups (students and everything hanging off them; group-less students when limited) → blank
  `PERSONAL_FIELDS` without `students.personal`, money columns without `payments.view`, other users' sales rows
  without `reports.salesAll`, `salesAnalysis`-only data without `reports.sales` → keep only the `activity_log` rows the
  dashboard can show at `now` → write `meta` → `VACUUM` → close → fsync → rename to `outPath`. Remove stale
  `outPath + '.tmp*'` first.

- [ ] **Step 1: Write `richSeed(service, db)`** — 4 groups (one with a group-limited coach), ~12 students (one with
  `group_id` NULL), 18 months of charges incl. part-months, discounts, individual lessons, attendance, products and
  sales by two users, a `schedule.*` activity row with `feature_schedule='0'`, and secret / marker values (Task 6).
- [ ] **Step 2: Write the failing test** `test('extract gives the app\'s results for every role')`:
  roles = admin; accountant (`reports.view, reports.dashboard, payments.view`); no `payments.view`;
  no `students.personal`; `reports.sales` without `salesAll`; group-limited (2 groups). For each role and each call
  in `PARAMS` (all 9 `reports.sheet` kinds with a period / range; `stats.sheet` and `individual.sheet` over 12 months;
  `reports.list` for each method value; `students.list` statuses + group + months range; `groups.list` with and
  without month; `dashboard.today.list` mine true/false; `dashboard.summary`):
  `assert.deepStrictEqual(extractRpc.call(m,p), appCall(m,p,role))` where `appCall` = `service.call` with that
  user's ctx and the same fixed clock (Task 1). Refusals must match too (`FORBIDDEN` ↔ app's permission error).
  Plus `test('limited user never sees group-less student')`.
- [ ] **Step 3: Run** → FAIL. **Step 4:** implement `buildExtract`. **Step 5:** run until PASS; `npm test` PASS.
- [ ] **Step 6: Commit** `BL-29: per-user reports extract builder (equivalent to the app)` and push.

### Task 6: Leak tests

**Files:**
- Test: `tests/webExtractLeaks.test.js` (uses `richSeed` markers)

- [ ] **Step 1: Write the tests.** `richSeed` puts unique markers in: every `PERSONAL_FIELDS` column, notes text,
  contract text, file names, `users.password_hash`, sessions, an SMTP password / bot token / HDM password setting,
  `parent_chats`, outbox, telemetry, and a sale by user B. For each role build the extract and read **every cell of
  every table** (`sqlite_master` → `SELECT *`) plus the raw file bytes:
  - `test('nothing outside the whitelist')` — tables ⊆ `Object.keys(EXTRACT_TABLES) + ['meta','settings']`,
    columns ⊆ whitelist.
  - `test('hidden values are not in the file')` — markers for always-secret data absent for every role (admin too);
    personal markers absent without `students.personal`; amounts absent without `payments.view`; user B's sale
    absent for user A without `reports.salesAll`; rows of other groups absent for the limited user.
  - `test('no leftovers after VACUUM')` — raw bytes contain no marker (catches freelist pages).
- [ ] **Step 2: Run** → fix the builder until PASS. **Step 3:** `npm test` PASS.
- [ ] **Step 4: Commit** `BL-29: extract leak tests` and push.

### Task 7: Size and time on real data

**Files:**
- Create: `tools/extract-size.js` — `node tools/extract-size.js <copy-of-club.db>` prints, per role
  (admin, accountant), extract bytes and build ms.

- [ ] **Step 1:** Run it on a **copy** of Pyunik's data (the same copy QA uses; never the live file, never port
  47800's app data in place).
- [ ] **Step 2:** If any extract > 20 MB or build > 10 s, stop and report to the owner with the numbers
  (spec: "stop and revisit"). Otherwise record the numbers in the spec under section 3.
- [ ] **Step 3: Commit** `BL-29: extract size tool + measured size` and push.

---
**After Plan 1:** reviewer agent on `git diff main...HEAD` (focus: no behaviour change in the app, leaks), then
Plan 2 (server) is written against `REPORT_API`, the extract file and `meta` defined here.

---
## Result (2026-12-07) and items carried to later plans
Done: Tasks 1–7, each reviewed; final Opus review + one fix wave, clean. 556 tests pass; BL-29 tests also pass under
Electron's own runtime (34/34). Measured extract: ~1.8 MB (0.4 MB gzip), ~0.1 s build.
Carry into Plan 3 (app wiring) — must land before any extract leaves the PC:
- `buildExtract` caller must pass `publicUser`-shaped accounts; tighten the guard to `user.groups === undefined`.
- Only ever upload `outPath`, never `*.tmp`; a removeStale error in the catch can mask the original error.
- `buildExtract` is synchronous (~0.1 s now): run off the main thread if clubs grow.
- Users with `students.personal` but no `payments.view` get money values in activity `meta` (same as the app returns;
  never rendered) — decide with the owner.
- Packaged-app smoke (asar + require(esm)) and all 8 report calls on host + LAN client → QA.
Later (minor): import-guard regex; direct module tests; index-creation `catch {}`; COLLATE guard test; tie-order tests
for joinsLeaves / hdmReceipts / debts periods; extract-size stats range + refusal names.
Behaviour notes for the owner: debts «periods» text is now ordered by due date; «Անհատականներ» hides the parent's
phone without personal-data access.
