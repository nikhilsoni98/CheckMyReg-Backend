# CheckMyReg Backend

Node.js + Express + Mongoose REST API for the Russian-Language QR Information Management System.

> **Important Notice**: This application powers a **private information portal**, not an official government-issued document or government service.

---

## Project Structure

```text
.
├── .env.example
├── package.json
├── src/
│   ├── app.js                   # Express app, Helmet, CORS, routes, centralized error handling
│   ├── server.js                # Entry point, MongoDB connection, single-admin bootstrap
│   ├── config/
│   │   ├── db.js                # Mongoose connection helper & health state
│   │   ├── defaultSettings.js   # Default required fields & client-configurable document notices
│   │   └── env.js               # Environment configuration & production secret validation
│   ├── controllers/             # auth, record, public, settings, health
│   ├── middleware/              # JWT HttpOnly cookie auth, CSRF origin check, rate limiters, Zod validation
│   ├── models/                  # Admin, Counter, Record, PortalSettings
│   ├── routes/                  # /api/auth, /api/admin/records, /api/admin/settings, /api/public, /api/health
│   ├── services/
│   │   ├── translation/         # Modular translation facade (free dictionary provider + future Google Cloud stub)
│   │   ├── authService.js       # Single-admin bcrypt auth & session tokenVersion revocation
│   │   ├── cryptoService.js     # AES-256-GCM field encryption & 128-bit random publicId generator
│   │   ├── qrService.js         # Local PNG (1024x1024) and SVG QR generation using qrcode
│   │   ├── recordService.js     # Record CRUD, REC-1001 sequence, translation review gate, publishing
│   │   └── settingsService.js   # Configurable field requirements & portal branding
│   └── utils/                   # AppError, PII-redacting logger
└── tests/
    └── portal.test.js           # Integration tests (Supertest + mongodb-memory-server)
```

---

## Security & Architecture Highlights

- **Single Administrator Authentication**: Bootstraps one fixed admin account from `ADMIN_USERNAME` and `ADMIN_PASSWORD`, hashed with `bcryptjs` (`cost = 12`). Uses `HttpOnly` JWT cookies (`admin_session`) with server-side `tokenVersion` revocation on logout/password change, login rate limiting, temporary lockout, and origin checks.
- **Field Encryption at Rest**: Encrypts sensitive details (`foreignPassportNumber`, `residenceAddress`, `notificationNumber`, and Russian `residenceAddress`) in MongoDB using AES-256-GCM (`FIELD_ENCRYPTION_KEY`). Logs automatically redact credentials, tokens, passport numbers, and addresses.
- **Free Dictionary Translation Architecture**: Uses built-in EN-to-RU mappings (`ruDictionary.js`) for gender and common citizenship values with zero external or paid API dependencies. Personal names, passport numbers, notification numbers, and dates remain unaltered, while free-text Russian fields (`placeOfBirth`, `residenceAddress`) are manually editable and require admin review before publishing. A modular `googleCloudProvider.js` stub is included for optional future integration.
- **Permanent QR Mapping**: Each record receives a 128-bit cryptographically random URL-safe `publicId` (`/ru/:uniqueId`) that stays identical across edits and unpublish/republish cycles.
- **Private Public API**: `/api/public/records/:uniqueId` returns only saved Russian content for published records, sets `X-Robots-Tag: noindex, nofollow, noarchive, nosnippet` and `Cache-Control: no-store`, and supports optional rate-limited PIN unlocking.

---

## Local Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

```bash
cp .env.example .env
```

Generate cryptographically strong 64-hex secrets for `JWT_SECRET` and `FIELD_ENCRYPTION_KEY`:

```bash
node -e "console.log('JWT_SECRET=' + require('crypto').randomBytes(32).toString('hex'))"
node -e "console.log('FIELD_ENCRYPTION_KEY=' + require('crypto').randomBytes(32).toString('hex'))"
```

Edit `.env` and set:
- `MONGODB_URI` — MongoDB Atlas connection string (`mongodb+srv://...`)
- `ADMIN_USERNAME` and `ADMIN_PASSWORD` — strong single-administrator credentials
- `CLIENT_ORIGIN` — frontend origin allowed by CORS & CSRF origin check (e.g., `http://localhost:5173` or `https://yourdomain.com`)
- `PUBLIC_APP_URL` — public frontend base URL used inside generated QR codes (e.g., `http://localhost:5173` or `https://yourdomain.com`)

### 3. Run & Test

```bash
npm run dev      # Start development server with nodemon on port 5000
npm start        # Start production server
npm test         # Run integration tests (mongodb-memory-server + supertest)
```

Health check endpoint: `GET /api/health`

---

## Production Deployment & MongoDB Atlas Backup Strategy

1. Set production environment variables on your host (`NODE_ENV=production`, `COOKIE_SECURE=true`, `CLIENT_ORIGIN`, `PUBLIC_APP_URL`, `MONGODB_URI`, `JWT_SECRET`, `FIELD_ENCRYPTION_KEY`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`).
2. If frontend and backend are hosted on separate top-level domains without a reverse proxy, set `COOKIE_SAME_SITE=none` and `COOKIE_SECURE=true` over HTTPS.
3. Restrict MongoDB Atlas Network Access to your backend host IPs and enable Atlas Cloud Backups or scheduled `mongodump` snapshots:
   ```bash
   mongodump --uri="$MONGODB_URI" --archive="backup-$(date +%F).gz" --gzip
   ```
4. Store `FIELD_ENCRYPTION_KEY` securely in a vault separate from database backups—encrypted record fields cannot be decrypted without it.
