# BL-17 Price change from a chosen month — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Saving a new «Ուսումնամարզական»/«Առաջնություն» price in Settings → «Գնացուցակ» asks "from which month", previews every group/student, and applies (now) or schedules (future month) the change on the main PC, power-cut safe.

**Architecture:** A pure planner (`electron/priceChange.js`) decides each student's new fee. The service stores changes in a new `price_changes` table (migration v49), exposes preview/schedule/pending/cancel RPCs and `priceChanges.applyDue()`, which runs in its own `BEGIN IMMEDIATE` transaction. `main.js` (host only) takes a restore point and calls `applyDue()` at startup, every 10 min, and right after a change is scheduled.

**Tech Stack:** Electron, node:sqlite, React, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-08-bl17-price-change-design.md`

## Global Constraints
- Power-cut safe: all DB changes of one apply in one transaction; the `price_changes` row is marked applied in that same transaction; restore point (`createBackup('before-price-change', { prune: false })`, `electron/main.js:509`) before it.
- Main PC only: `applyDue()` is called only from `main.js` under `config.mode === 'host'`.
- Every new UI string in hy **and** en in `electron/locales.mjs`. Edit files with the editor tools only (Armenian text).
- Months ≤ the month before `from` are never changed; paid / partly paid charges are never changed.
- Commit and push after each task.

## Review Focus
1. App open across midnight 31 Dec → 1 Jan: a read creates January charges at the old fee before the 10-min tick — apply must re-price them (test: charges for `from` created before apply get re-priced).
2. Apply called twice (restart, timer + hook at the same moment) → applied once (test: second `applyDue()` changes nothing, one log entry).
3. Error mid-apply (e.g. throw after half the students) → nothing changed, row still `scheduled` (test with an injected failure).
4. Student whose fee was edited by hand between scheduling and applying → the plan is recomputed at apply time (test: fee changed to 20 000 after scheduling → kept).
5. A student who joined late in January (`join_date` ≥ 16th) or has `first_fee` for January → January amount still follows `studentFee` / `first_fee` rules (test: late joiner Jan charge = `studentFee(25000,'2027-01',join)`; `first_fee` month untouched).

---

### Task 1: Migration v49 + the pure planner

**Files:**
- Modify: `electron/db.js` (append to `MIGRATIONS`, after line ~679)
- Create: `electron/priceChange.js`
- Test: `tests/priceChange.test.js`

**Interfaces:**
- Produces: table `price_changes(id INTEGER PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN ('training','championship')), from_period TEXT NOT NULL, old_price INTEGER NOT NULL, new_price INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'scheduled' CHECK(status IN ('scheduled','applied','cancelled')), created_by TEXT, created_at TEXT DEFAULT (datetime('now','localtime')), applied_at TEXT, summary TEXT)`.
- Produces: `newFeeFor(fee: number, category: string|null, oldPrice: number, newPrice: number) -> { fee: number, rule: 'price'|'share'|'free'|'special'|'above' }`.
  - `fee === oldPrice` → `{ fee: newPrice, rule: 'price' }`
  - `fee === 0` → `{ fee: 0, rule: 'free' }`
  - `category === 'order'` → `{ fee, rule: 'special' }`
  - `fee > newPrice` (and not `price`) → `{ fee, rule: 'above' }`
  - `0 < fee < oldPrice` and `(fee * 20) % oldPrice === 0` (whole multiple of 5 %) → `{ fee: Math.round(fee * newPrice / oldPrice), rule: 'share' }`
  - otherwise → `{ fee, rule: 'special' }`

- [ ] **Step 1: Write failing tests** in `tests/priceChange.test.js`:
  - `newFeeFor(30000,null,30000,25000)` → `{fee:25000,rule:'price'}`
  - `newFeeFor(15000,'half',30000,25000)` → `{fee:12500,rule:'share'}`
  - `newFeeFor(22500,null,30000,25000)` → `{fee:18750,rule:'share'}`
  - `newFeeFor(0,null,30000,25000)` → `{fee:0,rule:'free'}`
  - `newFeeFor(20000,null,30000,25000)` → `{fee:20000,rule:'special'}`
  - `newFeeFor(15000,'order',30000,25000)` → `{fee:15000,rule:'special'}`
  - `newFeeFor(27000,null,30000,25000)` → `{fee:27000,rule:'above'}` (27 000 is 90 % but above the new price → `above` wins over `share`)
  - migration: `columns(db,'price_changes')` includes `kind, from_period, old_price, new_price, status, summary`.
- [ ] **Step 2:** `npm test -- tests/priceChange.test.js` → FAIL (module missing).
- [ ] **Step 3:** Add the migration (pure SQL entry) and `electron/priceChange.js` exporting `newFeeFor` (CommonJS like `automations.js`).
- [ ] **Step 4:** Run again → PASS; full `npm test` → all pass.
- [ ] **Step 5:** Commit `BL-17: price_changes table + fee planner` and push.

### Task 2: Service — preview, schedule, pending, cancel, applyDue

**Files:**
- Modify: `electron/service.js` (methods table ~`:847`; helpers near `repriceMonthly` `:736`; expose `priceChanges` on the returned service object)
- Modify: `electron/auth.js` (rules near `:181`)
- Modify: `electron/activityLabels.js`, `electron/locales.mjs` (labels for new log actions)
- Test: `tests/priceChange.test.js`

**Interfaces:**
- Consumes: `newFeeFor` (Task 1), `studentFee` (`feeShares.mjs:64`), `log(ctx, action, details, studentId, meta)` (`service.js:93`), `setSetting`, `currentPeriod()`.
- Produces RPCs (all need `settings.club` **and** `payments.fee`; `prices.pending` needs `payments.view` or `settings.club`):
  - `'prices.preview'({ kind, oldPrice, newPrice, from })` → `{ groups:[{id,name,students}], students:[{id,name,group,oldFee,newFee,rule}], paid:[{studentId,name,period,amount,status}], otherGroups:[{id,name,monthly_fee}], automations:[{id,name,amount}] }`
    - `groups` = `archived = 0`, `championship = (kind==='championship'?1:0)`, `monthly_fee = oldPrice`; students = non-individual students of those groups (active ones; inactive/terminated ignored).
    - `paid` = monthly charges of those students with `period >= from` and `status != 'unpaid'`.
    - `otherGroups` = same kind, not archived, `monthly_fee != oldPrice`.
    - `automations` = enabled rules whose `actions` JSON has `{type:'setFee',mode:'fixed',amount:oldPrice}`.
  - `'prices.schedule'({ kind, oldPrice, newPrice, from })` → `{ id }`. Validates `from` = `YYYY-MM`, `from >= currentPeriod()`, prices positive integers, `newPrice !== oldPrice`. Cancels any other `scheduled` row of the same kind, inserts a new one, logs `price.scheduled`, then calls the hook set by `setPriceChangeHook(fn)` via `setImmediate` (after the RPC transaction commits).
  - `'prices.pending'()` → `[{ id, kind, from_period, old_price, new_price }]` (status `scheduled`).
  - `'prices.cancel'({ id })` → sets `cancelled`, logs `price.cancelled`.
  - `service.priceChanges.due()` → scheduled rows with `from_period <= currentPeriod()`.
  - `service.priceChanges.applyDue(ctx = { user: 'system' })` → `[{ id, changedStudents }]`. For each due row, in its own `BEGIN IMMEDIATE`…`COMMIT` (ROLLBACK on error, rethrow): re-read status (skip if not `scheduled`), recompute the plan, set `price_<kind>` = new price, update those groups' `monthly_fee`, each student with `rule` `price`/`share` → `monthly_fee` = new fee (+ `log(ctx,'student.feeRepriced', 'old → new', id, { before:{monthly_fee}, after:{monthly_fee} })`), re-price that student's monthly charges with `status='unpaid' AND excused_by IS NULL AND period >= from_period` whose `amount === studentFee(oldFee, period, join_date)` to `studentFee(newFee, period, join_date)`, skipping the `first_fee` month (same rule as `repriceMonthly`); mark row `applied`, `applied_at`, `summary` JSON (counts per rule); one `log(ctx,'price.changed', '<from>: old → new, N')`.
  - `service.setPriceChangeHook(fn)`.

- [ ] **Step 1: Write failing tests** (use `makeService(undefined, clock)`, holidays `[{from:'2026-12-16',to:'2027-01-15'}]`, a training group at 30 000 with students at 30 000, 15 000, 20 000, 0; clock at 2026-12-10):
  - preview lists 30 000→25 000 `price`, 15 000→12 500 `share`, 20 000 `special`, 0 `free`.
  - schedule from `2027-01`; at clock 2026-12-20 `due()` is empty and fees unchanged; December charge stays 15 000 (half month at 30 000).
  - clock 2027-01-01, `ensureMonthlyCharges()` then `applyDue()` → January charge 12 500 (30 000 student), 6 250 (15 000 student), 20 000 student's January = `studentFee(20000,'2027-01',join)` = 10 000 unchanged; group fee 25 000; `price_training` = '25000'.
  - February at clock 2027-02-01 → 25 000 / 12 500.
  - a January charge already paid at 15 000 before apply → unchanged and listed in preview `paid`.
  - `applyDue()` twice → second returns `[]`, one `price.changed` log row.
  - cancel → `applyDue()` changes nothing.
  - injected failure (stub `log` to throw on the 2nd `student.feeRepriced`) → all fees and charges as before, row still `scheduled`.
  - fee edited to 20 000 by hand after scheduling → kept at apply.
  - late joiner (join 2027-01-20, only for a from-month test with no holiday) → charge = `studentFee(25000, period, join)`.
  - `prices.schedule` with `from` < current month → error; without `payments.fee` → refused.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement as specified above; add auth rules (function rule returning `['settings.club','payments.fee']` for preview/schedule/cancel); add hy/en labels for `price.scheduled`, `price.cancelled`, `price.changed`, `student.feeRepriced`.
- [ ] **Step 4:** Run → PASS; full `npm test` → all pass.
- [ ] **Step 5:** Commit `BL-17: price change service (preview, schedule, apply once)` and push.

### Task 3: Host wiring in main.js

**Files:**
- Modify: `electron/main.js` (inside `if (config.mode === 'host')` in `startBackend`, `:231`–`:316`)

**Interfaces:**
- Consumes: `service.priceChanges.due()`, `service.priceChanges.applyDue()`, `service.setPriceChangeHook(fn)`, `createBackup(label, opts)`.
- Produces: `function runDuePriceChanges()` in `main.js`: if `due().length` → `createBackup('before-price-change', { prune: false })` → `applyDue()`; errors are logged (existing error log) and never crash startup; a module-level `running` flag prevents re-entry.

- [ ] **Step 1:** Call `runDuePriceChanges()` at host startup **before** `service.ensureMonthlyCharges()` (`:290`), add `setInterval(runDuePriceChanges, 10 * 60 * 1000)` next to the hourly backup (`:306`), and `service.setPriceChangeHook(runDuePriceChanges)`.
- [ ] **Step 2:** `npm test` → all pass (no regressions); `npx vite build` succeeds.
- [ ] **Step 3:** Commit `BL-17: apply due price changes on the main PC (restore point first)` and push.

### Task 4: «Գնացուցակ» UI, About order, new group default

**Files:**
- Modify: `src/pages/Settings.jsx` (`tabs` `:44-60`: move `about` after `prices`; `GroupPrices` `:263`)
- Create: `src/components/PriceChangeDialog.jsx`
- Modify: `src/pages/Groups.jsx:312` (new group default fee)
- Modify: `electron/locales.mjs` (hy + en)

**Interfaces:**
- Consumes: RPCs from Task 2; `window.api.saveXlsx(report)` (shape: see `main.js:1508` and an existing caller in `src/`).
- Produces: `<PriceChangeDialog kind oldPrice newPrice onClose onDone />`.

- [ ] **Step 1:** Tabs order ends `features`, `prices`, `about`.
- [ ] **Step 2:** `GroupPrices` Save: if the saved price for that kind is blank → save as today (`settings.update`). If it was set and changed → open `PriceChangeDialog` (only for users with `settings.club` + `payments.fee`; others keep the fields read-only). Text under `groupsText` changes: prices now drive the groups (hy + en).
- [ ] **Step 3:** `PriceChangeDialog`: month picker (`YYYY-MM`, default next month, min current month); calls `prices.preview`; shows counts and a table per section — changed (`price`/`share`), kept special (with "now N % discount" = `round(100 - fee*100/newPrice)`), above the new price, free, paid months, other groups, automations with a fixed old fee; «Excel» button exporting the students table; «Պահպանել» → `prices.schedule` → toast "scheduled for 2027-01" or "applied" (from = current month).
- [ ] **Step 4:** Under the price fields, for each `prices.pending` row: "⏱ 25 000 from 2027-01" + «Չեղարկել» (`prices.cancel`, confirm first).
- [ ] **Step 5:** `Groups.jsx`: a **new** group's `monthly_fee` starts as `price_training` (or `price_championship` when the championship box is ticked while the fee is untouched).
- [ ] **Step 6:** `npx vite build` succeeds; `npm test` passes; every new key exists in both hy and en (grep).
- [ ] **Step 7:** Commit `BL-17: price change dialog in Գնացուցակ, About after it` and push.

### Task 5: QA + review
- [ ] **Step 1:** qa-tester on host + client (port ≠ 47800): schedule 30 000→25 000 from next month on a data copy, check preview, cancel, re-schedule, move the clock / from = current month to apply, check charges, Մատյան, student history, client sees results, restore point exists.
- [ ] **Step 2:** One Opus review of `git diff main...HEAD` focused on data loss, power-cut safety, double apply.
- [ ] **Step 3:** Fix findings, push, report to the owner. Merge / version / release only on the owner's explicit OK.
