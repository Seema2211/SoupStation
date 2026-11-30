# SoupStation User Guide

## Opening the app
Open your SoupStation link — the dashboard appears straight away (no login). Anyone with the link can use it, so share it only with people you trust.

## Record today's sales (the daily routine)
1. Tap **Add** (phone, bottom bar) or **Add Daily Sales** (computer sidebar). The dashboard's **Quick Sales Entry** works too.
2. The date is already today. Change it only if you are entering a past day.
3. Type how many **Manchow Soup** and **Manchow Soup with Papdi** you sold — or tap **+ / −**. Leave a box empty if you sold none.
4. Check the dark summary bar: **Total Quantity** and **Total Revenue** update as you type (e.g. 20 + 15 → 35 soups, ₹1,475).
5. Tap **Save Daily Sales**. A green message confirms it was saved to Google Sheets. If it says **Not saved**, nothing was stored — check your internet and tap Save again.

**Already entered this date?** A yellow note tells you. Saving shows *Update existing sales?* with the old and new numbers side by side. Choose **Yes, update record** to replace it, or **Cancel**. The app never creates a second entry for the same day. Tap **Load values** in the yellow note to start from the saved numbers.

## Edit a day
- **Sales History** → pencil icon on the day, or
- **Dashboard → Recent Sales** → tap the day, or
- **Add Daily Sales** → pick that date → **Load values**.

Change the numbers → **Update Daily Sales** → confirm. The price that applied on that day is kept.

## Delete a day
**Sales History** → bin icon (or open the day with the eye icon → **Delete**) → **Delete permanently**. Dashboard and reports update immediately.

## View history
**Sales History** shows every recorded day with totals at the bottom.
- **Month** — show one month.
- **Date** — jump to one exact day.
- **Newest/Oldest first** — sort.
- **Monthly Totals** — tap a month name to filter to it.

## Check monthly revenue
- **Dashboard** shows *Revenue This Month* and *Soups Sold This Month*.
- **Reports** gives the full month: sales days, soups and revenue per product, totals, averages per sales day, best seller, best day and every daily row. Pick another month at the top; **Print** for a paper/PDF copy.
- **Charts (Analytics)** shows daily revenue, daily soups per product, monthly revenue and each soup's share.

## Change prices or add a soup
**Settings → Products & Prices**: edit the price, untick **Active** to hide a soup from the entry form, **Save products**. New prices apply from the next entry; past days keep their old prices. **Add a new soup** creates it with its own columns in the spreadsheet.

## Using it on your phone
- Add it to your home screen: Chrome menu ⋮ → **Add to Home screen** (iPhone Safari: Share → **Add to Home Screen**).
- The number boxes open the number keypad; the big **+ / −** buttons work one-handed.
- Bottom bar: **Home, Add, History, Charts, Reports**. Settings and refresh are at the top right.
- Pull fresh data any time with the ⟳ button (useful if you also entered sales on another device).

## Your data
Everything is stored in the Google Sheet **SoupStation_Sales_Data** in your own Google Drive:
- `DailySales` — one row per day (quantities, prices, revenue, totals, last updated time)
- `Products` — soups and current prices
- `Settings` — business settings

You can open it any time (Settings → **Test Google Sheets connection** → **Open spreadsheet**) and download it as Excel: **File → Download → Microsoft Excel (.xlsx)**. If you edit it by hand, keep row 1 unchanged and write dates as `2026-11-30`.
