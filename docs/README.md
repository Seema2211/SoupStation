# SoupStation — Daily Soup Sales Manager

A web app for recording how many soups SoupStation sells each day, calculating revenue automatically, and keeping the history in a Google Sheet owned by your own Google account.

| Product | Price |
|---|---:|
| Manchow Soup | ₹40 |
| Manchow Soup with Papdi | ₹45 |

Prices are editable in **Settings** and new soups can be added later. Changing a price never changes past revenue — every saved day keeps the price it was sold at.

## Features

- **Dashboard** — today's soups and revenue, per-product counts, this month's revenue and soups, quick sales entry, daily revenue chart, recent sales, animated steaming-bowl header.
- **Add Daily Sales** — date (defaults to today) + one big input per soup with −/+ buttons, live `qty × price = revenue` maths, total quantity and total revenue, one **Save Daily Sales** button. Duplicate dates are detected and you are asked before anything is overwritten.
- **Sales History** — table (cards on phones) with sort, month filter, exact-date search, view, edit, delete-with-confirmation, filtered/overall totals and a monthly totals table.
- **Analytics** — daily revenue, daily soups per product, monthly revenue, product share, all-time totals and best seller.
- **Monthly Report** — sales days, quantities and revenue per product, totals, averages per sales day, best seller, best day, printable.
- **Settings** — business name, currency display, timezone, prices, active/inactive products, add a product, Google Sheets connection test.
- **Open access** — no login; anyone with the URL can use it. Google credentials stay on the server.

## Technology

| Layer | Choice |
|---|---|
| Framework | Next.js 16 (App Router, Route Handlers), React 19, TypeScript |
| Styling | Tailwind CSS 4, Lucide icons, CSS-only soup animation |
| Charts | Recharts 3 |
| Storage | Google Sheets API v4 (`@googleapis/sheets`) via a Google service account |
| Validation | Shared TypeScript validators + zod (same rules in browser and server) |
| Tests | Vitest (45 automated tests) |
| Hosting | Vercel (free Hobby plan is enough) |

## Run locally

Prerequisite: Node.js 20.9+ (tested with Node 24.13.1, npm 11.8.0).

```bash
cd "D:\Soup Station\soupstation"
npm install
copy .env.example .env.local     # then fill in values — see GOOGLE_SHEETS_SETUP.md
npm run dev                      # http://localhost:3000
```

**Try it without any Google setup (demo mode):** put only `DATA_BACKEND=memory` in `.env.local`. Demo data lives in memory and disappears when the dev server stops; production refuses this setting.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Development server with hot reload |
| `npm run build` | Production build |
| `npm start` | Run the production build locally |
| `npm test` | Automated tests (Vitest) |
| `npm run typecheck` | Generate route types + TypeScript check |
| `npm run lint` | ESLint |
| `npm run check` | typecheck + lint + tests |

## Documentation

| File | Contents |
|---|---|
| [REQUIREMENTS.md](REQUIREMENTS.md) | Business, functional and non-functional requirements |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Structure, data flow, Sheets integration |
| [GOOGLE_SHEETS_SETUP.md](GOOGLE_SHEETS_SETUP.md) | Step-by-step Google Cloud / Sheet setup |
| [VERCEL_DEPLOYMENT.md](VERCEL_DEPLOYMENT.md) | Deploying to your Vercel account |
| [TESTING.md](TESTING.md) | Test cases, expected and actual results |
| [ASSUMPTIONS.md](ASSUMPTIONS.md) | Assumptions, decisions, limitations, future ideas |
| [USER_GUIDE.md](USER_GUIDE.md) | Day-to-day use, including on mobile |
