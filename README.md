# CheckMyReg Backend

Node.js + Express + Mongoose REST API for the Russian-Language QR Information Management System.

> **Important Notice**: This application powers a **private information portal**, not an official government-issued document or government service.

---

## Project Structure

```text
.
├── .env.example
├── package.json
├── render.yaml                  # Optional Render Blueprint configuration
├── src/
│   ├── app.js                   # Express app, Helmet, CORS allowlist, routes, centralized error handling
│   ├── server.js                # Entry point, MongoDB connection, 0.0.0.0:$PORT binding, single-admin bootstrap
│   ├── config/
│   │   ├── db.js                # Mongoose connection helper & health state
│   │   ├── defaultSettings.js   # Default required fields & client-configurable document notices
│   │   └── env.js               # Environment configuration & production safety validation
│   ├── controllers/             # auth, record, public, settings, health
│   ├── middleware/              # JWT HttpOnly cookie auth, origin check, rate limiters, Zod validation
│   ├── models/                  # Admin, Counter, Record, PortalSettings
│   ├── routes/                  # /api/auth, /api/admin/records, /api/admin/settings, /api/public, /api/health
│   ├── services/
│   │   ├── translation/         # Modular translation facade (free dictionary provider + future Google Cloud stub)
│   │   ├── authService.js       # Single-admin bcrypt auth & session tokenVersion revocation
│   │   ├── cryptoService.js     # AES-256-GCM field encryption & 128-bit random publicId generator
│   │   ├── qrService.js         # Local PNG (1024x1024) and SVG QR generation using PUBLIC_SITE_URL
│   │   ├── recordService.js     # Record CRUD, REC-1001 sequence, translation review gate, publishing
│   │   └── settingsService.js   # Configurable field requirements & portal branding
│   └── utils/                   # AppError, PII-redacting logger
└── tests/
    └── portal.test.js           # Integration tests (Supertest + mongodb-memory-server)
```

---

## Security & Architecture Highlights

- **Single Administrator Authentication**: Bootstraps one fixed admin account from `ADMIN_USERNAME` and `ADMIN_PASSWORD`, hashed with `bcryptjs` (`cost = 12`). Uses `HttpOnly` JWT cookies (`admin_session`) with server-side `tokenVersion` revocation on logout/password change, login rate limiting, temporary lockout, and origin checks.
- **Cross-Site Vercel + Render CORS & Cookie Support**: Restricts CORS strictly to `FRONTEND_URL` / `PUBLIC_SITE_URL` (no wildcard `*`) with `credentials: true`, and defaults production cookies to `Secure=true`, `SameSite=None` for cross-site HTTPS deployments.
- **Field Encryption at Rest**: Encrypts sensitive details (`foreignPassportNumber`, `residenceAddress`, `notificationNumber`, and Russian `residenceAddress`) in MongoDB using AES-256-GCM (`FIELD_ENCRYPTION_KEY`). Logs automatically redact credentials, tokens, passport numbers, and addresses.
- **Free Dictionary Translation Architecture**: Uses built-in EN-to-RU mappings (`ruDictionary.js`) for gender and common citizenship values with zero external or paid API dependencies. Personal names, passport numbers, notification numbers, and dates remain unaltered, while free-text Russian fields (`placeOfBirth`, `residenceAddress`) are manually editable and require admin review before publishing. A modular `googleCloudProvider.js` stub is included for optional future integration.
- **Permanent QR Mapping**: Each record receives a 128-bit cryptographically random URL-safe `publicId` (`/ru/:uniqueId`) combined with `PUBLIC_SITE_URL`.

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
- `FRONTEND_URL` — frontend origin allowed by CORS & CSRF check (`http://localhost:5173` locally)
- `PUBLIC_SITE_URL` — public frontend base URL used inside generated QR codes (`http://localhost:5173` locally, your Vercel / custom domain in production)

### 3. Run & Test

```bash
npm run dev      # Start development server with nodemon on port 5000
npm start        # Start production server
npm test         # Run integration tests (mongodb-memory-server + supertest)
```

Health check endpoint: `GET /api/health`

---

## Deployment

See [DEPLOYMENT.md](./DEPLOYMENT.md) for complete step-by-step instructions covering MongoDB Atlas, Render Web Service deployment, Vercel frontend integration, CORS/cookies, and connecting a custom domain.
