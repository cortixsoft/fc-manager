# Moving cortixsoft.com DNS to Cloudflare — explainer for the owner

Date: 2026-12-07. Status: **plan only. Nothing has been changed.**
Related: BL-29 (client web reports), BL-13 (Cloudflare in front of `*.cortixsoft.com`).

## 1. Why we do this

Each client club gets its own address, for example `fcpyunik.cortixsoft.com`.
We want **one** certificate that covers all of them: `*.cortixsoft.com`.
A new club then needs no new certificate, no waiting, no extra work.

A wildcard certificate can only be issued with a "DNS challenge".
The server must add a short temporary record to our DNS to prove we own the domain.
For that, our DNS provider needs a **DNS API** that the server can call.

- GoDaddy's DNS API is limited to large accounts. Ours does not qualify.
- Cloudflare's DNS API is free, and Caddy (our web server) supports it.

So we move **only the DNS hosting** to Cloudflare (free plan). Nothing else.

## 2. What changes, and what does NOT

| Stays exactly as now | Changes |
|---|---|
| Domain is registered and paid at **GoDaddy** | The **name servers** at GoDaddy (ns71/ns72.domaincontrol.com) are replaced by two Cloudflare name servers |
| Website `www.cortixsoft.com` stays on **Vercel** | The place where DNS records are edited moves from GoDaddy to Cloudflare |
| Company mail stays on **Zoho** (free plan) | |
| `panel` and `api` stay on our **VPS** (2.58.32.119) | |
| Renewal, billing, domain lock stay at GoDaddy | |

Cloudflare is not the registrar. We do not transfer the domain.

## 3. What exists today (public DNS, looked up 2026-12-07, read-only)

Name servers: `ns71.domaincontrol.com`, `ns72.domaincontrol.com` (GoDaddy).
DNSSEC: **not enabled** (no DS record at `.com`). Good — nothing to switch off.
CAA: none.

| Name | Type | Value | Used for |
|---|---|---|---|
| `cortixsoft.com` | A | `216.150.1.1` | Website (Vercel) |
| `www` | CNAME | `8912f366d8a4367b.vercel-dns-016.com` | Website (Vercel) |
| `cortixsoft.com` | MX | `10 mx.zoho.com` | Mail (Zoho) |
| `cortixsoft.com` | MX | `20 mx2.zoho.com` | Mail (Zoho) |
| `cortixsoft.com` | MX | `50 mx3.zoho.com` | Mail (Zoho) |
| `cortixsoft.com` | TXT | `zoho-verification=zb43814797.zmverify.zoho.com` | Zoho domain check |
| `cortixsoft.com` | TXT | `v=spf1 include:dc-8e814c8572._spfm.cortixsoft.com ~all` | Mail sender rule (SPF) — **see warning below** |
| `dc-8e814c8572._spfm` | TXT | `v=spf1 include:zohomail.com ~all` | GoDaddy-managed SPF helper — **see warning below** |
| `zmail._domainkey` | TXT | `v=DKIM1; k=rsa; p=MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQCBNfyet3E9NHMvTTaTKsmgRGMReHKboJZ0p2EBkjzlxA5ej+T2u9VIuzr2w8DekdPWXEGao2/qM1X3sJ/RduWLlBIJpMPtrXpecAcfXB1DutFubdVs3TWPdnEh26LdxOSc5pajsZSp5Ujs7WOfor5nM4I6/ywV9wPIbudg4+FfjwIDAQAB` | Mail signature (Zoho DKIM) |
| `_dmarc` | TXT | `v=DMARC1; p=quarantine; adkim=r; aspf=r; rua=mailto:dmarc_rua@onsecureserver.net;` | Mail policy (DMARC) |
| `panel` | A | `2.58.32.119` | Panel (VPS, Caddy) |
| `api` | A | `2.58.32.119` | App status reporting (VPS, Caddy) |

Looked up and found **empty**: AAAA (IPv6) on all names, `mail`, `fcpyunik`, `test`, `zb`, `autodiscover`, `imap`, `smtp`, `_acme-challenge`, `zoho._domainkey`, `default._domainkey`.

Limits of this list: public lookups can only check names we guess.
A record with an unusual name (for example a verification record for another service) would not show up.
**The GoDaddy DNS page is the full list**, so at the copy step the owner (or we, on screen together) read it once and compare line by line.
Cloudflare also offers to "scan and import" records; it is a helpful start but misses things. We never trust it alone.

### Two things we noticed

1. **The SPF record is indirect.** GoDaddy's "SPF management" wrote the main SPF as a pointer to `dc-8e814c8572._spfm.cortixsoft.com`, which in turn points to Zoho.
   After the move GoDaddy no longer manages this. In Cloudflare we create one plain record instead:
   `v=spf1 include:zohomail.com ~all`
   and we do **not** copy the `dc-…_spfm` helper. Same result, one record fewer to break.
   (If Zoho's admin console shows a different include for our data centre, e.g. `zoho.eu`, we use what Zoho shows.)
2. **DMARC reports go to a GoDaddy mailbox** (`onsecureserver.net`). After the move nobody reads them. Not harmful.
   We can keep it as is, or point `rua=` to our own Zoho address. Owner's choice; not required for the move.

## 4. Table: current records → what we create in Cloudflare

Proxy column: **DNS only** = grey cloud (Cloudflare only answers DNS, traffic goes straight to the target, exactly as today).

| Current record at GoDaddy | Create in Cloudflare | Proxy |
|---|---|---|
| A `@` → `216.150.1.1` | A `@` → `216.150.1.1` | DNS only |
| CNAME `www` → `8912f366d8a4367b.vercel-dns-016.com` | CNAME `www` → same | DNS only |
| MX `@` 10 `mx.zoho.com` | MX `@` 10 `mx.zoho.com` | n/a (mail is never proxied) |
| MX `@` 20 `mx2.zoho.com` | MX `@` 20 `mx2.zoho.com` | n/a |
| MX `@` 50 `mx3.zoho.com` | MX `@` 50 `mx3.zoho.com` | n/a |
| TXT `@` `zoho-verification=zb43814797.zmverify.zoho.com` | same | n/a |
| TXT `@` `v=spf1 include:dc-8e814c8572._spfm…` | TXT `@` `v=spf1 include:zohomail.com ~all` (plain, see above) | n/a |
| TXT `dc-8e814c8572._spfm` | **not copied** (GoDaddy helper, no longer needed) | — |
| TXT `zmail._domainkey` (DKIM) | same, value copied **exactly, one piece, no added spaces or quotes** | n/a |
| TXT `_dmarc` | same (or `rua` changed, see above) | n/a |
| A `panel` → `2.58.32.119` | A `panel` → `2.58.32.119` | DNS only |
| A `api` → `2.58.32.119` | A `api` → `2.58.32.119` | DNS only |
| any other line found on the GoDaddy page | decided together, one by one | — |
| *(new, later, after the move is verified)* | A `*` → `2.58.32.119` (wildcard for `<client>.cortixsoft.com`) | DNS only at first |

Notes:
- The apex and `www` Vercel records are the ones shown today. Vercel's project page shows the values it wants; we compare with it before the switch.
- Cloudflare gives every record the TTL "Auto". Fine.
- GoDaddy's own default records (parking, `_domainconnect`, etc.) are not copied unless the GoDaddy page shows we use them.

## 5. Step-by-step plan

Timing: this happens at the **deploy step of BL-29**, weeks away.
The owner confirms the day and hour before we start. Best time: a quiet moment, not during a match day or payroll.
Nothing in this document is done until then.

**A. Prepare (no risk — nothing live changes)**
1. Owner creates a free Cloudflare account (own email, own password, 2-step login on). We never see the password.
2. Owner adds the site `cortixsoft.com`, plan **Free**. Cloudflare scans the current records.
3. Owner and Claude go through the GoDaddy DNS page and the Cloudflare list line by line against the table in section 4. Missing → add. Extra or wrong → fix.
   All records `www`, apex, `panel`, `api` are set to **DNS only (grey cloud)**. Mail records cannot be proxied anyway.
4. Lower the TTL of the GoDaddy records to the minimum (e.g. 600 s or less) a day before, so a rollback is fast. (Current TTLs are 600 s to 1 h; the NS record itself is 1 h.)
5. Check that Cloudflare answers correctly **before** the switch: ask Cloudflare's own name servers directly for every record (read-only lookups) and compare with the table. All must match.

**B. Switch (owner does it, 5 minutes)**
6. At GoDaddy: Domain → DNS → Nameservers → "Change" → "I'll use my own name servers" → enter the two Cloudflare name servers shown in the Cloudflare dashboard.
   Owner does this; we only tell them what to click and what to type.
7. Cloudflare shows the site as "Active" once it sees the new name servers (minutes to a few hours; up to 24–48 h in theory).
   During this time some people still get the old GoDaddy answers, and these are identical to Cloudflare's — so nobody notices.

**C. Verify (checklist, same day)**
- [ ] `https://www.cortixsoft.com` and `https://cortixsoft.com` open (Vercel, valid certificate)
- [ ] Send a mail **from** the company address to an outside address (Gmail) → arrives, not in spam; in "show original": SPF = pass, DKIM = pass, DMARC = pass
- [ ] Send a mail **to** the company address from outside → arrives in Zoho
- [ ] Zoho admin console → domain verification / MX / SPF / DKIM all show green
- [ ] `https://panel.cortixsoft.com` login works
- [ ] `https://api.cortixsoft.com` answers, and a real app (host) reports its status to the api (a status report arrives at the server)
- [ ] Public lookups from several places return the same records as before

**D. Rollback (if anything is wrong)**
- At GoDaddy change the name servers back to `ns71.domaincontrol.com` and `ns72.domaincontrol.com`.
  The GoDaddy records were never deleted, so everything is as before once the change spreads (about an hour, since the NS TTL is 1 h).
- Because of this, **we do not delete anything at GoDaddy** for at least two weeks after the move.

**E. Later, still at the BL-29 deploy (after C is fully green and the owner says OK)**
1. Add the wildcard record `*` → `2.58.32.119` (DNS only). From then on `fcpyunik.cortixsoft.com` and any new club name resolve to the VPS. Existing records (`www`, `panel`, `api`, mail) are unaffected because exact names always win over the wildcard.
2. Owner creates a Cloudflare **API token** with one permission only: *Zone → DNS → Edit*, limited to the zone `cortixsoft.com`. Nothing else (no account access, no other domains).
   The token is stored only on the VPS (root-readable file), never in the repo, never sent in chat.
3. Caddy uses the token for the DNS challenge and issues `*.cortixsoft.com` (and renews it automatically).
4. Test with one name (`fcpyunik`) before any real client is told.

## 6. Risks, in plain words

| Risk | How we handle it |
|---|---|
| A record forgotten → something stops working (mail is the most sensitive) | Line-by-line check against GoDaddy page + Cloudflare answers checked before switching; rollback ready |
| DKIM/SPF typed wrong → company mail goes to spam | Copy–paste only; mail tests in checklist C |
| Cloudflare proxy (orange cloud) breaks mail/API/non-web ports | Grey cloud everywhere at first. Orange only later under BL-13, one record at a time, tested |
| The API token leaks | Token can only edit DNS of this one domain; kept only on the VPS; can be revoked in one click |
| Cloudflare account lost or hacked | 2-step login on; GoDaddy keeps the registration, so we can always point name servers back |
| Free plan limits | Free plan includes DNS, wildcard record, API; we need nothing else for BL-29 |

## 7. What the owner has to decide or do

- Say OK to the plan (this document). **Nothing happens before the BL-29 deploy step.**
- At that time: create the Cloudflare account, change the name servers at GoDaddy, create the API token.
- Everything else (checking, records table, Caddy setup, tests) we prepare and do with the owner watching.
