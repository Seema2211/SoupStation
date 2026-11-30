# Architecture

## 1. Storage decision: Google Sheets vs. Excel

**Google Sheets** is Google's online spreadsheet. It lives in Google Drive and has an API that can read or change *individual rows* in place.
**Microsoft Excel (.xlsx)** is a file format. A `.xlsx` stored in Google Drive is just a binary file: Google's APIs cannot edit rows inside it.

| | Option A — Google Sheet (chosen) | Option B — .xlsx file in Google Drive |
|---|---|---|
| How a save works | Update/append one row via Sheets API | Download whole file → parse → modify → re-upload whole file |
| Risk of losing data | Low: one row touched at a time | Higher: a failed or overlapping upload can overwrite the whole workbook |
| Speed | ~0.3–1 s per save | Grows with file size |
| Viewing data | Open in browser/phone, live | Download or Drive preview |
| Extra libraries | `@googleapis/sheets` | Drive API + an xlsx library (larger bundle) |
| Get an Excel file | **File → Download → Microsoft Excel (.xlsx)** any time | Native |

**Decision:** Option A. It is simpler, safer and free, and you can still export a real Excel file whenever you want. Option B is only worth it if an actual `.xlsx` must be the live system of record (not requested).

## 2. Overview

```
 Phone / laptop browser
   │  (HTTPS)
   ▼
 Vercel ── Next.js 16 ───────────────────────────────────────────────┐
 │ app/(app)/*     → page shells (client components, no data inside)  │
 │ app/api/*       → Route Handlers → SalesRepository                 │
 │ lib/server/*    → repository, Google client, env, errors           │
 └───────────────────────────────┬───────────────────────────────────┘
                                 │ service-account JWT (server only)
                                 ▼
             Google Sheets API → "SoupStation_Sales_Data" (owned by your Gmail)
```

## 3. Folder structure

```
src/
  app/
    (app)/                 pages: dashboard, sales/new, history, analytics, reports, settings
      layout.tsx           Toast + Data providers + AppShell (sidebar / bottom nav)
      error.tsx            error boundary
    api/
      data                 GET   settings + products + all daily records
      sales                POST  create day (409 DUPLICATE_DATE if exists)
      sales/[date]         GET / PUT / DELETE one day
      products             PUT prices/active, POST add product
      settings             PUT business settings
      health               GET connection test
    globals.css            theme tokens + steam animation
  components/
    features/<area>/       one *Page component per screen + sub-components
    layout/AppShell.tsx    navigation
    providers/             DataProvider (app data + reload), ToastProvider
    ui/                    primitives, ConfirmDialog, SoupBowl animation
  hooks/                   useSalesMutations, useSettingsMutations
  lib/
    calc.ts dates.ts format.ts validation.ts types.ts   shared, pure, unit-tested
    client/api-client.ts   fetch wrapper (only resolves on 2xx)
    server/                server-only: repository, sheets-client, fake-sheets, env, errors, api, data
tests/                     Vitest suites
docs/                      this documentation
```

`page.tsx` files only route to a feature component; all logic lives in `components/features`, `hooks` and `lib`.

## 4. Frontend

- All screens are client components inside `DataProvider`, which loads `/api/data` once (settings, products, every daily record — a few hundred rows per year, well under 100 KB) and exposes `reload()`. After any save/delete the provider reloads so every screen shows exactly what is in the sheet.
- Aggregations (today, month, best seller, averages, charts) are pure functions in `lib/calc.ts`, unit-tested and shared.
- `DataGate` shows skeletons while loading, a retry panel on failure, and spreadsheet warnings (e.g. a duplicate date typed manually into the sheet).
- Page HTML is static; data arrives via the API. The provider loads once on open, and concurrent reloads share one request.

## 5. Backend

- Every API handler is wrapped in `apiRoute()`, which converts any error to a JSON `{ error: { code, message } }` with the right status and `Cache-Control: no-store`.
- Input is validated on the server with the same `validateSaleInput()` the form uses, plus zod schemas for settings/products.
- `getRepository()` returns one `SalesRepository` per server instance.

## 6. Google Sheets integration

### Sheets created automatically

**Orders** (source of truth — one row per customer order)

| Order ID | Date | Time | Payment | <Product> Qty / Price / Revenue … | Total Quantity | Total Revenue | Created At | Last Updated |
|---|---|---|---|---|---|---|---|---|
| ORD-1557bc7f-… | 2026-11-30 | 16:29 | Cash | 1 / 40 / 40 … | 2 | 85 | … | … |

- Order IDs are generated in the browser per order form submission, so retrying or double-tapping Save returns the same order instead of a duplicate.
- **Migration (one time):** when the Orders sheet is first created, every existing DailySales row is copied in as one order `MIG-<date>` with payment **Not recorded**, keeping its original prices. The ids are deterministic, so running it twice is harmless.

**DailySales** is now a *derived summary* (one row per day, plus `Orders`, `Cash Revenue`, `Online Revenue`, `Not Recorded Revenue`). The app updates that day's row after every order change; if that update fails the order is still saved and the row is fixed on the next change for that day. The app never reads it as data.


**DailySales** (row 1 = header; one row per day)

| Date | Manchow Soup Qty | Manchow Soup Price | Manchow Soup Revenue | Manchow Soup with Papdi Qty | Manchow Soup with Papdi Price | Manchow Soup with Papdi Revenue | Total Quantity | Total Revenue | Last Updated |
|---|---|---|---|---|---|---|---|---|---|
| 2026-11-30 | 20 | 40 | 800 | 15 | 45 | 675 | 35 | 1475 | 2026-11-30 21:05:12 (Asia/Kolkata) |

A new product adds three columns (`<Name> Qty`, `<Name> Price`, `<Name> Revenue`) at the right end. Columns are found **by header name**, so the layout can grow safely.

**Products**: `Product ID | Product Name | Price | Active`
**Settings**: `Key | Value | Description` (business_name, currency, currency_display, timezone, authorized_account, schema_version)

### Write safety rules (`lib/server/repository.ts`)
1. A day is identified by its **date**. Before every write the sheet is re-read and the row located again.
2. Only one row is written per operation; the sheet is never rewritten as a whole.
3. Writes within an instance are serialised by a lock (a double-tap cannot create two rows).
4. Create = check date absent → append. If the append errors, the sheet is re-read: if the row is actually there (response lost), it is reported as saved; otherwise as failed.
5. Delete is never retried blindly (rows shift). After an error the sheet is re-read to decide success/failure.
6. Idempotent calls (reads, row updates) retry automatically on 429/5xx/network errors with backoff (2 s+ for rate limits).
9. Reads fetch all three tabs in **one** `batchGet` request and reuse it for 15 seconds; simultaneous requests share one call. This keeps the app far below Google’s 60-reads-per-minute limit. Writes ignore the cache and read fresh, then clear it.
7. Revenue and totals are always recomputed from the stored quantity × the stored price on that row. Editing a day keeps that day's stored prices.
8. Dates are written as text `YYYY-MM-DD` (`RAW`), so Google does not reformat them; dates typed by hand (date cells) are also understood.

## 7. Access

The app has **no login** (owner decision). Every page and API is reachable by anyone with the URL. Google credentials still never leave the server, all input is validated server-side, and pages are marked `noindex`.

## 8. Data flow: saving a day

```
SalesForm ─ validate locally ─► existing day in memory? ── yes ─► Confirm dialog ─► PUT /api/sales/:date
                                     │ no                                                   │
                                     ▼                                                      ▼
                              POST /api/sales ── 409 DUPLICATE_DATE ─► Confirm dialog ─► PUT …
                                     │ 201                                                  │ 200
                                     ▼                                                      ▼
                         success message + DataProvider.reload()  ◄──────────────────────────┘
```

## 9. Local-only helper (never used in production)
- `DATA_BACKEND=memory` uses `FakeSheetsClient` (an in-memory spreadsheet); rejected in production. The same fake powers the automated tests, including simulated Google outages.
