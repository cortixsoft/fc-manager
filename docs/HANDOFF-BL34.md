# BL-34 hand-off (written 2026-12-09, owner switching Anthropic account)

Read this first in a new session. Nothing here contains secrets.

## What BL-34 is
Redesign of the CortixSoft admin panel (https://panel.cortixsoft.com) so it matches the owner-approved dark mockup
EXACTLY: `docs/mockups/bl-34-panel.html` on branch `backlog` of the FC Manager repo (copy at
`C:\Temp\ArzakanyanProjects\bl34-mockup.html`). 14 pages + dashboards on Overview. Full decisions: `docs/BACKLOG.md` BL-34.

## Where the code is
- Server + panel repo: `C:\Temp\ArzakanyanProjects\fcmanager-server` (GitHub `cortixsoft/cortixsoft-server`). Panel = React/Vite in
  `panel/`, API = Fastify in `src/`. Tests `npm test` (about 700), build `npm run build:panel`.
- Plan of phase a: `docs/plan-bl34a.md` in that repo.

## State
- **LIVE on the VPS (deployed 2026-12-09):** `main` at `9dcc8b0` = phase a (sidebar, dark theme, Overview, Clients with PCs,
  Server, Backups, Alerts). Deploy = `ssh cortixsoft-vps 'bash /opt/cortixsoft-server/deploy/deploy.sh'` (runs tests, predeploy DB
  backup, rolls back by itself, health check).
- **Branch `bl-34b-panel` (pushed, NOT merged, NOT deployed):** built and viewed in a browser on demo data:
  foundation (nav in mockup order, audit log table + `/api/admin/audit`, settings store, `registerExtraRoutes` for page modules),
  Overview dashboards (7 charts + stat strip), DNS + Cloudflare (read-only, needs token), Releases + Security,
  Settings (users + roles, connections, alert rules). `docs/release-notes.json` entries older than 1.12.0 were written from
  commit titles: owner should skim them.
- **Wave 3 was running when the account switch started:** Support (Telegram support bot + inbox), Licensing + Payments re-layout,
  DevOps (jobs). Each helper was told to commit WIP and push. Check `git log origin/bl-34b-panel` for "WIP BL-34c ..." commits and
  their final reports; finish what is marked missing.

## Owner decisions already made
- Dark theme, sidebar, worst problem on top, dense tables, read-only for DNS/Cloudflare.
- Mockup first, deploy only after owner OK. Owner said "merge and deploy" for phase a (done). For `bl-34b-panel` ask again before
  merging/deploying (CLAUDE.md rule: ask before merge/version/release).
- Secrets stay in the root-only env file `/etc/cortixsoft-server/env`, NOT in the DB or a panel text box. The Settings page shows the
  exact SSH one-liners.
- Products, Problems, Messages pages stay under "More" in the sidebar (mockup has no page for them).
- Mockup must stay TRUE: the server cannot decrypt client copies; signed licence file / PC binding do not exist (BL-33): show as
  "planned"; restore-to-club needs the FC Manager app: disabled.

## Secrets / external setup status
- Cloudflare read-only API token (Zone Read, Zone Settings Read, DNS Read, Analytics Read, only zone cortixsoft.com, only from the
  VPS address) is ALREADY in `/etc/cortixsoft-server/env` as `CX_CLOUDFLARE_TOKEN` (one line, length 53, perms 600). The deployed
  code does not read it yet; the service picks it up when `bl-34b-panel` is deployed (deploy restarts the service). After deploy,
  open /dns and /cloudflare and confirm real data. Unverified until then: Cloudflare GraphQL analytics on the Free plan, audit-log
  events (needs account audit-log permission, owner has no such option: that box will say "could not check").
- Support bot: owner still has to create a Telegram bot with BotFather and set `CX_SUPPORT_BOT_TOKEN` (hidden-prompt one-liner is on
  the Settings page). Until then the Support page shows "not connected".
- Server env already has `CX_WEB_DOMAIN` set (certificate check works).

## Known follow-ups (not done)
1. `panel/src/pages/Server.jsx` still hard-codes disk 80/92 and certificate 21/7: should read the stored rules (`src/admin/rules.js`).
2. `requireRole('owner')` is only on Settings routes (and Licensing/Payments/DevOps if wave 3 finished): check every owner-only page
   has it on the backend, not only hidden in the nav.
3. Banned IPs table + Unban need a root-side helper (fail2ban-client). Owner has NOT approved widening the root helper.
   DevOps jobs that need new root verbs (reload caddy etc.) are disabled until the owner agrees.
4. Settings "Client copy late after N days" is stored but not used by the alert engine (real rule is 30 min in working hours).
5. Env edits from the Settings one-liners are not tmp+fsync+rename writes (power-cut risk on one line of a root file).
6. Sidebar badges: `areas.support/licensing/payments/devops/releases` in `src/admin/overview.js` are added by the wave 3 helpers; releases
   has none yet.
7. Flaky under load: `test/copies-upload.test.js` can return 429 when many tests run at once; passes alone.
8. Final step before deploy of `bl-34b-panel`: full `npm test`, one Opus review of `git diff main...bl-34b-panel` (auth on every
   new route, no secrets in responses, CSP, soft-failing probes, owner-only enforcement), fix findings, look at every page in the
   browser pane against the mockup, then ask the owner.
9. After deploy: update `docs/BACKLOG.md` (backlog branch) BL-34 phases b/c/d status; commit and push.

## How to run the panel locally with demo data
`npm run seed:demo` (prints paths), `printf 'pw\npw\n' | CX_DB=<demo.db> node src/cli/create-admin.js demo` (password >= min length;
prints recovery codes), start with the printed command (set `CX_CLOUDFLARE_MOCK=1` / `CX_SUPPORT_MOCK=1` to see those pages),
log in at http://127.0.0.1:3000 with a recovery code. Stop with taskkill by port.
