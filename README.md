# Second Brain: Server

The API for a private, single-user app that combines a **Library** (save YouTube, X, Instagram and Reddit links, notes, images and documents, and find them again) with **life planning** (life areas, goals, tasks, habits, journal).

Node.js 20.19+ · plain JavaScript (ES modules) · Express 5 · MongoDB + Mongoose · Zod · Cloudinary · Vitest

The web app lives in a separate repo (`../client`). This server only serves JSON under `/api`.

---

## Run it locally

### What you need

- **Node.js 20.19 or newer**: check with `node -v`.
- **MongoDB** running on your machine (MongoDB Community Server, default port 27017), or a free MongoDB Atlas cluster.
- A free **Cloudinary** account, for uploaded images and documents.

### 1. Install

```bash
npm install
```

### 2. Create `.env`

```bash
cp .env.example .env
```

Fill it in:

| Variable | Local value | Notes |
| --- | --- | --- |
| `NODE_ENV` | `development` | |
| `PORT` | `4000` | The client's dev proxy expects 4000. |
| `MONGODB_URL` | `mongodb://127.0.0.1:27017/second-brain` | Use **`127.0.0.1`, not `localhost`**: Node tries IPv6 for `localhost` and MongoDB only listens on IPv4. |
| `SESSION_SECRET` | 32+ random characters | Generate: `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"` |
| `FRONTEND_URL` | `http://localhost:5173` | The exact address you open the app at. Comma-separate several, e.g. `http://localhost:5173,http://localhost:5174`. Logins from other addresses are refused. |
| `INITIAL_PASSWORD` | your password (12–72 characters) | Only read by the seed script. Delete the line after seeding. |
| `CLOUDINARY_API_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | from Cloudinary → Dashboard → API Keys | |
| `CLOUDINARY_FOLDER` | `second-brain` (default) | Optional. All uploads go into this folder. |

Each variable must appear **once**. If the configuration is wrong, the server refuses to start and lists which settings are wrong (it never prints their values).

### 3. Set up the database (once)

```bash
npm run db:seed
```

This saves your password (bcrypt hash), creates the 12 default life areas, and builds the indexes, including the one used by search. It's safe to run again: it never overwrites an existing password or areas. After it succeeds you can delete `INITIAL_PASSWORD` from `.env`.

### 4. Start

```bash
npm run dev       # http://localhost:4000, restarts when you change a file
```

Check it's up: open http://localhost:4000/api/health and you should get `{"success":true,"data":{"status":"ok"}}`.

Now start the client (`cd ../client && npm run dev`) and open http://localhost:5173.

### 5. Allow PDFs in Cloudinary (once)

Cloudinary → Settings → Security → turn on **"Allow delivery of PDF and ZIP files"**. Free accounts block it by default, and opening an uploaded PDF then fails with HTTP 401. Images work either way.

### Tests

```bash
npm test          # 48 tests; uses fakes, so no database or Cloudinary needed
```

### Troubleshooting

| Problem | Fix |
| --- | --- |
| `connect ECONNREFUSED ::1:27017` | Use `127.0.0.1` instead of `localhost` in `MONGODB_URL`. |
| `connect ECONNREFUSED 127.0.0.1:27017` | MongoDB isn't running. On Windows, start the **MongoDB** service (Services app). |
| `Invalid environment configuration` | The message lists which variable is missing or too short. |
| Login says "This request came from an origin that is not allowed" (403) | The app's address isn't in `FRONTEND_URL` (check the port: 5173 vs 5174). Restart the server after editing `.env`. |
| "Too many attempts" | 8 failed logins per 15 minutes. Wait, or restart the server locally (limits are in memory). |
| Forgot the password | There's no recovery by design. Delete the `appsettings` collection's document in MongoDB, set `INITIAL_PASSWORD`, and run `npm run db:seed` again. Your data is untouched. |
| Uploaded PDF gives 401 | See step 5. |
| Instagram links have no thumbnail | Instagram often blocks previews; the link is still saved. |

---

## Deploy (free: MongoDB Atlas + Render + Vercel)

```
phone / browser ──► Vercel (the app) ──/api/*──► Render (this server) ──► MongoDB Atlas
                                                         └──────────────► Cloudinary
```

Vercel forwards `/api/*` to Render, so the browser only ever sees one site. That keeps the strict, HTTP-only session cookie working, with no CORS.

### 1. MongoDB Atlas (database)

1. Create a free **M0** cluster at https://cloud.mongodb.com.
2. **Database Access** → give a separate app user read/write privileges only on the `second-brain` database. Use a unique random password.
3. In the [Atlas IP access list](https://www.mongodb.com/docs/atlas/security/ip-access-list/), add the service's [Render outbound IP ranges](https://render.com/docs/outbound-ip-addresses) from **Connect → Outbound** once the service exists. These ranges can be shared with other tenants. Prefer dedicated egress when available. Use a temporary entry for your own IP during seeding. Avoid `0.0.0.0/0`.
4. **Connect → Drivers** → copy the connection string, and **add a database name** before the `?`:
   `mongodb+srv://USER:PASS@cluster0.xxxxx.mongodb.net/second-brain?retryWrites=true&w=majority`

### 2. Seed the Atlas database (once, from your computer)

```bash
# macOS / Linux / Git Bash
MONGODB_URL="mongodb+srv://…/second-brain?…" INITIAL_PASSWORD="your password" npm run db:seed
```

```powershell
# Windows PowerShell
$env:MONGODB_URL="mongodb+srv://…/second-brain?…"; $env:INITIAL_PASSWORD="your password"; npm run db:seed
```

Variables set on the command line take priority over `.env`, so your local settings are untouched.

### 3. Render (this server)

1. Push this repo to GitHub.
2. Render → **New → Web Service** → pick the repo.
   - Runtime: **Node** · Build command: `npm install` · Start command: `npm start`
   - Instance type: **Free**
   - Advanced → Health check path: `/api/health`
3. **Environment variables:**

   | Variable | Value |
   | --- | --- |
   | `NODE_ENV` | `production` |
   | `MONGODB_URL` | your Atlas string (with `/second-brain`) |
   | `SESSION_SECRET` | a **new** random string (don't reuse your local one) |
   | `FRONTEND_URL` | your Vercel address, e.g. `https://my-second-brain.vercel.app` (no trailing slash) |
   | `TRUST_PROXY` | `2` (Vercel + Render) |
   | `CLOUDINARY_API_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | same as local |

   Don't set `PORT`; Render provides it. Don't set `INITIAL_PASSWORD`; seeding is done in step 2.
4. Deploy. Then open `https://<your-service>.onrender.com/api/health` and you should see `"status":"ok"`.

You won't know the Vercel address until the client is deployed. Deploy the client next, then come back, set `FRONTEND_URL`, and redeploy.

### 4. Vercel (the client)

See the client README: set the Render address in `vercel.json` and deploy.

### Good to know

- **Cold starts:** Render's free tier sleeps after ~15 idle minutes. The first request after that takes 30–60 seconds (the app shows "waking up"). The pages themselves load instantly from Vercel.
- **Cookies in production:** `NODE_ENV=production` makes the session cookie `Secure` (HTTPS only), named `__Host-sb_sid`.
- Settings exports regular data in plaintext. Back up the encrypted vault separately in **Passwords**.
- Changing the sign-in password signs out other devices. Change the vault master password separately inside the vault.

### Vault deployment and security

Deploy this API before deploying the client. No new secrets, migration or seed step are needed. The single owner's vault uses a separate `vaults` collection. Keep it out of generic search, AI tools, export and reset. Never put the master password or a vault key into an environment variable.

- Use production mode, the exact HTTPS frontend origin, Secure cookies and trusted proxy settings matching the real proxy chain. The vault checks Express HTTPS, the browser origin, cookie configuration and the MongoDB driver's TLS options in production. Retain certificate and hostname checks. Keep direct Render access and shorter proxy paths in mind when configuring IP rate limits.
- Require MFA on Git hosting, Vercel, Render and Atlas. Restrict deploy rights, review dependency and service-worker updates, and keep preview environments separate. Disable body, cookie and header logging, session replay and injected scripts. Keep command monitoring and database profiling off for vault traffic.
- `POST /api/vault/read` accepts an empty JSON object. `PUT /api/vault` accepts an encrypted snapshot, the next write-token hash and the current write token. Both require a session, an allowed origin, JSON and CSRF protection. The first writer creates revision 1. Later writes require the previous revision and proof of the random token stored inside the current encrypted payload. A conflict requires a fresh unlock. There is no vault reset endpoint.
- The API sees traffic timing, approximate size, cryptographic metadata, ciphertext and a rotating write proof. Anyone with a copy of the database can try master passwords offline. Server checks cannot prevent an administrator from deleting data or replaying an older valid snapshot. Keep an independent encrypted backup.
- Before real use, check with disposable credentials that production serves the vault CSP, only encrypted records reach the API, incorrect passwords and modified backups fail, a stale write cannot overwrite a newer save, and encrypted backups restore on a second device.

---

## Architecture

```
src/
  index.js            boot: validate env → connect MongoDB → start trash purge → listen
  app.js              helmet → logger → JSON → cookies → no-store → rate limit → origin check → /api routes → errors
  config/             env.js (Zod-validated settings), db.js, defaultAreas.js
  routes/             URL → handler. Every private route goes through requireAuth + validate(Zod)
  lib/crud.js         generic CRUD engine: goals, tasks, habits, journal and buylist are config objects in resources/
  resources/          goals.js, tasks.js, habits.js, journal.js, buylist.js (schemas + business rules)
  controllers/        auth.controller.js, items.controller.js (Library)
  services/           auth, areas, today, dashboard, search, data (export / delete-all), habits
  services/library/   detect.js (URL → category + duplicate key), metadata.js (oEmbed / Open Graph),
                      storage.js (Cloudinary), trash.js (30-day purge)
  repositories/       session + settings storage (swapped for in-memory fakes in tests)
  models/             area, action (goal, task, habit + logs), journal, item, buy, access (password, sessions)
  middleware/         auth (session + CSRF), validate, originCheck, rateLimit, upload, errorHandler
  utils/              dates, text, serialize, response envelope, cookies, crypto, password
scripts/seed.js       first-time setup
tests/                auth.test.js, logic.test.js, library.test.js
```

### How things connect

```
Life area ─┬─ Goal ─┬─ sub-goals
           │        ├─ Tasks
           │        ├─ Habits ── daily logs
           │        ├─ Progress entries (measurable goals: weight, savings…)
           │        └─ Library items (e.g. a tutorial saved for "Learn React")
           ├─ Tasks, Habits, Journal entries, Library items (directly)
```

All links are optional. A task or item linked to a goal inherits that goal's area. Deleting a goal or area *detaches* what pointed at it and never deletes it. An area with active goals, tasks or habits can't be deleted; archive it instead.

### Conventions

- **Responses:** `{ success: true, data }` or `{ success: false, error: { code, message, details? } }`. `details` maps field names to messages, e.g. `{ url: ["…"] }`.
- **IDs:** `id` (string) in every response; never `_id`.
- **Dates:**
  - Calendar days (due dates, habit logs, journal) are `"YYYY-MM-DD"` strings.
  - The client sends its local `?today=`, so time zones never move things to the wrong day.
- **Security:**
  - One password, stored as a bcrypt hash in the database.
  - Server-side sessions: only a SHA-256 of the token is stored, with a 14-day sliding and 60-day absolute expiry.
  - HTTP-only `SameSite=Strict` cookie.
  - CSRF token in `X-CSRF-Token` on every write, plus an Origin check.
  - Zod on every input, and Mongoose `sanitizeFilter`.
  - Rate limits: 8 failed logins per 15 minutes; 300 requests per minute.

## Expenses and food

The new collections are `expenses`, `monthlybudgets` and `foodentries`. Existing installations require no migration or seed step. The collections participate in the existing JSON backup and password-confirmed reset under `expenses`, `monthlyBudgets` and `foodEntries`.

All routes use the app session and require the existing CSRF header for writes. Each collection supports GET and POST, plus GET, PATCH and DELETE at `/:id`. Dates are local calendar dates and amounts are positive integer paise (₹12.50 is 1250).

| Route | Body | List filters |
| --- | --- | --- |
| `/api/expenses` | `amountPaise`, `purpose`, `date`, optional `category` (defaults to Other) | `month` (YYYY-MM), `q` |
| `/api/budgets` | POST sets or replaces `amountPaise` for a unique `month` (YYYY-MM). PATCH changes only the amount. | `month` |
| `/api/food` | `food`, `meal`, `date`, local `time` (HH:mm), optional `notes` and whole `calories` | `date`, inclusive `from` and `to`, `q`, `limit` |

`GET /api/expenses/month?month=2026-12&today=2026-12-17` returns the full monthly ledger, its optional budget, the previous comparison period’s last day, and the sum in paise for that period (null if no entries). The client computes weekly and category totals from the full ledger. The food timeline uses the week’s entries and Repeat meal loads the latest 60 entries before the selected day.

## Terms, sleep and watchlist

These use separate MongoDB collections (`terms`, `sleepsessions`, `watchentries`). No migration or reseeding is required. They use the existing session and CSRF protection, global search, backup and password-confirmed reset. Backup keys are `terms`, `sleepSessions` and `watchlist`.

Each resource supports GET and POST on the collection and GET, PATCH and DELETE on `/:id`.

| Path | Fields | List filters |
| --- | --- | --- |
| `/api/terms` | Required `term` and `definition`, optional `example`, `source`, `tags` | `q`, `tag`, `limit` |
| `/api/sleep` | Required `startAt` and `endAt` as ISO timestamps with offsets, optional `label` | `date`, `from`, `to` (inclusive wake dates) |
| `/api/watchlist` | Required `title`, optional `type` (MOVIE, SERIES, STANDUP, DOCUMENTARY, OTHER), `status` (WATCHLIST or WATCHED), `watchedOn`, `rating` (1–5), `notes` | `status`, `type`, `month` (YYYY-MM), `q`, `limit` |

Sleep is measured in whole minutes, up to 24 hours per session. Send the local offset in `endAt` so `sleepDate` reflects the wake date. For example, `2026-12-16T23:00:00+05:30` to `2026-12-17T06:30:00+05:30` returns 450 `durationMinutes` on December 17. The client sums sessions by wake date. Overlapping periods return a conflict.

Set `watchedOn` to the local calendar day when marking a title WATCHED. Moving it back to WATCHLIST clears its date and rating.

## API (`/api`)

| Area | Endpoints |
|---|---|
| Auth | `POST /auth/login {password}` → `{csrfToken}` · `POST /auth/logout` · `GET /auth/me` → `{csrfToken}` · `POST /auth/change-password` |
| Overview | `GET /today?today=&since=` · `GET /dashboard?today=&since=` · `GET /search?q=` |
| Life areas | `GET /areas` · `POST /areas` · `POST /areas/reorder {ids}` · `GET /areas/:id` (everything in the area) · `PATCH /areas/:id` · `DELETE /areas/:id` |
| Goals | `GET/POST /goals` · `GET/PATCH/DELETE /goals/:id` · `POST /goals/:id/progress {value, note?}` · `DELETE /goals/:id/progress/:entryId` |
| Tasks | `GET/POST /tasks` (`?due=overdue\|today\|upcoming&open=true&goalId=`) · `GET/PATCH/DELETE /tasks/:id` |
| Habits | `GET/POST /habits` (with streak stats) · `GET/PATCH/DELETE /habits/:id` · `POST /habits/:id/log {date, completed}` |
| Journal | `GET/POST /journal` (`?q=&tag=&from=&to=`) · `GET/PATCH/DELETE /journal/:id` |
| Buylist | `GET/POST /buylist` (`?status=WANT\|BOUGHT\|DROPPED&kind=PRODUCT,TRIP&q=`) · `GET/PATCH/DELETE /buylist/:id` |
| Library | `GET /items` (`?category=youtube,note&tag=&q=&status=inbox&pinned=true&trash=true&goalId=&lifeAreaId=&page=&limit=`) · `GET /items/stats` · `GET /items/tags` · `POST /items {url}` or `{content}` · `POST /items/upload` (multipart `file`, max 10 MB) · `GET/PATCH /items/:id` · `DELETE /items/:id[?permanent=true]` · `POST /items/:id/restore` · `DELETE /items/trash` |
| Settings | `GET /settings/export` (JSON backup) · `POST /settings/delete-all {password, confirm:"DELETE"}` |
| Health | `GET /health` |

### Library categories

| category | from | metadata |
|---|---|---|
| `youtube` | youtube.com / youtu.be links | YouTube oEmbed: title, channel, thumbnail |
| `x` | x.com / twitter.com links | X oEmbed: post text, author |
| `instagram` | instagram.com links | Open Graph (often blocked by Instagram) |
| `reddit` | reddit.com / redd.it links | Reddit oEmbed, then Open Graph |
| `image` | jpg/png/webp/gif upload, or an image URL | the image itself |
| `doc` | pdf/doc/docx upload, or a document URL | file name |
| `note` | `content` with no URL | first line becomes the title |
| `link` | any other URL | Open Graph |

Saving a URL you already have returns the existing item with `duplicate: true`: tags are merged, the item moves back to the inbox, and it's restored from trash if needed. Deleted items stay in the trash for 30 days, and then their Cloudinary files are removed too.
