# SoupStation User Guide

## Opening the app
Open your SoupStation link — the dashboard appears straight away (no login). Anyone with the link can use it, so share it only with people you trust.

## Record an order (for every customer)
1. Tap **Add** (phone, bottom bar) or **Add Order** (computer sidebar). The dashboard's **Quick Order Entry** works too.
2. The date is already today. Change it only if you are entering an older order.
3. Type how many **Manchow Soup** and **Manchow Soup with Papdi** this customer bought — or tap **+ / −**.
4. Tap **Cash** or **Online** for how the customer paid (required).
5. Check the dark bar (**Soups** and **Order Total**), then tap **Save Order**. The form clears, ready for the next customer.

Below the form you see **Orders on <date>** with every order's time, items, payment and amount, plus the day's **Cash** and **Online** totals. Tapping Save twice can't create a duplicate order.

## Edit or delete an order
Tap the order in any orders list (Add Order page, Dashboard → Today's Orders, or History → **Orders** on a day). Change items, date or payment → **Update Order**, or **Delete order** → confirm. The price the order was sold at is kept.

Days entered before payment tracking existed appear as one order with payment **Not recorded**. Open it and choose Cash or Online if you know.

## View history
**Sales History** shows every day (sum of its orders) with Orders, Cash and Online columns and totals at the bottom. Tap **Orders** on a day to see each order.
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
- `Orders` — one row per customer order (time, payment Cash/Online, quantities, prices, total) — this is the master data
- `DailySales` — one summary row per day, kept up to date by the app (orders, cash, online, totals). Edit orders in the app, not here.
- `Products` — soups and current prices
- `Settings` — business settings

You can open it any time (Settings → **Test Google Sheets connection** → **Open spreadsheet**) and download it as Excel: **File → Download → Microsoft Excel (.xlsx)**. If you edit it by hand, keep row 1 unchanged and write dates as `2026-11-30`.
