# BL-32 · «Հետ» (Back) always returns to where you came from — everywhere

**Status:** design for owner approval (2026-12-08), builder-checked · **Size:** medium · **Approach:** A (owner picked)

## Why
Staff open a student from Payments, a debtor list, a group, the log or another student, and Back throws them
to the Students list. They lose their filters, scroll and ticked rows and have to find their place again.
The owner wants Back to return to the exact place they came from, on every screen.

## Decided by the owner (backlog, 2026-12-08)
- One history for the whole app. Back = the previous place **exactly as it was**: same sub-tab, filters,
  search, month, scroll position (page and inner lists/tables), the same selected rows / ticked items /
  opened expanders.
- If the list changed meanwhile: scroll to the same item if it still exists; a selected item that no longer
  exists is dropped.
- Mouse back button and Alt+← do the same as Back.
- A side-menu click starts fresh (clears the history).
- Unsaved changes: Back (and any leave) asks first.
- A place that no longer exists (student deleted) or is no longer allowed (role changed) is skipped.
- Inside a window (payment, report, contract…) Back closes the window and stays on the page under it.
- History lives only while the app is open; nothing is saved to disk. After opening the app / logging in /
  log out / switch user it always starts on «Սաներ», top, no filters, nothing selected (a role without
  Students starts on its first allowed page).
- Client PCs work the same (history is per window, nothing goes to the host).

## Approaches
- **A. Each page saves its own state in the history entry** ← picked. Pages keep the listed state through a
  small hook; the app remembers scroll; Back rebuilds the page from that with fresh data.
- B. Keep visited pages mounted (hidden). Less code, but stale data, memory growth on long chains, and
  awkward skipping of deleted / forbidden places. Rejected.

## How it works today (code, 2026-12-08)
- `src/App.jsx`: one `route` state, `nav(page, params)` replaces it; no history. Side menu calls `nav(id)`.
  Login does not reset the route.
- Back works properly only where a caller passed `back:` (Dashboard → student, 3 places).
  `StudentProfile` Back otherwise goes to Students / Individual; Attendance group sheet Back → group cards.
- State: Students and ActivityLog keep filters in a module variable; Attendance / Individual keep the month
  in a module variable; everything else is plain `useState` (lost on leave). Nothing keeps scroll,
  selection, the profile's sub-tab or Settings' tab.
- Scroll: `.page` (App.jsx, styles.css) is the page scroller; inner `.table-wrap` lists scroll too.
- Unsaved guard exists only on the Attendance sheet (`leave()`).
- Reports is a window over the Dashboard; "debts" is the Students list with the debt filter.
- No React test setup (tests run with `node --test`).

## Design
1. **History module** (`src/lib/history.js`, pure, tested with `node --test`): a stack of entries
   `{ page, params, kept, scroll }`, max 50 (oldest dropped). Operations: `push`, `back(skip)` (pops until
   an entry passes `skip`), `reset`.
2. **App** (`App.jsx`):
   - `nav(page, params)` snapshots the current place (its `kept` state + scroll) into the stack, then shows
     the new one. `back()` restores the previous entry. Side menu → `reset` + nav. Login / logout / switch
     user → reset to Students (or the first allowed page).
   - `canBack` exposed to pages; every existing Back button calls `back()` when there is history, and
     otherwise keeps today's fixed target. The per-call `back:` params are removed.
   - Skip on Back: page not allowed any more (the existing allowed-pages check); a student entry whose
     student no longer exists (the profile reports not-found on a Back arrival → back again).
3. **Keeping page state:** a hook `useKept(name, initial)` used instead of `useState` for the state listed
   below. It reads the value from the entry being restored (if any) and reports its current value when the
   app snapshots. Module-level "kept" variables (Students, ActivityLog, Attendance, Individual) are replaced
   by it, so a fresh start (menu / login) is really fresh.
   - **Students:** search, status, group, debt-only, category, column filters, sort, shown rows (paging),
     ticked students (by id).
   - **Payments / charges:** status, kind, period, group, search, selected rows (by id).
   - **Dashboard:** chart mode, sales day / mine (replaces today's `back.params.sales`).
   - **Student profile:** sub-tab.
   - **Groups:** search, view. **Attendance:** month, open group sheet. **Individual:** month.
   - **ActivityLog (Մատյան):** filters, search. **Settings:** tab. **Contracts:** its filters/search.
   - Selected ids that are not in the reloaded data are dropped.
4. **Scroll:** on snapshot the app records `.page` scroll and every inner list marked
   `data-keep-scroll="<name>"`, as the **id of the first visible row** (`data-row-id`) plus offset, and the
   raw position as fallback. On restore, after the page's data has loaded, it scrolls that row back to the
   same offset; if the row is gone, uses the raw position.
5. **Windows (modals):** the shared `Modal` registers itself while open. Back (button, mouse, Alt+←) with a
   window open closes the top window only — same as its × button, including its own unsaved-changes check.
   Windows are not history entries.
6. **Unsaved changes:** a shared `useLeaveGuard(isDirty)`; `nav`, `back` and the side menu ask with the
   existing «Չպահպանված փոփոխություններ» confirm before leaving a dirty page. Used by the Attendance sheet
   (replacing its local `leave()`) and the pages that have dirty forms today (Settings sections, Contracts,
   Messenger, Notify). The floating student form is unaffected (it is not a page).
7. **Mouse and keyboard:** mouse back button (button 3) and Alt+← call the same Back; no double handling.
   Ignored while typing in a text field for Alt+← only if it conflicts with text editing (Alt+← is not a
   text-editing key on Windows, so it always goes back).

8. **Details settled (designer's calls, owner can correct):**
   - **Every way of leaving asks** when the page has unsaved changes: Back, links, side menu, log out /
     switch user. Cancel keeps you where you are.
   - **Attendance group sheet is its own place** (it is already a route param, `groupId`): Back from the sheet
     goes to the group cards, then further back.
   - **No history yet** (right after a fresh start): Back buttons stay visible and keep today's fixed target
     (student → Students / Individual, sheet → group cards). Mouse back / Alt+← then do nothing.
   - **Same place twice is not a new entry:** opening the page you are on with the same params adds nothing;
     student A → student B is a new entry. A side-menu click on the current item also starts fresh.
   - **Deleted student:** the profile, when reached by Back and the student is not found, shows nothing and
     goes back again at once (no "not found" screen). Only student entries point at deletable things today.
   - **Leaving from inside a window** (e.g. a link in a payment window) closes the window first, with its own
     unsaved check; Back does not reopen windows.
   - **Paged lists:** the shown-rows count is restored first, then the scroll; if the remembered row is no
     longer in the list (deleted or filtered), the raw position is used.
   - **Mouse / keyboard:** handled only in the window (mouse button 3 = back, Alt+←); Electron itself does no
     history navigation for this app, so the main process needs no change.

## Non-goals
- No Forward. No history saved to disk. No "reopen where I left off".
- Reports rows do not open students today; nothing to change there.

## Anti-goals (failure even if it "works")
- Back losing unsaved attendance marks or a half-filled form without asking.
- Back landing on a "not found" or "no permission" page.
- Stale fees/debts shown after Back (data must be re-loaded, only the view state is restored).

## Constraints
- Every new UI string in hy and en (`electron/locales.mjs`); editor tools only (Armenian text).
- No new dependencies; tests with `node --test` (pure history module + hook logic where extractable);
  screens checked by QA on host and client.

## Left to the builder
- Exact hook / registry names; how the snapshot is collected (registry of mounted `useKept` hooks).
- How each Back button reads `canBack`.
- Waiting for data before scroll restore (per page "loaded" signal or retry for a short time).
