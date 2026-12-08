# BL-17 · Price change from a chosen month, in «Գնացուցակ»

**Status:** approved by the owner 2026-12-08 · **Deadline:** in the release before 15 Dec 2026 · **Size:** ~3–5 days incl. QA

## Why
The club lowers the «Ուսումնամարզական» fee from **30 000 to 25 000 from January 2027**. Doing it by hand
means editing every group and student on the right day (done in December it would re-price December).
The owner also wants «Գնացուցակ» to stop being "fields with text" and become the real place where the
club's prices live.

Expected result: January 2027 (closure until 15 Jan, half month) = **12 500** instead of 15 000;
from February **25 000** instead of 30 000. 50 % students: 6 250, then 12 500. December 2026 and
earlier never change.

## Approaches (owner picked A)
- **A. The two price fields become the real prices.** Saving a new «Ուսումնամարզական» / «Առաջնություն»
  price asks "from which month", shows a preview, and applies or schedules the change. One place for
  prices; future price changes work the same way. ← picked
- B. Keep the fields as text and add a separate «Նոր գին ամսից» card. Faster, but the fields stay unlinked.

## Design
1. **Settings → «Գնացուցակ» → «Ամսավճարներ».** Changing a price and pressing Save (tick `settings.club`
   + `payments.fee`) opens a window: **from month** (default next month; current month allowed).
2. **Preview** (nothing saved yet). Groups affected = groups of that kind (`championship` off for
   «Ուսումնամարզական», on for «Առաջնություն»), not archived, whose `monthly_fee` = the old price.
   Per student of those groups (not individual):
   - **fee = old price** → new price;
   - **clean discount** (fee is a whole multiple of 5 % of the old price, below it) → same share of the
     new price, rounded to the dram: 15 000 → 12 500, 22 500 → 18 750;
   - **fee 0** → stays 0;
   - **special fee** (any other amount, or category «Ըստ հրամանի») → **amount kept**, listed as
     "fee kept: 20 000, now 20 % discount". The receipt's discount follows the new group price by itself;
   - **fee above the new price** → kept, flagged "higher than the new price";
   - also listed, never changed: months ≥ from-month **already paid** (fully/partly) at the old price;
     groups of that kind at a different price; automations with a fixed `setFee` amount equal to the
     old price (they would put it back).
   - Excel export of the preview.
3. **Apply.**
   - From-month = current month → applied now.
   - Future month → saved as **scheduled** (one pending change per price kind), shown under the field
     with «Չեղարկել». Applied on the **main PC only**, at the first start on/after the 1st of that month,
     or at the date rollover while running. Clients only see the result.
   - Applying = restore point first, then **one DB transaction**: setting `price_*` = new price, the
     groups' `monthly_fee`, the students' fees (rules above), re-price **unpaid, not excused** monthly
     charges with period ≥ from-month at the usual price (`studentFee`, so part months / closure months
     come out right). The scheduled row is marked applied in the same transaction → applied exactly once,
     all or nothing after a power cut.
   - The preview is **recomputed at apply time** (students may have changed since it was scheduled).
4. **Log:** one Մատյան entry («Գնի փոփոխություն 2027-01: 30 000 → 25 000, N սան») and each changed
   student's history.
5. After it: a new group's fee defaults to the list price for its kind.
6. **Small change:** the «Մեր մասին / About» tab moves after «Գնացուցակ».

## Non-goals
- No refunds/credits for months already paid at the old price (listed only; the club decides).
- No change to signed contracts' documents.
- Individual lesson prices stay as they are (already work).

## Constraints
- Power-cut safe (transaction + restore point; scheduled state written atomically).
- Main PC is the source of truth; secondary PCs never apply.
- Every new string in hy + en (`electron/locales.mjs`).
- Tests: share rules + rounding, special fees kept, December untouched, paid months untouched, January
  half month = 12 500 / 6 250, applied once after restart, cancel, power cut mid-apply; QA host + client.

## Builder's calls (mine, the owner can correct)
- "Clean discount" = whole multiple of 5 % (there is no percentage stored per category).
- Only groups whose fee equals the old price are changed; others are listed.
- One scheduled change per price kind; saving a new one replaces it.
