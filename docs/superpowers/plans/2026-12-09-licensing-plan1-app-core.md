# Licensing Plan 1 — Licence core in the app (release A: accepts and shows licences, does not enforce)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The app can read a signed licence key and a machine-bound activation file, store them power-safely, work out
what the club may use, show it in Settings → Licence and lock licensed features — with enforcement switched **off** by one
constant, so no club is affected until release B.

**Architecture:** Pure modules in `electron/licence/` (format = verify signatures, state = decide status from facts,
store = safe files, machineId, client = server calls) wired into `electron/service.js` (feature gate + limits + read-only)
and `electron/main.js` (start-up, periodic online check). A secondary PC never holds a licence: it asks the Main PC.
Plan 2 = server and panel (signs keys, activation endpoints), Plan 3 = installer, Plan 4 = enforcement release.

**Tech Stack:** Node `crypto` (ECDSA P-256), Electron main process (CommonJS), React screens, `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-09-licensing-and-installer-design.md` (approved 2026-12-09).

## Global Constraints
- Every existing test passes unchanged after every task (`npm test`).
- Signature: ECDSA P-256 + SHA-256, raw 64-byte `r||s` (Node `dsaEncoding: 'ieee-p1363'`). The app carries only the public key.
- Key text = `FCL1.` + base64url(payload JSON) + `.` + base64url(signature); activation text = `FCA1.` + base64url(JSON) + `.` + base64url(signature). The signature covers the exact text before the last dot. Parsing strips all whitespace and zero-width characters first (keys are pasted from email in wrapped blocks).
- Key payload: `{ v:1, id, clubId, club, type:'lifetime'|'term'|'demo', validUntil:'YYYY-MM-DD'|null, maxPcs:number|null, maxStudents:number|null, features:'*'|string[], issuedAt }`. Activation payload: `{ v:1, licence:<key payload>, machineId, activatedAt }`.
- Pyunik's licence is `type:'lifetime', validUntil:null, maxPcs:null, maxStudents:null, features:'*'`.
- Core modules (students, payments, attendance, reports) are never locked; only entries of `FEATURES` marked `licensed: true`.
- Enforcement: `ENFORCE` in `electron/licence/config.js`, **false** in this plan. When false nothing is locked, refused or made read-only; status is only reported.
- 30 days without a successful online check → warn, then read-only (`OFFLINE_DAYS = 30`). Never delete or hide data.
- Files written with `electron/safeFile.js` (tmp + fsync + rename, `.bak` fallback). Licence lives in `userData`, outside `data/` and never in backups or copies.
- Every new UI string: hy and en in `electron/locales.mjs`. Edit files with editor tools only (Armenian text).
- Commit and push after each task, branch `licensing-app`.

## Review Focus
1. **Key pasted from an email** with line breaks, spaces, a trailing newline or a zero-width space → still verifies (Task 1).
2. **Power cut while the licence file is written** (empty / truncated main file, good `.bak`) → licence is read from the backup; never "unlicensed" (Task 2).
3. **Clock set back, or forward then back** → status never gets more generous than the latest date seen; set back = expired (Task 3).
4. **Windows reinstalled / PC replaced** (activation's machine id ≠ this PC) → status `unactivated`, Settings → Licence opens, all data still readable, nothing crashes (Tasks 3, 7).
5. **Licence lists an unknown feature id, or `*` with features added later** → unknown ids ignored, `*` unlocks the new one (Task 5).

## Interfaces (names every task uses)
- `electron/licence/format.js`: `parseKey(text) -> {ok:true, payload, signed} | {ok:false, error}`, `parseActivation(text)` (same shape, payload = activation payload), `verifyText(text, publicKeyPem) -> boolean`, `readKey(text, publicKeyPem)` / `readActivation(text, publicKeyPem)` → `{ok:true, payload} | {ok:false, error:'BAD_FORMAT'|'BAD_SIGNATURE'}`.
- `electron/licence/state.js`: `evaluate(facts) -> { status, features, maxPcs, maxStudents, validUntil, club, type, warnings }`, `status ∈ 'licensed'|'warning'|'readonly'|'unactivated'|'none'`; `isLocked(state, featureId) -> boolean`.
- `electron/licence/store.js`: `createLicenceStore({ dir }) -> { readActivation(), saveActivation(text), readPending(), savePending(text), clearPending(), readMemo(), saveMemo({lastSeen, lastOnline}) }`.
- `electron/licence/machineId.js`: `machineId({ exec }?) -> string` (64 hex chars, SHA-256 of Windows MachineGuid).
- `electron/licence/client.js`: `createLicenceClient({ baseUrl, fetch, machineId, machineName }) -> { activate(keyText), check(activationText) }` resolving `{ ok:true, activation } | { ok:false, error:'ALREADY_ACTIVATED'|'REVOKED'|'UNKNOWN_KEY'|'OFFLINE', detail? }`.
- Server contract Plan 2 must meet: `POST /api/licence/activate {key, machineId, machineName}` → 200 `{activation, serverTime}` (serverTime = ISO time of the server, repairs a wrong clock) | 409 `{error:'ALREADY_ACTIVATED', machineName, activatedAt}` | 403 `{error:'REVOKED'}` | 404 `{error:'UNKNOWN_KEY'}`; `POST /api/licence/check {activation, machineId}` → 200 `{activation}` (re-signed if the licence changed) | 403 `{error:'REVOKED'}`.

---

### Task 1: Licence text format and signature check

**Files:** Create `electron/licence/format.js`, `tests/helpers/licenceKeys.js` (test-only key pair + `makeKey(payload)`, `makeActivation(payload, machineId)`), `tests/licence.format.test.js`, `tests/fixtures/licence-vectors.json` (the same vectors Plan 2's server tests must reproduce).
**Produces:** `parseKey`, `parseActivation`, `verifyText`, `readKey`, `readActivation` (see Interfaces); the app's public key constant `PUBLIC_KEY_PEM` in `electron/licence/publicKey.js` (a placeholder test key until Plan 2 generates the real pair on the VPS).

- [ ] **Step 1: Write failing tests** in `tests/licence.format.test.js`: `valid key verifies and returns the payload`; `one changed letter → BAD_SIGNATURE`; `key wrapped in 5-char blocks with newlines, spaces, a trailing newline and a U+200B still verifies`; `text without FCL1. prefix → BAD_FORMAT`; `an activation text is rejected by readKey and the reverse (BAD_FORMAT)`; `a signature made by another key → BAD_SIGNATURE`; `payload with v:2 → BAD_FORMAT`.
- [ ] **Step 2:** Run `node --test tests/licence.format.test.js` — expect FAIL (module missing).
- [ ] **Step 3: Implement** `format.js` with the signatures above (strip `/[\s​-‍﻿]/g`, split on `.`, `crypto.verify('sha256', Buffer.from(textBeforeLastDot), {key, dsaEncoding:'ieee-p1363'}, sig)`); `licenceKeys.js` generates one P-256 pair per test run and signs the same way.
- [ ] **Step 4:** Run the test — expect PASS. Run `npm test` — all green.
- [ ] **Step 5:** Commit `licence: key and activation format with signature check`.

### Task 2: Power-safe licence store

**Files:** Create `electron/licence/store.js`, `tests/licence.store.test.js`.
**Consumes:** `writeFileAtomic`, `readJsonSafe`/`writeJsonSafe` from `electron/safeFile.js`.
**Produces:** `createLicenceStore` (Interfaces). Files in `dir`: `licence.activation` (text), `licence.pending` (text, written by the installer), `licence.memo.json` (`{lastSeen:'YYYY-MM-DD', lastOnline:ISO|null}`).

- [ ] **Step 1: Failing tests:** `save then read returns the same text`; `main file truncated to 0 bytes → read returns the previous text from .bak`; `main file missing but a finished .tmp exists → read returns it`; `no file → readActivation() is null`; `savePending / readPending / clearPending round trip and clearPending is idempotent`; `memo with garbage content → readMemo() returns {lastSeen:null,lastOnline:null}`; `files are written inside dir only`.
- [ ] **Step 2:** Run — expect FAIL.
- [ ] **Step 3: Implement.** Text files go through `writeFileAtomic` plus a `.bak` copy of the previous good file, using the read-fallback order main → `.bak` → `.tmp` that `safeFile.js` already uses for JSON (reuse its helpers where they fit; add a text variant there only if none does).
- [ ] **Step 4:** PASS, `npm test` green.
- [ ] **Step 5:** Commit `licence: power-safe store`.

### Task 3: Status from facts (the decision table)

**Files:** Create `electron/licence/state.js`, `electron/licence/config.js` (`ENFORCE=false`, `OFFLINE_DAYS=30`, `WARN_DAYS=7` before the offline limit and before a term end), `tests/licence.state.test.js`.
**Produces:** `evaluate({ activation, machineId, now, lastSeen, lastOnline })` where `activation` is the verified activation payload or null, `now`/`lastSeen` `'YYYY-MM-DD'`, `lastOnline` ISO or null; and `isLocked(state, featureId)`: `false` when `ENFORCE` is false; otherwise `false` if `features==='*'` or lists the id (status `licensed`/`warning`), and `true` for every other id, including when the status is `unactivated`/`readonly`/`none`.

- [ ] **Step 1: Failing tests** (one per row): lifetime `*` → `licensed`, `features:'*'`; term not ended → `licensed`; term ended yesterday → `readonly`; term ends in 5 days → `warning`; `machineId` differs → `unactivated`; `activation` null → `none`; `now` earlier than `lastSeen` → `readonly` with warning `CLOCK_BACK`; `lastOnline` 31 days ago → `readonly`, 25 days ago → `warning`, null with activation 2 days old → `licensed`; `lastOnline` 400 days ago for a **lifetime** key → `readonly` (the spec's offline limit applies to lifetime too); `isLocked` true for an id missing from the list, false for a listed id, false for any id with `*`, unknown ids in the list ignored; `maxPcs/maxStudents` passed through (null = unlimited).
- [ ] **Step 2:** Run — expect FAIL.
- [ ] **Step 3: Implement** `evaluate` as a pure function. `isLocked` returns `false` whenever `ENFORCE` is false.
- [ ] **Step 4:** PASS (also run once with `ENFORCE` forced true in the test through an injected option `evaluate(facts, {enforce:true})`, so release B's behaviour is already tested).
- [ ] **Step 5:** Commit `licence: status decision table`.

### Task 4: Machine id and the server client

**Files:** Create `electron/licence/machineId.js`, `electron/licence/client.js`, `tests/licence.client.test.js`.
**Consumes:** `readKey`/`readActivation` (Task 1). **Produces:** `machineId`, `createLicenceClient` (Interfaces).

- [ ] **Step 1: Failing tests:** `machineId reads the MachineGuid through the injected exec and returns 64 hex chars, stable across calls`; `activate sends key + machineId and returns the verified activation`; `an activation whose signature fails is rejected (BAD_SIGNATURE) even on a 200`; `409 → {ok:false,error:'ALREADY_ACTIVATED',detail:{machineName,activatedAt}}`; `403 → REVOKED`; `404 → UNKNOWN_KEY`; `fetch throws → OFFLINE`; `check returns a re-signed activation`.
- [ ] **Step 2:** FAIL. **Step 3: Implement.** MachineGuid via `reg query HKLM\SOFTWARE\Microsoft\Cryptography /v MachineGuid`; base URL from the setting the telemetry sender already uses (`electron/telemetry`, confirm the exact key there). Timeouts 10 s. **Step 4:** PASS. **Step 5:** Commit `licence: machine id and server client`.

### Task 5: Feature gate, limits and read-only in the service

**Files:** Modify `electron/service.js` (the `featureOn` area ~line 76-82 and the call gate ~line 2970), `electron/reportQueries.mjs:21` (`FEATURES` entries get `licensed: true`; schedule only for now), `tests/licence.service.test.js`, `tests/helpers.js` (`makeService({ licence })` option).
**Consumes:** `evaluate`, `isLocked`. **Produces:** `service` option `licence: () => state` (returns the current evaluated state; default `() => ({status:'none', features:'*'})` so every existing test is unchanged), new refusal codes `FEATURE_LOCKED`, `LICENCE_READONLY`, `LICENCE_LIMIT_PCS`, `LICENCE_LIMIT_STUDENTS`, and the method `licence.state` (any logged-in user) returning the state for screens and secondary PCs.

- [ ] **Step 1: Failing tests** (with `enforce:true` injected through the state's own fields): `locked feature → its methods return FEATURE_LOCKED, and the data is kept`; `a feature listed in the licence works`; `features:'*' unlocks a feature id added later`; `unknown feature id in the list is ignored`; `core methods (students.list, payments.*) are never locked`; `readonly status → write methods return LICENCE_READONLY, read methods work`; `students.create beyond maxStudents → LICENCE_LIMIT_STUDENTS, at the limit exactly allowed, null = unlimited`; `with enforce false nothing is refused`; `settings.get exposes which features are locked (licenceLocked: ids) so screens can show them`.
- [ ] **Step 2:** FAIL. **Step 3: Implement** next to `featureOffFor`: `featureLockedFor(method)`; place the check right after the `FEATURE_OFF` line. Read vs write: reuse the existing read-only classification (see `tests/readOnlyList.test.js` for where it lives); do not invent a second list. **Step 4:** PASS; full `npm test` green (`features.test.js` unchanged). **Step 5:** Commit `licence: feature lock, limits and read-only in the service`.

### Task 6: PC limit on the Main PC

**Files:** Modify `electron/main.js` / `electron/network.js` where a client PC joins (grep `hostId`, client connect), `tests/licence.pcs.test.js`.
**Produces:** the host refuses a client beyond `maxPcs` (counting the Main PC itself) with a clear error code `LICENCE_LIMIT_PCS` that the client screen shows; a PC already known keeps working.

- [ ] **Step 1: Failing tests:** `maxPcs 3 → the 3rd PC joins, the 4th is refused`; `maxPcs null → no limit`; `a PC that reconnects after a power cut is not counted twice`; `enforce false → never refused`.
- [ ] **Step 2–4:** fail, implement at the join point (find it with `grep -n "accessKey" electron/network.js`), pass. **Step 5:** Commit `licence: PC limit`.

### Task 7: Start-up flow and online check in the Main PC

**Files:** Create `electron/licence/manager.js`, `tests/licence.manager.test.js`; modify `electron/main.js` (create the manager after the config loads, host only; every 6 hours and at start).
**Consumes:** store, client, state, machineId. **Produces:** `createLicenceManager({ store, client, machineId, now, enforce }) -> { start(), state(), importKey(text), importActivationFile(text), refresh() }`.

- [ ] **Step 1: Failing tests:** `pending key at start → verified, activated through the client, activation saved, pending cleared`; `activation fails ALREADY_ACTIVATED → pending kept, state 'unactivated' with the other PC's name`; `server offline at start with a valid saved activation → state licensed, no error`; `refresh success stores lastOnline and a re-signed activation (upgrade picked up)`; `REVOKED from the server → state readonly`; `importKey with a bad key → {ok:false,error:'BAD_SIGNATURE'} and nothing saved`; `importActivationFile for another machine → {ok:false,error:'WRONG_MACHINE'}`; `lastSeen only moves forward and is saved`; `a corrupted store never throws out of start()`.
- [ ] **Step 2–4:** fail, implement, pass. **Step 5:** Commit `licence: start-up flow and online check`.

### Task 8: IPC, Settings → Licence screen, locked features

**Files:** Modify `electron/preload.js`, `electron/main.js` (IPC `licence:state`, `licence:importKey`, `licence:importFile`, `licence:machineCode`; admins only, through the existing permission map in `electron/auth.js`), `src/pages/Settings.jsx` (new tab «Լիցենզիա» / "Licence"), `src/components/Features.jsx` + `src/features.js` (a locked feature shows "not in your licence" and no switch), `electron/locales.mjs` (hy + en), `tests/licence.ipc.test.js`.
**Screen:** club, type, valid until, features, PCs and students used/allowed, activated machine, last online check; a box to paste a key; "Import licence file"; the machine code with a copy button for the offline fallback; status line with the warning text. A secondary PC shows the same read-only, from `licence.state` on the Main PC.

- [ ] **Step 1: Failing tests:** `non-admin cannot import a key (permission refusal)`; `licence.state is available to every user and never contains the key text or the private data`; `machineCode returns the same value as machineId()`; `importKey wires through to the manager`; every new locale key exists in hy and en (use the existing locale-completeness test if there is one, else assert in this file).
- [ ] **Step 2–4:** fail, implement, pass; open the app with `npm run dev` and look at the tab for a licensed, an unactivated and a read-only state. **Step 5:** Commit `licence: Settings → Licence and locked features`.

### Task 9: Backlog and hand-off

**Files:** Modify `docs/BACKLOG.md` on the `backlog` branch (BL-33 / BL-30 status and the four-plan split), `docs/superpowers/plans/` (links).
- [ ] **Step 1:** Update the two entries; **Step 2:** `npm test` green on the branch; **Step 3:** commit and push `licensing-app`; **Step 4:** do **not** merge, bump the version or build (CLAUDE.md): ask the owner.

## Self-review notes
- Spec coverage: key + activation formats (Task 1), safe storage outside backups (2), clock rollback / offline days / term / lifetime (3), online + offline activation and machine binding (4, 7), locked features and limits, core never locked (5, 6), Settings → Licence and the offline machine code (8), non-enforcing release A (config `ENFORCE=false`). **Not in this plan:** panel and signing (Plan 2), installer pages and Main-PC discovery (Plan 3), turning enforcement on and Pyunik's activation (Plan 4).
- Not decided here, left to the implementer: the visual layout of the Licence tab (follow the other Settings tabs), exact warning wording (hy/en, keep short).

## Execution status (2026-12-09)
Tasks 1–8 done on branch `licensing-app` (suite green, `ENFORCE=false`). Task 9 ruling: `docs/BACKLOG.md` lives on the separate
`backlog` branch/worktree, which this run does not touch — update BL-33 / BL-30 there when the branch is reviewed.
Before release B: replace the placeholder `electron/licence/publicKey.js` with the real key from Plan 2, and check the
installer-written `licence.pending` hand-off (Plan 3).

**Plan 2 server contract, added by the final review:** the server answers only with its own error codes (`ALREADY_ACTIVATED`, `REVOKED`,
`UNKNOWN_KEY`) in the JSON body on 409 / 403 / 404 (the app treats any other 403/404/409 as "offline"), `activate` must be
idempotent for the same `machineId`, and both `activate` and `check` return `serverTime` (ISO).
