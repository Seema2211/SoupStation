# Assumptions, Decisions & Limitations

## Assumptions
1. Each customer **order** is one record with its payment method (Cash or Online). Daily figures are sums of orders. (Before 30 Nov 2026 the app stored one total per day; those days were migrated as one "Not recorded" order each.)
2. "Today" and dates are in **India time (Asia/Kolkata)**; changeable in Settings.
3. Sales cannot be entered for future dates (form check). Past dates are allowed, e.g. catching up.
4. Quantities are whole numbers, 0–10,000 per product per day.
5. Prices may have up to 2 decimals (₹42.50). Currency is INR; only the display style is configurable.
6. **No login**, by the owner's decision: anyone who has the URL can view, add, edit and delete sales. Keep the URL private.
7. Averages in reports are **per recorded sales day** (days with an entry), as requested — not per calendar day.
8. Best seller is by **quantity**; if two products tie, the app says "Tie" instead of picking one.
9. Product names are not renamable in the app, because they label the spreadsheet columns. (Deactivate + add new instead.)
10. The date of an existing record can't be changed in place; delete it and add it again under the right date.

## Key technical decisions
| Decision | Why |
|---|---|
| Google Sheets, not .xlsx | Row-level API updates are safer and simpler; Excel export is one click. See ARCHITECTURE.md §1. |
| **Service account** for Sheets access | No refresh tokens to store or expire; access limited to the one spreadsheet you share; spreadsheet stays owned by your Gmail. |
| No authentication | Owner wants an open URL with no sign-in. Removed 30 Nov 2026 (also removed a source of page reload loops in development). |
| Price stored on every row | Price changes never alter history; editing a past day keeps its price. |
| Product columns located by header name | New products add columns without breaking old rows. |
| Re-read before every write + row-level writes + write lock | Prevents duplicates and accidental overwrites; never rewrites the sheet. |
| Verify after failed append/delete (no blind retry) | A lost network response can't cause duplicates, wrong deletions, or false "failed" messages. |
| Whole dataset loaded once per session | A year is ~365 small rows; simpler and faster than paging. |
| `cacheComponents` turned off | All data is private and must be fresh on every load; plain dynamic API routes are simpler. |
| CSS/SVG soup animation instead of a GIF | ~2 KB, sharp on every screen, respects "reduce motion". |
| No react-hook-form / UI kit | Two number inputs don't justify extra dependencies; shared validators provide the same safety. |
| Light theme only | Warm, bright look requested; dark mode would double the design/QA surface for little benefit. |
| Chart palette (orange #ea580c, teal #0d9488, …) | Validated for colour-vision deficiency; every chart also has legend/labels and a table elsewhere. |
| Local demo mode (`DATA_BACKEND=memory`) | Lets you try the UI and lets tests run without Google; rejected in production. |

## Limitations
- Write locking is per server instance. Two people saving the **same new date** at the **same second** from two devices could, in theory, both append (Google Sheets has no transactions). The app then shows a "duplicate date" warning and uses the first row; remove the extra row in the sheet. Very unlikely for a single owner.
- Google Sheets API free quota: 300 read requests/minute per project — far above this app's needs.
- No offline mode: saving needs an internet connection (the app says clearly when a save did not happen).
- Spreadsheet edits by hand are supported but should keep row 1 headers and `YYYY-MM-DD` dates.
- Anyone with the URL can change or delete data. Google Sheets version history (File → Version history) can restore earlier states.

## Future improvements (not built — keep it simple until needed)
- Expenses / ingredient costs and profit.
- Export current view to CSV/PDF from inside the app.
- Payment split (cash / UPI).
- Daily reminder notification if no sales were entered by closing time.
- PWA offline queue for entries made without signal.
- Weekly view and year-over-year comparison.
