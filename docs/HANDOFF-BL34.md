# BL-34 hand-off (written 2026-12-09, owner switching Anthropic account)

Read this first in a new session. Nothing here contains secrets.

## What BL-34 is
Redesign of the CortixSoft admin panel (https://panel.cortixsoft.com) so it matches the owner-approved dark mockup
EXACTLY: `docs/mockups/bl-34-panel.html` on branch `backlog` of the FC Manager repo (copy at
`C:\Temp\ArzakanyanProjects\bl34-mockup.html`). 14 pages + dashboards on Overview. Full decisions: `docs/BACKLOG.md` BL-34.

## Where the code is
- Server + panel repo: `C:\Temp\ArzakanyanProjects\fcmanager-server` (GitHub `cortixsoft/cortixsoft-server`). Panel = React/Vite in
  `panel/`, API = Fastify in `src/`. Tests `npm test` (about 700+), build `npm run build:panel`.
- Plan of phase a: `docs/plan-bl34a.md` in that repo.
- Everything below is committed AND pushed. Last commit on `bl-34b-panel`: `16b8245`. Working tree clean (a stale uncommitted
  `src/db.js` that would have deleted the devops_jobs migration was reverted to HEAD).

## State
- **LIVE on the VPS (deployed 2026-12-09):** `main` at `9dcc8b0` = phase a (sidebar, dark theme, Overview, Clients with PCs,
  Server, Backups, Alerts). Deploy = `ssh cortixsoft-vps 'bash /opt/cortixsoft-server/deploy/deploy.sh'` (runs tests, predeploy DB
  backup, rolls back by itself, health check).
- **Branch `bl-34b-panel` (pushed, NOT merged, NOT deployed).**
  FINISHED and viewed in a browser on demo data: foundation (nav in mockup order, audit log + `/api/admin/audit`, settings store,
  `registerExtraRoutes`), Overview dashboards (stat strip + 7 charts), DNS + Cloudflare (read-only; mock mode `CX_CLOUDFLARE_MOCK=1`),
  Releases + Security, Settings (users + roles, connections, alert rules). `docs/release-notes.json` entries older than 1.12.0 were
  written from commit titles: owner should skim them.
  **UNFINISHED (backend committed as WIP, no page UI yet):**
  1. Licensing + Payments (`284d5f4`): backend done (`src/admin/licensing.js`, `src/admin/invoices.js`, owner-only billing routes,
     audit rows, migration licence_trial_until/licence_revoked_at, areas.licensing/payments). MISSING: `panel/src/pages/Licensing.jsx`
     (still placeholder), `/licensing/:clubId` page, Payments re-layout to the mockup (+ licensing.css, payments.css), disabled
     "Remind in Telegram" button, "Licence security" box rows tagged "planned (BL-33)". `test/licensing.test.js` has 3 failing
     assertions: wrong test data (Ararat Kids is 12 days from period end but billing's due-soon window is 10 days): fix test data.
  2. Support (`100757d`): backend done (`src/support/bot.js` separate bot with `CX_SUPPORT_BOT_TOKEN`, `src/admin/support.js`, tables
     support_chats / support_messages incl. tg_file_id, alert kind SUPPORT_MESSAGE, areas.support, mock mode `CX_SUPPORT_MOCK=1`,
     `src/main.js` starts/stops the bot). MISSING: `panel/src/pages/Support.jsx` (stub), `panel/src/support.css`, visual check.
     `test/support.test.js` (17 tests) never ran green: helper `club()` does not set NOT NULL `clubs.host_id`.
  3. DevOps (`16b8245`): backend done and tested (19 tests, `src/admin/devops.js`: GET /api/admin/devops, /jobs/:id,
     /thin-preview, POST /run with confirm + typed club name for remove_client, one job at a time, audit `devops.<job>`,
     `devops_jobs` table, stale 'running' cleanup at startup). Jobs built: setup_client (approves the registered club, no code shown),
     restore_test (drill token), restore_download (existing audited bundle route), thin_copies (preview + run), deploy, restart
     (existing maint helper verbs only), remove_client. Refused by the API on purpose: renew_certs, restart caddy, send-back (the
     root helper has no such verbs; `deploy/cortixsoft-maint.sh` NOT edited). MISSING: `panel/src/pages/DevOps.jsx` (stub),
     `panel/src/devops.css`, focus-trap dialogs, build, visual check.
  Full `npm test` and `npm run build:panel` have NOT been run on the whole branch since wave 3.

## Next steps (in order)
1. Fix the 3 licensing tests and the support test helper; run `npm test` (a 429 in `copies-upload.test.js` is a known load flake:
   rerun alone).
2. Build the three missing pages to the mockup (Licensing + Payments, Support, DevOps) against the APIs above; look at each in the
   browser pane at 1400px against `bl34-mockup.html` (demo server: see "How to run" below).
3. Follow-ups: Server.jsx still hard-codes disk 80/92 and certificate 21/7 (should read `src/admin/rules.js`);
   `requireRole('owner')` must be on the BACKEND of every owner-only page (Security, DevOps, Licensing, Payments done in wave 3?
   verify), not only hidden in the nav; sidebar badge for releases is missing.
4. Full test run, ONE Opus review of `git diff main...bl-34b-panel` (auth on every new route, no secrets in responses, CSP, soft-failing
   probes, owner-only enforcement, the root-helper verbs used by DevOps, Telegram bot token handling), fix findings.
5. ASK THE OWNER before merging to main and deploying (CLAUDE.md rule). Deploy restarts the service; then open /dns and /cloudflare
   and confirm real data from Cloudflare.
6. After deploy: update BL-34 phases b/c/d status in `docs/BACKLOG.md` (branch `backlog`), commit and push.

## Owner decisions already made
- Dark theme, sidebar, worst problem on top, dense tables, DNS/Cloudflare read-only.
- Mockup first, deploy only after owner OK. "Merge and deploy" was said for phase a (done). Ask again for `bl-34b-panel`.
- Secrets stay in the root-only env file `/etc/cortixsoft-server/env`, NOT in the DB or a panel text box. The Settings page shows the
  exact SSH one-liners.
- Products, Problems, Messages pages stay under "More" in the sidebar (mockup has no page for them).
- Mockup must stay TRUE: the server cannot decrypt client copies; the signed licence file / PC binding do not exist (BL-33): show as
  "planned"; restore-to-club needs the FC Manager app: disabled.
- Owner has NOT approved widening the root-side maintenance helper (banned-IP list / Unban, reload caddy, renew certs).

## Secrets / external setup status
- Cloudflare read-only API token (Zone Read, Zone Settings Read, DNS Read, Analytics Read; only zone cortixsoft.com; only from the VPS
  address) is ALREADY in `/etc/cortixsoft-server/env` as `CX_CLOUDFLARE_TOKEN` (one line, length 53, perms 600). The deployed code does
  not read it yet. Unverified until deploy: Cloudflare GraphQL analytics on the Free plan; audit-log events need an account
  audit-log permission the owner could not find (that box will say "could not check").
- Support bot: owner still has to create a Telegram bot with BotFather and set `CX_SUPPORT_BOT_TOKEN` (hidden-prompt one-liner is on the
  Settings page). Until then the Support page shows "not connected".
- Server env already has `CX_WEB_DOMAIN` set (certificate check works).

## How to run the panel locally with demo data
`npm run seed:demo` (prints paths), `printf 'pw...\npw...\n' | CX_DB=<demo.db> node src/cli/create-admin.js demo` (password >= min
length; prints recovery codes), start with the printed command (add `CX_CLOUDFLARE_MOCK=1` / `CX_SUPPORT_MOCK=1` to see those pages),
log in at http://127.0.0.1:3000 with a recovery code. Stop with taskkill by port.
