# BL-35 · Support tickets: CortixSoft Support bot, tickets, client tree, potential customers

Status: server + panel DEPLOYED 2026-12-09 (cortixsoft-server 1de0515, migration 27). Bot @CortixSoftSupport_bot,
token set on the VPS. App QR: FC Manager branch `bl-35-support-qr` (not merged; next app version, after QA).
Repos: `cortixsoft-server` (panel + API, most of the work) and `fc-manager` (QR in the app, next app version).

## Goal

Clients write to one Telegram bot, **CortixSoft Support**, which they reach by a QR code in FC Manager.
Every new Telegram account that writes is linked by hand to a **client** or a **potential customer**.
Each person keeps their own chat; the chats are shown as a tree under their client. Inside a chat the
messages are split into **tickets**: a new question opens a ticket, the owner resolves it by hand.

Note: a Telegram bot never sees phone numbers. "A new number" = a new Telegram account (name + @username).

## What exists today (BL-34c, live)

- `src/support/bot.js` polls the bot (`CX_SUPPORT_BOT_TOKEN`), private chats only, one `support_chats`
  row per Telegram chat, `support_messages` in/out, files, idempotent sends (`request_id`), retention.
- `src/admin/support.js`: chat list with filters unanswered / answered / closed, thread, send, file,
  status, and `POST /api/admin/support/chats/:id/link` (sets `club_id`) — **but the panel has no UI for
  linking**, so today nothing can be linked.
- Overview `support` area: one item per chat waiting for a reply.

## Decisions (owner, 2026-12-09)

1. **Chats stay separate**, one per Telegram account; grouped as a tree under the client / potential customer.
2. **Tickets**: a message from a person with no open ticket opens a new ticket.
3. **Resolve by hand**: replying does not resolve; the owner presses **Resolve**.
4. **Follow-up within 24 h reopens**: a message within 24 h of the ticket being resolved reopens that
   same ticket; later messages open a new ticket.
5. **Potential customers live only inside Support** (created and edited from the link picker / the
   group header), no sidebar page of their own.
6. Bot name **CortixSoft Support** (owner creates it in @BotFather; username ends in `bot`; it must be a
   different bot from the maintenance bot).

## Data (append-only migrations)

- `support_tickets`: `id`, `chat_id` → support_chats, `status` ('open' | 'resolved'), `opened_at`,
  `resolved_at`, `resolved_by` (admin user), `reopened_count`, `subject` (first 80 chars of the first
  incoming text, or the file name).
- `support_messages.ticket_id` (nullable for old rows until the backfill below).
- `support_prospects` (potential customers): `id`, `name`, `contact_name`, `phone`, `city`, `notes`,
  `status` ('new' | 'talking' | 'demo' | 'won' | 'lost'), `client_id` (set when won), `created_at`,
  `updated_at`, `deleted_at`.
- `support_chats.prospect_id` (nullable). A chat is linked to a client **or** a prospect, never both.
- Backfill: every existing chat with messages gets one ticket holding all its messages; it is
  `resolved` if the last message is outgoing or the chat was closed, else `open`.

All ticket changes happen in the same transaction as the message insert (power-cut safe: no message
without its ticket, no ticket opened twice for one incoming update — the existing `update_id` dedupe
covers repeats).

## Ticket rules

- Incoming message, chat has an open ticket → added to it.
- Incoming message, the last ticket was resolved < 24 h ago → that ticket reopens (`reopened_count`+1).
- Otherwise → new ticket.
- Outgoing message → goes into the chat's open ticket; if there is none, but the latest ticket was resolved
  < 24 h ago → it joins that resolved ticket (its status stays resolved); otherwise (older, or no ticket:
  the owner writes first) → a new ticket opens. Replying never changes the status.
- **Resolve** sends the newest message id the owner has seen; if a newer incoming message exists the server
  answers 409 `NEW_MESSAGE` and the panel reloads the thread.
- **Resolve** / **Reopen** buttons; both audited (`support.ticket.resolve` / `.reopen`).
- "Waiting for you" = open ticket whose last message is incoming. An outgoing message that was not
  delivered does not count as the last message (a failed reply is no answer). "Waiting for them" = open, last
  message outgoing.
- Retention prunes messages as today; a ticket with no messages left is deleted with them.

## Panel: Support page

Left column = tree:

```
▾ Not linked yet                         ● 1      (always first while not empty)
    Lilit  @lilit_h   "Hello, I saw your QR…"   11:03   [Link…]
▾ Ararat Kids              client         ● 1 open
    #128 Anna   @anna     "How do we enter the code…"   Open · waiting for you · 10:42
    #127 Davit  @davit_s  "Thanks!"                      Open · waiting for them
    ▸ 6 resolved
▾ FC Shirak                potential      ● 1 open
    #129 Gor    @gor_m    "How much is the licence?"     Open · 09:15
```

- Group order: groups with tickets waiting for you first, then newest activity.
- A group's count = its open tickets. Resolved tickets folded under "▸ n resolved".
- Filters: **Open** (default) / **Resolved** / **All**; search keeps working (name, @username, client,
  potential customer, message text).

Right column = the selected person's chat:

- Header: name, @username, the linked client / potential customer, **Link to… / Change / Unlink**.
- The current ticket at the bottom with **Resolve** (or **Reopen**); earlier tickets above it, folded:
  "#121 · resolved 3 Dec by Ashot · 'invoice question'", click to expand.
- Ticket dividers in the message stream ("Ticket #128 opened 10:42", "Resolved by Ashot 11:10").

Link picker: one searchable list with two sections, **Clients** and **Potential customers**, plus
"+ New potential customer '‹typed name›'" (creates it and links in one step).

Potential customer (edited from its group header in the tree): name, contact person, phone, city,
notes, status. **Became a client → pick the client**: moves all its chats (and their tickets) to that
client, sets status `won` and `client_id`. Delete is owner-only and only hides it (`deleted_at`); its
chats become "Not linked yet".

## Overview, badge, roles

- Sidebar badge and Overview `support` area: one item per ticket waiting for you, plus
  "New person: link to a client or a potential customer" per unlinked chat.
- Owner and support can link, resolve, edit potential customers; deleting a potential customer is owner-only.

## FC Manager app (separate branch, next app version)

- About: a **CortixSoft Support** block: QR code of `https://t.me/<bot username>` (the `qrcode`
  package is already a dependency), an **Open in Telegram** link, and the existing
  **Copy details for support** button. hy + en strings in `electron/locales.mjs`.
- The bot username is a constant in one place; until the owner creates the bot it is a placeholder and
  the block is hidden.

## Tests

Server: ticket open / add / resolve / 24 h reopen / new after 24 h / owner-writes-first; backfill of
existing chats; link to client / prospect / unlink, never both; prospect → client moves chats; delete
prospect unlinks; tree grouping, counts and filters; support role can't delete a prospect; overview
items; retention removes empty tickets. App: About block renders the QR and hides without a username.

## Owner actions

1. Create the bot in @BotFather: name **CortixSoft Support**, a username ending in `bot`.
2. Set `CX_SUPPORT_BOT_TOKEN` on the server with the one-line command shown in panel Settings.
3. Tell Claude the username for the app QR.
