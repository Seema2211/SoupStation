# Google Sheets Setup

About 10 minutes, once. You never share your Gmail password — every step is done by you in your own browser.

You will end up with three values for `.env.local` (and later Vercel):

| Variable | Where it comes from |
|---|---|
| `GOOGLE_SHEETS_SPREADSHEET_ID` | Step 1 |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_PRIVATE_KEY` | Step 3 |

> A *service account* is a robot identity the server uses to read/write **only the spreadsheets you share with it**. The spreadsheet stays owned by your Gmail. Nothing expires.

## Step 1 — Create the spreadsheet (your Gmail account)
1. Sign in to <https://sheets.google.com> → **Blank spreadsheet** → rename it **SoupStation_Sales_Data**.
2. Copy the ID from the address bar: `https://docs.google.com/spreadsheets/d/`**`1AbC...xyz`**`/edit`.

Leave it empty — the app creates the `DailySales`, `Products` and `Settings` tabs and headers on first use.

## Step 2 — Google Cloud project + Sheets API
1. <https://console.cloud.google.com> → project picker → **New project** `SoupStation` → select it.
2. **APIs & Services → Library** → **Google Sheets API** → **Enable**. (Drive API and billing are not needed.)

## Step 3 — Service account and key
1. **IAM & Admin → Service Accounts → Create service account** → name `soupstation-sheets` → Create → skip roles → Done.
2. Open it → **Keys → Add key → Create new key → JSON**. A `.json` file downloads.
3. From the JSON: `client_email` → `GOOGLE_SERVICE_ACCOUNT_EMAIL`; `private_key` → `GOOGLE_PRIVATE_KEY`.
4. Keep the JSON file private (password manager) or delete it. Never commit, e-mail or paste it in chats.

## Step 4 — Share the spreadsheet with the service account
Spreadsheet → **Share** → paste the service account e-mail → role **Editor** → untick *Notify* → **Share**.

## Step 5 — `.env.local`
In `D:\Soup Station\soupstation`, copy `.env.example` to `.env.local`:

```env
GOOGLE_SERVICE_ACCOUNT_EMAIL=soupstation-sheets@your-project.iam.gserviceaccount.com
GOOGLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nMIIEv...\n-----END PRIVATE KEY-----\n"
GOOGLE_SHEETS_SPREADSHEET_ID=1AbC...xyz
```

## Step 6 — Test
`npm run dev` → <http://localhost:3000> → **Settings → Test Google Sheets connection** → *Connected* → add a day and see the row in `DailySales`.

## Troubleshooting
| Message | Fix |
|---|---|
| "Google Sheets is not configured. Missing environment variables: …" | Add them; restart `npm run dev`. |
| "The app does not have permission to use the spreadsheet" | Step 4 not done / wrong e-mail. |
| "Spreadsheet not found" | Wrong `GOOGLE_SHEETS_SPREADSHEET_ID`. |
| "Google Sheets is busy (rate limit)" | Wait a minute. The app caches reads, so this should be rare. |
| Private key errors (`DECODER routines`) | Paste `private_key` exactly, keep the `\n` sequences. |

## Security notes
- Anyone with the key can edit sheets shared with it. If it leaks: Cloud Console → service account → Keys → delete it, create a new one, update the env var.
- To cut the app off completely, remove the service account from the spreadsheet's Share list.
- The app itself has **no login** (by choice): anyone with the app URL can view, add, edit and delete sales. Keep the URL private. Your Google account and the sheet's other contents are not exposed.
