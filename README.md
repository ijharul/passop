# VaultX

VaultX is a zero-knowledge password manager built with React, Vite, Express, and MongoDB. All credential encryption and decryption happens inside the browser using the Web Crypto API so the backend only stores opaque ciphertext and never receives your master passphrase or vault encryption key.

---

## Zero-Knowledge Security Architecture

- **Client-Side Key Derivation:** VaultX derives master key material in the browser with **PBKDF2-HMAC-SHA256** (`600,000` iterations) and a **per-user random salt**.
- **HKDF Key Separation:** Derived master key material is split via **HKDF-SHA256** into two cryptographically independent outputs:
  1. An **authentication verifier** sent to the API for login and hashed server-side with `bcrypt`.
  2. A **non-extractable AES-256-GCM vault key** (`extractable: false`) that never leaves Web Crypto memory.
- **Full-Entry Authenticated Encryption (AES-256-GCM + AAD):** Each vault entry (site, username, password, notes, and metadata) is serialized and encrypted as a single payload with a fresh random IV and **Additional Authenticated Data (AAD)** binding the ciphertext to its user and entry context to prevent tampering or ciphertext swapping.
- **In-Memory Key Lifecycle & Auto-Lock:** The unlocked `CryptoKey` lives only in browser memory—never in `localStorage`, `sessionStorage`, or cookies—and is wiped on manual lock, inactivity auto-lock, or logout.
- **Client-Side Breach Checks (HIBP k-Anonymity):** Password breach lookups compute the SHA-1 hash locally in the browser and query the Have I Been Pwned range API with only the first 5 hex characters. Plaintext passwords are never sent to the VaultX backend or third parties.
- **Google OAuth + Dedicated Vault Passphrase:** Google OAuth authenticates account identity only. Google-authenticated users configure a separate client-side vault passphrase so neither Google nor the VaultX backend can decrypt stored entries.
- **Transport, Cookie & Header Hardening:** Sessions use `HttpOnly` JWT cookies, Zod request validation, rate limiting, Helmet security headers, and strict CORS allowlists on the backend, paired with strict CSP, HSTS, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, and `Permissions-Policy` in `vercel.json`.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, Vite 7, Tailwind CSS v4, Web Crypto API, Lucide React, `@react-oauth/google`, `react-toastify` |
| **Backend** | Node.js (20.19+ / 22), Express 5, MongoDB Node Driver v7, Helmet, CORS, `express-rate-limit`, `cookie-parser`, Zod, `bcrypt`, `jsonwebtoken`, `google-auth-library`, Nodemailer |
| **Testing & Lint** | Vitest, React Testing Library, jsdom, Node `node:test`, Supertest, ESLint 9 |
| **Deployment** | Vercel (Frontend), Docker / Node 22 Alpine (Backend), GitHub Actions CI |

---

## Project Structure

```text
passop/
├── .github/
│   └── workflows/
│       └── ci.yml             # GitHub Actions CI (frontend lint/test/build + backend test)
├── public/                    # Static icons and public assets
├── src/
│   ├── components/            # Auth screens, vault manager, lock screen, and UI components
│   ├── context/               # Authentication and in-memory vault state providers
│   ├── services/              # Backend API client and client-side HIBP breach checker
│   ├── tests/                 # Vitest unit and component tests
│   └── utils/                 # Web Crypto (PBKDF2/HKDF/AES-GCM), password generator, and backup utilities
├── backend/
│   ├── config/                # MongoDB connection and index setup
│   ├── controllers/           # Auth and encrypted vault request handlers
│   ├── middleware/            # JWT cookie auth, rate limiting, and Zod validation
│   ├── routes/                # Express route modules
│   ├── services/              # Auth and vault persistence services
│   ├── tests/                 # Node test runner + Supertest integration and security tests
│   ├── utils/                 # Server-side crypto utilities
│   ├── app.js                 # Express app factory (middleware, routes, /health)
│   ├── server.js              # Server startup and graceful shutdown
│   ├── Dockerfile             # Non-root Node 22 Alpine container image
│   └── .env.example           # Backend environment template
├── .env.example               # Frontend environment template
├── eslint.config.js           # ESLint 9 flat config (frontend, tests, backend, root configs)
├── vercel.json                # Production security headers and SPA rewrites
├── vite.config.js             # Vite dev proxy, build, and Vitest config
├── README.md
└── SECURITY.md
```

---

## Environment Variables

Copy the example templates before running locally and never commit `.env` files.

### Frontend ([.env.example](./.env.example))

| Variable | Required | Description |
| :--- | :--- | :--- |
| `VITE_API_URL` | No (dev) / Yes (prod) | Backend base URL. Omit in local dev to use the Vite proxy (`/api` and `/health` -> `http://localhost:3000`). |
| `VITE_GOOGLE_CLIENT_ID` | No | Google OAuth 2.0 Web Client ID for Google sign-in. |

### Backend ([backend/.env.example](./backend/.env.example))

| Variable | Required | Description |
| :--- | :--- | :--- |
| `PORT` | No | API listen port (default `3000`). |
| `NODE_ENV` | No | `development` or `production`. |
| `MONGO_URI` | Yes | MongoDB connection URI (e.g., `mongodb://127.0.0.1:27017/passop`). |
| `JWT_SECRET` | Yes | Random secret (at least 32 bytes hex) used to sign session tokens. |
| `SALT_PEPPER` | Yes | Distinct random secret (at least 32 bytes hex) used server-side for deterministic dummy salts on unknown emails. |
| `FRONTEND_URL` | Yes | Frontend origin used in password reset links (default `http://localhost:5173`). |
| `ALLOWED_ORIGINS` | Yes | Comma-separated CORS allowlist (default `http://localhost:5173`). |
| `COOKIE_SAMESITE` | No | Session cookie `SameSite` policy (`lax` for local/same-site, `none` for cross-site HTTPS). |
| `GOOGLE_CLIENT_ID` | No | Google OAuth 2.0 Web Client ID (must match `VITE_GOOGLE_CLIENT_ID`). |
| `GMAIL_USER` | No | Gmail address for sending password reset emails. |
| `GMAIL_APP_PASSWORD` | No | Google App Password for SMTP email delivery. |

Generate strong random values for `JWT_SECRET` and `SALT_PEPPER`:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

---

## Local Development

### Prerequisites

- Node.js `>=20.19.0` (Node `22.x` recommended)
- MongoDB running locally or on MongoDB Atlas

### Setup & Run

```bash
# 1. Install dependencies
npm ci
cd backend && npm ci && cd ..

# 2. Configure environment files
cp .env.example .env
cp backend/.env.example backend/.env
# Edit backend/.env with your MONGO_URI, JWT_SECRET, and SALT_PEPPER

# 3. Start backend API (Terminal 1)
cd backend && npm run dev

# 4. Start frontend dev server (Terminal 2)
npm run dev
```

Vite proxies `/api` and `/health` to `http://localhost:3000` automatically when `VITE_API_URL` is left unset.

---

## Testing & Linting

```bash
# Lint frontend, tests, backend, and config files
npm run lint

# Run frontend unit & component tests (Vitest)
npm test

# Build frontend production bundle
npm run build

# Run backend API & security tests (Node test runner + Supertest)
cd backend && npm test
```

---

## Docker (Backend)

The backend ships with a hardened non-root `node:22-alpine` Dockerfile with a `/health` healthcheck and direct PID 1 `node server.js` execution for clean `SIGTERM` shutdown.

```bash
cd backend
docker build -t passop-backend .
docker run --rm -p 3000:3000 --env-file .env passop-backend
```

---

## Master Password Reset & Encrypted Backups

Because VaultX uses zero-knowledge client-side encryption, **neither the server nor any administrator can decrypt your vault without your original master passphrase**.

- If you reset a forgotten master password, existing ciphertext cannot be recovered and the reset flow **initializes a fresh empty vault**.
- To protect against losing access, use the **encrypted backup export and import** controls built into the vault toolbar to store offline encrypted snapshots of your vault.

---

## Security & Disclosure

See [SECURITY.md](./SECURITY.md) for supported versions, security architecture notes, secret rotation guidance, and vulnerability reporting procedures.

## Author

**Ijharul Haque** — [GitHub](https://github.com/ijharul)
