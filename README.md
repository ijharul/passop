# VaultX — Zero-Knowledge Password Manager

[![Live Demo](https://img.shields.io/badge/Live_Demo-passop--flame.vercel.app-141413?style=flat-square&logo=vercel&logoColor=white)](https://passop-flame.vercel.app)
[![Stack](https://img.shields.io/badge/Stack-MERN_%7C_JWT_%7C_OAuth_2.0_%7C_bcrypt-D94826?style=flat-square)](https://github.com/ijharul/passop)

**VaultX** is a security-focused full-stack password manager built with the MERN stack. Credentials are encrypted client-side before leaving the browser so the server never handles plain-text secrets.

**Live Application:** [passop-flame.vercel.app](https://passop-flame.vercel.app)

---

## Security & Features

- **Zero-Knowledge Client-Side Encryption:** Sensitive credentials are encrypted in the browser prior to API submission.
- **Authentication & Access Security:** Email/password auth with `bcrypt` hashing, JWT sessions, Google OAuth 2.0 sign-in, and secure email password reset via Nodemailer.
- **Session Auto-Lock:** Automatically locks the active vault after 60 seconds of inactivity.
- **Credential Hygiene:** Built-in strong password generator and breach detection checks via the HaveIBeenPwned API.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React.js (Vite), Tailwind CSS, Framer Motion, Lucide Icons |
| **Backend** | Node.js, Express.js, JWT, bcrypt, Nodemailer |
| **Database** | MongoDB Atlas |
| **Hosting** | Vercel (Frontend), Render (Backend) |

---

## Project Structure

```text
passop/
├── src/             # React frontend (components, views)
├── backend/         # Express API (routes, controllers, services, utils)
└── vercel.json
```

---

## Environment Variables

- **Frontend (`.env`):** `VITE_API_URL`, `VITE_GOOGLE_CLIENT_ID`
- **Backend (`backend/.env`):** `MONGO_URI`, `JWT_SECRET`, `GMAIL_USER`, `GMAIL_APP_PASSWORD`, `FRONTEND_URL`

## Local Setup

```bash
git clone https://github.com/ijharul/passop.git
cd passop

# Terminal 1 — Frontend
npm install && npm run dev

# Terminal 2 — Backend
cd backend && npm install && npm start
```

---

## Screenshots

### Vault Home
<img width="1907" height="1035" alt="VaultX Home" src="https://github.com/user-attachments/assets/3155ec9f-5f33-431b-a9e9-6aaa874d9a35" />

<details>
<summary><strong>More Screenshots (Login, Signup & Master Key Reset)</strong></summary>
<br />
<img width="1919" height="983" alt="VaultX Login" src="https://github.com/user-attachments/assets/d160d088-5f1e-4126-a22b-c03981db5eea" />
<img width="1919" height="991" alt="VaultX Signup" src="https://github.com/user-attachments/assets/a29fc238-4a63-4fb2-bb5e-c0ff5c7d195c" />
<img width="1919" height="981" alt="Master Key Reset" src="https://github.com/user-attachments/assets/cf08a3c3-442d-4eec-a9ef-306cd7ce5ce1" />
</details>

---

## Author

**Ijharul Haque** — [Portfolio](https://ijharul-haque.vercel.app) · [GitHub](https://github.com/ijharul) · [LinkedIn](https://www.linkedin.com/in/ijharul-haque-896394300/)
