# Licensing and the new installer — design

Date: 2026-12-09 · Backlog: BL-33 (licences), BL-30 (installer), parts of BL-05 (demo), BL-24 (packages), BL-34d (panel Licensing page)
Status: APPROVED by the owner 2026-12-09. Not built yet; next step is the implementation plan.

## Intent and why
FC Manager has no licence today. The owner starts selling to new clubs and needs to (a) give Pyunik a lifetime licence with no
limits, as they have now, and (b) make a licence by hand for each new club, picking exactly the features sold. A licence
must not be usable on another PC as the Main PC if the key or file is copied. The installer must look like a CortixSoft
product and ask for the licence, but updates must never ask for it again.

## Goals
- One licence format covers lifetime, term and demo licences (a lifetime licence is just "valid until: never").
- The owner issues a licence in the panel: club, type, valid until, number of PCs, student limit, and a hand-picked list of
  features. Packages (Start / Pro / Academy, BL-24) only pre-fill the ticks.
- The key carries everything; the app knows the features from the key.
- The licence works on one Main PC only (bound at activation). Secondary PCs need no key.
- Power cuts, a day or a week without internet, and a dead PC must never lock a club out or lose data.
- Updates and reinstalls over an existing install never ask for the key.

## Non-goals
- Not a way to stop a determined cracker (disk clone, patched app). Only copying the key or file to another PC is blocked.
- Payments (BL-08), prices and package content (BL-24), the 7-day demo logic (BL-05): out of scope here; the licence format
  just supports type `demo`.
- Tying the licence to the club's data encryption key (BL-33 original idea): later, not in this design.
- No hardware binding of Secondary PCs.

## Anti-goals (a failure even if it works)
- A club stops working or loses data because of an expired, wrong or unreachable licence.
- Pyunik loses anything on the day enforcement starts.

## Constraints
- Server repo `fcmanager-server` (VPS, panel); the signing private key lives only on the VPS and never leaves it.
- Every file write must survive a power cut (`electron/safeFile.js`: tmp + fsync + rename).
- Every new UI string needs hy and en in `electron/locales.mjs`.
- Extend the existing Features mechanism (`src/features.js`, `electron/service.js`, club setting `feature_<id>`, `FEATURE_OFF`
  refusal on the host); a locked feature has a state "not in your licence" distinct from "turned off by admin".
- Installer is electron-builder NSIS (`package.json` build.nsis, currently plain: folder choice + desktop shortcut).

## Approaches considered
Delivery and binding of the licence:
- **A. Paste a signed key, verify offline only.** Simple, but copyable and a cancelled key is not noticed.
- **B. Activation code + server-delivered file.** Renewals automatic, but the key does not carry the features.
- **C. Hardware binding on every PC.** Strong, but breaks on PC replacement / Windows reinstall and does not fit secondary PCs.
- **Chosen by the owner: signed self-contained key (A) + binding of the Main PC through online activation, with an offline
  fallback (machine code → licence file issued by hand).** The key being pasted at install and carrying the features was the
  owner's wish; binding to one Main PC answers "the key file must not work on another PC".

## The design

### 1. The key and the activation file
- **Licence key** (made in the panel, pasted at install): text = base64url(JSON payload) + "." + signature, shown in groups
  for pasting. Payload: licence id, club id and name, type (`lifetime` | `term` | `demo`), `valid_until` (null = never),
  `max_pcs` (null = unlimited), `max_students` (null = unlimited), `features` (list of feature ids, or `"*"` = all,
  including features added in future), issued-at.
- **Pyunik:** type `lifetime`, `valid_until` null, limits null, `features: "*"`. (Owner decided: all future features.)
- **Signature:** ECDSA P-256 (my call: the installer must verify it from PowerShell, and Windows PowerShell 5.1 has no
  Ed25519; Node verifies P-256 natively). The app and installer carry only the public key.
- **Activation:** on the first start of a Main PC the app sends key + machine ID (Windows MachineGuid) to the server over
  HTTPS. The server records "licence → this machine" and returns a signed **activation file** = the payload + machine ID +
  activation date. The app verifies the signature and that the machine ID equals this PC at **every start**, offline.
  A copied activation file fails on another PC; the same key on a second PC is refused by the server.
- **Offline fallback:** the app/installer shows a machine code; the owner types it in the panel (Licence → Issue offline) and
  sends the signed activation file by email; the club imports it (installer or Settings → Licence). Same file as online.
- **Moving the Main PC:** panel action **Reset activation** (confirm + audit log); the club pastes the key on the new PC.
  Restoring a backup onto a new PC does not bring the licence: the licence file is kept in `userData`, outside the data
  folder, and is not part of backups or encrypted copies.
- **Storage:** a file in `userData` next to the config, written with `safeFile.js`. Not the registry (no protection gain,
  worse power-cut behaviour, awkward per-user/per-machine split). The installer writes the pasted key to a "pending licence"
  file; on first start the app verifies it, activates, stores the safe licence file, deletes the pending file. A bad key
  opens Settings → Licence instead of failing silently.

### 2. Enforcement in the app
- The Main PC checks the licence at every start and the Features tab reads it: a feature not in `features` is **locked**
  (visible, "not in your licence"), different from "off by admin". Core modules (students, payments, attendance, reports) are
  never locked; only sellable modules are, so a licence mistake cannot stop a club.
- Locked features are refused on the host (extend the `FEATURE_OFF` refusal), so a secondary PC cannot get around them.
- `max_pcs` / `max_students`: the Main PC refuses extra secondary PCs / new active students beyond the limit with a clear message.
- Online check whenever internet is there (at least every few days): picks up renewed or upgraded licences automatically
  (new activation file), and cancelled licences. Settings → Licence also takes a pasted new key (upgrades, renewals).
- The app remembers the latest date it has seen; a clock that goes backwards counts as expired.
- Term licence past its end, or a very long time without any online check (my proposal: 30 days, owner to set): warn first,
  then open **read-only**. Never delete, never lock data away. A day or a week offline never affects a club.
- Secondary PCs get the licence state from the Main PC over the existing host/client link.

### 3. Panel (server repo, replaces the "coming soon" Licensing page)
- Issue: client, type, valid until, PCs, students, package preset (fills ticks), feature ticks from the one feature catalogue
  (ids shared with `src/features.js`). Packages are presets only; a licence stores the explicit list, so changing a package
  later never changes licences already sold.
- Per club: status, valid until, PCs used/allowed, activated on which machine (name + date), last online check.
- Actions: Issue / Renew / Edit features / Extend / Revoke / Reset activation / Issue offline file. Each asks to confirm and
  is written to the audit log.
- Revoked or edited licences reach the app through the online check.

### 4. The new installer (electron-builder NSIS, custom pages in `installer.nsh`, images in `build/`)
```
Welcome (CortixSoft look: logo, colours, publisher, website, support)
  -> What is this PC?   ( ) Main PC    ( ) Secondary PC (a Main PC already exists)
  Main PC:      ( ) I have a licence  [paste key]  — checked before it continues     ( ) Try free for 7 days
  Secondary PC: no key. The installer looks for the Main PC; Next stays disabled until it is found.
  -> Folder -> Install -> Finish (start FC Manager)
```
- **Key check in the installer:** signature, club, not expired, features/limits shown ("Licensed to: …"); with internet it also
  asks the server (cancelled, already activated elsewhere). A wrong, mistyped or expired key does not install. It is a
  convenience: the app re-checks at every start.
- **Secondary PC, finding the Main PC (owner's rule: not found = cannot install):** (1) automatic: the same UDP broadcast ping
  the app uses (port 47801, `electron/network.js`) sent from PowerShell, with Retry; (2) manual: type the Main PC's name or
  IP and the installer checks it directly (TCP to the host port, answer must be an FC Manager host). If neither works, Next is
  disabled with a message ("Main PC not found: turn it on and check the network"); the only ways forward are to find it or
  cancel. The found address is handed to the app so the first run opens pointed at it. The access key / join stays in the
  app on first run (the installer does not ask for it).
- **Updates:** auto-updates run silently and show no pages; a reinstall over an existing install finds the saved licence /
  config and skips the role and key pages.
- **Client-ready installer (BL-28):** when built for one club the key is inside and the page is filled in or skipped.
- Texts in hy and en (installer language = Windows language or a choice on the first page).

### 5. Rollout (protects Pyunik)
1. Release A: accepts and shows licences, activation, Settings → Licence, installer; **does not enforce yet**.
2. Issue Pyunik's lifetime licence in the panel; the club's Main PC activates it (online, or the offline file).
3. Release B: enforcement on. Only after the owner says so (CLAUDE.md: ask before releasing).

## Decided by the owner
Lifetime-with-no-limits licence for Pyunik including all future features; hand-picked features per new licence; key made in
the panel and pasted at install and already carrying the features; updates never ask; installer asks Main vs Secondary and a
Secondary needs no key; a Secondary cannot install if the Main PC is not found; licence file must not work on another PC as
Main; online activation with an offline fallback.

## My calls (owner can change)
ECDSA P-256 signatures; file in `userData` not the registry; licence excluded from backups; manual name/IP as a second way to
find the Main PC; 30 days offline before read-only; locked features visible with "not in your licence"; core modules never
locked; Settings → Licence page for pasting a new key; non-enforcing release first.

## Still open
- Wrong / expired key at the installer: stop completely, or offer "install as 7-day demo instead"? (owner not answered yet;
  default: stop completely, with a contact link.)
- Final hy/en names for the "Try free for 7 days" and "I have a licence" choices.
- Whether a Reset activation should be self-service for the club later (default: only the owner, in the panel).

## Left to the builder
Exact key encoding and grouping; the PowerShell code for UDP ping and ECDSA verification in NSIS (if verifying in PowerShell
proves unreliable, the installer only checks the key's shape and the app verifies at first start); machine-ID details and
tolerance for hardware changes; the panel's server API and tables; tests (licence verify, activation mismatch, clock
rollback, read-only mode, power-cut safe writes); the split of work between the app repo and `fcmanager-server`.
