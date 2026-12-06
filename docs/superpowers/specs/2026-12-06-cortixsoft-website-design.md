# cortixsoft.com — company website (BL-23) · design

**Date:** 2026-12-06 · **Owner:** Ashot · **Status:** approved by the owner 2026-12-06
**Moves to:** the new website repo under github.com/cortixsoft once it exists.

## 1. Intent — why
www.cortixsoft.com today only redirects to a parked "/lander" page, and the FC Manager app's About tab links to it.
CortixSoft needs a site that **sells**. It should look like a team of serious engineers selling software that
genuinely helps people, not toys.

CortixSoft sells two kinds of thing:
1. **FC Manager**: a ready-made management system for football clubs / sports schools (students, payments,
   ՀԴՄ fiscal receipts, attendance, contracts, parents' Telegram bot; works offline and survives power cuts).
   Sold through a **demo request**. Buyers: Armenian club directors, so **Armenian first**.
2. **Custom work to order** for any business: **websites & web apps**, **bigger business systems**, and
   **AI integrations**. Buyers: businesses in Armenia and abroad, so **English matters as much as Armenian**.

Our own products are the **proof**:
- **ToolNinja** (https://toolninja.io): our own project, 140+ free developer tools that run fully in the browser,
  no login. Shown as a **case study**: "we build websites like this". Not sold.
- **FC Manager**: proof that we build serious business systems (offline, fiscal hardware, power-cut safe).

**Success:** a visitor understands within seconds what we do, believes we're serious, and sends a request
(FC Manager demo, a project, or AI). Every request reaches the owner at once.

## 2. Goals · non-goals · anti-goals
**Goals**
- Company-led home page with the "Constellation" brand (below), three services + FC Manager, two case studies,
  and a contact form.
- Armenian (`hy`) and English (`en`) from day one; Russian (`ru`) easy to add later.
- Very fast and mobile-first. The site is itself a showcase of our web work.
- Contact form → Telegram message + email to the owner.
- Basic SEO: per-page titles/descriptions, Open Graph images, sitemap, `hreflang` between languages.

**Non-goals (first version)**
- Visitor accounts, client login, online payment, a blog/news section, the 7-day demo download (BL-05),
  a client panel link, Russian content.
- Changing the FC Manager app's colours (decided: the app keeps its own look).
- Selling ToolNinja.

**Anti-goals (failure even if it works)**
- Looks like a template, cartoonish or "toy".
- Slow or heavy on a phone with a weak connection.
- Claims we can't back up (fake numbers, fake clients, a Pyunik logo without their OK).
- Tracking visitors / needing a cookie banner.
- A form that loses requests silently.

## 3. Constraints
- **Code:** a repo in the GitHub account **`cortixsoft`** (a user account today; gh on the owner's PC has both
  `cortixsoft` and `arzakanyanprojects` logged in, switch with `gh auth switch -u cortixsoft`).
- **Hosting:** **Vercel**, team **cortixsoftdevs** (https://vercel.com/cortixsoftdevs). Every push builds;
  pull requests get preview links. The owner connects the repo to Vercel and points the domain (DNS) himself.
- **Domain:** cortixsoft.com (+ www). The app's About tab links to `https://www.cortixsoft.com/`, so it must keep working.
- **Contacts (real):** info@cortixsoft.com (Zoho mail), +374 44 809888.
- **Secrets** (Telegram bot token, chat id, mail password) live only in Vercel environment variables, never in the repo.
- Armenian text must be correct Unicode Armenian; edit with editor tools (no PowerShell `Set-Content`).

## 4. Approaches considered
| | Approach | Trade-off |
|---|---|---|
| **✔ Picked** | **Astro** static site on Vercel + one Vercel serverless function for the form | Pages ship as plain HTML (fastest, best SEO); built-in i18n routing; tiny JS only for the animation and form. Different stack from ToolNinja. |
| | Next.js on Vercel | Same stack as Vercel's own world; heavier, more JS and moving parts that a mostly-content site doesn't need. |
| | Plain HTML/CSS | Nothing to update, but every page and change done twice (hy+en), messy at three languages. |

**Owner picked Astro** (2026-12-06): speed sells for a showcase site, and it's easiest to keep in 3 languages.

## 5. Decided by the owner
- **Brand style: "C · Constellation"** (fresh brand, not the app's look). Deep sea-blue night sky, fine teal stars,
  **gold** for the most important thing (the centre node, primary buttons, key numbers); thin lines join nodes
  (people/parts) around a centre ("one system, every person it serves"); **glass cards** (translucent, blurred,
  thin light border) show real work. Slow, quiet animation. The mockup is in §11.
- **Logo:** the owner supplies it; we **recolour the logo only** to fit the palette.
- **Company-led home**, with FC Manager plus custom services; ToolNinja as a case study.
- **Services:** websites & web apps, bigger business systems, AI integrations ("anything").
- **Pyunik as a named client:** the owner will ask them. Until they say yes, **no Pyunik name or logo is
  published**: the FC Manager case study says "a professional football academy in Yerevan".
- **Prices:** "price on request" until the FC Manager packages are decided (BL-24).
- **Languages:** hy main + en; ru later.
- **Stack:** Astro on Vercel.

## 6. The site
### Pages (first version)
| Page | Path (hy is default, en under /en) | Content |
|---|---|---|
| Home | `/` · `/en/` | hero, what we do, our work, how we work, contact |
| FC Manager | `/fc-manager` · `/en/fc-manager` | features by screen in glass cards with real screenshots; why it fits Armenia (ՀԴՄ built in, Armenian UI, works offline / power cuts, data stays on the club's PC, local support); price on request; demo form (pre-set to "FC Manager demo") |
| Services | `/services` · `/en/services` | websites & web apps, business systems, AI integrations: what we do, typical examples, how we work |
| Work | `/work` · `/en/work` | case studies: ToolNinja, FC Manager |
| About | `/about` · `/en/about` | who we are, Yerevan, contacts |
| Contact | `/contact` · `/en/contact` | the form + phone, email, Telegram/WhatsApp |
| Privacy · Terms | `/privacy`, `/terms` (+ /en) | short, plain; what the form collects and why |
| 404 | | on-brand |

### Home page, top to bottom
```
[nav]    CortixSoft logo · Services · FC Manager · Work · About · Contact · ՀԱՅ / EN
[hero]   constellation animation · headline + one line in Armenian ("Ծրագրեր, որոնք իսկապես օգնում են մարդկանց")
         · gold "Talk to us" / «Կապվել մեզ հետ» · secondary "See our work"
[what we do]  4 cards: FC Manager (product) · Websites & web apps · Business systems · AI integrations
[our work]    ToolNinja case study card (what it is, 140+ tools, runs in your browser, private, "see it live" →)
              FC Manager case study card (academy in Yerevan; Pyunik once approved)
[how we work] talk → plan → build → support (4 short steps)
[trust]  local team, support in Armenian/English, real contacts; client quote/logo slot (empty until approved)
[contact]  the form
[footer] logo, contacts, links, privacy/terms, © CortixSoft
```
Headline copy in the mockups is placeholder. Final copy is written in en + hy and shown to the owner for review
(see §8).

### Contact form
Fields: **What do you need?** (FC Manager demo · Website / web app · Business system · AI integration · Other),
name, phone **or** email (at least one), company / club, message (optional); for FC Manager, number of students
(optional). Language of the page is sent along.
- Sends to a **Vercel function** `/api/contact` which: validates; drops spam (hidden honeypot field + minimum
  fill time + simple per-IP rate limit); sends a **Telegram message** to the owner's chat **and** an **email** to
  info@cortixsoft.com (reply-to = the visitor's email if given).
- **Never lose a request:** the visitor sees success only if at least one of Telegram/email succeeded; if both
  fail, they see an error with the phone and email to contact directly. Nothing is stored in a database.
- No cookies, no analytics in v1 (Vercel Web Analytics is cookie-less; it may be switched on later with the owner's OK).

### Look & feel
- Palette (starting values, the builder may tune): background `#04101a`; teal `#7fe3d6`; gold `#e9c46a`; text
  `#e9ecf5`; glass `rgba(255,255,255,.06)` + border `rgba(255,255,255,.14)`.
- Type: a clean sans with **good Armenian glyphs** (e.g. Noto Sans Armenian paired with Inter), self-hosted.
- Constellation: SVG/canvas, lightweight, respects `prefers-reduced-motion`, pauses off-screen, never blocks text.
- Mobile first; every page must load fast on a phone (target Lighthouse ≥ 95 performance, 100 accessibility/SEO).

### Settled after the builder check (marked *my call* = proposed by Claude, owner may change)
- **Same pages and structure in hy and en** (FC Manager page too: clubs abroad may read English). Text is a
  translation, not a different message. *My call.*
- **Copy:** Claude drafts en + hy; the **owner reviews the Armenian before launch** (a launch blocker).
- **"What we do" = 4 cards:** FC Manager + the 3 services (websites & web apps, business systems, AI
  integrations). "Anything" means these three cover all custom work; no fourth service.
- **Logo** sits in the nav, footer, favicon and OG image; the constellation's gold centre node stays abstract
  (not the logo). *My call.*
- **Email from the form:** a mail API (**Resend**, free tier) rather than Zoho SMTP (Zoho's free plan may not
  allow SMTP). The owner creates the Resend account and adds its DNS records for cortixsoft.com. **Telegram is the
  primary alert**; email is the second channel. *My call.*
- **Rate limit:** best-effort in memory per function instance + honeypot + minimum fill time; no extra store.
  Add Upstash/Vercel KV only if spam actually appears. *My call.*
- **ToolNinja** is ours: we take our own screenshots of toolninja.io for the case study.

## 7. Content & assets the owner provides
- **Logo:** received 2026-12-06 (`docs/website/logo-source.png`, 1024 px PNG: white mark on a red circle). **Owner picked "B · Glowing mark":** the mark alone (no circle), a teal→gold gradient
  (`#5fd6c8` → `#9fe0c0` → `#e9c46a`, from bottom-left to top-right) with a soft teal glow; the two round ends
  read as stars joined by a line. Redraw it as a clean SVG for the site (nav, footer, favicon, OG image). On light
  backgrounds (documents) it is faint: use a darker gradient or a solid deep-blue version there.
- Pyunik's yes/no (name + logo + optionally a quote).
- **Legal entity:** the business is an **ԱՁ** (sole proprietor), but the owner does **not** want its name, ՀՎՀՀ or address on the site for now. Privacy/Terms speak as "CortixSoft" with the contact email/phone only; legal details may be added later.
- Real AI-integration examples we can name (the mockups use placeholders: assistants on company data,
  reading documents/invoices, customer chat bots, automating office routine).
- A Telegram chat for alerts (bot token + chat id) and the info@ mailbox SMTP credentials for the function
  (set in Vercel by the owner).
- FC Manager screenshots: taken by us from the app with **demo data** (no real children's names or phones).

## 8. Left to the builder
Repo name and structure, Astro integrations, component design, exact animation technique, final colour tuning,
font choice within the rule above, email-sending method from the function (Zoho SMTP or a mail API), spam
details, the OG image design, and the first draft of all copy in en + hy (sent to the owner for review before launch).

## 9. Done means
- Site live on Vercel preview, then on cortixsoft.com + www after the owner points DNS.
- All pages in hy + en, language switch keeps you on the same page.
- Form tested end to end (Telegram + email arrive; failure path shows the phone/email).
- Lighthouse targets met on mobile; no console errors; works in Chrome, Safari (iPhone), Firefox.
- No Pyunik name/logo unless approved; no real personal data in screenshots.

## 10. Open items (do not block the start)
Pyunik approval · real AI examples · Telegram/SMTP secrets in Vercel · DNS switch (owner).

## 11. Reference
- Brand mockup (C · Constellation): kept in the brainstorm folder; the key elements are described in §5–6.
- Backlog entry: `docs/BACKLOG.md` → BL-23 (Cloudflare Pages there is superseded by Vercel).
