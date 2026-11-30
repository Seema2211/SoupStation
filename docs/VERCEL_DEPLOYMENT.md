# Deploying to Vercel

> Nothing has been deployed. These are steps for **you** on your own Vercel account. Confirm the app works locally first.

The free **Hobby** plan is enough. No database or file storage — data lives in your Google Sheet, so redeploys never lose data.

## 1. Pre-flight
```bash
cd "D:\Soup Station\soupstation"
npm run check
npm run build
```

## 2. Create the project — choose ONE
**Option A — Vercel CLI (no GitHub):**
```bash
npx vercel login
npx vercel link
```
**Option B — Git:** push to a **private** repo (check `git status` doesn't list `.env.local` or any key file), then <https://vercel.com/new> → Import → Next.js preset.

## 3. Environment variables
Vercel → Project → **Settings → Environment Variables** (Production):

| Name | Value |
|---|---|
| `GOOGLE_SERVICE_ACCOUNT_EMAIL` | service account e-mail |
| `GOOGLE_PRIVATE_KEY` | the `private_key` value (mark **Sensitive**; quotes optional) |
| `GOOGLE_SHEETS_SPREADSHEET_ID` | spreadsheet ID |

Do **not** add `DATA_BACKEND` (production refuses `memory`). No variable may start with `NEXT_PUBLIC_`.

## 4. Deploy
CLI: `npx vercel --prod` · Git: **Deploy** (then automatic on every push).

## 5. Test the deployed app
1. Open the production URL (e.g. `https://soupstation.vercel.app`) — dashboard loads directly, no login.
2. **Settings → Test Google Sheets connection** → *Connected*.
3. Add a test day, check the sheet, refresh the page — still there. Edit it, then delete it.
4. On your phone: browser menu → **Add to Home screen**.

## 6. Access
The app is **open**: anyone who knows the URL can use it. The page is marked `noindex` so search engines don't list it. If you later want to restrict it without code changes, Vercel → Project → **Settings → Deployment Protection** offers password / Vercel-login protection (some options need a paid plan).

## 7. Operations
| Task | How |
|---|---|
| Change prices | App → Settings |
| Rotate the Google key | New key in Cloud Console → update Vercel env → Redeploy |
| Logs | Vercel → Project → Logs |
| Back up data | Google Sheet → File → Download → Microsoft Excel (.xlsx) |
