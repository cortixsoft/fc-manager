# FC Manager — backlog

Ideas and planned work not started yet. Newest at the top. Move an item to a spec in
`docs/superpowers/specs/` when work on it begins.

Brand: **CortixSoft** is the company; **FC Manager** is one of its products. We say "clients",
not "clubs" (panel, alerts and these notes).

---

## By priority

Every item has a fixed ID (`BL-nn`): the next new item gets the next number; IDs are never reused or
renumbered. Priorities: **P1** = next, **P2** = after that, **P3** = later / when needed, **Done**.
Priorities set 2026-12-05 (proposed by Claude, owner may change them).

| ID | Priority | Item | Size |
|---|---|---|---|
| BL-37 | P1 (proposed, owner to set) | Release 1.13.0 and deploy the panel fixes: installer built 2026-12-10 is OUT OF DATE (no BL-12), rebuild before publishing; spare-PC and real ՀԴՄ tests first | small |
| BL-11 | P1 | Report the database size without the WAL file | small |
| BL-12 | BUILT and MERGED 2026-12-10 (app `main` at `f671272`), ships in 1.13.0 (owner, 2026-12-10; installer must be rebuilt, see BL-37); installer part moved to BL-36 | CortixSoft credit inside the app | small |
| BL-03 | P2 | Code repo private; updates from a new public releases-only GitHub repo | small |
| BL-06 | P2 | Password recovery | small–medium |
| BL-07 | P2 | Admin platform on our server: see all clients at a glance | medium |
| BL-08 | P2 | Licence payments (clients paying us) | medium |
| BL-38 | P2 (proposed, owner to set) | Open points from the full review of 2026-12-10 (ՀԴՄ Retry, duplicate club, licences, Temp files) | small–medium |
| BL-34 | P2 (proposed, owner to set) | Panel redesign: a real admin UI, 14 pages (mockup APPROVED 2026-12-09; split into phases BL-34a–d) | large |
| BL-36 | P2 (proposed, owner to set; follows BL-30) | Installer total reskin: a fully CortixSoft-branded, modern installer (every page, not just a logo) | medium |
| BL-35 | Server part DEPLOYED 2026-12-09 (1de0515); app QR merged to `main`, in the 1.13.0 installer (not released yet, see BL-37) | Support tickets: CortixSoft Support bot + QR in the app, tickets, client tree, potential customers (spec: `docs/superpowers/specs/2026-12-09-support-tickets-design.md`) | medium–large |
| BL-33 | BUILT and MERGED 2026-12-09 (app `main` at `821a5e2`; server `main` deployed `224f944`); ENFORCE still false; open: owner decision on clubs with no licence (F3), merge/link already-registered duplicates, offline activation without the machine code shown in the app, turn ENFORCE on + activate Pyunik; ships in 1.13.0 (built, not released, see BL-37) | Licences: signed licence file, copy protection, licence ↔ client data key | large |
| BL-15 | P2 (part A) · P3 (part B) | Web version of FC Manager (browser, no install) | A medium · B large |
| BL-19 | P2 (with BL-18) | Telegram mark on the student + «Գրել ծնողին» via the parents' bot | small |
| BL-20 | P2 | Small fixes found in the 1.11.5 / 1.11.6 reviews | small |
| BL-21 | P2 | Student without a group missing from the Students list | small |
| BL-24 | P2 | FC Manager packages (what each plan includes, prices) | small (decision) + medium (locks in the app) |
| BL-31 | P2 | Terminated student: termination details at the top of the page + «Վերականգնել» (reactivate) | small–medium |
| BL-28 | P2 (ready before the 2nd client) | Deploy from the panel: new client setup + new version for a chosen client (GitHub Actions builds) | medium |
| BL-04 | P3 | A separate codebase per client (tenant) on our server | medium |
| BL-05 | P3 | Demo version (7 days) | small–medium |
| BL-09 | P3 | VPS as a stand-in main PC (failover) | large |
| BL-10 | P3 | Remote access for client staff (VPN) | medium |
| BL-13 | P3 | Put Cloudflare (free plan) in front of *.cortixsoft.com | small |
| BL-14 | P3 | Server control from the CortixSoft Telegram bot (maintenance buttons) | medium |
| BL-22 | P3 | More in the parents' bot: announcements, attendance, timetable, Telegram reminders for overdue | medium |
| BL-25 | P3 | Mobile app (coaches first; parents / owner later) | medium (PWA) – large (store apps) |
| BL-30 | BUILT and MERGED 2026-12-09 (app `main`); review fixes merged 2026-12-10, in the 1.13.0 installer (not released yet, see BL-37); open: modern look → BL-36, "Try free" is not wired in the app | New installer: CortixSoft look + choose Demo or Licensed (key checked before install) | medium |
| BL-02 | Done | Background reporting of logs and app errors to our server | medium |
| BL-16 | Done (1.11.5 + 1.11.6) | Side menu in blocks: «Կառավարում» and «Կարգավորումներ» | small |
| BL-18 | Done (1.11.5 + 1.11.6) | Telegram bot for parents: see the child's debt (and more) | first version small–medium, full medium |
| BL-23 | Done (live 2026-12-06) | cortixsoft.com — a sales-ready company website | medium |
| BL-26 | Done (2026-12-06, 1.11.7) | Move the product repos to `cortixsoft` (`fc-manager`, `cortixsoft-server`) | small |
| BL-27 | Done (2026-12-07) | Rename the server side from "fcm" to "cortixsoft" (service, folders, data, user, host, keys) | small–medium |
| BL-29 | Done (1.12.0, web live 2026-12-08) | Accountant's web access: read-only Reports from the server copy (login + 2FA, export) | medium–large |
| BL-17 | Done (1.12.1, 2026-12-09) | New monthly fee from January 2027 (30 000 → 25 000, non-competition groups) | small–medium |
| BL-32 | Done (1.12.1 + 1.12.2, 2026-12-09) | «Հետ» (Back) always returns to where you came from, on every screen (one app-wide history) | small–medium |
| BL-01 | Done (1.11.0; copies running for Pyunik, seen in the panel 2026-12-09) | VPS: encrypted client copies (licences split out to BL-33) | large |

---

## BL-37 · Release 1.13.0 and deploy the panel fixes

**Priority:** P1 (proposed by Claude, owner to set) · **Added:** 2026-12-10 · **Status:** installer built 2026-12-10 but OUT OF DATE (BL-12 merged after it): rebuild, NOT published; panel fixes merged, NOT deployed · **Size:** small

### Done (2026-12-10)
- Full review of the app, installer and panel; fixes merged to `main` in both repos. Light QA on host + client, one code review.
- App: a printed ՀԴՄ receipt keeps its payment after a power cut or lost connection; restore refuses wrong or damaged files before
  touching the data; an update keeps a per-user install where it is and reopens the old app when nobody approves it; after an
  update that did not install, the app tries by itself once a day; only the licence server's own answer refuses a key.
- Panel: a trial can be extended more than once; support users do not see billing; bigger ticket attachments pass; the PC
  secret's hash is no longer sent to the browser.
- 1.13.0 also brings the licence key pages (BL-30, BL-33; ENFORCE still false) and the support QR (BL-35).
- BL-12 (CortixSoft credit) also ships in 1.13.0 (owner, 2026-12-10); merged to `main` at `f671272`, after the installer was built.

### Before publishing
0. Rebuild the 1.13.0 installer from `main` (`f671272` or later; ask the owner first) and do the tests below on the new file.
   Do not publish the one built before BL-12. Release notes: mention "Update from CortixSoft".
1. Spare PC: `docs/installer-manual-test.md`, above all the update from 1.12.2 (rows 11a–11d) with the real Windows question.
2. One payment on a real ՀԴՄ.
3. Tell the club: on a Main PC installed for all users, 1.12.2 repeats close / ask / reopen until someone answers "Yes".
4. Owner's OK, then publish on GitHub.

### Panel
- Deploy needs the owner's OK. The new `deploy/Caddyfile` must be installed too (check that the deploy script does it).

## BL-38 · Open points from the full review of 2026-12-10

**Priority:** P2 (proposed by Claude, owner to set) · **Added:** 2026-12-10 · **Status:** not started · **Size:** small–medium

Found by reading the code, not fixed in 1.13.0:
- **ՀԴՄ Retry** may print a second receipt for the same payment.
- **Duplicate club** in the panel when the first start was offline.
- **Deleted or moved licences** keep working for up to 30 days (matters once ENFORCE is on).
- **Licence history** in the panel misses some actions.
- **Documents left in the Temp folder** after opening or printing.
- **Installer run with another admin account:** the licence key ends up with that account (same as F5 in BL-33).
- **Two copies on one PC** (per-user + all users): a declined update may reopen the wrong one. Rare.
- **Old Payments page** (not in the menu): a second PC updated before the Main PC could save a new charge twice. Remove the
  page, or fix it before it returns to the menu.
- **Leftover payment window** was missing once in a live test and came every time after; cause not found. The payment stays
  stored and is asked about again at the next ՀԴՄ payment or restart.

## BL-36 · Installer total reskin

**Priority:** P2 (proposed, owner to set) · **Added:** 2026-12-09 · **Status:** idea — owner asked for a **total reskin of the installer**; to be discussed · **Size:** medium (to be estimated after the discussion)

### What the owner wants
The installer should be completely re-skinned: it should look like a modern CortixSoft product on every page,
not like the default Windows setup wizard. This is the "modern look" part that BL-30 left open (BL-30 built the
logic: roles, key check, Secondary PC search). Overlaps BL-30 point 1.

### Moved here from BL-12 point 4 (owner, 2026-12-10)
- **CortixSoft logo in the installer** (already approved in BL-12). Source: `build/cortixsoft-logo.png` on the `backlog`
  branch (1024×1024). If NSIS stays: `build/installerSidebar.bmp` (164×314) and `build/installerHeader.bmp` (150×57) are
  picked up by electron-builder by name.
- **Publisher and file details** (`package.json`): `author` → CortixSoft (today "FC Manager"), add `homepage`, add
  `copyright` in the electron-builder config. Shows in Windows Properties → Details and as the publisher in the list of
  installed apps. Checked in electron-builder's code: with our NSIS settings `author` sets only these texts; keep `appId`,
  `name` and `productName` as they are, so updates still find the installed app and its data.

### Look

**Owner, 2026-12-09: "I want something modern — the current one looks like Windows 98."** Re-colouring the stock
NSIS wizard will not get there (its controls and window frame stay the old Windows style), so this leans towards a
**fully custom installer window** (the second option below), unless a heavily skinned NSIS turns out good enough.

### What the code is today (checked 2026-12-09, branch `licensing-app`, last commit 74d8aa8)
- Installer = electron-builder NSIS, **not one-click** (`package.json` → `build.nsis`: `oneClick: false`, `perMachine: true`,
  folder choice, desktop shortcut, `multiLanguageInstaller` with `en_US` + `hy_AM`).
- All custom installer logic is in `build/installer.nsh` (~705 lines, only on `licensing-app` — not on main yet):
  welcome page text, then three custom pages built with `nsDialogs`: **role** (Main / Secondary PC), **licence key**
  (with online check) and **find the host** (background search with a progress bar).
- The look is the stock NSIS / MUI2 one: **no sidebar or header images, no brand colours, no custom fonts**; only the
  app icon (`build/icon.ico`). Main (`main`) still has the plain default installer (no `installer.nsh`).

### To settle in the discussion
- **How far "total":** brand the existing NSIS wizard (sidebar + header images, colours, texts on every page — cheap,
  limited by what NSIS can draw) vs. a **fully custom installer window** (own UI, e.g. a small web-UI / Electron
  bootstrapper that then runs the real install) — more work, full design freedom, more to test (power cut mid-install,
  upgrade over an existing install, silent auto-update must stay silent).
- Design: logo, colours, fonts, illustrations, hy + en texts, publisher / website / support on the finish page,
  uninstaller look too.
- Keep: licence check, role choice, host search, per-machine install, saved key skips the question on reinstall.
- Ships with the first release that contains BL-30 (`licensing-app` must be merged first).

---

## BL-34 · Panel redesign: a real admin UI with server, DNS and Cloudflare info

**Priority:** P2 (proposed, owner to set) · **Added:** 2026-12-09 · **Status:** MOCKUP APPROVED by the owner 2026-12-09 (`docs/mockups/bl-34-panel.html`, 14 pages, dark). Split into build phases BL-34a–d (see "Build phases"). ALL PHASES DEPLOYED 2026-12-09 (server repo `main` at `e384b6a`); left: BL-33 licence file / PC binding, Support bot token, items marked "planned" · **Size:** large now (14 pages; several need new server parts: support bot, licensing, payments, PC reporting) — split into 4 phases

### What the owner said (2026-12-09)
The admin panel (https://panel.cortixsoft.com, BL-07) has a **horrible UI**:
- it shows **no information about the server** (the VPS: load, memory, disk, uptime, services, certificates, backups);
- it shows **no DNS information** and **no Cloudflare information**;
- it is mostly **big squares ("like for babies")** — too little information per screen; it should be a dense, professional
  admin interface.

### Decided (2026-12-09 discussion)
- **Layout:** sidebar, one page per topic; each topic has its own place for its information.
- **Most important first:** on every page the problem / most important item is on top (broken things first, healthy things small).
- **Style:** dense tables, filters, sorting, detail pages; no big tiles.
- **Pages (draft order, owner may change):** Overview (problems now, one-line status per area) · Clients · Server
  (disk, memory, load, uptime, services) · Backups · DNS (records, wildcard certificate expiry) · Cloudflare
  (zone status, SSL, traffic) · Alerts (history, newest first).
- **DevOps page (added by owner):** the one place with actions — set up a new client, restore a client DB (to a test place
  first), run restore test, deploy server update, thin copies, renew certificates, restart a service, remove client.
  Every run asks to confirm, dangerous ones need the client name typed, all runs go to a job log. Ties in with BL-14 / BL-28.
  Mockup: `docs/mockups/bl-34-panel.html` (all 14 pages drawn: Overview, Clients, Support, Licensing, Payments, Server, Backups, DNS, Cloudflare, Releases, Alerts, Security, DevOps, Settings; waiting for owner approval).
- **Clients page:** each club row has an arrow ▸ that opens its secondary PCs (name, status, last seen, address, app
  version). UPDATE 2026-12-09: the server already knows the secondary PCs (pcs table, role client), so no app change is needed. Old note: the VPS only talked to the host PC, so the host app must also report its connected
  LAN client PCs (small change in the app + server).
- **Licensing page (added by owner):** per club — plan, status, valid until, PCs used/allowed, last online check,
  payment; actions Issue / Renew / Extend / Revoke (confirm + log); plan feature table; licence security facts.
  Plans and prices are only samples until BL-24; the licence design is BL-33; payments BL-08. Expiry never locks a
  club out of its own data.
- **Support page (added by owner):** inbox of the clients' Telegram messages (unanswered on top), a chat thread per
  club, reply from the panel (goes back to the client in Telegram), quick replies, attach file, "open client" and
  a context line (last copy, app version, PCs, licence). Needs a support Telegram bot on the server that relays both ways
  and links each Telegram chat to a club (BL-14 = server control from Telegram; BL-19 parents' bot is a different bot).
  Messages are stored on our server — decide retention and tell clients (privacy).
- **More pages (owner picked, 2026-12-09):** Payments (invoices, paid/unpaid, income by month; BL-08) · Releases (version
  per club, who is behind, release notes; BL-03; releasing stays the owner's decision) · Security (logins, banned IPs,
  protection status, audit log that cannot be switched off) · Settings (panel users + roles, connections/tokens, alert
  rules, retention, language).
- **DNS and Cloudflare are READ-ONLY** for now (look only, no buttons). Needs a read-only Cloudflare API token made by the owner.
- Server numbers: the panel runs on the VPS and reads them itself.
- **Mockups first:** the owner wants to see and approve mockups BEFORE anything is deployed to the panel.

### Build phases (split 2026-12-09, owner agreed)
Each phase is its own deploy: QA first, then owner approves the deploy. The approved mockup is the design for all of them.

| Phase | Pages | Needs | Size | Status |
|---|---|---|---|---|
| **BL-34a** | New look (dark theme, sidebar, tables) + Overview · Clients (with secondary PCs ▸) · Server · Backups · Alerts | Data we already have on the VPS. Clients ▸ PCs: host app reports its connected LAN PCs (small app + server change) | medium | DEPLOYED 2026-12-09 (merge `9dcc8b0`) |
| **BL-34b** | DNS · Cloudflare (read-only) · Releases · Security · Settings | Read-only Cloudflare API token from the owner; GitHub releases repo (BL-03); fail2ban / login logs; panel users + roles | medium | DEPLOYED 2026-12-09 (merge `e384b6a`, 763 tests, Opus-reviewed). Cloudflare reads the token from the env file |
| **BL-34c** | DevOps jobs (new client, restore DB to test place, restore test, deploy update, thin copies, renew certs, restart service, remove client) + job log | Confirm + typed name for dangerous jobs; audit log; ties to BL-28 (deploy) and BL-14 | medium | DEPLOYED 2026-12-09 (merge `e384b6a`). Renew certs / restart caddy / send back to club shown disabled: the root helper has no such verbs (owner has not approved widening it) |
| **BL-34d** | Support (Telegram inbox + reply) · Licensing · Payments | Support Telegram bot on the server; BL-33 (licence design), BL-24 (packages and prices), BL-08 (payments). Pages can ship before those with "not available yet" until the parts exist | large | DEPLOYED 2026-12-09 (merge `e384b6a`). Support shows "not connected" until the owner sets `CX_SUPPORT_BOT_TOKEN`; licence file / PC binding shown "planned (BL-33)"; Remind in Telegram disabled (planned) |

Order: a → b → c → d. Phase a alone already fixes the owner's main complaint (server info, dense UI).
Rules for every phase: read-only unless the page is DevOps / Licensing / Payments / Support; every write action asks to
confirm and goes to the log; power-cut safe writes (`safeFile.js` style) on the server; new strings in hy and en where the panel has both languages.

### To settle in the discussion
- Final page order; which page the owner opens first each day.
- (Settled above: what is on top of each page.)
- Where the server / DNS / Cloudflare data comes from (VPS itself; DNS and Cloudflare APIs — see BL-13 for the
  Cloudflare plan and BL-29 for the wildcard DNS / certificate).
- Layout: tables, filters, sorting and detail pages instead of tiles.
- Ties in with BL-07 (what the panel shows per client), BL-14 (server control from Telegram), BL-28 (deploy buttons).

---

## BL-33 · Licences: signed licence file, copy protection, licence ↔ client data key

**Priority:** P2 (proposed by Claude, owner to confirm; goes together with BL-08 payments and BL-24 packages) ·
**Added:** 2026-12-09 · **Status:** BUILT and MERGED 2026-12-09 (see "Built" below) — split out of BL-01 (its former "part 2") · **Size:** large

### Built (2026-12-09)
- Signed keys `FCL1…` (ECDSA P-256) made in the panel (Licensing → club → Licence key: Issue / Edit / Revoke / Restore / Free the activation / Offline file / Delete); activation `FCA1…` bound to the Main PC's machine id; the app checks it at every start; 30 days offline → read-only; clock set back → read-only. Private key only on the VPS (`/etc/cortixsoft-licence/licence-signing.pem`) + owner's backup.
- Server (`fcmanager-server`): `/v1/licence/activate`, `/check`, `/status` (installer asks if a key is still good). **Add club** in the panel (a club with no app yet gets a key; `host_id` `manual:…`); a Main PC that registers with that club's licence id joins the club (no duplicate). Licensing status follows the signed key when the club has no plan.
- App: Settings → Licence (read-only view, paste a new key, import a licence file); host sends its licence id when it registers; student limit also covers reactivated and individual students; a call without a PC id cannot skip the PC limit; an old activation file does not restart the offline timer (F2, F6, F7 fixed).
- **Not switched on:** `ENFORCE` is false in `electron/licence/config.js` (nothing is locked yet).
- **Open:** F3 owner decision — a club with no licence keeps core modules writable (only sellable features lock); Trial ("Try free for 7 days") is not wired in the app; clubs that registered before a key was made stay two rows (no merge button); the app no longer shows the machine code, so an offline activation file cannot be made from the app (show it in the installer or restore it); deferred minors F5 (installing as another Windows account) and F8 (Արտոնագիր vs Լիցենզիա wording); turn ENFORCE on, activate Pyunik's lifetime licence, version bump and release (owner's call); move the private-key backup from `D:` to USB + password manager.

Design notes are kept in **BL-01 → "What we want" point 2 and "Design notes"** (licence file signed with our
private key, per-client data key wrapped by a per-client secret, recovery path, online check frequency, machine
binding vs client + number of PCs) and in **BL-30** (how the installer / app checks a signed key offline).
To be turned into a spec when work starts. Open questions are listed there; BL-24 decides what each package
contains.

---

## BL-32 · «Հետ» (Back) always returns to where you came from — everywhere

**Priority:** Done · **Added:** 2026-12-08 · **Status:** DONE — released in FC Manager 1.12.1 (2026-12-09); Back button on Students opened from a group added in 1.12.2 · **Size:** small–medium

### What the owner wants
The Back button must always return to the page or card you opened it from — on every screen, not only in the
few places that have a rule for it today.

### How it works today (checked in the code, 2026-12-08)
- One route object in `src/App.jsx` (`nav(page, params)` → `setRoute`); no history kept.
- Back only works where the caller passed a `back: { page, params }` by hand — 3 places (Dashboard → student,
  sales list → student). Everywhere else Back goes to a fixed page (e.g. the student page → Students list,
  even if you came from Payments, Debts, a report, a group or another student).

### Proposal: one history for the whole app
1. **`nav()` remembers where you were**: every move pushes the current place on a history list (page + its
   params: student id, tab, filters, search, selected month, opened report, scroll position).
2. **Back = go to the previous place exactly as it was** (same tab, filters, search, scroll), on every screen.
   The per-call `back:` rules are replaced by this (no screen has to remember to pass it).
3. **Also:** the mouse back button (side button) and Alt+← do the same; Back is disabled / goes to the
   dashboard when there is nothing to go back to.
4. **Side menu click = a fresh start** (clears the history), so Back never jumps across unrelated work.
5. **Safe cases:**
   - Unsaved changes: Back asks first (same «Չպահպանված փոփոխություններ» guard as today's `leave()`).
   - The place you came from no longer exists (student / payment deleted): skip it and go one further back.
   - No permission any more (role changed): skip it.
   - Windows/modals (a payment window, a report window): Back inside them closes them and returns to the page
     under them; reopening a closed modal is not part of history unless it was a full screen (e.g. Reports).
   - Log out / switch user clears the history.
   - Client PCs work the same (history is per window, nothing is sent to the host).
6. Tests: open student from Payments / Debts / a report / a group / another student → Back returns there with
   filters kept; deleted target skipped; unsaved-changes guard; side-menu reset.

### Decided (owner, 2026-12-08)
- **Back shows the page exactly as you left it:** same scroll position (page and inner lists / tables),
  same sub-tab, filters, search, and the same **selected** rows / items (ticked students, highlighted row,
  opened expanders). E.g. scroll down the Students list, tick 3 students, open one → Back = same place, same
  3 ticked, scrolled to the same row.
  - If the list changed meanwhile (new / removed rows), scroll to the same item if it is still there; a
    selected item that no longer exists is just dropped.
  - Tests for scroll + selection restore on the long lists (Students, Payments, Debts, reports, Մատյան).
- **History lives only while the app is open.** Closing the app (or a power cut) forgets it — nothing is
  saved to disk. After opening the app and logging in, it **always starts on «Սաներ» (Students)**, top of
  the list, no filters kept, nothing selected. (Today's start page is already Students; keep it that way and
  do not add "reopen where I left off".) Same after log out / switch user.
  - A role without access to Students (if one ever exists) starts on the first page it may see.

- Reports (Հաշվետվություններ): checked 2026-12-08 — rows in reports do not open a student today, so nothing to
  go back to there. If clickable report rows are added later, Back reopens the report with the same dates,
  filters and scroll.

---

## BL-31 · Terminated student: show the termination on the student card

**Priority:** P2 · **Added:** 2026-12-08 · **Status:** decided, ready to plan · **Size:** small–medium (with Reactivate)

### What the owner wants
A terminated student's card shows only the grey «Ոչ ակտիվ» badge at the top — nothing says when or why they left.
Not good enough.

### What is there today (checked in the code, 2026-12-08)
- «Դադարեցում» (`students.terminate`) saves `status = 'inactive'`, `leave_date`, `inactive_reason` and
  `unilateral` (one-sided termination).
- The profile header (`src/pages/StudentProfile.jsx`, `profile-head`) shows only the badge `status.inactive`.
  Date, reason and "one-sided" are shown only further down, in the data section (Training block) — easy to miss.

### Proposal
1. **Header badge says what happened:** «Դադարեցված է 15.11.2026» / "Terminated 15.11.2026" (red-ish), instead
   of a plain «Ոչ ակտիվ». A student made inactive by hand (no termination) keeps «Ոչ ակտիվ».
2. **A short notice under the header** (only for terminated students): date, reason, «Միակողմանի» if one-sided,
   who did it and when (from Մատյան), and the **debt left at leaving** if any (with a link to Payments).
3. The data section keeps the same fields as today.
4. New strings in hy and en.

### Decided (owner, 2026-12-08)
- Only the **top of the student's page** (profile header) — not the Students list (point 4 dropped).
- **Add a «Վերականգնել» / "Reactivate" button** on a terminated student's page.

### «Վերականգնել» — how it should work (proposal)
- Who: same right as termination (`students.terminate`); shown only for inactive students.
- Asks for the **return date** (default today) and a short note; confirm window.
- Sets status back to active, clears `leave_date` / `inactive_reason` / `unilateral` on the student (the old
  termination stays in Մատյան and in the student's history, so nothing is lost).
- **Rule (owner, 2026-12-08): no debt may ever be deleted** — not by termination, not by reactivation.
  Reactivation only adds: monthly charges **from the return month on** at the student's current fee (part month
  by the return date, as for a new student). Every debt the student has stays exactly as it is.
- **Termination must follow the same rule — check/fix in the code.** Today `students.terminate` deletes
  unpaid monthly charges with period after the leave month. For a termination dated today that only removes
  months not yet due (not debt). But a **backdated** termination (leave date in the past) would delete months
  that were already due = real debt. Fix: only remove unpaid charges for months **after the current month**
  (not yet due); months already due stay as debt even if after the leave date. Show in the termination window
  what stays as debt. Tests for: termination today, backdated, in the closure month.
- Same safety as other saves: one transaction, request id (no double reactivation), Մատյան entry
  «Վերականգնված է», a status-changed event (so automations / the parents' bot see it).
- Optional after saving: offer a message to the parent (like after termination).
- Size stays **small–medium** with the button (fees part needs tests: return in the same month, later month,
  next year, with debt left).

---

## BL-30 · New installer: CortixSoft look + choose Demo or Licensed

**Priority:** P3 (comes with BL-05 demo and BL-08 licences) · **Added:** 2026-12-07 · **Status:** BUILT and MERGED 2026-12-09 (NSIS: Main/Secondary PC choice, key paste with online revoked check, Secondary PC search with progress bar, `perMachine`, hy/en) — look still classic, see BL-36 ·
**Size:** medium (custom installer pages + licence check; small for the look alone)

### What we want
The installer should look like a CortixSoft product, and before installing ask how the client wants to use
FC Manager:
1. **CortixSoft look:** logo, colours, name on every page (welcome, progress, finish); "CortixSoft" as
   publisher, website and support contact on the finish page. The logo and publisher
   details are now in BL-36.
2. **Choose the version** (names proposed, owner to pick):
   - **«Փորձել անվճար — 7 օր» / "Try free for 7 days"** (the demo, BL-05).
   - **«Ունեմ լիցենզիա» / "I have a licence"** (the full version).
3. **"I have a licence" → a field for the licence key.** The installer checks it; only a valid key continues
   to the install. A wrong / expired key shows a clear message and a "contact us" link, and does not install.
4. Then the usual pages: folder, install, finish (start FC Manager).

### Design notes
- **The installer check is for convenience, not protection.** Anyone can copy installed files, so the app
  itself must check the licence at every start (BL-01 / BL-08); the installer only stops a wrong key early
  and saves the key so the app does not ask again.
- **How the key is checked — works without internet (proposed 2026-12-07, owner said yes to record it):**
  - The key is **signed**: the panel puts club name, package, expiry date and max PCs into the key and signs it
    with our secret key (it never leaves our server). The installer and the app carry only our **public** key —
    it can check a signature but cannot make one (same idea as the encrypted copies' master key, BL-01).
    Changing one letter breaks the signature; nobody can make a key without our server.
  - The key is long, so it is pasted (or pre-filled in a client-ready installer, BL-28), not typed.
  - **Offline the installer can check:** the key is ours, for this club, not expired, which package.
  - **Offline it cannot check:** that we cancelled the key (client stopped paying), that the key is used by
    another club, or that the PC clock is honest (date moved back).
  - **So the app also checks online whenever internet is there** (at least every few days), remembers the
    latest date it has seen (clock going backwards = treat as expired), and after a long time with no
    connection (e.g. 30 days, owner to set) warns, then opens **read-only** — never deletes or locks away data
    (as at the end of a demo, BL-05). A day or a week offline (power cuts, no internet) must never stop a club.
  - With internet the installer can also ask the server (valid / cancelled / too many PCs, "Licensed to: …").
- **Demo picked:** install as usual; the app registers the 7 days with our server on first run (BL-05).
- **Updates must not show these pages.** Auto-updates run silently and keep the licence and data; a
  reinstall over an existing install finds the saved key and skips the question.
- **Client-ready installer (BL-28):** when we build an installer for a specific client the key is already
  inside, so the page is filled in (or skipped).
- **Secondary PCs:** the licence belongs to the club, not to each PC — a secondary PC joining the main PC
  over the network should not need its own key (decide with BL-24 packages: max PCs per package).
- **Technical:** electron-builder NSIS with an assisted (non one-click) installer, custom pages from an
  `installer.nsh` include, header / sidebar images in `build/`. Texts in hy and en (installer language =
  Windows language or a choice on the first page).

### Open questions for the owner
- Final names for the two choices.
- Should a wrong key allow "install as demo instead", or stop completely?
- How many days without internet before the app warns / goes read-only (proposed 30).

---

## BL-20 · Small fixes found in the 1.11.5 / 1.11.6 reviews

**Priority:** P2 · **Added:** 2026-12-05 · **Status:** idea · **Size:** small

Found by the Opus reviews and QA; none loses data or sends twice.
- **Wrong absence-period error text:** `error.PERIOD_REQUIRED` exists twice in `electron/locales.mjs` (en and hy); the
  later one wins, so the absence-period error says "Please choose a month". Give one of them its own key.
- **Parents' bot outbox:** a reminder that hits a "never reached Telegram" error stops the whole send round
  (`break` in `electron/notify.js`), so if only Telegram is unreachable (internet fine) receipt e-mails wait too.
  Skip only the remaining parents' bot rows instead.
- **Unlink during a failing send:** a reminder being sent while staff unlink that chat, if the send then fails
  with a connect/DNS error, is put back as pending and sent later to the unlinked chat. Seconds-wide window.
- **Typed-phone limit is a fixed window,** not sliding (a burst around the 10-minute mark can pass 5 tries).
- **Գնացուցակ prices** (Ուսումնամարզական / Առաջնություն) are stored as typed: add a digits-only check on the
  server before they are ever used for billing.
- `route.sales` stays in the route after the sales list is closed (cosmetic: the list can reopen on its own).

## BL-21 · Student without a group missing from the Students list

**Priority:** P2 · **Added:** 2026-12-05 · **Status:** to check · **Size:** small

QA (2026-12-05) on a copy of the real data: a student with `group_id` NULL does not show in Սաներ under
"All", and `students.list` returns it neither. Check whether that is intended (e.g. old data) or a filter bug.

## BL-22 · More in the parents' bot

**Priority:** P3 · **Added:** 2026-12-05 · **Status:** idea · **Size:** medium

Ideas left from BL-18: club announcements (closures, schedule changes) to all linked parents or one group;
the child's timetable and this month's attendance; overdue reminders by Telegram besides the 16th one.
(See also BL-19.)

---

## BL-25 · Mobile app (coaches first; parents / owner later)

**Priority:** P3 · **Added:** 2026-12-06 · **Status:** idea · **Size:** phone web app (PWA) medium (~3–4 weeks, after BL-15 A) · store apps (Android + iPhone) large (~2–3 months)

### Who would use it, and for what (ideas)
1. **Coaches (strongest reason):** take **attendance on the field** from the phone (today it is done on the PC),
   see the group list with photos, the timetable, a student's parent phone (call / write), mark injury / notes.
2. **Club owner / director:** today's numbers on the phone — payments today, debts, attendance, new students,
   alerts (like the dashboard), approve things.
3. **Front desk:** look up a student, take a payment (without ՀԴՄ — fiscal receipts stay on the main PC).
4. **Parents:** debts, last payment, timetable, attendance, announcements — **already covered by the Telegram bot
   (BL-18/19)**; a parents' app only if clubs ask for it (parents rarely install one more app).

### How it can work with our architecture (main PC = source of truth)
- The phone talks to the **club's main PC**, like a secondary PC does today (same `/rpc` calls, same users,
  roles and permissions — a coach sees only coach things).
- **In the club (Wi-Fi):** reaches the main PC directly. **Outside (on the field, at home):** through the VPN
  (BL-10) or later a relay on our server — the data still lives on the main PC.
- **Offline on the field:** attendance is saved on the phone and sent when the connection is back; the existing
  request ids (`rid`) stop double saves. Conflicts (two coaches mark the same student) → the latest wins and both
  are in Մատյան.

### Ways to build it
- **A. Phone web app (PWA) — recommended first:** the browser version from BL-15 part A, made for small screens,
  "Add to home screen" → icon like an app, no app stores, one code for Android and iPhone. Medium.
- **B. Store app (React Native / Expo, or Capacitor around the web screens):** real app in Google Play / App Store,
  push notifications, camera (student photos), better offline. Large; Apple developer account $99/year,
  Google $25 once; store reviews for every update.
- Start with A for coaches; move to B only if clubs need push notifications / store presence.

### Notes
- Security: phone login with the club user + PIN / fingerprint; a lost phone → staff sign it out from the app.
- Phones on a club's Wi-Fi need the firewall rule (already checked in Settings) and browser access (BL-15).
- Licence: the mobile app can be a Pro / Academy feature (BL-24).
- Languages hy + en; tests on cheap Android phones too (most coaches).

### Open questions for the owner
- Who first: coaches (attendance on the field), the owner (numbers), or parents?
- Is a phone web app (no store) fine to start, or must it be in Google Play / App Store?

---

## BL-24 · FC Manager packages (what each plan includes, prices)

**Priority:** P2 · **Added:** 2026-12-06 · **Status:** ideas to discuss · **Size:** deciding: small · locking features per package in the app: medium (with licences, BL-01 / BL-08)

### Why
To sell (website BL-23, demo BL-05, licences BL-08) we need clear packages: what a client gets, for how much.
Features are switched per package through the existing **Settings → Հնարավորություններ** tab (made for this);
a feature not in the package shows "not in your package" (not hidden, so clients see what an upgrade gives).

### Idea: 3 packages by club size + add-ons
**All prices below are placeholders to test with the market — not decided.**

| | **Start** | **Pro** (most clubs) | **Academy** |
|---|---|---|---|
| For | small school / one team | a club with several groups | big academy, several sites |
| Active students | up to 80 | up to 300 | unlimited |
| Computers (main + secondary) | 1 | up to 3 | unlimited |
| Students, groups, payments, debts, attendance, reports | ✔ | ✔ | ✔ |
| ՀԴՄ fiscal receipts | ✔ | ✔ | ✔ |
| Contracts (Word templates), Excel import/export | ✔ | ✔ | ✔ |
| Timetable (Դասացուցակ), individual lessons (Անհատական) | — | ✔ | ✔ |
| Automations, reminders, email | — | ✔ | ✔ |
| Parents' Telegram bot (BL-18/19) | — | ✔ | ✔ |
| User roles & permissions, activity log (Մատյան) | basic | ✔ | ✔ |
| Local backups + Google Drive | ✔ | ✔ | ✔ |
| Encrypted copy on our server (BL-01) | — | ✔ | ✔ |
| Support | messages, working days | + phone, faster answer | + priority, own contact, training |
| Price / month (placeholder) | ~15 000 ֏ | ~35 000 ֏ | ~70 000 ֏ |

**Payment terms (ideas):** monthly, or **yearly = 2 months free**; prices without VAT/with VAT per the accountant (BL-08).
**One-off setup (optional):** data import from their Excel, setting up groups/fees/ՀԴՄ, staff training (e.g. 30 000–60 000 ֏).
**Add-ons:** extra computers; custom changes / own reports (per job or monthly, see BL-04); on-site visit; web access (BL-15 part A) later.
**Demo:** 7 days of **Pro** for free (BL-05), then choose a package.
**First clients:** "founding client" price locked for 1–2 years (e.g. −30%) in exchange for a testimonial (website, BL-23).

### Other ways to price (to compare)
- **Per active student** (e.g. 150–250 ֏ per student a month): fair, grows with the club; harder to predict for the club.
- **One package with everything** + price by size only: simplest to sell and to build (no feature locks).
- **One-time purchase + yearly support/updates:** some Armenian clubs prefer buying once; less steady income for us.

### Rules (from BL-08, apply here too)
- Never delete data and never block a club in the middle of work: after expiry → grace period → read-only.
- Going down a package never loses data: locked features keep their data, it comes back on upgrade.
- Counting students: only **active** students, checked once a day (no surprise lock in the middle of a payment).
- Over the limit → a warning and a few weeks to upgrade, not a hard stop.

### Decided (owner, 2026-12-06)
- **Packages differ by features AND by size** (the Start / Pro / Academy model above). Which features go in which
  package and the prices are still to be fixed.

### Open questions for the owner
- What does Pyunik pay / would pay — the anchor for the prices?
- Which features are the "upgrade reason" (my guess: parents' bot, automations, encrypted copy)?

---

## BL-23 · cortixsoft.com — a sales-ready company website

**Priority:** Done · **Added:** 2026-12-06 · **Status:** DONE — live on **www.cortixsoft.com** since 2026-12-06 (owner approved each deploy); a few owner items still open, below · **Size:** medium

### What was built (repo `github.com/cortixsoft/website`, private; Vercel team `cortixsoftdevs`)
- Astro static site, hy at `/` (main) and en at `/en/`; pages: Home, FC Manager, Services, Work, About, Contact,
  privacy, terms, 404. Brand style "C · Constellation" (dark, teal + gold, star map). Prices: "price on request".
- Contact form → `/api/contact` → Telegram + e-mail (Resend), spam checks, works without JavaScript.
- Motion pass (owner asked for "more moving, very smooth, real images"): GSAP + Lenis smooth scroll, headline and
  section reveals, parallax photos, pinned FC Manager story that swaps real app screens, sideways screen gallery,
  ToolNinja scrolling inside a browser frame; reduced-motion visitors get no animation.
- Real FC Manager screenshots (hy + en) from an invented "Demo FC" made with the app's own code
  (`scripts/fcm-shots/`, guarded so real club data can never be photographed); 13 graded stock photos
  (credits in `docs/image-credits.md`).
- Home: **savings calculator** (students slider up to 2 000 → staff hours, their value, fees no longer missed,
  per year). Fees-kept figure uses the real client's result (unpaid ≈6.7% → 1% of monthly fees); only the
  percentages are on the site. Other assumptions are estimates in `src/lib/savings.ts` (12 min per student,
  6 h reports, 1 500 ֏/h, 25 000 ֏ fee) — change them there.
- SEO: sitemap with hy/en alternates, robots, canonical URLs, apex → www; Lighthouse: accessibility, best
  practices, SEO 100; desktop speed 94–100.
- Checked: QA tables in the website repo `docs/qa-2026-12-06.md` (QA-01…31); final Opus review, its 4 important
  findings fixed; 7 minor ones listed in the website repo's ledger for later.

### Still open (owner)
- Contact form keys in Vercel (Telegram bot token + chat id, Resend key) — until then the form shows the phone
  and e-mail as a fallback (QA-16 not run).
- Review of the Armenian text (`docs/copy-hy.md` in the website repo).
- Naming Pyunik as a client (needs their OK) — today the site never names them.
- Telegram / WhatsApp handles for the contact page.
- Phone speed (Lighthouse mobile) re-check on pagespeed.web.dev; this PC's runs were too noisy (QA-26).

### What the owner wants
A website on **cortixsoft.com** that sells: a new football club / sports school finds it, understands FC Manager,
trusts us and asks for a demo. The owner will add design ideas over time.

### Design ideas from the owner
Saved under `docs/website/ideas/` on this branch (images + a line on what he likes in each). None yet.

### Starting ideas (to react to — keep, change or drop)
**Pages (first version):**
1. **Home:** one clear sentence ("Football academy management: students, payments, ՀԴՄ receipts, attendance —
   works offline, even during power cuts"), a big screenshot, «Պատվիրել դեմո» button, client logo (Pyunik, with
   their OK), 3–4 key benefits.
2. **FC Manager product page:** features by screen with real screenshots / short videos (students, payments + ՀԴՄ,
   attendance, timetable, contracts, reports, parents' Telegram bot, automations, backups and encrypted copies).
3. **Why us / for Armenia:** ՀԴՄ fiscal receipts built in, Armenian interface, works without internet and
   survives power cuts, local support in Armenian, data stays on the club's own PC.
4. **Pricing / packages:** from the licence packages (BL-08) — or "price on request" at first.
5. **Demo request / contact:** short form (club, name, phone, number of students) → Telegram alert to the owner +
   email; phone, email info@cortixsoft.com, +374 44 809888, Telegram / WhatsApp.
6. **About CortixSoft:** who we are, the products (FC Manager now, more later).
7. Legal: privacy policy, terms; later the client agreement / data-processing appendix.
**Languages:** hy (main), en; ru later (many sports schools use it).
**Sales extras (later):** a client story with Pyunik (numbers: time saved, debts collected), FAQ, a short demo video,
a "download the 7-day demo" button (BL-05), news / changelog, a login link to the panel for clients.
**Found on Google:** basic SEO (titles, descriptions, sitemap), Google Business profile, fast pages (mobile first).

### Tech (proposal)
- A **static site** (plain HTML/CSS or a small static-site generator) — fast, cheap, nothing to hack.
- Hosted on our VPS behind Caddy (already serves panel. / api.; HTTPS automatic) or a free static host
  (GitHub Pages / Cloudflare Pages) so a busy site never touches the client service — **Cloudflare Pages
  preferred** (free, fast in Armenia, keeps the VPS for clients; ties into BL-13).
- Its own repo in the org: `cortixsoft/website` (BL-26).
- Demo form → small endpoint on api.cortixsoft.com (rate-limited, spam check) → Telegram + email; no database of
  visitors, no tracking cookies at first (no cookie banner needed).
- Check first what www.cortixsoft.com shows today (the app's About tab links to it).

### Open questions for the owner
- Brand look: same colours / logo as the app's About tab and the panel, or a fresh brand style?
- Show prices on the site, or "price on request"?
- Can we name Pyunik as a client (and use their logo)?

---

## BL-29 · Accountant's web access: read-only Reports from the server copy

**Priority:** Done · **Added:** 2026-12-07 · **Status:** DONE — released in FC Manager 1.12.0 (2026-12-08), web live 2026-12-08 (fcpyunik.cortixsoft.com); left: owner's end-to-end test (invite, 2FA, export, idle logout, untick) · **Size:** medium–large (~3–4 weeks; needs BL-01 copies switched on for the client)

### What the owner wants
The client's **accountant** (often working elsewhere) sees the club's reports without being at the club:
1. The club's main PC already sends encrypted copies of its data to our server (BL-01).
2. With an **agreement** with the client, we open a **web page, read-only, Reports only**
   («Հաշվետվություններ»): all the reports as in the app, and **export** (Excel / Word as in the app).
3. Login: **username + password + 2FA**. **Nothing can be changed** — no other screens, no saving.

### The key question: the server cannot read the copies (by design)
The copies are encrypted **on the club's PC** with our master public key (`electron/copies`); the server only stores
them and **cannot open them** — that is the promise of BL-01 ("encrypted, we can't read it"). Two ways to give the
accountant reports anyway:
- **A. Decrypt in the accountant's browser (recommended).** The club's PC also wraps each copy's data key for a
  **club reports key**; that key is stored on the server only locked with the accountant's password (+ 2FA to fetch it).
  After login the browser downloads the latest copy, unlocks it **in the browser** (WebCrypto + SQLite in WebAssembly)
  and shows the reports there. The server still never sees the data or the key → BL-01's promise holds.
  Cost: copy format v2 (two wrapped keys), a few MB download per visit (fine), forgotten password → the club re-invites
  the accountant from the app (no recovery by us — by design).
- **B. A separate "reports copy" the server can read.** The club's PC sends, next to the encrypted copy, a reports-only
  extract encrypted for the server; the server renders the reports. Simpler (~1 week less), but **we can read that club's
  report data** (names, debts, payments) → must be in the agreement; breaks "we can't read it" for that client.
- Not an option: keeping our master private key on the server (it opens **every** client's copies).

### How it works (both ways)
- **Accounts:** created by the club's admin **in FC Manager** (Settings → Users → "Accountant web access": name,
  email) → the accountant gets an invite link, sets a password and 2FA (authenticator app). The club can remove access
  at once. Only on clients with the agreement / package (BL-24: Pro / Academy or an add-on); switched on per client in
  our panel (BL-07).
- **Security:** HTTPS (`reports.cortixsoft.com`), password + TOTP, lock after wrong tries, session timeout (e.g. 30 min),
  every login and every export logged and visible to the club ("who looked at what, when") and in our panel;
  Telegram alert to the club on a new device login (optional).
- **Read-only by construction:** the web page has **no write API at all** — only "log in", "get my copy",
  "log out"; the reports screens and export code are the app's own (`Reports`, `reportSheets.mjs`), run in the
  browser on the copy; other menu items don't exist there.
- **How fresh:** as fresh as the last copy (copies run at most every 5 minutes when something changed, while the main
  PC is on and online); the page always shows «Տվյալները՝ 07.12.2026 14:05 դրությամբ». Power cut at the club → the
  accountant sees the last copy, clearly dated.
- **Languages:** hy + en, the same texts as the app.

### Depends on / ties in
- BL-01 copies on for that client (test client first, Pyunik after the agreement).
- BL-15 part A (web screens) — shares the browser version of the Reports screens.
- BL-24 packages (which package includes it), BL-07 panel (switch per client), BL-06 (password recovery = re-invite).
- Legal: the agreement says who may access, that data is stored encrypted outside the club, and (way B only) that we can
  read the report data.

### Decided (owner, 2026-12-07)
- **All reports** — everything in «Հաշվետվություններ», with all its exports.
- **Several people per client** (e.g. accountant + director), each with their own login + 2FA, each removable on its own.
- **What the web user sees — DECIDED (owner, 2026-12-07, with screenshots of the app):** after username + password
  + 2FA, **the app's own «Հաշվետվություններ» page as it is** (the dashboard): the cards (Ակտիվ սաներ, Հավաքված այս ամիս,
  Այսօրվա վաճառքներ, Ժամկետանց, Անհատականներ), «Ամսավճարներ — <ամիս>» progress, «Հավաքված գումարն ըստ ամիսների»
  chart (both views), «Ժամկետանց վճարներ», «Վերջին վճարումները», «Վերջին գործողությունները». The green
  **«Հաշվետվություններ» button** opens the same window with all report cards (Վիճակագրություն … Բոլոր սաները); choosing one
  opens that report with its filters and Excel / print, exactly as in the app.
  - Side menu: only «Հաշվետվություններ»; top: club name + «Միայն դիտում» + user + «Ելք»; a line «Տվյալները՝ … դրությամբ».
  - **Removed in the web version** (they change things or open other screens): «Հիշեցնել բոլորին», the message icons
    next to debtors («Գրել ծնողին»), «Տեսնել բոլորը», clicking a student / payment to open it, anything that saves.
    Lists stay as plain lists.
  - «Վերջին գործողությունները» shows the club's log, as in the app (also shows the web logins / exports).
  - Way A+ then sends a "reports extract" that holds everything this page and the reports need (and nothing else).
  - First mockup (separate report list on the left) is replaced by this.
- **In the app's user form: a tick «☐ Վեբ օգտատեր» / "Web user"** — ticking it gives that user access to the web
  Reports page (invite link → password + 2FA); unticking removes it at once. A web user is still a normal app user
  (same name, role); the tick only adds the web access. Shown only when the client has the feature.
- **Security comparison (2026-12-07):** A is safer (server never readable). Its one weak spot — the browser would get
  the whole database, incl. data the reports never show (parents' passport / ՀԾՀ numbers, addresses) — is closed by
  **sending a reports-only extract**, encrypted the same way as the copies, instead of the full copy ("A+",
  recommended). B means a server break-in exposes the clubs' report data.

- **Each client its own address (owner, 2026-12-07): `https://<client>.cortixsoft.com`**, e.g.
  `https://fcpyunik.cortixsoft.com` (instead of one shared `reports.cortixsoft.com`).
  - The name ("fcpyunik") is set per client in our panel (BL-07 / BL-28 «Նոր հաճախորդ»): small letters, digits, `-`;
    reserved names can't be used (`www`, `panel`, `api`, `reports`, `mail`, `admin` …).
  - DNS: one wildcard record `*.cortixsoft.com` → the VPS (www stays on Vercel, panel/api stay as they are).
  - HTTPS: **one wildcard certificate `*.cortixsoft.com`** (Let's Encrypt via a DNS challenge — needs an API token of
    the DNS provider; or Cloudflare, BL-13). Not one certificate per client: those are published in public certificate
    logs, so anyone could list all our clients' names.
  - An unknown name shows a plain "not found" page (no hint which clients exist).
  - The address only shows the club's login page with its name / logo; **it does not let anyone in** — login,
    2FA and the club's own users still apply; a user of club A can never log in on club B's address.
  - Use the club's real name only with its OK (Pyunik: owner is asking them, see BL-23).
- **Way A+ chosen (owner, 2026-12-07):** a reports-only extract, locked on the club's PC, unlocked only in the web
  user's browser; our server can never read it. Way B is dropped.
- **Forgotten password → a «Վերականգնել վեբ գաղտնաբառը» / "Reset web password" button** in the app's user form (next to
  the «Վեբ օգտատեր» tick; club admin only) — no need to untick and re-tick:
  - it sends the person a new invite link (and cancels the old password and the old link at once);
  - they set a new password (+ 2FA again, or keep the same authenticator — to decide in the spec);
  - their copy of the reports key is made again for the new password by the club's main PC (so the main PC must be
    on and online once; until then the page says "waiting for the club's computer");
  - logged in Մատյան (who reset whose web password, when). We (CortixSoft) still cannot reset it — by design.

---

## BL-28 · Deploy from the panel: new client setup + new version for a chosen client (GitHub Actions builds)

**Priority:** P2 — must be ready before the second client (owner, 2026-12-06) · **Added:** 2026-12-06 · **Status:** idea — decided: panel + GitHub Actions, no Jenkins (owner, 2026-12-06) · **Size:** medium (~1–2 weeks, needs BL-03)

### What the owner wants
Own Jenkins on our server, with ready-made jobs:
1. **New client deployment** — set up everything for a new client in one go.
2. **New version deployment for a selected client** — give one chosen client a new app version (not everybody).

### What these jobs would actually do (FC Manager is a Windows app on the client's PCs)
- **New client:** create the client in the panel (BL-07), its licence / package (BL-08), switch on encrypted
  copies (BL-01) if agreed, make a **client-ready installer** (club name, server address, licence key pre-filled),
  link for download, Telegram alert "new client created". Optional: the parents' bot token field ready (BL-18).
- **New version for a client:** build + test the app once, then choose **which clients get it** (test client
  first, then Pyunik, then everyone). Today this is impossible: every installed app takes the "latest" GitHub
  release. It needs **our own update server with a version per client — BL-03**; the job / panel then just sets
  "client X → version Y" and that client's apps update themselves.
- Server deployment (`deploy.sh`: tests, panel build, backup, restart, health check) is already one command.

### Jenkins on the production VPS: not recommended
- **Size:** Jenkins (Java) needs ~1–2 GB RAM and disk for builds; the VPS has 4 GB / 40 GB and runs the live
  panel, API, encrypted client copies and backups → slow downs / out-of-memory risk for the real service.
- **Security:** Jenkins is a big target (many plugins, frequent security fixes) and would sit on the same machine
  as all clients' encrypted copies and the master key id; build jobs run code from the repo next to them.
- **Windows build:** the app installer is a Windows build (electron-builder NSIS); a Linux Jenkins needs Wine
  tricks or a separate Windows build machine anyway.
- **Upkeep:** one more server program to update, back up and watch.

### Recommended instead (same buttons, less to run)
- **Builds:** GitHub Actions in the `cortixsoft` org (BL-26) — real Windows runners, tests + installer on every
  version tag; free for public repos, ~2 000 free minutes/month for private ones.
- **Deploy buttons in our panel** (BL-07), not in a separate tool: «Նոր հաճախորդ» (new client wizard) and
  «Թարմացնել տարբերակը» (choose version → choose clients → confirm with 2FA). The panel already has login + 2FA,
  the client list and Telegram alerts; the same buttons can also go into the Telegram maintenance bot (BL-14).
- **Per-client versions:** BL-03 update server: channels (test / stable) + "pin client X to version Y",
  rollback = pin back to the previous version.
- If the owner still wants Jenkins: a **separate small VPS** (~€4–8/month), reachable only through the SSH tunnel /
  VPN (no public login page), with a Windows build agent (a Windows VM or the dev PC).

### Order
BL-26 (org) → GitHub Actions build → BL-03 (own update server with per-client versions) → panel buttons.

### What a freshly deployed client app must have working (added 2026-12-06, owner asked)
**Today a fresh install is set up for Pyunik** (checked in `electron/db.js` migrations, 2026-12-06) — a new client
would get these unless we change them:
- contract template «Վճարովի թիմերի պայմանագիր» = Pyunik's contract (`templates/pyunik-contract.docx`) and
  Pyunik's absence application;
- pitches «№ 2 … № 5/1» (Pyunik's fields) in the timetable;
- closure 15.12.2026 – 15.01.2027 (December / January half price);
- contract numbers `26-08-` from 1130;
- individual lesson services and prices («Ֆուտբոլ անհ. 4» 24 000 … «Դարպասապահ 16» 88 000);
- ՀԴՄ receipt line «Ուսումնամարզական ծառայություն», codes 85.51 / 85.60 (fine for Armenian football schools,
  but must be checked per client with their accountant);
- club name "Football Club", empty address / phone; a set of staff roles.

**Goal:** a new client starts **clean but ready to work in ~30 minutes**, with nothing of Pyunik's.
1. **Clean defaults:** Pyunik-only data moves out of the migrations into a "Pyunik profile" (kept for Pyunik's
   installs only); a new database gets neutral defaults: no pitches, no closures, no contract numbering until set,
   a neutral contract + absence-application template (with placeholders), no individual services/prices.
2. **First-run wizard on the main PC** (after the current «Գլխավոր / Երկրորդական» choice), step by step, each step
   can be skipped and done later in Settings:
   - Club: name, logo, address, phone, tax ID (ՀՎՀՀ), bank details (used on contracts, receipts, the parents' bot);
   - Admin user + password (+ recovery, BL-06) — the app should not run without a login for a new client;
   - Groups and fees: add groups (name, coach, monthly fee, competition team yes/no), discount categories;
   - Billing: first billing month, due day, contract numbering (prefix + next number), closures;
   - ՀԴՄ: device address / password, receipt line text and codes (or "no ՀԴՄ" → the web/no-HDM cases, BL-15);
   - Backups: local folder + Google Drive (power-cut safety is on by default: daily backup, hourly restore points);
   - Import students from Excel (the existing importer), or start empty;
   - Package / licence (BL-24): which features are on; the rest shown as "not in your package".
3. **Pre-filled from the panel:** the «Նոր հաճախորդ» installer carries what we already know (club name, licence key,
   server address, package), so the wizard starts with those filled in.
4. **Checklist on the dashboard** until done: "Club details ✔ · Groups ✔ · ՀԴՄ ✖ · Backups ✔ · Staff users ✖ …",
   with links — so a half-finished setup is visible, not forgotten.
5. **"Demo data" button** (for BL-05 demos and training): fills a few fake groups / students / payments,
   clearly marked, removable in one click.
6. **Tests + QA:** a brand-new database (no Pyunik data anywhere), the Pyunik upgrade path unchanged
   (their data and templates stay exactly as they are), wizard after a power cut mid-way (resumes, no half saves).

**Open questions for the owner**
- Which steps are a must on day one (my guess: club details, admin user, groups + fees, backups), which can wait?
- Who sets up a new client: we do it on a call / on site (setup fee, BL-24), or the client alone with the wizard?
- Should the ՀԴՄ receipt line text / codes be the same for all football schools, or always asked per client?

### Decided (owner, 2026-12-06): no Jenkins — panel buttons + GitHub Actions
The owner is fine without Jenkins as long as **the server panel has a place to deploy a new client**
(«Նոր հաճախորդ» wizard) and to give a chosen client a new version («Թարմացնել տարբերակը»).
Builds run on GitHub Actions; per-client versions come from BL-03.

---

## BL-27 · Rename the server side from "fcm" to "cortixsoft"

**Priority:** P3 (after BL-26) · **Added:** 2026-12-06 · **Status:** FULLY DONE 2026-12-07 (step1/main = ad39a15): data `/var/lib/cortixsoft-server/cortixsoft.db`, backups `/var/backups/cortixsoft-server/cortixsoft-*.db`, `/var/lib/cortixsoft-maint`, user/group `cortixsoft` (uid/gid 999/990), Caddy `cortixsoft.env`/`cx_headers`, host `cx-main-01`, VPS deploy key `~/.ssh/cortixsoft_deploy` (GitHub title `cortixsoft-vps`), dev-PC SSH alias `cortixsoft-vps`; all old units/folders/jail removed and the FCM_/fcm_session/fcm- fallbacks dropped (one-release fallback left only for the maint result dir). Copies of everything overwritten: `/root/cortixsoft-finish.20261207T083122Z` (contains the old env with secrets, 0700 — delete when no longer needed). Before that: DONE on the VPS 2026-12-06 (step1/main = 51f7035; service `cortixsoft-server` in `/opt/cortixsoft-server`, env `/etc/cortixsoft-server/env` with CX_* keys, jail `cortixsoft-admin`; old units disabled, old folder/env kept for rollback). Left: data dirs + user `fcm`, SSH alias / host name, and a cleanup release removing the old units and the FCM_/fcm_session/fcm- fallbacks. Was: code ready — branch `bl-27-rename` in the server repo (478 tests, two Opus reviews, all findings fixed; scripts `deploy/rename-to-cortixsoft.sh` / `rollback-from-cortixsoft.sh`, procedure in deploy/README.md «The rename window»). Next: merge into step1/main + normal deploy (code reads both names), then the window on a quiet night. Data dirs (`/var/lib/fcm-server`, `/var/backups/fcm-server`, user `fcm`) keep their names for now · **Size:** small–medium (~1 day + a planned deploy window of ~30 min)

### What the owner wants
The server is the company's server for all products, so its names should say **cortixsoft**, not `fcm`
(FC Manager) — the same idea as the repo rename to `cortixsoft-server` in BL-26.

### What carries the `fcm` name today (checked in the server repo, 2026-12-06)
- **On the VPS:** folder `/opt/fcm-server`, service `fcm-server` (systemd), config `/etc/fcm-server/env`,
  maintenance helper `fcm-maint` (.sh / .service / .path), fail2ban jail `fcm-admin`, backup / restore /
  pre-deploy / verify scripts and files (`fcm-backup`, `fcm-restore`, `fcm-predeploy`, `fcm-verify`, backups
  named `fcm-YYYY…`), deploy key `~/.ssh/fcm_deploy`.
- **Settings names:** `FCM_DB`, `FCM_BACKUP…`, `FCM_MASTER_KID`, `FCM_BOT`, `FCM_COPIES` … in the env file and the code.
- **In the panel:** login cookie `fcm_session`.
- **On the dev PC:** SSH alias `fcm-vps`, key `fcm_vps_ed25519`; VPS host name `fcm-main-01`.

### New names (proposal)
`fcm-server` → `cortixsoft-server` (folder `/opt/cortixsoft-server`, service, `/etc/cortixsoft-server/env`),
`fcm-maint` → `cortixsoft-maint`, jail `cortixsoft-admin`, settings `FCM_*` → `CX_*`, cookie `cx_session`,
backups `cortixsoft-YYYY…`, SSH alias `cortixsoft-vps`, host name `cx-main-01`.

### How (safe order)
1. **Code first** (server repo): read the new names, and still accept the old ones for one release
   (`CX_DB` or else `FCM_DB`; restore / clean-up handle both `fcm-*` and `cortixsoft-*` backup files) → tests.
2. **Fresh backup** of the server database and the env file; note the master key id (`FCM_MASTER_KID`) —
   **the encryption keys and the key id themselves never change**, only the names around them (else the
   encrypted copies could not be opened).
3. **Planned window** (night, few clients online; the app queues its reports and retries, so nothing is lost):
   stop service → move folder and config → install the new units (service, maint, fail2ban) → start →
   health check (panel login, api.cortixsoft.com/v1, Telegram bot, a test encrypted copy) → remove the old units.
4. **Rollback** written beforehand: the old units and folder are kept (disabled) until everything is checked.
5. After a week: drop the old names from the code; update the runbooks, the project notes and the SSH alias
   on the dev PC (and the new PC).

### Notes
- The panel cookie rename logs everyone out once (owner logs in again with password + 2FA).
- Nothing changes for the clients' apps: they only talk to `https://api.cortixsoft.com`, which stays.
- Ask the owner before the window (it is a server change that could cut access).

---

## BL-26 · Move the product repos to the GitHub organization `cortixsoft`

**Priority:** P2 · **Added:** 2026-12-06 · **Status:** planned (2026-12-06) — step 0 decided: everything under the `cortixsoft` user account, the only login;
step 1 done 2026-12-06 (all clones clean and pushed; app main = eaa0c43, server main = d5fe863, 48 releases);
app-code change ready on branch `bl-26-repo-move` (517 tests pass, merge only after the move, with the next
release). **Server repo done 2026-12-06:** now `cortixsoft/cortixsoft-server` (old address redirects, deploy key kept),
`main` fast-forwarded to `step1`, dev clone + VPS remote point to it, README/runbook updated. **App repo done 2026-12-06:** now `cortixsoft/fc-manager` (public, 48 releases); the old
address redirects for the updater's feed, latest release and `latest.yml` download (checked); dev clone points to it,
gh active account = `cortixsoft`. Left: merge `bl-26-repo-move` with the next release, then check an installed
older version updates (step 4) · **Size:** small (~half a day incl. one app release)

### What the owner wants
The company's products live under the company: move the code from the personal account
`arzakanyanprojects` to the organization `cortixsoft`.

### Which repos (checked 2026-12-06)
- `footballclubmanager` (public) — the FC Manager app; **its GitHub Releases are where installed apps get updates.**
- `fcmanager-server` (private) — panel.cortixsoft.com + api.cortixsoft.com; the VPS pulls it with a deploy key.
- **Decided (owner, 2026-12-06): move only these two.** `questynator` (WoW addon) and `crimsonmediamark`
  (website) stay in the personal account.

### How: GitHub "Transfer ownership" (not a new copy)
Settings → Danger zone → Transfer, to `cortixsoft`. A transfer keeps everything: history, branches, tags,
releases, PRs, issues, deploy keys, and **GitHub redirects the old address** (web, git, API, release
downloads) to the new one. So nothing breaks on the day of the move.
- Can be done only by the owner (owner of both the account and the org); Claude does not do the transfer.
- **Never create a new repo with the old name under `arzakanyanprojects`** — that would end the redirect and the
  installed apps would stop finding updates.

### Plan (written 2026-12-06, ready to run)

**What was checked (2026-12-06):**
- **`cortixsoft` is a GitHub *user* account, not an organization** (created 2026-12-06; holds the website repo,
  linked to Vercel `cortixsoftdevs`). → decision needed in step 0.
- `footballclubmanager`: public, 30 releases, branch `main` not protected, no webhooks, no Actions secrets.
- `fcmanager-server`: private, one deploy key `fcm-vps` (the VPS pulls with it).
- Old address written in: `package.json` (`build.publish.owner/repo`, `repository`), comment in
  `electron/updater.js`, both server clones on the dev PC (`fcmanager-server`, `fcmanager-server-fix`), the
  VPS clone `/opt/fcm-server`, project notes / memory, release steps (`gh release create …`).

**Step 0 — DECIDED (owner, 2026-12-06): `cortixsoft` stays a user account and becomes the only login.**
The owner will not use `arzakanyanprojects` any more; all products live under `cortixsoft`. So: option B below,
without the collaborator part — after the move everything (gh, git, Vercel) runs as `cortixsoft` only.
- A transfer to a *user* account must be **accepted by `cortixsoft`** (GitHub sends an email / notification to it).
- **Keep the `arzakanyanprojects` account — never delete or rename it, at least until BL-03.** The old address
  only redirects while that account exists. If it were deleted, anyone could register the name, create
  `footballclubmanager` and installed apps that still have the old address could download *their* "update".
  Leave it dormant: no repos created there, 2FA on, password kept.
- `questynator` / `crimsonmediamark`: **confirmed (owner, 2026-12-06) — they stay**; only the two FC Manager repos move.
  (They are why `arzakanyanprojects` keeps a couple of repos; it is still not used for FC Manager.)
- After the move: `gh auth switch -u cortixsoft`, then `gh auth logout -u arzakanyanprojects` on the dev PC (and the
  new PC only gets `cortixsoft`).

Options that were considered:
- **A. Turn `cortixsoft` into an organization (recommended):** GitHub → signed in as `cortixsoft` → Settings →
  Organizations → "Turn cortixsoft into an organization", owner = `arzakanyanprojects`. Afterwards there is
  **one login** (`arzakanyanprojects`) for everything — no more switching accounts; more people can be added
  later with roles. The website repo moves with it. Cost: nobody can sign in as `cortixsoft` any more →
  re-connect Vercel (install the Vercel GitHub app on the org) and `gh auth logout -u cortixsoft`.
- **B. Keep `cortixsoft` a user account:** transfer the repos to it as they are. Works today, but there are still two
  logins: pushes need `cortixsoft` active, or `arzakanyanprojects` added as a collaborator on both repos.

**Step 1 — prepare (Claude, nothing changes):** no app release and no server deploy on move day; write down the
current commit of each repo; check `git status` is clean in every clone (nothing unpushed).

**Step 2 — move on GitHub (owner, ~10 min, in the browser):**
1. Signed in as `arzakanyanprojects`: `fcmanager-server` → Settings → Transfer → `cortixsoft`.
2. Signed in as `cortixsoft`: accept the transfer; rename to **`cortixsoft-server`**.
3. Same for `footballclubmanager`: transfer → accept as `cortixsoft` → rename to **`fc-manager`**.
4. Check: both repos open at the new address; the deploy key `fcm-vps` is still there; 30 releases are there.

**Step 3 — point everything to the new address (Claude, in a coding session; the VPS step needs the owner's OK):**
1. Dev PC: `git remote set-url origin https://github.com/cortixsoft/fc-manager.git` (the app repo — all its
   worktrees share it); same for both server clones → `cortixsoft/cortixsoft-server.git`; `git fetch` works.
2. VPS: in `/opt/fcm-server` `git remote set-url origin git@github.com:cortixsoft/cortixsoft-server.git`, then
   `git fetch` with the deploy key (no deploy, nothing restarted).
3. App code (own branch → PR): `package.json` `build.publish.owner` = `cortixsoft`, `repo` = `fc-manager`,
   `repository` = `github:cortixsoft/fc-manager`; the comment in `electron/updater.js`; tests pass.
   Merged with the **next normal release** (owner's OK as always) — no extra release just for this.
4. Notes: CLAUDE.md, project memory, server runbooks and the release steps → new names.

**Step 4 — check:**
- Old links still open (`github.com/arzakanyanprojects/footballclubmanager` → redirects).
- An **installed older version** (e.g. 1.11.6 on a test PC) finds and installs the next release (through the
  redirect until it has the new address).
- `deploy.sh` on the VPS works at the next server deploy.
- Release steps work: `gh release create … --repo cortixsoft/fc-manager`.

**Rollback:** a transfer can be done back the same way; the redirect from the old address keeps working meanwhile.

**Who does what:** owner — step 0, step 2 (only the owner can transfer / convert), OKs for the VPS change and the
release. Claude — steps 1, 3, 4.

### Ties in with
- BL-03 (own update server, then a private repo): once updates come from our server, the app repo in the org can
  be made private. Until then it must stay public (the installed apps download from it).
- Branding: GitHub release pages and the updater then show CortixSoft, not a personal name.

### Decided: rename together with the move (owner, 2026-12-06)
- `arzakanyanprojects/footballclubmanager` → **`cortixsoft/fc-manager`**
- `arzakanyanprojects/fcmanager-server` → **`cortixsoft/cortixsoft-server`** (changed by the owner 2026-12-06 from
  `fc-manager-server`: the server is the company's, for all products, not only FC Manager)
- The repo name only; on the VPS the folder `/opt/fcm-server`, the service `fcm-server` and the config paths stay as
  they are — renaming those is **BL-27** (owner wants it too, done after this move).
- Order: transfer first, then rename in the org (Settings → Repository name); GitHub redirects both the old
  owner and the old name. Use the new names everywhere in steps 3–6 (VPS remote, dev clones,
  `package.json` `build.publish.repo` = `fc-manager` and `repository`, notes).
- Local folders on the dev PC may keep their names (only the remote URL changes).
- Never create a repo named `footballclubmanager` or `fcmanager-server` again (under either owner) — it would
  break the redirect for older installed apps.

---

## BL-19 · Telegram mark on the student + «Գրել ծնողին» via the parents' bot

**Priority:** P2 (BL-18 is done, so this can start) · **Added:** 2026-12-05 · **Status:** idea · **Size:** small (~2–3 days on top of BL-18)

### What the owner wants
1. When a student's parent is linked to the parents' Telegram bot (BL-18), the student page shows a
   **Telegram icon right after the discount icon** (`StudentProfile.jsx`, next to the «Կարգավիճակ»
   `DiscountBurst` mark; when there is no discount icon it takes its place).
   Hover: «Ծնողը միացված է Telegram բոտին · 05.12.2026» / "Parent linked to the Telegram bot".
2. **«Գրել ծնողին» uses Telegram automatically** for such a student, instead of WhatsApp / Viber.

### How «Գրել ծնողին» works today (checked 2026-12-05)
`src/components/Messenger.jsx`: opens WhatsApp Desktop (text typed in) or Viber Desktop (text copied, Ctrl+V)
on that computer, with the club's number; a person presses Send. Used on the student page, in the debtors
list («Հիշեցնել բոլորին») and after a payment («Ուղարկե՞լ վճարման հաստատումը»).

### With a linked parent
- Same window, same texts and templates (reminder, receipt, free text, termination); the channel shows
  **Telegram** and the button is «Ուղարկել Telegram-ով» — the **bot sends the message itself**, no
  WhatsApp/Viber window, no Ctrl+V. Result in the window: "Sent ✔" / "Will be sent when online".
- Sent through the outbox queue (power-cut / offline safe, never twice), like the bot's payment message.
- A small switch in the window to still use WhatsApp / Viber for this message (e.g. the parent asked).
- "Remind all": linked parents get Telegram automatically, the rest go the WhatsApp/Viber way as today.
- After a payment: the bot already sends the payment message (BL-18), so the «send the confirmation?»
  offer is not shown for linked parents (no double message).
- The message goes **only to the linked chat(s) of that student** (and never to another family); written in
  Մատյան (who sent what, when).
- Works from secondary PCs too: they ask the main PC to send it (the bot runs only on the main PC).

### Also (small, same work)
- Students list: optional column / filter "Telegram" (linked or not) to see who still needs to join.
- The same icon in the debtors list next to the name.
- New strings hy + en.

---

## BL-18 · Telegram bot for parents: see the child's debt (and more)

**Priority:** Done · **Added:** 2026-12-05 · **Status:** DONE (owner, 2026-12-05) — merged into main (PR #10, then typed-phone changes with full-name confirmation in PR #11); the notes below are the original plan, the code is the reference · **Size:** first version small–medium (~1 week), full medium (~2–3 weeks)

### What the owner wants
A parent opens the club's Telegram bot, enters the child's contract number and sees what is owed.

### What exists today (checked 2026-12-05)
- A Telegram bot for **staff** only (Settings → Notifications: token, chats; `electron/notify.js`), used by
  automations and summaries.
- Payment reminders to **parents go by email only** (`sendReminders`); many parents have no email or don't read it.
- Students have `parent_phone`, `parent_messenger`, `contract_no`.

### Important: the contract number alone is not safe
Contract numbers follow a pattern (`26-08-` + the next number), so anyone could try 1, 2, 3… and see other
children's debts and names. **Proposal: verify the parent by phone number.** Telegram's "Share my phone
number" button gives the bot the phone number of that Telegram account (Telegram confirms it; the parent cannot
type someone else's).
- **Decided (owner, 2026-12-05): contract number OR phone number** — either one is enough to link:
  - **Phone:** "Share my phone number" → linked to the child whose `parent_phone` matches (compared in one
    format: +374 / 0…, spaces ignored). Safe: Telegram confirms the number.
  - **Contract number:** typed by the parent → linked to the child with that `contract_no`.
- **Risk of the contract-number way (noted for the owner):** numbers are sequential, so a stranger could guess
  one and see a child's first name and debt. Guards that keep it small without changing the rule:
  - few tries per chat (e.g. 3 wrong numbers → locked for 1 h; 10 a day), same answer for "wrong" and "locked";
  - a contract number can link **one chat only**; a second chat trying the same number gets "Please contact
    the club" and the club is alerted (staff bot);
  - every new link is listed for staff («Ծնողները բոտում»: child, how linked, date) and staff can unlink it;
  - the bot shows only the first name, debts and payments — no surname, group, phone or other data.
- If nothing matches: "Please contact the club" (no hint whether the contract exists).
- Rate limit + lock after a few wrong tries; the parent can unlink ("Stop"); staff can unlink a chat.
- Show only what the parent needs: the child's first name, the months owed and the total; no other data.

### A linked chat sticks to its child (owner, 2026-12-05)
Once a Telegram chat is linked to a student, it is **locked to that student**:
- The chat shows only that student **and the student's «Փոխկապակցված անձ»** (related students, e.g.
  siblings — the existing links in the student's «Փոխկապակցված» tab, `student_links`; everyone connected
  through links counts, as `relatedOf` does today).
- Entering another contract number / phone in the same chat does **not** add or switch to another child; the
  bot answers "This chat is already linked. Contact the club to change it."
- Re-linking only by the club: staff unlink the chat in the app (or the parent presses "Stop" and links
  again — still only to a child whose data matches, and the new link replaces the old one, never adds).
- A new sibling appears in the chat automatically once staff link the two students in FC Manager; when a link is
  removed, that student disappears from the chat.
- Stored per chat: the Telegram chat id + the one student it was linked to (atomic save), never a list
  the parent can grow.

### Buttons (owner, 2026-12-05)
The parent talks to the bot with **buttons** (Telegram keyboard under the chat), not by typing commands.
Several children (related students) → the bot first asks which child, or shows each one.
- **«Պարտքեր» / "Debts":** total owed, by month (e.g. «Դեկտեմբեր — 30 000», «Հունվար — 12 500 (½ ամիս)»),
  due date, overdue mark. Nothing owed → "No debt ✔".
- **«Վերջին վճարում» / "Last payment":** **date** of payment, **amount**, **the month(s) it paid for**
  (e.g. «05.12.2026 — 30 000 ֏ — Դեկտեմբեր 2026»; one payment for several months → each month listed);
  ՀԴՄ receipt № when there is one.
- **«Ինչպես վճարել» / "How to pay":** the club's payment details / address / working hours (text from Settings).
- **«Կապ ակումբի հետ» / "Contact the club":** the club's phone.
- Languages: hy (default), en.

### Automatic message after a payment (owner, 2026-12-05) — in the first version
When a payment for a linked child is saved in FC Manager, the bot sends the parent the same text as
"Last payment" right away: «Վճարումը ստացված է՝ 05.12.2026, 30 000 ֏, Դեկտեմբեր 2026 (ՀԴՄ կտրոն № …)»,
plus what is still owed, if anything.
- Sent through the app's existing outbox queue (like emails today): saved together with the payment, so a
  power cut or no internet only delays it, never loses it and never sends it twice.
- No message when a payment is later edited or cancelled (owner, 2026-12-05).
- Only for payments saved after the parent linked the chat; a per-club switch to turn these messages off.

### Later
- **Reminders by Telegram** instead of (or with) email: the existing "Send payment reminders" automation
  gets a Telegram channel → much more read than email.
- **Club announcements:** closures (16 Dec – 15 Jan), schedule changes, to all linked parents or a group.
- **Timetable and attendance** of the child (this month: present / absent).
- Staff side: a "Parents in the bot" list (who is linked, unlink), and a count on the dashboard.
(Online payment in the bot: not planned — online card payments were dropped by the owner.)

### Where the bot runs — decided (owner, 2026-12-05): the client's own bot, not our server
- **Each client has its own bot** (made by the client in Telegram's @BotFather: the club's name and logo, the
  client's token, owned by the client). The token is entered in FC Manager → Settings; it is never sent to our server.
- The bot is run by **FC Manager on the client's main PC**: the app reads the bot's messages (polling — no
  server, no open port) and answers from the live database. Fits the architecture decision (main PC =
  source of truth); **nothing about parents or debts goes to our VPS.**
- Limit: the bot answers only while the main PC is on and online. During a power cut or outage the parents'
  messages wait at Telegram (kept up to 24 h) and are answered when the PC is back; the payment messages
  are queued and sent then.
- Separate from the staff bot (its own token), so parents never reach staff chats and staff alerts never
  reach parents.

### Other notes
- Parents' consent: a short privacy text the first time; the club's agreement with parents should mention it.
- Works on host only (secondary PCs never answer the bot, so no double replies).
- Power cuts: linking a chat is a small atomic save; replies are idempotent (Telegram `update_id` stored
  so nothing is answered twice after a restart).
- New strings hy + en; tests for phone matching (+374 / 0… formats), rate limits, unlinking.

### As built (released in 1.11.5, typed phone in 1.11.6, 2026-12-05)
Design: `docs/superpowers/specs/2026-12-05-bl18-parents-bot-design.md` (main). Owner decisions that changed the
plan above:
- **Linking by phone only.** Contract-number linking was removed after the review: numbers are sequential, so a
  stranger guessing a near number would link a real child.
- The parent **shares** the Telegram number **or types it**; both go through a confirmation showing the matched
  child's **first + last name + parent name** (✅ Այո / ❌ Ոչ). The owner accepted that someone who types a
  parent's number sees those names. Answers after linking show the first name only.
- One number on several families → pick list (with «❌ Ոչ մեկը»). At most 5 typed numbers per chat per 10
  minutes; a pending confirmation expires after 30 minutes.
- No "payment received" message; no Stop button for parents (staff unlink in the app).
- **Debt reminder on the 16th** at 12:00 = a tick in Ծանուցումներ (not an automation); at most once per
  chat/student/month; one send try (waits if the internet isn't back after a power cut); not resent after a restore.
- Club's own bot (@BotFather), token only on the main PC, the staff bot's token is refused. Card host-only.
- Inactive students can't be linked and get "contact the club".
- Follow-ups: BL-19, BL-20, BL-22.

### Open questions for the owner
- ~~Reminders by Telegram in the first version too, or later?~~ Decided: reminder on the 16th (tick), in the first version.

---

## BL-17 · New monthly fee from January 2027 (30 000 → 25 000, non-competition groups)

**Priority:** Done · **Added:** 2026-12-05 · **Status:** DONE — released in FC Manager 1.12.1 (2026-12-09): Settings → Գնացուցակ changes a price from a chosen month, with a preview; 1.12.2 fixed the tab's endless reload. Still to do at the club: the saved price showed 26 000 — set it to 30 000 (from December 2026), then 30 000 → 25 000 from January 2027 · **Size:** small–medium (~3–5 days incl. QA)

### What the client wants
From **January 2027** every student of a **non-competition** group pays **25 000** a month instead of
30 000; a student with a 50% discount pays **12 500** instead of 15 000. Months up to December 2026 stay
at the old price.

### How fees work today (checked in the code, 2026-12-05)
- Each group has a full monthly fee (`groups.monthly_fee`, 30 000 / 35 000) and a flag «Առաջնություն»
  (`groups.championship` = competition team). **Non-competition = championship off** («Ուսումնամարզական»).
- Each student has their **own** fee (`students.monthly_fee`), already discounted: 30 000, 15 000 for 50%,
  0 for free, or a special agreed amount. Their discount category is `students.category`.
- Changing a student's fee today re-prices that student's unpaid months **from the current month on**
  (`repriceMonthly`). The ՀԴՄ receipt prints the **group's** fee × the month's share, then the discount
  (student's fee vs the group's fee) → with group 25 000 and student 12 500 it prints
  «25000.00 × …» and «Զեղչ 50 %» by itself.
- So doing it by hand today means editing every group and every student, and on the right day: done in
  December it would also re-price December's unpaid month at 25 000 (wrong); done in January it is
  ~hundreds of edits with mistakes likely. → a small tool is needed.

### Plan (proposal): «Նոր գին ամսից» — a price change from a chosen month
In Settings → Club (or Groups), admin only (`payments.fee`):
1. **Choose:** from month (2027-01), old fee 30 000 → new fee 25 000, groups (pre-ticked: all
   non-competition groups with fee 30 000; the owner can untick/tick).
2. **Preview** (nothing saved yet), per student:
   - fee 30 000 → 25 000;
   - discounted fees scale by the same ratio (25/30): 15 000 → 12 500 (50%), 22 500 → 18 750 (25%) …;
   - fee 0 (free) stays 0;
   - a **special fee** that is not 30 000 × a discount → listed as "check by hand", not changed;
   - individual («Անհատական») students and competition groups are not touched.
   Excel export of the preview so the accountant can check it.
3. **Save as scheduled:** the change is stored and applied **on the first app start on/after
   1 Jan 2027** (the club is closed 16 Dec – 15 Jan, nobody has to be there): one database transaction
   (power-cut safe: all or nothing, applied once even after a restart), restore point taken just before.
   It sets the groups' fee, the students' fees, and re-prices **unpaid** monthly charges with period
   ≥ 2027-01 only (December and earlier never change).
4. Every change goes in Մատյան («Գնի փոփոխություն 2027-01») and in the student's history.
5. After it: new students in those groups get 25 000 by default; new contracts print 25 000.

### Things to check / edge cases
- **January 2027 is a part month** (closure until 15 Jan) → 25 000 × 0.5 = 12 500, with 50% → 6 250;
  receipt code 85.60 for the closure month stays as today.
- **January already paid ahead at 30 000** (or 15 000): never changed automatically; the preview lists
  them → the club decides (refund / leave as a credit / keep).
- Unpaid January charge created before the change (e.g. pre-billed): re-priced, as long as it was at
  the usual price.
- Automations that set fees (`setFee`) must not undo the new price.
- Secondary PCs: the change runs only on the main PC (source of truth); clients just see the new data.
- Contracts already signed keep their old amount in the document (the club's legal question, not ours).
- Tests: scaling + rounding, special fees left alone, December untouched, paid months untouched,
  power cut in the middle, applied once; QA host + client.

### Quick way if there is no time (fallback, no code)
On the first working day of January (after 1 Jan, before taking payments): change the groups' fee and
each student's fee by hand (Students → fee). The app then re-prices January and later unpaid months.
Slow and easy to get wrong; only if BL-17 is not released in time.

### Open questions for the client
- Exactly which groups: all non-competition («Ուսումնամարզական») groups? Any 35 000 groups affected?
- Students with special agreed fees (not 30 000 / 15 000 / 0): change them, and to what?
- January already paid at the old price: refund, credit, or keep?

---

## BL-16 · Side menu in blocks: «Կառավարում» and «Կարգավորումներ»

**Priority:** Done · **Added:** 2026-12-05 · **Status:** DONE (owner, 2026-12-05) — merged into main (PR #11, branch `bl-16-rest`) · **Size:** small (~1–2 days incl. QA)

### Why
Make the app **look richer / more expensive**: more visible menu items and a clear, grouped menu, so a
client sees at a glance how much the product does (owner, 2026-12-05). The features themselves do
not change.

### What we want
Split the left side menu into two titled blocks (owner's sketch, 2026-12-05):
- **Կառավարում / Management** (top): Սաներ, Հաշվետվություններ, Խմբեր, Հաճախումներ, Դասացուցակ,
  Պայմանագրեր, Անհատական — the same items as today.
- **Կարգավորումներ / Settings** (bottom, above the connection status and the user): menu items
  **Կարգավորումներ**, **Մատյան**, **Ակումբ**, **Ավտոմատացումներ**. Մատյան, Ակումբ and Ավտոմատացումներ are
  today tabs inside Settings (`src/pages/Settings.jsx`: `activity`, `club`, `automations`); they become
  their own menu items and leave the Settings tab bar. The other Settings tabs stay where they are.

### How (notes for the work)
- `src/App.jsx` side menu: `navItems` gets a block for each item; a small block title (muted, small
  caps) above each block. A block with no visible items (permissions) shows no title.
- The three new items use the same permissions as their tabs today (`settings.club`, `settings.log`,
  `settings.automations`) and the same icons (Building2, History, Workflow).
- Old links that open those tabs (`nav('settings', { tab: 'activity' | 'club' | 'automations' })`)
  must open the new pages; the active-item highlight must follow.
- Texts that say "Կարգավորումներ → Ավտոմատացումներ" (e.g. `notify.movedToAutomations`) → just
  "Ավտոմատացումներ".
- New strings (hy + en): block titles «Կառավարում» / "Management", «Կարգավորումներ» / "Settings".
- Check small screens (laptop 768 px high): the menu must scroll, not hide the bottom block.
- QA on the main PC and a secondary PC, with an admin and a limited user.

### Decided
- 2026-12-05 (owner): the first item of the bottom block keeps the name «Կարգավորումներ» (not renamed).

### As built (released 2026-12-05)
- **1.11.5:** the two menu blocks; Մատյան, Ակումբ, Ավտոմատացումներ as menu items; permissions editor groups
  (Settings None / View only / All also switch them); individual student's Տվյալներ tab shows only the
  individual form's fields (plus filled extras).
- **1.11.6** (4 later commits that missed 1.11.5): Settings → «Գնացուցակ» tab (individual lesson prices moved
  there from Ակումբ; «Ամսավճարներ» with Ուսումնամարզական / Առաջնություն as two information-only prices);
  a student opened from Reports goes back to Reports with today's sales reopened.

### Open questions for the owner
- Order of the bottom items: Կարգավորումներ, Մատյան, Ակումբ, Ավտոմատացումներ (as written) — OK? (shipped in this order)

---

## BL-15 · Web version of FC Manager (browser, no install)

**Priority:** P2 (part A) · P3 (part B) · **Added:** 2026-12-05 · **Status:** idea · **Size:** part A medium (~2–3 weeks), part B large (~2–3 months)

### What we want
Use FC Manager from a web browser, without installing the app, in two cases:
- **A. Secondary PCs on the client's network** (no HDM): open `http://<main PC>:<port>` in a browser and
  work exactly like a secondary FC Manager does today. The **main PC stays the source of truth**.
- **B. A client whose main PC has no HDM, with the database on our server**: the client has no main PC at
  all; staff log in to a web page and the client's database lives on the VPS.

### Why it is doable (what the code already has)
- Every screen talks to the data through one call, `window.fc.rpc(method, params)` (94 uses in `src/`),
  and the main PC already answers the same calls over HTTP (`POST /rpc` in `electron/network.js`).
- `electron/service.js` (~150 methods) and `db.js` do not use Electron → they can run in plain Node,
  on the main PC or on the server.
- Request ids (`rid`) already stop double saves when a network call is repeated.

### Part A — browser on the client's network (medium, ~2–3 weeks)
- The main PC also serves the built screens (the same React bundle) next to `/rpc`.
- A small browser version of `window.fc`: `rpc` → `fetch('/rpc')`; desktop-only things hidden in the
  browser (backups, Google Drive, firewall, setup, updates, HDM printing, choosing folders).
- **Login instead of the club access code**: the browser must never keep the client's access code. The
  user signs in with the normal user/password → a session cookie (HttpOnly, expires, logout); roles and
  permissions stay as they are.
- Files: Excel/Word exports and reports become browser downloads; normal (non-fiscal) printing through
  the browser's print dialog. **No ՀԴՄ fiscal receipts from the browser** — those stay on the main PC.
- Plain HTTP on the local network (as the app uses today); HTTPS only if it is opened from outside.
- Settings → a switch "Allow browser access" (off by default), the address to open, and the firewall check.
- Remote staff outside the club: through the VPN item, or later through our server (relay).
- Tests + QA in Chrome/Edge; hy/en for every new text.

### Part B — client database on our server, no main PC (large, ~2–3 months)
**Changes the architecture decision of 2026-12-02** (main PC = source of truth): needs the owner's
decision, only for clients **without HDM** who accept "no internet = no work".
- A headless FC Manager server on the VPS: one process (or one database file) per client, the same
  `service.js`, web screens from part A, HTTPS on `*.cortixsoft.com`.
- Internet-facing security: strong logins, rate limits, optional 2FA, lock-out, audit of logins; each
  client fully separated from the others.
- Our backups of each client's database (hourly + daily, off-site copy), monitoring and alerts; we carry
  the uptime and the children's personal data → privacy agreement with each client.
- Moving a client: desktop → server (upload their database) and back (download it) without losing or
  doubling payments.
- Ties into licences (who may use it, until when), the admin panel (create/stop a client) and the
  "separate codebase per client" and "VPS failover" items, which need the same headless server.
- Every action ~100–200 ms slower than on the local network; no work during internet/router outages.

### Suggested order
1. Part A first: useful at once for existing clients, keeps the current design, and builds the
   browser screens that part B needs.
2. Part B after licences and the encrypted-copies work, starting with one test client.

---

## BL-14 · Server control from the CortixSoft Telegram bot (maintenance buttons)

**Priority:** P3 · **Added:** 2026-12-04 · **Status:** idea · **Size:** medium

### What we want
Run the everyday server maintenance from the existing CortixSoft alert bot instead of opening
SSH: a menu with buttons that shows the state of the server and runs a few safe tools.

### Buttons (first version)
- **Status:** service up/down, version (git commit), uptime, schema version, CPU/RAM, free disk,
  size of the database, of the encrypted copies and of the backups.
- **Clients:** how many online / late / silent right now; open problems; late encrypted copies.
- **Logs:** the last 20 warning/error lines of the service (secrets masked).
- **Backup now:** make a server database backup and report its size.
- **Restart service** and **Deploy latest** (the existing `deploy.sh`: tests, panel build,
  pre-deploy backup, restart, health check) — both behind a confirm button.
- **Disk clean-up preview:** what the retention jobs would delete; run only after confirm.

### Safety rules (must have)
- Answers **only the owner's Telegram user id** (and only in the private chat), never a group or
  anyone who finds the bot. Every other sender gets no reply.
- Dangerous actions (restart, deploy, clean-up) need a **second step**: a confirm button that
  expires after 60 s, plus a fresh 6-digit code from the panel's 2FA app.
- **Fixed menu only**: buttons map to a short list of built-in actions; never a free-text shell
  command, never "run anything".
- No secrets in messages: no tokens, keys, client IPs, passwords; logs are masked.
- Every action is written to the server's audit log (who, what, when, result) and echoed to the chat.
- Rate limit (e.g. 10 actions / 10 min); the bot keeps working if the panel is down, and the
  panel keeps working if Telegram is down.
- Anyone who takes over the owner's Telegram account gets these buttons: turn on Telegram's
  two-step password; keep "deploy" and "restart" behind the 2FA code.

### Notes
- The bot token already lives on the VPS (`/etc/fcm-server/env`); today the bot only sends.
  This adds receiving (long polling, no open port needed) inside the fcm-server process, or a
  small separate service with fewer rights.
- Restart/deploy from inside the service needs a helper (a systemd unit or a sudo rule limited
  to exactly those scripts) so the bot never gets general root.

---

## BL-13 · Put Cloudflare (free plan) in front of *.cortixsoft.com

**Priority:** P3 · **Added:** 2026-12-04 · **Status:** idea, to evaluate · **Size:** small (DNS move + TLS settings)

### What we want
Move the DNS of `cortixsoft.com` to Cloudflare's free plan so the panel and the status-reporting
endpoint get free DDoS protection, free TLS, a hidden VPS IP and optional WAF rules.

### What the free plan gives (checked 2026-12-04, re-check before acting)
- Authoritative DNS, CDN with no bandwidth charge, always-on DDoS protection, Universal SSL.
- ~5 custom WAF rules, 1 rate-limit rule, basic bot protection. Email Routing (forwarding).
- Cloudflare Tunnel and Zero Trust (up to 50 users): could put the panel behind a login, or
  replace opening ports for SSH.
- No SLA, community support only.

### Limits that matter for us
- Universal SSL covers `cortixsoft.com` and `*.cortixsoft.com` one level only (no `a.b.cortixsoft.com`).
- Proxy (orange cloud) is HTTP/HTTPS on standard ports only. SSH and any raw TCP / custom port
  stay DNS-only (grey cloud) or go through a Tunnel. A grey-cloud record still shows the VPS IP.
- 100 MB max request body when proxied (relevant if clients ever upload backups over HTTPS:
  the VPS backup item must use chunks or a grey-cloud host).
- The whole zone must be hosted at Cloudflare (nameserver change); one subdomain alone cannot
  be delegated on the free plan.

### Plan
1. Check how the app reaches the VPS today (telemetry sender: scheme, port, host) and that it
   works through a proxy (HTTPS 443, no pinned certificate).
2. Copy every existing DNS record first (MX, SPF, DKIM, TXT, `panel`, status endpoint, SSH).
3. Switch nameservers at the registrar; set SSL mode **Full (strict)** with a Let's Encrypt or
   Cloudflare Origin certificate on the VPS. Keep SSH DNS-only.
4. Make the VPS firewall accept 80/443 only from Cloudflare IP ranges (origin can't be hit directly).
5. Make the server log the real client IP (`CF-Connecting-IP`) for the alerts / burst logic.
6. Test: panel login with 2FA, Telegram alerts, a client PC reporting through the proxy.
   Rollback = set records to grey cloud.

### Risks
- A Cloudflare outage makes the panel and reporting unreachable (the app keeps working offline, as now).
- Server-side rate limits keyed on IP would see Cloudflare's IPs: use the real-IP header.

---

## BL-12 · CortixSoft credit inside the app

**Priority:** P1 · **Added:** 2026-12-04 · **Status:** BUILT and MERGED 2026-12-10 (app `main` at `f671272`), QA on host + client and code review passed; ships in 1.13.0 (owner, 2026-12-10), not released yet; the installer must be rebuilt first, see BL-37; point 3 live since 1.10.1; point 4 moved to BL-36 · **Size:** small

### What we want
Show that FC Manager is made by CortixSoft (https://cortixsoft.com) in a few quiet places.

### Where (all approved)
1. **Sidebar footer**, always visible: "FC Manager 1.10.0 · by CortixSoft.com".
2. **Login / security-code screen** (`src/components/Auth.jsx`): small "Developed by CortixSoft.com"
   under the form.
3. **"About" card in Settings**, next to the Diagnostics card: **logo**, version, website link,
   support contact, licence / club-agreement note.
4. **Installer and window metadata: moved to BL-36** (owner, 2026-12-10).
5. **Auto-update banner and "What's new" notes**: soft mention such as "Update from CortixSoft".
   (Built in the update card. The app has no "What's new" screen; mention it in the GitHub release notes.)

### Not wanted
- Nothing on printed or exported documents (contracts, reports, group exports): owner said no.

### Notes
- The website link opens in the user's default browser (`shell.openExternal`), not in the app window.
- New UI strings need hy and en in `electron/locales.mjs`; the brand name itself stays as is.
- **Received from the owner (2026-12-04), ready to start when he says so:**
  - Logo: `build/cortixsoft-logo.png` (on this branch), 1024×1024 PNG, transparent background,
    red circle with a white mark. Slightly soft edges (upscaled): fine for icons and the card;
    an SVG redraw would be sharper. Thin red lines vanish below ~32 px, so in small places show
    the "CortixSoft.com" text next to it. No wide (logo + name) variant: set the name as text.
  - Support contact for the About card: email **info@cortixsoft.com**, phone **+374 44 809888**.

---

## BL-11 · Report the database size without the WAL file

**Priority:** P1 · **Added:** 2026-12-04 · **Status:** idea · **Size:** small (bundle with the next app release)

`electron/telemetry/status.js` reports `dbSizeBytes` as the database file **plus** its `-wal`
file. After power cuts the WAL can stay large for hours and then vanish at the next clean start
(FC Pyunik, 2026-12-02 → 12-03: 12.5 MB → 7.8 MB with no data lost), which makes the panel chart
look like data was lost. Report the main file only (optionally the WAL size as a separate number)
so the "sudden drop is worth a call" hint in the panel stays meaningful.

---

## BL-08 · Licence payments (clients paying us)

**Priority:** P2 · **Added:** 2026-12-01 · **Status:** partly done — the panel records payments and packages by hand
(panel v2, 2026-12-04); invoices and licence renewal still to do · **Size:** small

### What we want
A way for clients to pay us for their licences, connected to licence management on the admin
platform, so a payment renews the licence.

### Plan
1. **Invoice + bank transfer (manual).** Clients are companies and usually pay by bank
   transfer against an invoice (they need a tax invoice for their accounting). On the admin
   platform: create the invoice → mark it "paid" when the money arrives → renew the licence in
   one click.
- Online card payments (bank / Idram / Telcell, saved cards) were dropped by the owner on
  2026-12-04: not planned.

### Pricing models to decide
- per client per month, or per year with a discount;
- by size: number of PCs or number of students;
- a client's own custom changes (its own code branch, see the per-client codebase item) charged
  separately — per change or a monthly support fee.

### Rules
- Reminders 14, 7 and 1 days before expiry, in the app and by email / Telegram (to the client, and
  to us on the admin platform).
- **Grace period after expiry** (e.g. 7 days — bank transfers in Armenia can take 1–2 days)
  before the app goes read-only.
- **Never delete data for not paying** — read-only only, unlocked as soon as the payment is in.
- Payment history per client on the admin platform (paid on, amount, invoice, method).
- A payment must never renew a licence twice (same payment ID processed once) — the same
  "no double saves" rule as in the app.

### Before building — ask the accountant
- To sell licences we need a company or a registered sole trader.
- Which tax invoices we must issue (e-invoicing).

---

## BL-07 · Admin platform on our server: see all clients at a glance

**Priority:** P2 · **Added:** 2026-12-01 · **Status:** first version live (2026-12-02, https://panel.cortixsoft.com: clients list, status, errors, Telegram alerts, working hours, login with 2FA); the rest below is still to do · **Size:** medium (grows with the other VPS items)

### What we want
A web page on our VPS (only for us, with login) showing what is happening at every client: their
main PC, connected secondary PCs, licences, database sizes, metrics and stats.

### What it shows
- **Clients list:** client name, licence type (demo / paid), **days until the licence expires**
  (demos and paid ones about to expire highlighted), client's code branch and version installed.
- **Main (host) PC per client:** online / last seen, app version, Windows version, uptime,
  power-cut restarts detected, free disk space, **database size** and its growth over time.
- **Secondary PCs:** how many are connected now / registered, their versions, last seen
  (shows clients stuck on an old version or that can't reach the host).
- **Backups:** last local backup, last VPS backup, size, failures.
- **Errors:** new errors per client (from the log-reporting item), most common errors across clients.
- **Usage stats (counts only):** number of students, groups, payments this month, receipts
  printed, active users — to see which clients really use the app (and demos that are not used).
- **Updates:** which clients have taken a release, which are behind.
- **Support:** remote-support sessions log (from the remote-support item).
- **Alerts to us (Telegram):** host offline for long, backups stopped, disk almost full,
  licence/demo expiring in N days, new error type.

### Design notes
- Data comes from a **heartbeat** the host PC sends every few minutes (same channel as the
  log-reporting item); the host reports its secondary PCs too. Works through power cuts: missed
  heartbeats just show "last seen", queued data is sent when back online.
- **Privacy:** counts and sizes only — no student/parent names, phones, amounts per person.
- **Security:** HTTPS, login with a strong password + 2FA for us, never public.
- Later: other actions from this page (start a support request, push a client's update) — each one
  logged.

### Licence management from the platform (owner asked, 2026-12-01)
- **Create:** new client → client ID, name, type (demo / paid), number of PCs, features, start and
  expiry date → the server signs the licence. The client's data key is created once here (see the
  licence item) and never changes.
- **Renew / extend:** new expiry date (e.g. +1 year); extend a demo by N days; upgrade (more PCs,
  more features). Same client, same data key, so all backups stay readable.
- **Move to a new PC:** when a client's PC dies (it happened to us in 2026-11), release the old PC
  and allow the new one, without a new licence.
- **Suspend / revoke:** e.g. not paid. The app goes read-only (same as an expired demo), data
  is never deleted.
- **History per client:** every licence issued, renewed, changed, who did it and when.
- **Optional later:** payment record per licence (paid on, amount, invoice), reminders to us
  before a licence expires so we contact the client in time.
- **How the new licence reaches the client:** automatically with the next heartbeat when the main
  PC is online; if the client has no internet, we give them a licence code/file to enter by hand.
  Revoking only takes effect when the app next goes online.
- **Offline rule — owner's idea (2026-12-01): 7 days offline, counted by the PC clock, no going
  back in time.**
  - Every successful contact with our server saves the **server's time** ("last online").
    While offline the app counts days on the PC clock from that moment; any successful contact
    (even one minute online) restarts the 7 days.
  - **Rollback protection:** the app keeps the **latest time it has ever seen** (from the PC
    clock, server time and the newest record in the database, e.g. a payment or attendance date),
    stored signed in more than one place (DB + config). If the PC clock is earlier than that,
    time went backwards → the 7 days don't restart; the app asks to go online.
  - Day 4–7: a banner «Միացեք համացանցին» / "Connect to the internet — N days left".
    After day 7: **read-only** (view and export work, no new entries) — never locked out, never
    data deleted. Going online once unlocks immediately.
  - **Power-cut trap to handle:** an old PC with a dead clock battery resets its clock (to 2000s
    or a wrong date) after a power cut. That looks like "going back in time" but is not
    cheating. So a backwards clock must not punish permanently: show "the PC's date is wrong",
    allow fixing the date, and accept once time is again later than the latest time seen, or
    once the app reaches our server. Same for a clock that jumps far forward (wrong year): don't
    expire the licence because of it — ask to go online to confirm.
  - Same rules apply to the 7-day demo.
- **Security — the signing key is the most important secret:** whoever has it can make licences.
  Keep it off the public web server if possible (a separate signing service or hardware key),
  back it up offline, 2FA for platform logins, every licence action logged. Losing it would
  mean every client needs a new licence.

### More for the admin platform (owner chose these, 2026-12-01)
Not wanted: HDM health per client.

**Releases and code**
- **Release control:** upload a build, choose which clients get it; try on one client first, then the
  rest; roll a single client back to its previous version.
- **Per-client code overview:** each client's branch, how far behind core it is, which important core
  fixes it hasn't received yet.
- **Remote settings per client:** turn screens/features on or off, change texts, without a new
  build (cheaper than a code branch for small wishes). Signed by our server, applied by the app.

**Talking to clients**
- **Support requests from the app:** «Հաղորդել խնդրի մասին» / "Report a problem" attaches a
  screenshot and logs (no personal data); we track it (open / in progress / done) with history
  per client.
- **Messages shown in the app:** e.g. maintenance tonight, "what's new", to one client or all.
- **Feature requests per client:** what each client asked for and what we charged (ties to the
  per-client codebase and payments items).

**Our business**
- **Income and clients at a glance:** monthly income, clients per plan, licences expiring this month,
  unpaid invoices, demo → paid conversion.
- **Small client list (CRM):** owner and accountant contacts, phones, contract, notes, call
  history. The registered contacts are also used to verify identity (password recovery below).
- **Demo leads:** who installed a demo, how much they used it, when to call them.

**Safety and health**
- **Security events at clients:** many failed logins, access-code changes, unknown PCs trying to
  connect.
- **Health of the VPS itself:** disk, CPU, HTTPS certificate expiry, and **a backup of the VPS
  itself** to another place — it holds every client's backups, so it must not be a single point
  of failure.
- **Our team accounts with roles:** e.g. support can see clients but not issue licences; every
  action of ours logged.

**Remote actions (only after the client approves)**
- "Back up now", "collect diagnostics", "check the HDM connection" for one client.

---

## BL-06 · Password recovery

**Priority:** P2 · **Added:** 2026-12-01 · **Status:** idea · **Size:** small–medium

### Today
User passwords in the app are stored as scrypt hashes (`electron/auth.js`). An admin can set
another user's password, but if the **only admin** (or every admin) of a client forgets the password,
there is no way back in without editing the database by hand.

### 1. A client's admin lost their password → we help from the admin platform
- On the login screen: «Մոռացել եմ գաղտնաբառը» / "Forgot password" → the app shows a
  **request code** (client ID + this PC + a random one-time number).
- The client calls us / sends it. We **verify identity** using the contacts registered in the
  client list (call the owner on the registered phone) — never just because someone asked.
- The admin platform makes a **one-time reset code**, signed with our key, valid only for that
  client, that PC, that user and that request, for ~30 minutes. Works by phone too (no internet
  needed — power cuts).
- The client enters it and sets a **new password themselves** — we never see or know any password,
  and we cannot read their data with it.
- Logged on both sides (who, when, which user); all other sessions of that user are logged out.
- **Without us:** a printed recovery code shown once when the client is set up (kept by the owner)
  can also reset the admin password.

### 2. We lost the password to our own admin platform
- 2FA on every platform login; **printed recovery codes** made at setup, kept offline.
- At least **two platform admins** who can reset each other.
- Last resort: a command on the VPS over SSH (key only).
- **No password reset by email alone** — whoever gets into that email would control every
  client's licences.

---

## BL-05 · Demo version (7 days)

**Priority:** P3 · **Added:** 2026-12-01 · **Status:** idea · **Size:** small–medium (builds on the licence item)

### What we want
A demo version a new client can install and use for **7 days**, so they can try FC Manager before
buying a licence.

### Design notes
- **A demo is a licence of type `demo`** (same signed licence as the licence item), valid 7 days.
  Converting to paid = entering a full licence; **all data entered during the demo is kept**.
- **Count from the server, not the PC clock.** On first run the app registers with our VPS
  (install ID / machine ID) and the server records the start date and signs the demo licence.
  This stops "change the Windows date" and "uninstall and install again" from restarting the 7
  days. If there is no internet on first run, allow a short grace period, then require it.
- **Clock checks offline:** remember the latest time seen; if the PC clock goes backwards, treat
  the demo as expired (or ask to connect to the internet).
- **When the 7 days end — never lose or lock away their data:** the app opens read-only (view and
  export work, no new entries) with a screen to enter a licence or contact us. Deleting or hiding
  data would make a client angry and lose the sale.
- **Show the days left** in the app (e.g. top bar: «Փորձնական տարբերակ — մնաց 5 օր» / "Demo — 5
  days left"); all new strings in hy and en.
- **HDM fiscal receipts — decided (owner, 2026-12-01):** the demo never prints real fiscal
  receipts (they go to the tax system). HDM works in test mode only, or is blocked.
- **Other limits during the demo — to discuss later with the owner:** VPS backups,
  notifications, updates (allowed or not during the demo); max number of PCs / students.
- **Optional:** a "load sample data" button (made-up groups, students, payments) so the demo looks
  alive before the client enters its own data.
- **We see demos on the server:** who installed, when it expires, whether they used it (from the
  log/heartbeat item) — so we know whom to call before the 7 days end.

---

## BL-04 · A separate codebase per client (tenant) on our server

**Priority:** P3 · **Added:** 2026-12-01 · **Status:** idea · **Size:** medium to set up, ongoing cost per client

### What we want
Each client gets **its own version of the code**, not one shared code for everyone. Clients in Armenia
each want things their own way (screens, receipts, rules, reports), and the differences can be
big. Our server holds each client's code, builds its installer, and serves its updates.

### Design notes
- **Per client on the server:** its own code (repo or branch), its own builds, its own update channel
  (`https://updates.<domain>/<clientId>/` → `latest.yml` + exe + blockmap), its own licence, logs and
  backups. A client only ever receives its own builds.
- **How to keep the cost under control:** with N fully separate copies, every fix (e.g. the HDM
  receipt rule, power-cut safety, security fixes) has to be made N times, and clients drift apart
  until a fix no longer applies cleanly. Recommended shape, still "own code per client":
  - one **core** branch (`main`): database safety, backups, HDM/fiscal, network, updater,
    licence, logging — the parts that must be right for everyone;
  - one **branch per client** (`client/<clientId>`) made from core, where that client's changes live —
    any screen, rule or report can be changed there, as much as the client wants;
  - core fixes are merged into each client branch (tests run per client before its build is
    released); client changes never go back into core unless we choose to.
  - Lighter differences (texts, logo, prices, which screens are shown, receipt wording) can be
    settings instead of code, so not every wish needs its own branch.
- **Database:** each client branch may add its own tables/columns, but migrations must stay
  numbered without clashes (e.g. core uses v1–v999, client migrations use a separate range or
  their own migration table) so a core update never breaks a client's data.
- **Server pieces:** git hosting for the client repos/branches (private), a build step per client
  (Windows build machine or CI runner, since the installer is built for Windows), the per-client
  update folders, and a page listing each client: its branch, version installed, last backup,
  last errors (from the log-reporting item).
- **Example workflow — client 2 asks for a change:** we find it in `client/client2`, change it there,
  test, build client 2's installer, upload it to client 2's update folder → **only client 2's PCs
  update**; every other client stays on its own version and doesn't notice anything. Each client has
  its own version numbers (e.g. `1.9.0-client2.3`) so we always know what each client runs.
- **Release per client:** build → QA for that client → upload to that client's update folder. Asking
  the owner before releasing still applies per client.
- **Open questions:** how many clients before full copies become too costly to maintain; who pays
  for client-specific work; whether a client can later move back onto the plain core version.

---

## BL-03 · Code repo private; updates from a new public releases-only GitHub repo

**Priority:** P2 · **Added:** 2026-12-01 · **Status:** direction changed by the owner 2026-12-09 — NOT our own update server; spec to write · **Size:** small

### Decided (owner, 2026-12-09)
Instead of serving updates from our VPS: make the code repository **private** and create a **new public GitHub
repo only for releases** (installer, `latest.yml`, blockmap). The app keeps using electron-updater's GitHub provider,
now pointed at the releases repo. Open points for the spec:
- **Installed apps look at `cortixsoft/fc-manager`** (old addresses redirect to it). That address must keep serving
  releases until every client PC has moved to the new address — so make the code private by moving it to a *new*
  private repo, or keep `fc-manager` public as the releases repo; do not just flip `fc-manager` to private first
  (old apps could never update again). Release the version pointing at the new repo, wait until all clients show it,
  then switch.
- **Per-client versions (BL-28) are lost with this:** a public releases repo gives every client "latest". Channels or
  "client X → version Y" would need another way (e.g. a small per-client check on our server) — decide in BL-28.
- The history already pushed to the public repo stays readable to anyone who cloned it; making it private only
  protects from now on.
- Release step changes: build in the private repo, then `gh release create` in the releases repo.

*(Original plan below — own update server — superseded.)*

### What we wanted (original, superseded)
The app downloads updates from our VPS instead of GitHub Releases, so the GitHub repository can
be made private.

### Today
`electron/updater.js` uses electron-updater with `build.publish` = GitHub provider
(`arzakanyanprojects/footballclientmanager`), checks every 30 min, downloads in the background,
installs after a 3-minute warning. Releases are published with `gh release create`.

### Design notes
- Switch `build.publish` to the **`generic` provider** with a URL on our server
  (e.g. `https://updates.<domain>/fcmanager/`). The server only has to serve static files:
  `latest.yml`, the `.exe` and its `.blockmap` (HTTPS required).
- Release step: `npm run dist`, then upload those 3 files to the server (upload the exe and
  blockmap first, `latest.yml` **last**, so clients never see a version whose files are missing).
  Keep older versions on the server for rollback.
- **Order matters — do not make the repo private first.** Versions up to 1.8.2 look for updates on
  GitHub. If the repo goes private before they update, they can never update again (someone would
  have to reinstall by hand at the client). Plan:
  1. release a version that points at our server (and keep publishing it on GitHub too);
  2. wait until every client PC shows that version (the log/status reporting item below can confirm);
  3. only then make the repo private.
- Later, with licences: the update server can require a valid licence (per-client token in the
  request header) and offer different channels (stable / test) per client.
- Note: a private repo hides the source on GitHub, but the installed app's JS (in `app.asar`) is
  still readable by anyone with the installer — see the copy-protection caveat in the licence item.
- Power-cut safety: electron-updater already verifies the download hash (sha512 in `latest.yml`)
  before installing; keep it that way.

---

## BL-02 · Background reporting of logs and app errors to our server

**Priority:** Done · **Added:** 2026-12-01 · **Status:** DONE — released in FC Manager 1.10.0 (2026-12-02): queue, scrubber, sender, status every 5 min, Diagnostics card; shows in the panel and Telegram · **Size:** medium

### What we want
A background worker in the app that sends logs and app errors to our VPS, so we see problems at
the clients without someone calling us or sending screenshots.

### Today
Errors only go to `console.error` (e.g. `[backup] failed`, `[restore] failed`, `[host] could not
start LAN server` in `electron/main.js`). In the installed app nobody sees them and they are lost.
There is no log file and no `uncaughtException` / `unhandledRejection` handler.

### Design notes
- **Local log first:** a small logger in the main process writing to a log file in the data folder
  (rotating, e.g. 7 days / a few MB), and catching `uncaughtException`, `unhandledRejection`,
  renderer crashes (`render-process-gone`) and React errors (error boundary → IPC to main).
  Client PCs log too and send through the host or directly.
- **Outbox → send:** entries go into a local queue (like the email/Telegram `outbox`) and a
  background timer sends them in batches to the VPS over HTTPS. If there is no internet (power
  cuts), they wait and are sent later; nothing is lost and nothing blocks the app.
- **What is sent:** time, app version, PC role (host/client), Windows version, level, area
  (`backup`, `hdm`, `network`…), message, stack trace. Plus a small heartbeat (version, last
  backup time, disk space) so we can see which clients are on old versions or stopped backing up.
- **Privacy:** no student/parent names, phones, amounts or receipt contents in logs — strip them or
  send only IDs. Client identity = licence/client ID once licences exist (anonymous install ID until
  then). Settings switch to see what is sent.
- **Server side:** an HTTPS endpoint that stores entries per client, simple page to browse them, and
  alerts (Telegram to us) for new error types or a client whose backups stopped.
- Power-cut safety: the log file is append-only and the queue lives in SQLite, so a cut can lose
  at most the last line, never corrupt the database.

---

## BL-01 · VPS: encrypted client copies

**Priority:** Done · **Added:** 2026-12-01 · **Status:** DONE — server C1–C9 deployed 2026-12-04 (upload, storage,
thinning, alerts, panel section, one-click restore test, Caddy route, master key id set); app K1–K3 in FC Manager
**1.11.0** (encryption, uploader, wiring, real master key pinned), K4 QA 46 PASS + Opus review. **Running for
Pyunik** (panel 2026-12-09: switch on, "Up to date", last copy 10:00, 18 copies · 59.7 MB, restore test 6 Dec).
Open minor: Diagnostics text does not mention copies. **The licence part was split out into BL-33 (owner,
2026-12-09)** — the "What we want" point 2 and the licence design notes below now belong to BL-33.
**Size:** large (crypto + server)

### What we want
1. Each client's app sends its database to our VPS (public IP), **encrypted on the client PC before
   it leaves**. The VPS stores only encrypted files and can never read client data.
2. Apps get **licences** (future). A licence must:
   - stop the app from being copied to another client / PC and used without one;
   - be the thing that **encrypts and decrypts that client's data**, so a backup made under client A's
     licence can only be opened with client A's licence ("matching" licence ↔ data).

### Design notes (to be settled in the spec)
- **Licence file** = client ID, client name, expiry, allowed features, max PCs, signed by our private
  key (e.g. Ed25519). The app checks the signature with a public key built into the app. Only we can
  issue licences.
- **Keys:** each client gets a random data key (AES-256-GCM) once. Backups are encrypted with that key.
  The data key is stored *wrapped* (encrypted) by a secret that comes with the client's licence, so:
  - the right licence → can unwrap the key → can restore; another client's licence → cannot;
  - renewing or upgrading a licence must **not** change the data key (old backups stay readable),
    so the wrapping secret is per client, not per licence file.
- **Losing the licence = losing the backups**, unless there is a recovery path. Decide: a printed
  recovery code kept by the owner, and/or an escrow copy held by us (then we *could* read data —
  privacy trade-off to decide with the owner).
- **Upload:** from a consistent snapshot (same as the restore points), written with
  `safeFile` semantics; the VPS keeps the previous copy until the new one is fully received and its
  checksum verified (power cut mid-upload must never leave the client with no good backup).
  Keep several restore points on the VPS (e.g. hourly × 30 days), not just the latest.
- **Restore:** new PC → install → enter licence → list the client's backups on the VPS → download →
  decrypt → normal restore flow.
- **VPS side:** HTTPS only (domain + Let's Encrypt), auth per client derived from the licence,
  per-client storage quota, SSH by key only, firewall open on 443 only.
- **Copy protection caveat:** the repo is public and Electron JS can be patched, so a licence
  check in the app alone is only a deterrent. Real protection = things that need *our* server
  (VPS backups, notifications, updates) only work with a valid, unrevoked licence.
- **Open questions:**
  - Bind licence to a machine (hardware ID) or only to a client + number of PCs? Hardware binding
    hurts when a PC dies (it happened in 2026-11).
  - Encrypt the live local `fcmanager.db` too? `node:sqlite` has no built-in encryption
    (SQLCipher would mean a different driver) — separate item if wanted.
  - Online licence check how often, and how long the app keeps working offline (power cuts often
    take the internet down too).
  - Where the existing Google Drive copy fits: keep it, or replace it with the VPS.

### Related later items (from the same discussion)
- Email / Telegram notifications and payment reminders run on the VPS so they keep working when
  the client PC is off.
- Read-only owner view (dashboard, debts, attendance) on the VPS.
- Multi-client: one database file per client (see discussion 2026-12-01), VPS keeps each client apart.

---

## Architecture decision (2026-12-02, decided): the client's main PC stays the source of truth

**Decided by the owner.** FC Manager keeps its logic: each client's database lives on that client's **main PC**
(works offline, drives the HDM fiscal printer, power-cut safe). Our VPS is **not** the client's live
database. The VPS is: (1) the admin panel + monitoring of all clients (status, errors, alerts),
(2) the **secondary, encrypted copy** of each client's database (see "VPS: encrypted client backups"),
(3) later licences, updates, support and payments.
Why not "no main PC, everything on the VPS": no internet = no work and no fiscal receipts at the client
(power cuts often take the router down), HDM printing is local to the client's network, every action
would add ~150 ms, all clients would stop together if the VPS fails and the owner would carry all
clients' children's data and uptime, and an "encrypted, we can't read it" backup design would no
longer hold. A full cloud-hosted tier could come much later (needs a safe offline/sync story).

## BL-10 · Remote access for client staff (VPN)

**Priority:** P3 · **Added:** 2026-12-02 · **Status:** idea, test first · **Size:** medium

Staff working remotely run the normal FC Manager app as a secondary computer connected to the
client's main PC through a private network (WireGuard hosted on our VPS).
- One separate WireGuard network per client (client A can never reach client B); one key per person/device;
  a lost phone = revoke its key. Inside the tunnel the app's own protection stays (client access code,
  user login and role permissions).
- Admin panel later: "Add staff device" (QR / config file), "Remove device" (ties into licences).
- Limits: the client's main PC must be on and online; about 150 ms per request through the VPS; the app
  finds the main PC by LAN broadcast, which does not work over a VPN → add a "connect to this address"
  setting for remote staff; the client's Windows firewall must allow the VPN network (one-time setup).
- **First a short experiment:** a test network on the VPS + two computers → does the app work over a
  VPN, how does it feel with the delay.

## BL-09 · VPS as a stand-in main PC (failover)

**Priority:** P3 · **Added:** 2026-12-02 · **Status:** idea (needs the encrypted-backup item) · **Size:** large

If a client's main PC dies, start that client's latest copy on the VPS and let the client's computers connect
to it (HTTPS) until a new main PC is set up. Needs: a headless client server reusing `service.js` +
`network.js`, an HDM/printing path from a front-desk PC, a safe way to move back (no lost or double
payments, receipt numbering), and the key/licence design from the backup item.
