# BL-29 Plan 5 — Deploy: wildcard host, bundle install, hash watch, DNS move Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Everything needed to switch BL-29 on for real: the server repo can serve `https://<client>.cortixsoft.com`
with one wildcard certificate, install a web-reports bundle safely, and alert us if served files change; plus the
owner's runbook for the DNS move and the go-live.

**Architecture:** Repo-side only in Tasks 1–3 (server repo `deploy/`, `tools/`, `src/web/`). Task 4 is the live
runbook and is done **only with the owner, step by step** (CLAUDE.md: production deploys and the name-server switch
need the owner's explicit OK at that time).

**Tech Stack:** Caddy 2 with the `caddy-dns/cloudflare` module (built with `xcaddy`), bash, Node 24 (server).

**Spec:** `docs/superpowers/specs/2026-12-07-bl29-web-reports-design.md` (risks: bundle hashes, hourly check);
`docs/superpowers/specs/2026-12-07-cloudflare-dns-move.md` (DNS move, record table).

## Global Constraints

- Server repo `C:\Temp\ArzakanyanProjects\fcmanager-server`, branch `bl-29-web-reports`; `npm test` must pass.
- Server env names (as built, `src/main.js`): `CX_WEB_DOMAIN` (unset = web off), `CX_WEB_BUNDLES` (default
  `web-bundles/` next to the DB), `CX_WEB_EXTRACTS_DIR` (default `web-extracts/` next to the DB). On the VPS the DB is
  `/var/lib/cortixsoft-server/cortixsoft.db`, so the dirs are `/var/lib/cortixsoft-server/web-bundles` and
  `/var/lib/cortixsoft-server/web-extracts`, owner `cortixsoft`, mode 700.
- Bundle layout: `<bundles>/<REPORT_API>/{index.html, updating.html, favicon.ico, assets/*}`; the release zip
  `web-reports-<version>.zip` + `web-reports-<version>.sha256.json` come from FC Manager `npm run build:web`.
  Old bundle folders are **kept** (clubs on an older app version still need them).
- Body caps in Caddy: club hosts 64 KiB (all their POSTs are small); `api.*` `PUT /v1/web/extract/*` up to the
  server's 50 MiB + 1 MiB → Caddy cap 60MB.
- The Cloudflare API token (Zone:DNS:Edit on cortixsoft.com only) is typed by the owner into
  `/etc/caddy/cortixsoft.env` himself; it never passes through Claude.
- Every write on the VPS is atomic (tmp dir + rename); no step deletes club data.

## Review Focus

1. A half-copied bundle served after a power cut during install → install into a temp dir, verify every hash, then
   one `rename`; the server only sees complete folders (test in Task 2).
2. A wildcard block that also catches `panel.` / `api.` → explicit host blocks first; Caddy picks the most specific
   site; check with `caddy adapt` in Task 1.
3. The hash watcher alerting every hour forever for one known change, or silently passing when the hash list is missing
   → one alert per change per day; a missing list is itself an alert (Task 3).
4. The DNS move dropping mail records → the runbook compares the full GoDaddy list line by line before the switch.
5. Turning the web on (`CX_WEB_DOMAIN`) before a bundle is installed → the server already shows `updating.html`
   and alerts once a day; the runbook installs the bundle first.

---

### Task 1: Caddy — wildcard club hosts + extract upload route

**Files:** Modify `deploy/Caddyfile`, `deploy/install.sh` (create the two web dirs, write the env names into
`/etc/cortixsoft-server/env` only when missing — never overwrite), `deploy/README.md` (new section "Web reports
(BL-29)": build Caddy with `xcaddy build --with github.com/caddy-dns/cloudflare`, where the token goes, env names).

- `*.{$DOMAIN}` site: `tls { dns cloudflare {env.CLOUDFLARE_API_TOKEN} }`, `import cx_headers` (but no
  `X-Frame-Options` clash with the server's CSP — keep it), `request_body max_size 64KiB`, `reverse_proxy
  127.0.0.1:3000` for everything (the server's host gate decides what exists). `panel.` and `api.` blocks stay as
  they are and also move to the wildcard certificate (one `tls` snippet).
- `api.{$DOMAIN}`: new matcher `@webextract path /v1/web/extract/*` with `max_size 60MB` and the same long transport
  timeouts as `/v1/copies`.
- [ ] Step 1: Test `tests/caddyfile.test.js` (server repo, node:test): parse the Caddyfile text and assert the
  wildcard block exists with the dns cloudflare tls and 64KiB cap, `@webextract` 60MB exists, panel/api blocks
  unchanged otherwise. If `caddy` is installed locally also run `caddy adapt` (skip otherwise, say so).
- [ ] Step 2–4: RED, implement, GREEN; `npm test`.
- [ ] Step 5: Commit + push.

### Task 2: Bundle install script

**Files:** Create `deploy/install-web-bundle.sh` (run as fcadmin with sudo for the final move), test
`test/install-web-bundle.test.js` (runs the script in bash against temp dirs when bash is available; skip on a
machine without bash).

- Usage: `install-web-bundle.sh <zip> <sha256.json>`; unzip to `<bundles>/.tmp-<random>/`; verify every file in the
  list (and no extra file) with `sha256sum`; read `<REPORT_API>` from the zip's single top folder; if
  `<bundles>/<REPORT_API>` exists and is identical → "already installed", exit 0; if it exists and differs → move it
  to `<bundles>/.old-<REPORT_API>-<UTC>` first; then `mv` the temp dir into place; copy the `.sha256.json` to
  `<bundles>/<REPORT_API>.sha256.json` (atomic: write tmp + `mv`); `chown -R cortixsoft:cortixsoft`, dirs 750 /
  files 640; `sync`.
- [ ] Steps: failing test (good zip installs; a tampered file → refused, nothing changed; re-install → no-op; an
  older folder stays) → implement → pass → commit + push.

### Task 3: Hourly hash watch of served bundles

**Files:** Create `src/web/bundleWatch.js`; modify `src/jobs.js` (or wherever the nightly job is scheduled —
grep) to run it hourly; test `test/web-bundle-watch.test.js`.

- For every `<bundles>/<N>/` folder: read `<bundles>/<N>.sha256.json`; compare every file (missing, extra, changed);
  a missing list → alert. Telegram text: `CortixSoft server: web bundle <N> differs from its release hashes
  (<k> files)` — no file contents. One alert per bundle per UTC day; reading errors logged, never thrown.
- [ ] Steps: failing tests (clean → no alert; changed / missing / extra file → one alert; second run same day → no
  second alert; missing list → alert) → implement → pass → `npm test` → commit + push.

### Task 4: Go-live runbook (owner present for every live step)

**Files:** Create `deploy/WEB-GO-LIVE.md` (server repo), linking the DNS explainer (copy it into the server repo's
`docs/` so the VPS-side runbook is self-contained).

Order (each live step needs the owner's OK at that moment):
1. Owner: Cloudflare account, add zone `cortixsoft.com` (free), copy the records by the table in the DNS doc, compare
   with GoDaddy's full list line by line, then **owner switches the name servers at GoDaddy**. Wait until
   `dig NS cortixsoft.com` shows Cloudflare; check website, mail (send + receive), panel, api.
2. Owner: create the API token (Zone:DNS:Edit, this zone only), puts it in `/etc/caddy/cortixsoft.env` himself.
3. Claude (with OK): build Caddy with the module, install it, `caddy validate`, reload; check `panel.` and `api.`
   still work; wildcard cert obtained (journal).
4. Claude (with OK): merge + deploy the server branch (`deploy.sh`), env `CX_WEB_DOMAIN=cortixsoft.com`, install the
   bundle from the FC Manager release, check `https://<club>.cortixsoft.com/` returns the login page with the CSP.
5. Owner: set the club's web address in the panel (Web reports page), release the FC Manager version (owner's own
   approval: version bump, installer, release), tick a test web user, walk the invite → login → reports flow.
- [ ] Steps: write the runbook; a test that every command block in it uses only paths and env names that exist in
  the repo (grep check); commit + push.

---

Done means: Tasks 1–3 merged-ready on the server branch with tests; the runbook committed. Nothing changed on the VPS,
at GoDaddy or at Cloudflare until the owner says go.

## Result (2026-12-08)

Tasks 1–4 done in the server repo (e673183, efaac4b, f1e702b, 23caa99) with a review: only `*.<domain>` uses the
Cloudflare DNS challenge (panel/api keep normal certificates; Caddy held with apt-mark), bundles live in
/srv/cortixsoft-web-bundles (root:cortixsoft, service read-only), updating page comes from the highest installed
bundle, bundle install is verified + atomic, hourly hash watch. Nothing live was changed. The bash install tests skip on
Windows — run them on the VPS / Linux before go-live.
