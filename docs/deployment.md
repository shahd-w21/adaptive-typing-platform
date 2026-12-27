# TypeFlow Deployment, Integrations, SEO & Troubleshooting Guide

This is the single operational guide for TypeFlow's live production stack (**Neon PostgreSQL**, **Vercel Client + API**, **Google OAuth 2.0**, **SMTP Email**, **LLM Text Generation**, **SEO / Google Search Console**, and real issues encountered and solved).

> [!IMPORTANT]
> Never commit real `.env` files, `.env.production` files, Neon connection strings, API keys, OAuth client secrets, SMTP passwords, or admin credentials. Only `.env.example` and `.env.production.example` belong in Git.

---

## 1. Live Production Architecture

| Component | Host | URL / Entry | Root Directory | Build Command |
| --- | --- | --- | --- | --- |
| **Database** | Neon PostgreSQL 16 | Pooled (`-pooler`) for runtime; Direct for CLI | — | — |
| **Backend API** | Vercel (Node `24.x`) | `https://typeflow-api-three.vercel.app` (`server/src/app.js` lazy handler → `server/index.js`) | `server` | `npm run build` |
| **Frontend Client** | Vercel (Vite) | `https://typeflowx.vercel.app` (static `dist/` + `client/vercel.json`) | `client` | `npm run build` |

### Why `/api/:path*` is Proxied Through the Client Domain

[`client/vercel.json`](../client/vercel.json) rewrites `/api/:path*` to `https://typeflow-api-three.vercel.app/api/:path*` before the SPA fallback (`/(.*) -> /index.html`).

- When the client calls `https://typeflowx.vercel.app/api/v1/...` (or `VITE_API_URL=/api/v1`), auth cookies are treated as **first-party** on `typeflowx.vercel.app` instead of fragile third-party cross-site cookies blocked by modern browsers after OAuth redirects or reloads.
- If the client instead calls `https://typeflow-api-three.vercel.app/api/v1` directly (cross-origin), the API **must** have `COOKIE_SAME_SITE=none` and `COOKIE_SECURE=true`, and Chrome/Safari privacy protections may still interfere with cross-site cookies.

---

## 2. Database Setup & Sync (Neon PostgreSQL)

### 2.1 Local Production-Mode Environment File (CLI Only)

Vercel does **not** read `server/.env.production`; it is only used locally for running migrations, seeding, course syncs, and one-off admin/student provisioning.

```powershell
Copy-Item server/.env.production.example server/.env.production
```

Fill in `server/.env.production`:
- `NODE_ENV=production`
- `DATABASE_URL`: Neon **pooled** connection string (hostname contains `-pooler`)
- `DIRECT_DATABASE_URL`: Neon **direct** connection string (no `-pooler`, used by Prisma CLI & scripts)
- `JWT_SECRET`: random 64-char hex (`node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`)

### 2.2 Apply Committed Migrations

Never run `migrate dev`, `migrate reset`, `db push`, `npm run db:seed`, or integration tests against shared Neon.

```powershell
cd server
$env:NODE_ENV = 'production'
npx prisma migrate status --config prisma.config.mjs
npx prisma migrate deploy --config prisma.config.mjs
Remove-Item Env:NODE_ENV
```

### 2.3 Seed Starter Content & Sync Published Courses

From the repository root, run the production-safe content seed (validates and imports starter key groups, immutable policy settings, and reviewed JSON courses without creating user accounts):

```powershell
$env:NODE_ENV = 'production'
npm run content:seed
Remove-Item Env:NODE_ENV
```

**Current Neon `neondb` course catalog (synced 27 December 2026 — 6 published courses, 26/26 lessons with curated text, 0 dev user accounts):**

| Course Slug | Version | Units | Lessons (with text) | Source |
| --- | --- | --- | --- | --- |
| `fluency-and-cadence` | `v1.0.0` | 2 | 4 (4) | `server/prisma/content/courses/fluency-and-cadence.json` |
| `foundations-touch-typing` | `v1.0.0` | 3 | 7 (7) | `server/prisma/content/courses/foundations-touch-typing.json` |
| `numbers-and-symbols` | `v1.0` | 2 | 3 (3) | `STARTER_DEVELOPMENT_COURSES` (`server/prisma/seed.js`) |
| `speed-builders` | `v1.0` | 2 | 4 (4) | `STARTER_DEVELOPMENT_COURSES` (`server/prisma/seed.js`) |
| `typing-basics` | `v1.0` | 2 | 4 (4) | `STARTER_DEVELOPMENT_COURSES` (`server/prisma/seed.js`) |
| `writing-stories` | `v1.0` | 2 | 4 (4) | `STARTER_DEVELOPMENT_COURSES` (`server/prisma/seed.js`) |

> **Note:** `pg` logs a harmless warning when Neon URLs use `sslmode=require` (`treated as verify-full`). Switching Neon URLs to `sslmode=verify-full` silences it when convenient.

---

## 3. Vercel API & Client Configuration

### 3.1 Backend API Project (`server`)

- **Root Directory:** `server`
- **Include source files outside the Root Directory:** **Enabled** (required so `@typeflow/shared` in `packages/shared` resolves)
- **Build Command:** `npm run build` (runs `prisma generate --config prisma.config.mjs`)
- **Node.js Version:** `24.x`

| Variable | Required | Production Value / Notes |
| --- | --- | --- |
| `NODE_ENV` | Yes | `production` |
| `DATABASE_URL` | Yes | Neon **pooled** connection string |
| `JWT_SECRET` | Yes | 32+ chars random hex secret |
| `CLIENT_URL` | Yes | Exact client origin: `https://typeflowx.vercel.app` (**no trailing `/`**) |
| `COOKIE_SAME_SITE` | Yes | `none` for direct cross-origin API calls; `lax` works only when all API traffic goes through the client `/api/*` rewrite proxy |
| `COOKIE_SECURE` | Yes | `true` |
| `MAIL_FROM` | Optional | Verified sender (e.g. `TypeFlow <verified@domain.com>`); blank falls back to default |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_SECURE` / `SMTP_USER` / `SMTP_PASSWORD` | Optional | SMTP credentials (e.g. `smtp.gmail.com`, port `465`, `SMTP_SECURE=true`) |
| `LLM_PROVIDER` / `LLM_API_KEY` / `LLM_MODEL` / `LLM_BASE_URL` | Optional | `none` (fallback only), `openai` (OpenAI / Groq / OpenRouter / NVIDIA NIM), or `gemini` |
| `LLM_TIMEOUT_MS` / `LLM_TOTAL_BUDGET_MS` | Optional | Defaults `4000` / `7000` (recommended `8000` / `12000` for live LLM) |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` / `GOOGLE_CALLBACK_URL` | Optional | See Section 4 below |
| `CRON_SECRET` | Optional | 16+ chars random secret protecting `GET /api/v1/internal/cron` |
| `ARTIFACT_DIR` | Leave unset | Serverless disks are ephemeral |

Verify after deploy:
- `https://typeflow-api-three.vercel.app/health/live` → `{"status":"ok"}`
- `https://typeflow-api-three.vercel.app/health/ready` → `{"status":"ready"}`
- `https://typeflow-api-three.vercel.app/api/v1/courses` → `200 OK`
- `GET /` intentionally returns `404 {"error":{"code":"NOT_FOUND"}}`.

### 3.2 Frontend Client Project (`client`)

- **Framework Preset:** `Vite`
- **Root Directory:** `client`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **Node.js Version:** `24.x`

| Variable | Required | Value |
| --- | --- | --- |
| `VITE_API_URL` | Yes | `/api/v1` (recommended with `client/vercel.json` proxy) or `https://typeflow-api-three.vercel.app/api/v1` |

> **Security note:** Vercel blocks storing sensitive/server values under `VITE_*` prefixes because `VITE_` variables are bundled into browser JavaScript. Only `VITE_API_URL` belongs in the client project.

---

## 4. Google OAuth 2.0 (OIDC + PKCE) Setup

1. **Google Cloud Console → APIs & Services → Credentials → OAuth 2.0 Client ID:**
   - **Authorized JavaScript origins:** `https://typeflowx.vercel.app` (and `http://localhost:5173` for local dev).
   - **Authorized redirect URIs:**
     - **Production (with Vercel `/api/:path*` proxy):** `https://typeflowx.vercel.app/api/v1/auth/google/callback`
     - **Production (direct API fallback, only if not proxying):** `https://typeflow-api-three.vercel.app/api/v1/auth/google/callback`
     - **Local dev:** `http://localhost:5000/api/v1/auth/google/callback`
2. **Backend Vercel env vars:** Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_CALLBACK_URL` to match the exact redirect URI registered in Google Cloud Console.
3. **Post-OAuth routing (`server/src/modules/auth/routes.js`, `postOAuthDestination`):**
   - `admin` → `/admin` (fixed in commit `471680c`; previously admins were sent to `/dashboard`, which is student-only).
   - `student` with `placementDone === false` → `/placement`.
   - Returning `student` → `/dashboard`.
4. **How cookies stay intact:** The `oauth_state` cookie is issued on `/auth/google` and cleared on `/auth/google/callback`; the session cookie (`token`) is set `httpOnly`, `Secure` (in prod), and read by `GET /api/v1/auth/me`. Use the `/api/:path*` proxy + `COOKIE_SAME_SITE=none` / `COOKIE_SECURE=true` as needed so `/auth/me` never returns `401 UNAUTHENTICATED` after redirect.

---

## 5. Email Delivery (SMTP)

- **Local development:** Mailpit runs via Docker Compose (`SMTP_HOST=localhost`, `SMTP_PORT=1025`, inbox at `http://localhost:8025`). No real emails leave your machine.
- **Production SMTP:** Works with any Nodemailer-compatible SMTP server (Gmail SMTP with `smtp.gmail.com`, port `465`, `SMTP_SECURE=true`, and a **16-character App Password**, or free transactional providers such as **Brevo** or **Resend** SMTP relays for higher deliverability and custom sender domains).
- **Smoke test:** Run `node server/src/scripts/verify-mail.js` with `NODE_ENV=production` to verify transport connectivity and redacted send results.
- **HTML templates:** XSS-safe HTML + plain-text templates live in `server/src/integrations/mailer/templates.js`.

---

## 6. AI / LLM Text Generation (Practice & Review Only)

- **Strict mode boundary (`SYS-63`):** `isLlmPermittedForSpec()` restricts LLM generation strictly to **standalone `practice` and `review`**. Courses (`mode: 'lesson'` and course-bound sessions) always serve validated authored/deterministic text with **zero LLM calls**.
- **Provider compatibility:** `server/src/integrations/llm/client.js` supports `openai` (OpenAI, Groq, OpenRouter, NVIDIA NIM) and `gemini` (`generateContent`), with strict timeouts, JSON object output (`response_format: { type: 'json_object' }`), and grounded curated English word banks.
- **Model selection gotcha (Groq / reasoning models):**
  - Prefer **non-thinking / non-reasoning models** for low latency and predictable free-tier token usage. Thinking models spend tokens on hidden reasoning and frequently truncate or time out into `fallback`.
  - For models that still emit reasoning tokens, `client.js` raises `max_tokens` (`4096` for `openai/gpt-oss*`, `2048` otherwise) and sets `reasoning_effort: 'low'` (`openai/gpt-oss*`) or `'none'` (`qwen/qwen3*`).
- **Validation & fallback:** Every LLM output is normalized and checked by `validateExerciseText()` for alphabet, focus-key density, length, and blocked words. On timeout, rate limit, or invalid output, the session falls back cleanly to validated real-word deterministic drills focused on the learner's weak keys.

---

## 7. SEO, Social Previews & Google Search Console

TypeFlow's full client-side and Vercel-layer SEO setup targets `https://typeflowx.vercel.app`.

### 7.1 Implemented SEO Files & Behavior

| Asset / File | Purpose |
| --- | --- |
| [`client/public/og-image.png`](../client/public/og-image.png) | `1200×630` PNG social share preview (`TypeFlow\|` serif wordmark + matte `A S D F J K` home-row keycaps on dark navy grid) |
| [`client/public/robots.txt`](../client/public/robots.txt) | Allows `/`, `/practice`, `/about`, `/privacy`, `/how-it-works`; blocks `/api/`, auth, session, and admin routes; links sitemap |
| [`client/public/sitemap.xml`](../client/public/sitemap.xml) | 4 canonical public URLs (`/`, `/practice`, `/about`, `/privacy`) with `lastmod`, `changefreq`, `priority`, and `en`/`ar`/`x-default` `hreflang` alternates |
| [`client/public/site.webmanifest`](../client/public/site.webmanifest) | PWA metadata, icons, theme/background colors, and categories |
| [`client/public/googled1990b8ea57be90a.html`](../client/public/googled1990b8ea57be90a.html) | Google Search Console URL-prefix HTML verification file |
| [`client/index.html`](../client/index.html) | Static `<title>`, description, canonical, `hreflang`, `robots`, `theme-color` (light/dark), Open Graph, Twitter Card, `<noscript>`, and static JSON-LD (`Organization`, `WebSite`, `WebApplication`, `FAQPage`) |
| [`client/src/app/seo.js`](../client/src/app/seo.js) | `<RouteSeo />` mounted in `router.jsx`: updates bilingual (`en`/`ar`) `<title>`, description, `robots`, canonical, Open Graph, Twitter Card, and per-route JSON-LD (`FAQPage`, `AboutPage`, `WebPage`, `BreadcrumbList`). Canonicalizes `/how-it-works` → `/privacy`. Marks private/auth/admin/session/404 routes `noindex, nofollow` and strips JSON-LD |
| [`client/vercel.json`](../client/vercel.json) | Adds `X-Robots-Tag: noindex, nofollow` on `/api/:path*`, security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`), and `Content-Type` / `Cache-Control` headers for SEO assets |
| [`client/tests/unit/seo.test.js`](../client/tests/unit/seo.test.js) | 4 automated unit tests guarding `index.html`, static SEO assets, route resolution, canonical dedupe, `noindex` rules, and `vercel.json` headers |

### 7.2 Google Search Console Status & Maintenance

1. **Property type:** **URL prefix (`بادئة عنوان URL`)** — `https://typeflowx.vercel.app/` (required on `vercel.app` subdomains because DNS TXT records cannot be added).
2. **Verification:** HTML file (`googled1990b8ea57be90a.html` in `client/public/`).
3. **Sitemap:** `/sitemap.xml` submitted and accepted (**`تم الإجراء بنجاح`**, **4 pages discovered**).
4. **Indexing & discovery expectations:**
   - Brand-new sites typically take **days to 2–3 weeks** to appear in Google Search (`site:typeflowx.vercel.app` checks indexing before broad keywords rank).
   - Manual **Request indexing** has a small daily quota on new properties (*"تم تجاوز الحصة"* is normal; retry the next day if needed).
   - **Optional next steps:** Import the verified GSC property into **Bing Webmaster Tools** (covers Bing, DuckDuckGo, and Yahoo), verify social previews after deploys (platforms cache `og-image.png`), and add backlinks in the GitHub repo **Website** field, `README.md`, portfolio, and LinkedIn.

---

## 8. Provisioning Accounts & Scheduled Maintenance

### 8.1 Production Admin Account
Run once from the repository root (`ADMIN_PASSWORD` must be 12–72 bytes with at least one letter and one number):

```powershell
$env:NODE_ENV = 'production'
$env:ADMIN_EMAIL = 'admin@yourdomain.com'
$env:ADMIN_PASSWORD = Read-Host 'Admin password' -MaskInput
node server/src/scripts/create-admin.js
Remove-Item Env:ADMIN_EMAIL, Env:ADMIN_PASSWORD, Env:NODE_ENV
```

### 8.2 Verified Student Account (Without SMTP)

```powershell
$env:NODE_ENV = 'production'
$env:STUDENT_EMAIL = 'demo@typeflow.app'
$env:STUDENT_PASSWORD = Read-Host 'Student password' -MaskInput
$env:SEED_SAMPLE_DATA = 'true'
node server/src/scripts/create-student.js
Remove-Item Env:STUDENT_EMAIL, Env:STUDENT_PASSWORD, Env:SEED_SAMPLE_DATA, Env:NODE_ENV
```

### 8.3 Daily Maintenance Cron
[`server/vercel.json`](../server/vercel.json) schedules `GET /api/v1/internal/cron` daily at `00:00 UTC` (`0 0 * * *`). When `CRON_SECRET` is configured, Vercel sends `Authorization: Bearer <CRON_SECRET>` and runs due `purge-keystroke-logs`, `privacy-artifact-cleanup`, and `pregenerate-texts` jobs via `JobRun` leases.

---

## 9. Smoke Test Checklist

1. **Public & SPA Refresh:** Open `/`, `/practice`, `/about`, and `/privacy`; refresh sub-routes directly.
2. **SEO Assets:** Verify `/robots.txt`, `/sitemap.xml`, `/site.webmanifest`, `/og-image.png`, and `<title>` / meta tags switching cleanly between EN and AR.
3. **Guest Mode:** Complete a guest Practice run without signing in.
4. **Auth & OAuth:** Sign in with email/password and Google OAuth; confirm `/api/v1/auth/me` stays `200` after a full page refresh, students route to `/placement` (when `placementDone === false`) or `/dashboard`, and admins route to `/admin`.
5. **Courses, Practice & Progress:** Enroll in one of the 6 courses, finish a deterministic lesson, run adaptive practice/review, and check `/progress`.
6. **Admin:** Verify `/admin` tabs (Overview, Courses, Users, Audit Log) load live Neon data.

---

## 10. Troubleshooting (Issues Encountered & Fixes)

| Symptom | Root Cause | Fix |
| --- | --- | --- |
| `Invalid export found in module "/var/task/server/src/app.js"` | Vercel Express detector requires a default export in `src/app.js` | Keep the lazy default handler export in `server/src/app.js` (delegating to `server/index.js`) |
| `Error: Invalid environment: CLIENT_URL` | Missing `https://`, trailing `/`, or whitespace/newline | Set `CLIENT_URL` to exact `https://typeflowx.vercel.app`, save, redeploy |
| `Error: Invalid environment: MAIL_FROM` | Blank `MAIL_FROM=""` failed strict validation before `abf2209` | Use `emptyToUndefined` (commit `abf2209`+) or set a valid `MAIL_FROM` |
| `500` on `OPTIONS` preflight / CORS error | API deployment crashed on startup before reaching Express CORS | Check Vercel API Logs for `Invalid environment` or `DATABASE_URL` errors |
| Google OAuth succeeds, user saved in Neon, then redirects back to `/register` with `UNAUTHENTICATED` on `/me` | Cross-site cookie dropped between `vercel.app` origins or mismatched callback host | Proxy `/api/:path*` in `client/vercel.json`, set `GOOGLE_CALLBACK_URL` to `https://typeflowx.vercel.app/api/v1/auth/google/callback`, add it in Google Cloud Console, and configure `COOKIE_SAME_SITE=none` + `COOKIE_SECURE=true` (or `lax` when strictly same-origin via proxy) |
| Vercel rejects env var with *"Remove the public framework prefix"* | Secret/server variable entered with a `VITE_` prefix | Remove `VITE_` prefix; server secrets belong only in the **API** Vercel project |
| Admins redirected to student `/dashboard` after Google OAuth | Callback hardcoded `/dashboard` | Fixed in commit `471680c` via `postOAuthDestination(user)` |
| Local `npm run dev` / job runner prints `Connection terminated due to connection timeout` | Docker Desktop Linux engine stopped or unresponsive (`500`) | Restart Docker Desktop (or `wsl --shutdown`), confirm `docker info`, then run `npm run db:up` |
| `pg` warning about `sslmode=require` on Neon | Newer `pg` maps `require` to `verify-full` | Harmless; optionally update Neon URLs to `sslmode=verify-full` |
| LLM practice/review constantly hits `fallback` or returns weird text like `abc,def...` / `cat cat cat` | Thinking/reasoning model spent token budget before output, deprecated Groq model, or ungrounded prompt | Switch to a non-thinking model, keep grounded real-word bank + JSON `response_format` (`3ce86a4`), and raise `LLM_TIMEOUT_MS`/`LLM_TOTAL_BUDGET_MS` |
| Google Search Console shows `تعذّر جلب الملف` on first sitemap submit | Transient initial fetch delay after fresh deploy | Confirm `/sitemap.xml` is reachable, then resubmit — resolved with `تم الإجراء بنجاح` and 4 pages discovered |
| Google Search Console shows `تم تجاوز الحصة` on URL inspection | Small daily quota for manual indexing requests on new properties | Wait until the next day; Google already queues URLs from the accepted sitemap |
| Playwright strict-mode errors on `Password`, `Log in`, or missing `menuitemradio` | Inline show/hide eye button shares `password` label, segmented auth tab shares `Log in`, and theme/locale switched to one-click toggles | Use `{ exact: true }` for password fields, scope auth submit clicks to `authDialog.locator('form')`, and click toggle buttons directly (commits `08a781a`, `5482e87`) |
