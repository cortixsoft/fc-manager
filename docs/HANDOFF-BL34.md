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
- Everything below is committed AND pushed. Last commit on `bl-34b-panel`: `6dc8fd2`. Working tree clean.

## State
- **LIVE on the VPS (deployed 2026-12-09):** `main` at `9dcc8b0` = phase a (sidebar, dark theme, Overview, Clients with PCs,
  Server, Backups, Alerts). Deploy = `ssh cortixsoft-vps 'bash /opt/cortixsoft-server/deploy/deploy.sh'` (runs tests, predeploy DB
  backup, rolls back by itself, health check).
- **Branch `bl-34b-panel` (pushed, NOT merged, NOT deployed).**
  FINISHED and viewed in a browser on demo data: foundation (nav in mockup order, audit log + `/api/admin/audit`, settings store,
  `registerExtraRoutes`), Overview dashboards (stat strip + 7 charts), DNS + Cloudflare (read-only; mock mode `CX_CLOUDFLARE_MOCK=1`),
  Releases + Security, Settings (users + roles, connections, alert rules). `docs/release-notes.json` entries older than 1.12.0 were
  written from commit titles: owner should skim them.
  **UPDATE 2026-12-09: MERGED to main (`e384b6a`) and DEPLOYED on the owner's OK. Healthy, 763/763 tests on the VPS.**
  Last commit on `bl-34b-panel`: `6dc8fd2`. `npm test` 763 tests, 761 pass, 0 fail, 2 skipped; `npm run build:panel` OK.
  Done in this session:
  - `edffcc9` duplicate `devops_jobs` migration removed (every fresh DB failed to open); licensing + support test data fixed.
  - `1be8192` Support + DevOps pages, `9675c13` Licensing (+ `/licensing/<club>`) + Payments re-layout. All four looked at in the
    browser at 1400px on demo data: match the mockup; DevOps dialog focus trap / Esc / typed name checked; a double click on
    Support Send stores one message.
  - `2f72504` Security + `/api/admin/audit` owner-only on the server; `/api/admin/server` returns the stored thresholds and
    Server.jsx uses them. `5920f7e` Releases sidebar badge (`areas.releases`).
  - Opus review of `main...bl-34b-panel` done. Fixed: B1 `1f916bd` (owner decision "all risky ones"): support role gets 403 on club
    remove/restore/purge, copies on/off + unprotect, backup bundle download, restore-test tokens, GET packages/payments; club data
    without billing/payments for support; Overview without licensing/payments/devops areas for support; login history only their
    own. Products stays open (no money in it). Panel hides those controls (`panel/src/role.js`).
    `6dc8fd2`: S1 trial extend idempotent (STALE), S2 support requestId + "sending" claim (new migration at the end), S3 a bad
    Telegram update is skipped, S4 DNS 10 s overall deadline, S5 a licensing error does not break the Overview, N4 role required on
    new users, N5 2FA state reads totp_last_counter.
  Review nits left as they are (by design or harmless): N1 devops job row / action / finish are separate commits (power cut can
  mark a finished job "interrupted"), N2 dropStale message wording, N3 two restore-test tokens on a double click, N6 no warning if
  the support bot token equals the maintenance bot token (both bots would fail with 409), N7 a PC reporting a bogus high version
  marks every club behind, N8 audit row written after the action's commit.
  Before deploying: if the VPS ever ran a WIP commit of this branch, check `PRAGMA user_version` (main = 18, branch = 26).

## Next steps (in order)
1. ASK THE OWNER before merging `bl-34b-panel` to main and deploying (CLAUDE.md rule). Deploy restarts the service; then open /dns
   and /cloudflare and confirm real data from Cloudflare; open /support (shows "not connected" until `CX_SUPPORT_BOT_TOKEN` is set).
2. After deploy: update BL-34 phases b/c/d status in `docs/BACKLOG.md` (branch `backlog`), commit and push.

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
