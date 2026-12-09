# Deployment Guide — Vercel (Frontend) + Render (Backend) + MongoDB Atlas

This guide explains how to deploy the **CheckMyReg** system using:
- **Frontend:** Vercel (`checkmyreg-frontend` / `client/`)
- **Backend:** Render (`checkmyreg-backend` / `server/`)
- **Database:** MongoDB Atlas

> **Important:** Deploy in order (**1. MongoDB Atlas -> 2. Render Backend -> 3. Vercel Frontend -> 4. Connect Render CORS & QR URL**), because Render needs your MongoDB URI first, Vercel needs your Render URL, and Render needs your final Vercel URL for CORS and QR code links.

---

## Step 1: Prepare MongoDB Atlas

1. Sign in to [MongoDB Atlas](https://cloud.mongodb.com) and open (or create) your cluster.
2. **Create Database User**:
   - Go to **Database Access** -> **Add New Database User**.
   - Use **Password** authentication with a strong generated password and grant `readWriteAnyDatabase` or `readWrite` on your portal database (e.g. `qr_info_portal`).
3. **Configure Network Access**:
   - Go to **Network Access** -> **Add IP Address**.
   - **Render Free / Dynamic IPs**: Render services without static outbound IPs require allowing `0.0.0.0/0` in Atlas Network Access (protected by strong database username/password + TLS + AES-256-GCM field encryption).
   - **Render Paid Plans with Static Outbound IPs**: Add Render's listed static outbound IP addresses instead of `0.0.0.0/0` for tighter network restriction.
4. **Obtain the Connection String**:
   - Click **Connect** -> **Drivers** (Node.js) and copy the `mongodb+srv://...` URI.
   - Include a database name in the path, for example:
     `mongodb+srv://<username>:<password>@<cluster>.mongodb.net/qr_info_portal?retryWrites=true&w=majority`
   - URL-encode any special characters in the database password (`@`, `#`, `:`, `/`).
5. **Security Precautions**:
   - Keep `MONGODB_URI` exclusively inside Render Environment Variables (never commit it to Git or put it in Vercel frontend variables).
   - Enable Atlas scheduled backups / snapshots and store `FIELD_ENCRYPTION_KEY` securely outside the database.

---

## Step 2: Deploy Backend to Render

1. Push the `server/` directory to your private GitHub repository (`checkmyreg-backend`).
2. In the [Render Dashboard](https://dashboard.render.com), click **New +** -> **Web Service** and connect `checkmyreg-backend`.
3. Configure service settings:
   - **Root Directory**: Leave blank / `.` if deploying from the standalone `checkmyreg-backend` repo (or `server` if deploying from a monorepo).
   - **Runtime**: `Node`
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
   - **Health Check Path**: `/api/health`
   *(Alternatively, Render can read `render.yaml` inside the backend repo.)*
4. Generate two 64-character hex secrets locally before adding environment variables:
   ```bash
   node -e "console.log('JWT_SECRET=' + require('crypto').randomBytes(32).toString('hex'))"
   node -e "console.log('FIELD_ENCRYPTION_KEY=' + require('crypto').randomBytes(32).toString('hex'))"
   ```
5. Add **Environment Variables** in Render:

| Variable | Value (Initial Render Setup) |
|---|---|
| `NODE_ENV` | `production` |
| `MONGODB_URI` | Your MongoDB Atlas `mongodb+srv://...` string |
| `FRONTEND_URL` | Temporarily set a placeholder HTTPS URL (e.g. `https://placeholder.vercel.app`) until Step 3 gives you your real Vercel URL, then update immediately in Step 4 |
| `PUBLIC_SITE_URL` | Same as `FRONTEND_URL` (never `localhost` in production) |
| `ADMIN_USERNAME` | Your chosen administrator username (e.g. `admin`) |
| `ADMIN_PASSWORD` | Strong unique administrator password |
| `JWT_SECRET` | Generated 64-hex secret |
| `FIELD_ENCRYPTION_KEY` | Generated 64-hex secret |
| `JWT_EXPIRES_IN` | `8h` |
| `COOKIE_SECURE` | `true` |
| `COOKIE_SAME_SITE` | `none` |
| `TRANSLATION_PROVIDER` | `dictionary` |

   *Note: Render automatically provides `PORT` at runtime; the server listens on `0.0.0.0:$PORT`.*

6. Click **Create Web Service** and wait until the deployment succeeds.
7. Verify your Render health endpoint in a browser:
   `https://<your-render-service>.onrender.com/api/health`
   Expected response: `{"status":"ok","database":"connected",...}`

---

## Step 3: Deploy Frontend to Vercel

1. Push the `client/` directory to your private GitHub repository (`checkmyreg-frontend`).
2. In the [Vercel Dashboard](https://vercel.com), click **Add New...** -> **Project** and import `checkmyreg-frontend`.
3. Configure project settings:
   - **Root Directory**: `.` if deploying from the standalone `checkmyreg-frontend` repo (or `client` if deploying from a monorepo).
   - **Framework Preset**: `Vite`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
4. Add **Environment Variables** in Vercel:

| Variable | Value |
|---|---|
| `VITE_API_URL` | Your Render backend URL without trailing slash (e.g. `https://<your-render-service>.onrender.com`) |

5. Click **Deploy**. Vercel automatically applies `vercel.json` so React Router paths (`/admin/login`, `/admin/dashboard`, `/ru/:uniqueId`) work on direct refresh without 404 errors, and applies `X-Robots-Tag: noindex, nofollow, noarchive, nosnippet` headers to `/ru/*` and `/admin/*`.

---

## Step 4: Connect Vercel Frontend to Render Backend (CORS & QR URLs)

1. Copy your deployed Vercel URL (for example `https://checkmyreg-frontend.vercel.app`, **without** a trailing slash).
2. Return to **Render** -> your backend service -> **Environment**:
   - Update `FRONTEND_URL` to your exact Vercel URL (`https://checkmyreg-frontend.vercel.app`).
   - Update `PUBLIC_SITE_URL` to your exact Vercel URL (`https://checkmyreg-frontend.vercel.app`).
3. Save changes and allow Render to redeploy automatically.
4. **Why `COOKIE_SECURE=true` and `COOKIE_SAME_SITE=none` are set**:
   - Because `*.vercel.app` and `*.onrender.com` are different top-level domains, `HttpOnly` session cookies require `SameSite=None` and `Secure` over HTTPS.
   - Note: Strict browser third-party cookie blocking (such as Safari Intelligent Tracking Prevention) can block cross-site cookies between `vercel.app` and `onrender.com`. Connecting a custom domain under the same root domain (Step 6 below) resolves that completely.

---

## Step 5: End-to-End Production Verification Checklist

1. **Admin Login**: Visit `https://<your-vercel-url>/admin/login`, sign in with `ADMIN_USERNAME` and `ADMIN_PASSWORD`, and refresh `/admin/dashboard` to confirm session cookies and SPA routing work.
2. **Create & Translate**: Open `/admin/records/new`, enter all 10 fields, click **Apply Russian Dictionary**, manually edit Russian free-text fields (`Place of birth`, `Residence address`), check the review confirmation box, and click **Save & Publish**.
3. **Verify Previews**: Open `/admin/records/REC-1001/preview` and verify both **English Preview** and **Russian Preview**.
4. **Verify QR Code**: Open `/admin/records/REC-1001/qr` and verify:
   - The permanent public URL uses `https://<your-vercel-url>/ru/<uniqueId>` (never `localhost`).
   - **Download PNG** and **Download SVG** download valid files.
5. **Verify Public Page & Mobile Scan**: Scan the QR code using both iOS and Android cameras. Confirm `/ru/:uniqueId` opens in Russian only, displays the exact 10 fields, and survives direct page refresh.
6. **Verify Edit & Unpublish**: Edit a field in `/admin/records/REC-1001/edit` and confirm `publicId` and the QR URL do not change. Unpublish and verify `/ru/:uniqueId` displays the Russian unavailable page.

---

## Step 6: Connecting a Custom Domain Later (Zero Code Changes)

When you are ready to connect your custom domain (for example `yourdomain.com` or `portal.yourdomain.com` for frontend, and `api.yourdomain.com` for backend):

1. **Frontend (Vercel)**:
   - Add your custom frontend domain (e.g., `portal.yourdomain.com` or `yourdomain.com`) in **Vercel** -> **Project Settings** -> **Domains** and configure the requested DNS records.
2. **Backend (Render)**:
   - Add your custom backend subdomain (e.g., `api.yourdomain.com`) in **Render** -> **Settings** -> **Custom Domains** and configure the CNAME record.
3. **Update Environment Variables Only**:
   - On **Vercel**: update `VITE_API_URL` to `https://api.yourdomain.com` and **Redeploy** the frontend (Vite embeds `VITE_*` variables at build time).
   - On **Render**:
     - Update `FRONTEND_URL` to `https://portal.yourdomain.com` (you can keep comma-separated origins temporarily during cutover, e.g. `https://portal.yourdomain.com,https://checkmyreg-frontend.vercel.app`).
     - Update `PUBLIC_SITE_URL` to `https://portal.yourdomain.com`.
     - If both frontend and backend share the same root domain (`portal.yourdomain.com` and `api.yourdomain.com`), you may optionally keep `COOKIE_SAME_SITE=none` or switch to `COOKIE_SAME_SITE=lax` (with `Domain` matching if needed, or keeping `none` with `Secure=true` which works across subdomains too).
4. **QR Permanence Note**:
   - Every record keeps its existing `publicId` in MongoDB. Once `PUBLIC_SITE_URL` is updated in Render, QR downloads and `publicUrl` automatically use the new custom domain. Note that any QR PNG/SVG downloaded *before* switching domains encodes the old domain URL, so re-download QR images after switching to your custom domain (or put a Vercel redirect from the old Vercel domain to your custom domain).
