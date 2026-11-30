# Testing

Executed on 30 Nov 2026, Windows 11, Node 24.13.1, Next.js 16.4.6.

## How tests were run

| Layer | Tool | What it covers |
|---|---|---|
| Unit | Vitest (`tests/calc`, `tests/validation`, `tests/env`) | Revenue maths, summaries, dates, formatting, validation, allowlist, production safety of dev flags |
| Integration | Vitest (`tests/repository`) | The real `SalesRepository` against `FakeSheetsClient`, an in-memory spreadsheet that mimics Google Sheets and can inject failures (403, 503, network errors, "succeeded but response lost") |
| API (HTTP) | `curl` against `next dev` in demo mode | All endpoints, status codes and error bodies |
| UI | Headless Chrome via DevTools Protocol, mobile (390×844), tablet (820×1180) and desktop (1366×900) emulation | Screens render, real form interactions, dialogs, overflow, console errors |
| Static checks | `npm run typecheck`, `npm run lint`, `npm run build` | |

Run them yourself: `npm run check` and `npm run build`.

## Required scenarios

| # | Scenario | Expected | Actual | Status |
|---|---|---|---|---|
| 1 | 20 Manchow + 15 Papdi | Qty 35, ₹1,475 (₹800 + ₹675) | Unit + repository + API: 35 / 1475, sheet row `2026-11-30, 20, 40, 800, 15, 45, 675, 35, 1475` | ✅ Pass |
| 2 | 10 Manchow + 0 Papdi | Qty 10, ₹400 | 10 / 400 (also with Papdi left empty) | ✅ Pass |
| 3 | 0 Manchow + 10 Papdi | Qty 10, ₹450 | 10 / 450 (Manchow omitted from request) | ✅ Pass |
| 4 | Both zero | Validation error | Form: "Enter a quantity greater than zero for at least one product"; API: 400 `VALIDATION`; nothing written | ✅ Pass |
| 5 | Negative quantity | Validation error | Form input does not accept "-" (typed "-5" becomes 5); API: 400 "Manchow Soup quantity cannot be negative"; decimals/text also rejected | ✅ Pass |
| 6 | Same date twice | Detected, asks to update, no duplicate | UI: "Update existing sales?" dialog shows currently saved vs new values; API: 409 `DUPLICATE_DATE` with existing record; concurrent double-submit → exactly 1 row | ✅ Pass |
| 7 | Edit a day | New values in dashboard & sheet | Row updated in place (no new row), revenue 1,225 for 25+5; original prices kept | ✅ Pass |
| 8 | Delete a day | Confirmation; figures update | Confirmation dialog "Delete this day's sales?"; API removes exactly that row; 404 on second delete; totals recomputed | ✅ Pass |
| 9 | Monthly totals | Equal sum of daily records | 3 days → 55 soups, ₹2,325, avg ₹775/day, avg 18.3 soups/day; month grouping verified | ✅ Pass |
| 10 | Reload | Records still there | Fresh repository instance (new server/reload) reads all rows back from the sheet | ✅ Pass* |
| 11 | Access without authorisation | Originally: denied. **Changed by owner request (30 Nov 2026): app is intentionally open, no login.** | Pages and API load without sign-in; `/login` no longer exists (404) | ➖ N/A (requirement removed) |
| 12 | Google API failure | Meaningful error, no false success | 403 → "…shared with the service account as Editor"; network → "Could not reach Google Sheets… Nothing was changed"; failed append → error, nothing saved; failed update → old record intact; failed delete → record kept; lost-response append/delete correctly reported as success without duplicates; init failure retried next request | ✅ Pass |

\* Test 10 against your real Google Sheet is part of the first-run checklist in GOOGLE_SHEETS_SETUP.md, Step 8 (it needs your Google account).

## Additional checks

| Check | Result |
|---|---|
| Historical prices: change price 40 → 50; old day stays ₹850, new day uses ₹50; editing old day keeps ₹40 | ✅ |
| Add product "Sweet Corn Soup": three columns appended, new sales include it, old rows read 0 | ✅ |
| Cannot deactivate every product | ✅ 400 |
| Hand-edited sheet: serial-number dates read, duplicate dates and unreadable dates flagged as warnings | ✅ |
| Bad JSON / bad date in URL | ✅ 400 with message |
| Money maths without floating point drift (3 × ₹0.10 = ₹0.30) | ✅ |
| "Today" uses India time (20:00 UTC on 30 Nov = 1 Dec IST) | ✅ |
| Security headers (X-Frame-Options DENY, nosniff, Referrer-Policy, no X-Powered-By) | ✅ |
| Static page HTML contains no sales data | ✅ |
| TypeScript (`next typegen && tsc --noEmit`) | ✅ 0 errors |
| ESLint | ✅ 0 errors, 0 warnings |
| Production build | ✅ |
| Automated tests | ✅ 45 / 45 |
| No reload/request loop: real browser idle 25 s + 6 page switches → exactly 1 `/api/data` request, 0 console errors | ✅ |
| Quota protection: page load = 1 Google read (batchGet), reused 15 s, parallel loads share one request; 20 rapid loads against the real sheet all succeed | ✅ |
| Responsive: 390 px phone, 820 px tablet, 1366 px desktop — no horizontal scrolling | ✅ |
| Browser console errors/warnings across all pages and flows | ✅ none |

## Not tested here (needs your accounts)
- Deployment on Vercel (requires your approval and account).

Use the checklist in VERCEL_DEPLOYMENT.md §6 after deploying.

## Per-order payment tracking (added 30 Nov 2026)

| Scenario | Expected | Actual | Status |
|---|---|---|---|
| Save order without choosing Cash/Online | Blocked with message | Form + API (400): "Choose how the order was paid: Cash or Online" | ✅ |
| Several orders in one day | Day = sum; cash/online split | 3 orders → 7 soups ₹300, cash ₹215, online ₹85; DailySales row matches | ✅ |
| Same order id sent twice / concurrently | One order | Second returns existing (200), never a duplicate | ✅ |
| Edit order (qty, payment, date) | Row updated in place; both days' summaries fixed | ✅ incl. original price kept | ✅ |
| Delete last order of a day | Summary row removed | ✅ | ✅ |
| Migration of existing daily rows | One "Not recorded" order per day, prices kept, runs once | ✅ | ✅ |
| Summary-row write fails | Order still saved | ✅ | ✅ |
| Browser: add Cash + Online orders on phone, list + totals, edit page | Works, no console errors, no horizontal scroll | ✅ | ✅ |
| Dev server reload loop | Page loads once | Fixed: Tailwind now scans only `src/` (it was watching `.next/` dev logs) | ✅ |

Automated tests: **51 / 51** passing.
