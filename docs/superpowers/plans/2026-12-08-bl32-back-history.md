# BL-32 Back history — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One app-wide history so «Հետ», the mouse back button and Alt+← return to the previous place exactly as it was (tab, filters, search, month, selection, scroll), with fresh data.

**Architecture:** A pure history stack (`src/navHistory.mjs`) and a pure kept-state registry (`src/keptRegistry.mjs`), both tested with `node --test`. React glue in `src/components/Nav.jsx` (provider, `useNav`, `useKept`, `useLeaveGuard`, modal stack) wired into `src/App.jsx`. Pages swap the listed `useState`s for `useKept`; lists mark scroll areas and rows with data attributes; the app snapshots scroll on leave and restores it after data loads.

**Tech Stack:** React (Vite), Electron renderer, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-08-bl32-back-history-design.md`

## Global Constraints
- History lives only in memory; nothing written to disk. Max 50 entries (oldest dropped).
- After app start, login, logout and switch user: history empty, page «Սաներ» (`students`) with no filters/selection, or the first allowed page.
- A side-menu click = fresh start (history cleared, the page's kept state not restored).
- Back restores view state only; data is always re-loaded.
- Every way of leaving a page with unsaved changes asks first (Back, links, side menu, logout/switch user).
- No new dependencies. Every new UI string in hy and en (`electron/locales.mjs`); editor tools only (Armenian text).
- Commit and push after each task (work in `.worktrees/bl-32`, branch `bl-32-back-history`).

## Review Focus
1. Back on a client PC where the list loads slowly over the LAN → scroll restore waits for the data (up to ~2 s), then falls back to the raw position; never scrolls an empty page and gives up.
2. A student deleted from its own profile, then Back from the next page → that student's entry is skipped, no "not found" flash.
3. User B logs in after user A browsed → B's Back does nothing (history empty), B starts on Students with no filters.
4. Back pressed while a window with a half-filled form is open → only the window's own close/unsaved check runs; the page and history are untouched.
5. Mouse back pressed twice quickly → goes back exactly two places (no lost or doubled step), and never while the unsaved-changes confirm is open.
(Tests for 2, 3, 5 are in Tasks 1–2; 1 and 4 are checked by QA, Task 6.)

---

### Task 1: Pure history stack and kept-state registry

**Files:**
- Create: `src/navHistory.mjs`, `src/keptRegistry.mjs`
- Test: `tests/navHistory.test.js`

**Interfaces:**
- Produces `createHistory({ max = 50 } = {})` → `{ push(entry), back(isUsable), reset(), canBack(): boolean, size(): number }`.
  - `entry = { page: string, params: object, kept: object, scroll: object }`.
  - `push` ignores an entry that is the same place as the top (`samePlace`).
  - `back(isUsable)` pops entries until one satisfies `isUsable(entry)` and returns it, or returns `null` (stack then empty). Unusable entries are discarded.
- Produces `samePlace(a, b): boolean` — same `page` and deep-equal `params` (key order ignored; `undefined` values ignored).
- Produces `createKeptRegistry()` → `{ register(name, getValue) → unregister, collect(): object, setRestoring(kept|null), initial(name, fallback) }`. `initial` returns `restoring[name]` when present, else `fallback`.

- [ ] **Step 1: Write failing tests** (`tests/navHistory.test.js`, dynamic `import('../src/navHistory.mjs')` like `tests/diagnosticsText.test.js`):
  - push A, push B → `back(() => true)` returns B, then A, then `null`; `canBack()` false at the end.
  - push same place twice (`{page:'students',params:{}}` and `{page:'students',params:{}}`) → size 1; `{page:'students',params:{id:1}}` vs `{id:2}` → size 2; params `{a:1,b:2}` vs `{b:2,a:1}` → same place.
  - 55 pushes with max 50 → size 50, oldest gone.
  - `back(e => e.params.id !== 7)` with stack [A, student 7, B]: first back → B; second back skips student 7 and returns A.
  - `reset()` → `canBack()` false, `back()` → null.
  - registry: two registered getters → `collect()` = `{ search: 'x', tab: 'pay' }`; after unregister → key gone; `setRestoring({search:'y'})` → `initial('search','')` = 'y', `initial('tab','info')` = 'info'; `setRestoring(null)` → fallbacks.
- [ ] **Step 2:** `node --test tests/navHistory.test.js` → FAIL (module missing).
- [ ] **Step 3:** Implement both modules (ESM, no React).
- [ ] **Step 4:** Run → PASS; `npm test` → all pass.
- [ ] **Step 5:** Commit `BL-32: pure history stack and kept-state registry` and push.

### Task 2: Nav provider and App wiring

**Files:**
- Create: `src/components/Nav.jsx`
- Modify: `src/App.jsx` (route state ~:129, `nav` ~:158-164, side menu ~:263-266, sign-out ~:285, Page props ~:195-236), `src/components/ui.jsx` (`Modal` ~:30), `src/components/Auth.jsx` (logout ~:141-145, tray sign-out ~:96-104, auth-lost ~:108-110), `src/pages/StudentProfile.jsx` (Back ~:86-87, not-found ~:58), `src/pages/Attendance.jsx` (Back ~:287, `leave` ~:246-251), `src/pages/Dashboard.jsx` (`back:` at ~:181, :216, :427), `src/pages/Individual.jsx` (~:70)
- Test: `tests/navHistory.test.js` (add cases)

**Interfaces:**
- Consumes: Task 1 modules.
- Produces (from `Nav.jsx`):
  - `<NavProvider>` holding route, history, registry, modal stack, leave guards.
  - `useNav()` → `{ route, nav(page, params = {}), back(): void, canBack: boolean, reset(page = 'students'), arrivedByBack: boolean }`.
  - `useKept(name, initial)` → `[value, setValue]` (like `useState`; initial from the entry being restored; registered for `collect`).
  - `useLeaveGuard(isDirty: boolean)` — while true, `nav`, `back`, `reset` and logout ask with the existing unsaved-changes confirm text (grep `sheet.unsavedConfirm` / similar; reuse it, or add one generic key in hy+en).
  - `useModalBack(onClose)` used inside `Modal`: while a modal is open, Back closes the top one instead of navigating.
  - `scrollSnapshot` / `scrollRestore` hooks are Task 3; in this task `entry.scroll` is `{}`.
- Behaviour:
  - `nav` → leave-guard check → close open modals (each with its own `onClose`) → push `{ page, params, kept: registry.collect(), scroll }` of the current place → show the new place with restoring = null.
  - `back` → if a modal is open: close the top modal only. Else leave-guard check → `history.back(isUsable)` where `isUsable` = page allowed for the current user (the existing allowed-pages check in App) → restore route + `setRestoring(entry.kept)`; `arrivedByBack = true`. `null` → nothing happens.
  - Side menu click → `reset(id)` (guarded). Login, logout, switch user, auth lost → history reset and route `students` (first allowed page if not allowed).
  - Mouse button 3 (`mouseup`, `e.button === 3`, preventDefault) and Alt+ArrowLeft (`keydown`) → `back()`; ignored while a confirm is open; one listener each on `window`.
  - Existing Back buttons: `canBack ? back() : <today's fixed target>` (StudentProfile → Students / Individual; Attendance sheet → group cards). Remove every `back:` nav param and `route.back` reading; Dashboard's sales day/mine becomes `useKept('sales', …)`.
  - Attendance sheet is its own place: opening a group sheet uses `nav('attendance', { groupId })`; its local `leave()` is replaced by `useLeaveGuard(changes)`.
  - StudentProfile: when the student is not found and `arrivedByBack` → render nothing and call `back()` once; otherwise today's not-found screen.
  - Pages get `route`/`nav` as before (App passes them from `useNav`), so pages not touched still work.

- [ ] **Step 1: Write failing tests** (pure parts): add to `tests/navHistory.test.js` a test that a `back(isUsable)` with `isUsable = e => allowed.includes(e.page)` skips a page removed from `allowed` (role change) and returns the earlier usable one.
- [ ] **Step 2:** Run → FAIL only if Task 1 lacks it (else it passes immediately — note it in the report).
- [ ] **Step 3:** Implement `Nav.jsx` and the wiring above.
- [ ] **Step 4:** `npx vite build` OK; `npm test` all pass; grep shows no remaining `back:` param or `route.back` in `src/`.
- [ ] **Step 5:** Commit `BL-32: app-wide Back (nav provider, mouse/Alt+←, modals, leave guard)` and push.

### Task 3: Scroll snapshot and restore

**Files:**
- Create: `src/scrollKeep.mjs` (pure), hooks in `src/components/Nav.jsx`
- Modify: `src/App.jsx` (`.page` container ~:309)
- Test: `tests/navHistory.test.js`

**Interfaces:**
- Produces `pickAnchor(rows: [{ id, top, height }], viewTop: number) → { id, offset } | null` (first row whose bottom is below `viewTop`; `offset = top - viewTop`).
- Produces `restoreTop(anchor, rows, rawTop) → number` (the row's `top - offset` if the row exists, else `rawTop`).
- Snapshot: for `.page` and every element with `data-keep-scroll="<name>"`: `{ [name]: { anchor: pickAnchor(rows with data-row-id), raw: scrollTop } }` (`.page` under name `page`). Stored in `entry.scroll` by `nav`.
- Restore: after Back, for each saved name, poll each animation frame up to 2000 ms until the container exists and either the anchor row exists or `scrollHeight >= raw + clientHeight`; then set `scrollTop = restoreTop(...)`. Stops early if the user scrolls.
- Pages mark lists with `data-keep-scroll` and rows with `data-row-id` in Task 4/5.

- [ ] **Step 1: Write failing tests:** `pickAnchor([{id:'a',top:0,height:40},{id:'b',top:40,height:40}], 50)` → `{id:'b', offset:-10}`; `pickAnchor([], 0)` → null; `restoreTop({id:'b',offset:-10}, [{id:'b',top:400,height:40}], 50)` → 410; anchor id missing → `rawTop`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement `scrollKeep.mjs` and the snapshot/restore hooks.
- [ ] **Step 4:** Run → PASS; `npm test`; `npx vite build`.
- [ ] **Step 5:** Commit `BL-32: keep scroll position across Back` and push.

### Task 4: Kept state — Students, Payments, Dashboard, Student profile

**Files:**
- Modify: `src/pages/Students.jsx` (module `keptList` ~:42, `start` ~:51-55, state ~:56-68, :91-92, :150, rows), `src/pages/Payments.jsx` (ChargesView ~:122-130, selected ~:232), `src/pages/Dashboard.jsx` (~:22, :24), `src/pages/StudentProfile.jsx` (tab ~:45)

**Interfaces:**
- Consumes: `useKept` (Task 2), `data-keep-scroll` / `data-row-id` convention (Task 3).

- [ ] **Step 1:** Students: `useKept` for search, status, groupId, debtOnly, category, colFilters, sort, limit (shown rows), ticked ids (if the list has ticking; otherwise note it). Remove the module-level `keptList` (a fresh start must be fresh). Route params `groupId` / `debtOnly` / `create` still win when present (opening "debtors" from a link). Ticked ids not in the loaded rows are dropped. List container `data-keep-scroll="students"`, rows `data-row-id={s.id}`.
- [ ] **Step 2:** Payments (ChargesView): `useKept` for status, kind, period, groupId, search, selected ids (dropped when missing); `preset` param still applies on a fresh open only. `data-keep-scroll="charges"`, rows `data-row-id`.
- [ ] **Step 3:** Dashboard: `useKept` for chartMode and the sales day/mine (`showToday`).
- [ ] **Step 4:** StudentProfile: `useKept('tab', <today's default>)`.
- [ ] **Step 5:** `npx vite build`; `npm test`; manual check list in the report (which states are kept per page).
- [ ] **Step 6:** Commit `BL-32: keep state on Students, Payments, Dashboard, profile` and push.

### Task 5: Kept state and leave guards — other pages

**Files:**
- Modify: `src/pages/Groups.jsx` (~:26-27), `src/pages/Attendance.jsx` (month ~:29-31), `src/pages/Individual.jsx` (month ~:44-51), `src/components/ActivityLog.jsx` (module `kept` ~:15, f ~:28, q ~:29), `src/pages/Settings.jsx` (tab ~:62 and dirty forms ~:202, :298, :396), `src/pages/Contracts.jsx` (filters/search; dirty ~:369), `src/components/Messenger.jsx` (dirty ~:260), `src/components/Notify.jsx` (dirty ~:55)

- [ ] **Step 1:** `useKept` for: Groups search, view; Attendance month (remove module `shownMonth`); Individual month (remove module variable); ActivityLog filters + search (remove module `kept`); Settings tab; Contracts filters/search. Lists get `data-keep-scroll` / `data-row-id` (ActivityLog, Groups, Contracts).
- [ ] **Step 2:** `useLeaveGuard(dirty)` on the Settings sections with a dirty flag, Contracts, Messenger, Notify (each uses its existing dirty value).
- [ ] **Step 3:** `npx vite build`; `npm test`; grep shows no module-level kept variables left in these files.
- [ ] **Step 4:** Commit `BL-32: keep state and ask before leaving on the other pages` and push.

### Task 6: QA + review
- [ ] **Step 1:** qa-tester on host + client (port ≠ 47800): for Students, Payments, a group sheet, Մատյան, Groups, Settings tab, Dashboard sales — set filters/search/month/tab, tick rows, scroll down, open a student, Back (button, mouse back, Alt+←) → same view and scroll; delete a student then Back skips it; side menu clears history; logout/login starts on Students; unsaved attendance marks / settings form ask before leaving (Back, menu, logout); Back with a window open closes only the window; client PC behaves the same.
- [ ] **Step 2:** One Opus review of `git diff main...HEAD` (lost unsaved changes, wrong page after Back, stale data, leaks of listeners/timers).
- [ ] **Step 3:** Fix findings, push, report to the owner; merge only on the owner's OK.
