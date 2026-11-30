# Requirements

## 1. Business requirements

| ID | Requirement |
|---|---|
| B1 | Record the number of soups sold each day for SoupStation. |
| B2 | Products: **Manchow Soup ₹40** and **Manchow Soup with Papdi ₹45** (names exactly as given). |
| B3 | Calculate daily revenue automatically, in INR (₹). |
| B4 | Keep historical records in cloud storage owned by the owner's personal Google account. |
| B5 | Show daily, monthly and overall sales/revenue, with charts and a monthly report. |
| B6 | Open access: no login; anyone with the URL can use the app (owner decision, 30 Nov 2026). |
| B7 | Support future price changes and new products without code changes; past revenue must not change. |
| B8 | Simple enough to use every day on a phone: open, enter two numbers, Save. |
| B9 | Free/low-cost: no paid database, no Docker, deploy on the owner's Vercel account. |

## 2. Functional requirements

### Dashboard
- F1 Show business name/logo, current date, welcome message, today's overview.
- F2 Cards: today's total soups, today's revenue, today's Manchow Soup qty, today's Manchow Soup with Papdi qty, this month's revenue, this month's soups.
- F3 Quick sales entry, daily revenue chart, recent sales.
- F4 Animated soup illustration (lightweight).

### Order entry (per customer, since 30 Nov 2026)
- F5a Record each customer order separately: date, quantity per product, **payment: Cash or Online** (required).
- F5b Many orders per day; daily figures are the sum of that day's orders, with cash and online totals.
- F5c Edit or delete any order; duplicates from double-tap/retry are prevented by a per-submission order id.

### Daily sales entry (original requirement, now served by orders)
- F5 Fields: sales date (default today, business timezone), quantity per active product.
- F6 Live calculation per product (`qty × price`), total quantity, total revenue.
- F7 Validation (browser **and** server): whole numbers, not negative, empty = 0, at least one product > 0, valid date, not in the future (browser), max 10,000 per product per day.
- F8 Duplicate date detection; offer to update; explicit confirmation before overwriting.
- F9 Success/failure message after saving; never report success unless Google Sheets confirmed the write.

### Sales history
- F10 Table: Date, Manchow Soup, Manchow Soup with Papdi, Total Quantity, Total Revenue, Action.
- F11 Sort by date, filter by month, search by exact date.
- F12 View a day, edit a day, delete with confirmation.
- F13 Monthly totals and overall totals.

### Analytics
- F14 Daily revenue chart (month filter), daily quantities per product, monthly revenue, product distribution (%), totals and best seller by quantity.

### Monthly report
- F15 Month selector; sales days; quantity and revenue per product; totals; average daily revenue and quantity (per recorded sales day); best seller.

### Settings
- F16 Business name, product prices, active/inactive, currency display, add product, connection test.

### Storage
- F17 Spreadsheet `SoupStation_Sales_Data` with sheets `DailySales`, `Products`, `Settings`; auto-initialised by the app.
- F18 Create, read, update, delete daily rows; no duplicates; graceful Google API failure handling.

## 3. Non-functional requirements

| ID | Requirement | How it is met |
|---|---|---|
| N1 Security | Credentials server-only; no `NEXT_PUBLIC_` secrets | Service-account key only read in server code (`server-only` guard) |
| N2 Access | No login (by request) | All writes still validated on the server; page marked noindex |
| N3 Reliability | No lost or duplicated records | Row-level writes, fresh re-read before every write, per-instance write lock, verification after failed append/delete |
| N4 Correctness | Consistent money maths | Integer-paise arithmetic, revenue recalculated from stored qty × stored price |
| N5 Usability | Mobile-first entry | 48 px tap targets, numeric keypad, −/+ steppers, bottom navigation |
| N6 Responsiveness | Phone, tablet, laptop, desktop | Verified at 390 px, 820 px and 1366 px with no horizontal scrolling |
| N7 Performance | Lightweight | No database, CSS animation (no GIF), one API call loads the app data |
| N8 Accessibility | Usable by everyone | Labels on all inputs, keyboard-usable dialogs, reduced-motion support, colour-blind-safe chart palette, tables alongside charts |
| N9 Maintainability | Simple structure | Thin route files, feature components, one repository class for all sheet access |
| N10 Cost | Free tiers | Google Sheets API (free quota), Vercel Hobby |
