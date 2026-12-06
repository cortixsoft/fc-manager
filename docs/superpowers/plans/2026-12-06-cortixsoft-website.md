# cortixsoft.com Website Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build and deploy the CortixSoft company website (hy + en) in the "Constellation" brand, with a contact form that alerts the owner by Telegram and email.

**Architecture:** Astro static site; every page prerendered to HTML. A shared view component per page takes a `locale` prop and is rendered by a thin route under `src/pages/` (hy, the default, without a prefix) and `src/pages/en/`. One server route, `/api/contact`, runs as a Vercel function and wraps a pure, unit-tested `handleContact()`.

**Tech Stack:** Astro (latest stable, ≥ 5) + TypeScript strict, `@astrojs/vercel`, `@astrojs/sitemap`, Vitest, self-hosted fonts (`@fontsource-variable/inter`, `@fontsource/noto-sans-armenian`), Node 22, Resend (email), the Telegram Bot API.

**Spec:** `docs/superpowers/specs/2026-12-06-cortixsoft-website-design.md` (approved by the owner 2026-12-06). It is copied into the new repo in Task 1. Read it before any task.

## Global Constraints
- Repo: **github.com/cortixsoft/website**, private. Use `gh auth switch -u cortixsoft` before creating or pushing, and switch back with `gh auth switch -u arzakanyanprojects` afterwards (FC Manager pushes need it).
- Hosting: Vercel team **cortixsoftdevs**. The **owner** connects the repo, sets the env vars and points DNS. Never do those for him.
- Languages: `hy` is the default with no URL prefix; `en` lives under `/en/`. Every page and every string exists in both. Russian is not built.
- Palette: bg `#04101a`, teal `#7fe3d6`, gold `#e9c46a`, text `#e9ecf5`, glass `rgba(255,255,255,.06)` + border `rgba(255,255,255,.14)`. Logo gradient `#5fd6c8 → #9fe0c0 → #e9c46a` (bottom-left → top-right) with a soft teal glow, mark only, no circle.
- Contacts: info@cortixsoft.com, +374 44 809888. **No** ԱՁ name, ՀՎՀՀ or address anywhere. **No** Pyunik name or logo (the case study says "a professional football academy in Yerevan").
- Prices: "price on request" / «Գինը՝ ըստ հարցման».
- No cookies, no analytics, no tracking scripts.
- Secrets only in Vercel env vars: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `RESEND_API_KEY`, `CONTACT_TO` (= info@cortixsoft.com), `CONTACT_FROM` (= `CortixSoft website <website@cortixsoft.com>`).
- Armenian text: proper Unicode, edited with editor tools (never PowerShell `Set-Content`/`Out-File`).
- Commit and push after every task.

## Review Focus
1. **Double submit:** a double click or a slow network must not send two Telegram messages. The button is disabled while the request is in flight (Task 6 test `disablesButtonWhileSending`).
2. **Visitor text breaking the alert:** names and messages containing `*_[]<>&` or emoji must arrive exactly as typed. Telegram is sent as plain text (no `parse_mode`) and the email HTML is escaped (Task 6 tests `telegramPlainText`, `emailEscapesHtml`).
3. **One channel down or slow:** Telegram unreachable while email works (or the reverse) still counts as success; each send has an 8 s timeout and both run in parallel (Task 6 tests `oneChannelFailsStillOk`, `timeoutCountsAsFailure`).
4. **Long Armenian words on a 360 px phone:** headlines and cards must not overflow horizontally (Task 8 check: no horizontal scroll at 360 px on every page in hy).
5. **No JavaScript / blocked fetch:** the form still works as a normal POST and lands on a "sent" or "error" state (Task 6 test `formPostRedirects`).

---

### Task 1: Repo, Astro scaffold, test harness

**Files:**
- Create: the repo `cortixsoft/website` with `package.json`, `astro.config.mjs`, `tsconfig.json` (extends `astro/tsconfigs/strict`), `vitest.config.ts`, `.gitignore`, `.nvmrc` (`22`), `README.md` (how to run, env var names, deploy notes)
- Create: `docs/design.md` (a copy of the spec), `docs/plan.md` (a copy of this plan), `docs/logo-source.png` (from `docs/website/logo-source.png` on FC Manager's `backlog` branch)
- Test: `tests/smoke.test.ts`

**Interfaces:**
- Produces: npm scripts `dev`, `build`, `preview`, `test` (`vitest run`), `check` (`astro check`); `astro.config.mjs` with `site: 'https://www.cortixsoft.com'`, `i18n: { defaultLocale: 'hy', locales: ['hy','en'], routing: { prefixDefaultLocale: false } }`, `adapter: vercel()`, `output: 'static'` (API routes opt out with `export const prerender = false`).

- [ ] **Step 1:** Run `gh auth switch -u cortixsoft`, then `gh repo create cortixsoft/website --private --clone` into `C:\Temp\ArzakanyanProjects\cortixsoft-website`.
- [ ] **Step 2:** Scaffold with `npm create astro@latest . -- --template minimal --typescript strict --no-git --install`, then add `@astrojs/vercel @astrojs/sitemap vitest`.
- [ ] **Step 3:** Write `tests/smoke.test.ts`: `it('builds', ...)` checks that `dist/` contains `index.html` after `npm run build` (use `execSync('npm run build')` in `beforeAll`, 120 s timeout).
- [ ] **Step 4:** Run `npm test` → PASS; `npm run check` → 0 errors.
- [ ] **Step 5:** Commit "Astro scaffold + docs", push to `main`. Tell the owner the repo exists so he can connect it to Vercel (a preview deploy per push from then on).

### Task 2: i18n core

**Files:**
- Create: `src/i18n/hy.ts`, `src/i18n/en.ts` (string dictionaries), `src/i18n/index.ts`
- Test: `tests/i18n.test.ts`

**Interfaces:**
- Produces: `type Locale = 'hy' | 'en'`; `t(locale: Locale, key: keyof typeof hy): string`; `localizePath(path: string, locale: Locale): string` (`('/services','en')` → `'/en/services'`, `('/en/services','hy')` → `'/services'`, `('/','en')` → `'/en/'`, `('/en/','hy')` → `'/'`); `pageKey(pathname: string): string` (strips the `/en` prefix); `LOCALES: Locale[]`.

- [ ] **Step 1:** Write the tests: `sameKeys` (the key sets of `hy` and `en` are equal), `noEmptyStrings`, the four `localizePath` cases above plus a trailing-slash / query case (`'/contact?need=ai'` keeps its query).
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS. **Step 5:** Commit.

### Task 3: Brand base: tokens, fonts, logo, layout, nav, footer, SEO head

**Files:**
- Create: `src/styles/tokens.css` (palette as CSS custom properties, type scale, radius, glass mixin classes `.glass`), `src/styles/global.css`
- Create: `src/assets/logo-mark.svg` (the mark redrawn as clean vector paths with the gradient + glow filter), `public/favicon.svg`, `public/favicon-32.png`, `public/apple-touch-icon.png`, `public/og-default.png` (1200×630: night bg, constellation hint, mark, "CortixSoft")
- Create: `src/components/Logo.astro` (props `size`, `withWordmark`), `Nav.astro`, `LangSwitch.astro`, `Footer.astro`, `src/layouts/Base.astro`
- Test: `tests/layout.test.ts` (reads built HTML in `dist/`)

**Interfaces:**
- Consumes: `t`, `localizePath`, `pageKey` (Task 2).
- Produces: `<Base locale title description path ogImage?>` renders `<html lang>`, the title, the meta description, the canonical URL, `<link rel="alternate" hreflang="hy|en|x-default">` (x-default → the hy URL), OG/Twitter tags, the fonts, Nav and Footer. `LangSwitch` links to the same page in the other locale.

- [ ] **Step 1:** Redraw the logo: trace the white mark of `docs/logo-source.png` (e.g. the `potrace` npm package in a throwaway script outside `src/`), clean it to ≤ 10 paths, apply the gradient + glow. Compare it side by side with the source at 512 px, and show the owner a screenshot before going on.
- [ ] **Step 2:** Write the tests against a temporary `src/pages/index.astro` + `src/pages/en/index.astro` using `Base`: `htmlLang` (hy page `lang="hy"`, en page `lang="en"`), `hreflangPairs`, `canonical`, `ogImageAbsolute`, `noCookiesOrTrackers` (no `<script src>` to any external host).
- [ ] **Step 3:** Run → FAIL. **Step 4:** Implement. **Step 5:** Run → PASS. Look at both pages in `npm run dev` and screenshot nav/footer at 1440 px and 360 px. **Step 6:** Commit.

### Task 4: Constellation hero animation

**Files:**
- Create: `src/components/Constellation.astro` (inline SVG nodes + lines, labels passed as props), `src/scripts/constellation.ts`
- Test: `tests/constellation.test.ts` (Vitest + `happy-dom` environment for this file)

**Interfaces:**
- Produces: `<Constellation nodes={{label:string,x:number,y:number,centre?:boolean}[]} />`; `shouldAnimate(win: Pick<Window,'matchMedia'>): boolean` (false when `prefers-reduced-motion: reduce`); `startConstellation(root: SVGSVGElement): () => void` (returns a stop function; uses `IntersectionObserver` to pause off-screen).

- [ ] **Step 1:** Tests: `reducedMotionOff` (`shouldAnimate` false under reduce), `stopsCleanly` (calling the returned stop cancels the animation frame), `decorativeOnly` (the SVG has `aria-hidden="true"`; the labels are not the only place the text appears).
- [ ] **Step 2:** FAIL → implement (gentle twinkle + slow drift of the nodes, gold centre node with two faint rings; no canvas, no library; the script stays under 3 KB minified) → PASS.
- [ ] **Step 3:** Commit.

### Task 5: Pages and copy (hy + en)

**Files:**
- Create views in `src/views/`: `Home.astro`, `FcManager.astro`, `Services.astro`, `Work.astro`, `About.astro`, `Contact.astro`, `Privacy.astro`, `Terms.astro`, `NotFound.astro`; shared blocks in `src/components/`: `ServiceCard.astro`, `CaseStudy.astro`, `Steps.astro`, `GlassShot.astro` (a screenshot in a glass frame)
- Create routes: `src/pages/{index,fc-manager,services,work,about,contact,privacy,terms,404}.astro` and the same under `src/pages/en/` (each one line: `<View locale="hy|en" />`)
- Create: `src/i18n/hy.ts` / `en.ts` entries for all copy; images in `src/assets/shots/`
- Test: `tests/pages.test.ts`

**Interfaces:**
- Consumes: `Base`, `Constellation`, `t`, `localizePath`.
- Produces: the URL list `PAGES = ['/', '/fc-manager', '/services', '/work', '/about', '/contact', '/privacy', '/terms']` exported from `src/i18n/index.ts` (used by Task 7).

Content follows spec §6 (the home order: hero → what we do (4 cards: FC Manager, websites & web apps, business systems, AI integrations) → our work (ToolNinja, FC Manager) → how we work (talk → plan → build → support) → trust → contact → footer). Telegram/WhatsApp links appear on Contact only once the owner gives the handles; until then phone + email only. The hero line in hy includes «Ծրագրեր, որոնք իսկապես օգնում են մարդկանց». The FC Manager page has a "Request a demo" button linking to `/contact?need=fc-demo` (localized). The ToolNinja case study links to https://toolninja.io (`rel="noopener"`, new tab).

- [ ] **Step 1:** Tests over `dist/`: `everyPageBothLocales` (each `PAGES` entry exists as hy and en HTML with a non-empty `<title>` and meta description, both distinct per page), `noForbiddenText` (no page contains `Pyunik`, `Փյունիկ`, `ՀՎՀՀ`, `ԱՁ`), `contactsPresent` (footer has `info@cortixsoft.com` and `+374 44 809888` as `mailto:`/`tel:` links), `fcDemoLink`, `toolninjaLink`.
- [ ] **Step 2:** FAIL → build the views and write the copy (en first, then hy) → PASS.
- [ ] **Step 3:** Screenshots: FC Manager from the app with **demo data only** (no real children's names or phones); toolninja.io home + one tool page. Save them as WebP through `astro:assets`.
- [ ] **Step 4:** Commit. Then send the owner the full hy copy (a single Markdown file `docs/copy-hy.md` exported from `hy.ts`) to review. **Owner approval of the Armenian copy blocks launch (Task 8),** not the next tasks.

### Task 6: Contact form + `/api/contact`

**Files:**
- Create: `src/lib/contact.ts` (pure logic), `src/lib/rateLimit.ts`, `src/pages/api/contact.ts` (`export const prerender = false`), `src/components/ContactForm.astro`, `src/scripts/contactForm.ts`
- Test: `tests/contact.test.ts`, `tests/contactForm.test.ts` (happy-dom)

**Interfaces:**
- Produces:
  - `type Need = 'fc-demo' | 'website' | 'system' | 'ai' | 'other'`
  - `validate(input: Record<string,string>): { ok: true; data: ContactData } | { ok: false; fields: string[] }`. Rules: `need` ∈ Need; `name` 1–100 chars trimmed; at least one of `email` (simple `x@y.z`) / `phone` (digits, spaces, `+()-`, 6–20 digits); `company` ≤ 120; `message` ≤ 2000; `students` optional integer 1–10000 (only kept when `need==='fc-demo'`); `lang` ∈ hy|en.
  - `isSpam(input, now: number): boolean`: true if the honeypot field `website_url` is non-empty or `now - Number(input.t) < 3000`.
  - `handleContact(input, deps: { now: number; ip: string; sendTelegram(text: string): Promise<void>; sendEmail(subject: string, html: string, replyTo?: string): Promise<void>; limiter: RateLimiter }): Promise<{ status: 200|400|429|502; body: { ok: boolean; error?: 'invalid'|'rate'|'delivery'; fields?: string[] } }>`
  - `class RateLimiter { constructor(max = 5, windowMs = 600_000); hit(ip: string, now: number): boolean }`, in memory and best-effort.
  - The API route accepts JSON (→ JSON response) and `application/x-www-form-urlencoded` (→ `303` to `/contact?sent=1` or `/contact?error=1`, localized by `lang`).
- [ ] **Step 1:** Write the tests:
  - `validRequestSendsBoth`, `missingContactInvalid` (no email and no phone → 400, `fields` includes `email`/`phone`), `badNeedInvalid`
  - `honeypotSilentOk` (spam → 200 ok, **no** sends), `tooFastSilentOk`
  - `rateLimited` (6th hit in 10 min from one IP → 429)
  - `oneChannelFailsStillOk` (Telegram rejects, email resolves → 200), `bothFail502`, `timeoutCountsAsFailure` (a send that never resolves fails after 8 s; use fake timers)
  - `telegramPlainText` (the text contains `*bold* <b>` verbatim; the Telegram call body has no `parse_mode`), `emailEscapesHtml` (`<script>` arrives as `&lt;script&gt;`), `replyToVisitorEmail`
  - `formPostRedirects` (form-encoded → 303 with `Location` `/contact?sent=1`; en → `/en/contact?sent=1`)
  - `contactForm.test.ts`: `disablesButtonWhileSending` (a second submit while pending makes no second fetch), `presetFromQuery` (`?need=ai` preselects AI), `showsPhoneAndEmailOnError`
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement. Telegram: `POST https://api.telegram.org/bot${TOKEN}/sendMessage` `{chat_id, text, disable_web_page_preview:true}`. The message: the need label, name, phone, email, company, students, message, page language, time in Asia/Yerevan. Email via the Resend REST API (`POST https://api.resend.com/emails`), subject `Website: <need> — <name>`. Both run with `Promise.allSettled` and an `AbortSignal.timeout(8000)` each. Never log the visitor's personal data; log only the outcome per channel.
- [ ] **Step 4:** Run → PASS. Use `ContactForm` on `/contact` and in the home contact section (`fieldset` "What do you need?" with the 5 options, the hidden `website_url` + `t` fields, `lang`).
- [ ] **Step 5:** Commit.

### Task 7: SEO, sitemap, robots, 404, performance

**Files:**
- Modify: `astro.config.mjs` (the sitemap integration with `i18n: { defaultLocale: 'hy', locales: { hy: 'hy-AM', en: 'en' } }`, excluding `/404`)
- Create: `public/robots.txt` (allow all, sitemap URL), `vercel.json` (redirect `cortixsoft.com/*` → `https://www.cortixsoft.com/*` 308; cache headers for `/_astro/*` immutable)
- Test: `tests/seo.test.ts`

- [ ] **Step 1:** Tests: `sitemapHasAllPages` (every `PAGES` entry × 2 locales in `dist/sitemap-0.xml`, with `xhtml:link` alternates), `robotsPointsToSitemap`, `notFoundBothLocales` (404 page exists; its LangSwitch goes to the home of the other locale).
- [ ] **Step 2:** FAIL → implement → PASS.
- [ ] **Step 3:** `npm run build && npm run preview`, then `npx lighthouse http://localhost:4321/ --preset=perf --form-factor=mobile` and the same for `/en/`, `/fc-manager`, `/contact`. Required: performance ≥ 95, accessibility 100, SEO 100, best practices ≥ 95. Fix and re-run until met; put the scores in the commit message.
- [ ] **Step 4:** Commit.

### Task 8: QA on the Vercel preview, then launch with the owner

Precondition: the owner has connected the repo to Vercel and set the 5 env vars (Telegram bot token + chat id, Resend key with cortixsoft.com verified in Resend, `CONTACT_TO`, `CONTACT_FROM`).

- [ ] **Step 1:** On the preview URL, every page in hy and en at 1440 px and 360 px (Chrome) plus an iPhone-size viewport. Check for no horizontal scroll, no console errors, the language switch staying on the same page, and the animation paused with reduced motion.
- [ ] **Step 2:** Form end to end: submit one request of each kind → the Telegram message and email arrive with the right content; a name with `*_<>` and emoji arrives verbatim; a double click sends once; JS disabled → the redirect page shows "sent". With a wrong `TELEGRAM_BOT_TOKEN` set on a preview only, email alone still gives success.
- [ ] **Step 3:** Write a QA report (`docs/qa-<date>.md`: case, steps, expected, actual, PASS/FAIL) and commit it.
- [ ] **Step 4:** Ask the owner for: approval of the hy copy (Task 5) and the go-ahead to launch. **He** adds the domain in Vercel and switches DNS for cortixsoft.com + www. After DNS: check that `https://www.cortixsoft.com/` and `https://cortixsoft.com/` (→ www) load and that FC Manager's About-tab link works.
- [ ] **Step 5:** Update BL-23 in `docs/BACKLOG.md` (FC Manager `backlog` branch) to "Done (first version)" with the open items left (Pyunik, real AI examples, legal details, ru).
