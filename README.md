# VaultX — Zero-Knowledge Password Manager

**Live Demo:** [https://passop-flame.vercel.app](https://passop-flame.vercel.app)

VaultX is a full-stack zero-knowledge password manager built with React, Vite, Express, and MongoDB. All credential encryption and decryption happens inside your browser using the native **Web Crypto API** (`PBKDF2-HMAC-SHA256`, `HKDF-SHA256`, and `AES-256-GCM`), so the server only ever stores opaque ciphertext and never sees your master password, vault key, or plaintext credentials.

![VaultX 3-Pane Master-Detail Vault (Dark Mode)](./docs/screenshots/vault-dark.png)

---

## Key Features

- **3-Pane Master–Detail Workspace:** Navigate categories (`Work`, `Developer`, `Finance`, `Social`, `Personal`, `General`), search passwords instantaneously, inspect or edit entries in place, and copy usernames or secrets in one click.
- **Light & Dark Modes:** Built-in Mineral Mist Light and Carbon Graphite Dark themes accented with Deep Petrol Teal and an instant navbar toggle persisted across tabs and sessions.
- **Client-Side Zero-Knowledge Cryptography:**
  - **PBKDF2-HMAC-SHA256** (`600,000` iterations) with a unique **16-byte random per-user salt**.
  - **HKDF-SHA256 Key Separation** producing two independent keys: a one-way **authentication verifier** (hashed again server-side with `bcrypt` cost `12`) and a **non-extractable `AES-256-GCM` vault key** (`extractable: false`) kept strictly in browser memory.
  - **Full-Entry Authenticated Encryption:** Entire entries (`site`, `username`, `password`, `notes`, `category`) are encrypted with fresh 96-bit IVs and entry-bound **Additional Authenticated Data (AAD)** to prevent tampering or cross-entry swapping.
- **Private Breach Monitoring (HIBP k-Anonymity):** Computes `SHA-1` locally in the browser and queries the Have I Been Pwned range API with only the first 5 hex characters and `Add-Padding: true`.
- **CSPRNG Password Generator & Strength Meter:** Unbiased `crypto.getRandomValues()` generation (12–48 chars, configurable character classes) with real-time entropy estimation.
- **Session Auto-Lock & Clipboard Hygiene:** Auto-locks after 60 seconds of inactivity (wiping the in-memory `CryptoKey`), auto-hides revealed passwords after 15 seconds, and schedules best-effort clipboard clearing after 30 seconds.
- **Google OAuth with Dedicated Vault Passphrase:** Google handles sign-in identity only; OAuth users configure a separate client-only passphrase so neither Google nor the backend can decrypt their vault.
- **Encrypted Backup Export & Import:** Export and verify-import encrypted JSON snapshots (`vaultx-encrypted-backup-v2`) without exposing plaintext.

---

## Screenshots

| Vault Workspace — Dark Mode | Vault Workspace — Light Mode |
| :---: | :---: |
| ![VaultX Dark Mode](./docs/screenshots/vault-dark.png) | ![VaultX Light Mode](./docs/screenshots/vault-light.png) |

| Add Password & Strength Meter | Vault Lock Screen |
| :---: | :---: |
| ![Add Password](./docs/screenshots/add-password-generator.png) | ![Lock Screen](./docs/screenshots/lock-screen.png) |

| Sign In — Light Mode | Sign In — Dark Mode |
| :---: | :---: |
| ![Login Light](./docs/screenshots/login-light.png) | ![Login Dark](./docs/screenshots/login-dark.png) |

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, Vite 7, Tailwind CSS v4, Web Crypto API, Lucide React, `@react-oauth/google`, `react-toastify` |
| **Backend** | Node.js (20.19+ / 22), Express 5, MongoDB Driver v7, Helmet, CORS, `express-rate-limit`, `cookie-parser`, Zod v4, `bcrypt`, `jsonwebtoken`, `google-auth-library`, Nodemailer |
| **Testing & Lint** | Vitest, React Testing Library, jsdom, Node `node:test`, Supertest, ESLint 9 |
| **Deployment** | Vercel (Frontend), Render / Docker (`node:22-alpine` Backend), GitHub Actions CI |

---

## Project Structure

```text
passop/
├── .github/
│   └── workflows/
│       └── ci.yml                 # GitHub Actions CI (frontend lint/test/build + backend test)
├── docs/
│   └── screenshots/               # Verified application screenshots
├── public/                        # Static icons and public assets
├── src/
│   ├── components/                # Navbar, Footer, Login, Signup, Forgot/Reset, VaultSetup, LockScreen, Manager, PasswordGenerator
│   ├── context/                   # AuthContext (in-memory session & CryptoKey) and ThemeContext (Light/Dark)
│   ├── services/                  # Centralized Bearer API client
│   ├── tests/                     # Vitest unit tests (crypto & HIBP k-Anonymity)
│   └── utils/                     # Web Crypto engine (PBKDF2/HKDF/AES-GCM/CSPRNG) and HIBP client
├── backend/
│   ├── config/                    # Env validation and pooled MongoDB connection + indexes
│   ├── controllers/               # Auth, vault, and k-Anonymity range proxy controllers
│   ├── middleware/                # Bearer JWT + tokenVersion revocation, rate limiters, Zod validation, error handler
│   ├── routes/                    # /api/v1/auth, /api/v1/passwords, /api/v1/breach
│   ├── services/                  # Auth, encrypted vault CRUD, and HIBP range proxy services
│   ├── tests/                     # Node test runner + Supertest integration & security test suite
│   ├── utils/                     # AppError and bcrypt/SHA-256/HMAC crypto helpers
│   ├── app.js                     # Express app factory (Helmet, CORS, JSON parser, routes, /health)
│   ├── server.js                  # Server startup and SIGTERM/SIGINT graceful shutdown
│   ├── Dockerfile                 # Non-root node:22-alpine container image with dynamic-port healthcheck
│   └── .env.example               # Backend environment template
├── .env.example                   # Frontend environment template
├── eslint.config.js               # ESLint 9 flat config (frontend, tests, backend, root configs)
├── vercel.json                    # Production CSP, HSTS, security headers, and SPA rewrites
├── vite.config.js                 # Vite dev proxy, build, and Vitest config
├── README.md
└── SECURITY.md
```

---

## Environment Variables

Copy the example templates before running locally and never commit `.env` files.

### Frontend ([.env.example](./.env.example))

| Variable | Required | Description |
| :--- | :--- | :--- |
| `VITE_API_URL` | No (dev) / Yes (prod) | Backend base URL. Omit in local dev to use the Vite proxy (`/api` and `/health` → `http://127.0.0.1:3000`). |
| `VITE_GOOGLE_CLIENT_ID` | No | Google OAuth 2.0 Web Client ID for Google sign-in. |

### Backend ([backend/.env.example](./backend/.env.example))

| Variable | Required | Description |
| :--- | :--- | :--- |
| `PORT` | No | API listen port (default `3000`). |
| `NODE_ENV` | No | `development` or `production`. |
| `MONGO_URI` | Yes | MongoDB connection URI (e.g., `mongodb://127.0.0.1:27017/passop`). |
| `JWT_SECRET` | Yes | Random secret (at least 32 bytes hex) used to sign session tokens. |
| `SALT_PEPPER` | No | Distinct random secret (32 bytes hex; falls back to `JWT_SECRET`) used for anti-enumeration dummy salts. |
| `FRONTEND_URL` | Yes (prod) | Frontend origin used in CORS allowlist and password reset links (default `http://localhost:5173`). |
| `ALLOWED_ORIGINS` | No | Comma-separated CORS allowlist (merged with `FRONTEND_URL`). |
| `COOKIE_SAMESITE` | No | Session cookie `SameSite` policy (`lax` for local/same-site, `none` for cross-site HTTPS). |
| `GOOGLE_CLIENT_ID` | No | Google OAuth 2.0 Web Client ID (must match `VITE_GOOGLE_CLIENT_ID`). |
| `BREVO_API_KEY` | No | Brevo HTTP API key for password reset emails over HTTPS port 443 (recommended for Render Free; uses `MAIL_FROM` or `GMAIL_USER` as verified sender). |
| `RESEND_API_KEY` | No | Resend HTTP API key for password reset emails over HTTPS port 443 (`onboarding@resend.dev` default only sends to your own Resend account email until a domain is verified). |
| `MAIL_FROM` | No | Sender address for Brevo/Resend (e.g., `VaultX <you@example.com>`). |
| `GMAIL_USER` | No | Gmail address for SMTP fallback (or Brevo sender fallback when `MAIL_FROM` is unset). |
| `GMAIL_APP_PASSWORD` | No | Google App Password for Gmail SMTP fallback (local dev / paid hosts — Render Free blocks SMTP ports 25/465/587). |

Generate strong random secrets for `JWT_SECRET` and `SALT_PEPPER`:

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

---

## Testing & Linting

```bash
# Lint frontend, tests, backend, and config files
npm run lint

# Run frontend Web Crypto & HIBP unit tests (Vitest — 22 tests)
npm test

# Build frontend production bundle
npm run build

# Run backend API & security tests (Node test runner + Supertest — 30 tests)
cd backend && npm test
```

---

## Docker (Backend)

The backend includes a non-root `node:22-alpine` Dockerfile with a dynamic-port `/health` healthcheck and direct PID 1 `node server.js` execution for graceful `SIGTERM` shutdown.

```bash
cd backend
docker build -t vaultx-backend .
docker run --rm -p 3000:3000 --env-file .env vaultx-backend
```

---

## Master Password Reset & Encrypted Backups

Because VaultX uses zero-knowledge client-side encryption, **neither the server nor any administrator can decrypt your vault without your original master passphrase**.

- If you reset a forgotten master password, existing ciphertext cannot be recovered and the reset flow **initializes a fresh empty vault**.
- Use the **Export Backup** and **Import Backup** controls in the left sidebar to keep offline encrypted snapshots (`vaultx-encrypted-backup-v2`) of your vault.

---

## Security & Disclosure

See [SECURITY.md](./SECURITY.md) for supported versions, cryptographic architecture details, secret hygiene guidance, and vulnerability reporting instructions.

## Author

**Ijharul Haque** — [GitHub](https://github.com/ijharul)
