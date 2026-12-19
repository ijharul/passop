# Security Policy

## Supported Versions

Security fixes and dependency updates are applied to the current major release line:

| Version | Supported |
| :--- | :--- |
| `1.x` | Yes |
| `< 1.0` | No |

---

## Security Architecture Summary

VaultX is designed around a zero-knowledge client-side encryption model:

- **Key Derivation & Domain Separation:** The browser derives master key material using PBKDF2-HMAC-SHA256 (`600,000` iterations) with a per-user random salt, then splits it via HKDF-SHA256 into an authentication verifier (hashed server-side with `bcrypt`) and a non-extractable `AES-256-GCM` vault `CryptoKey`.
- **Authenticated Full-Entry Encryption:** Complete vault entries are encrypted client-side with unique random IVs and Additional Authenticated Data (AAD) binding each ciphertext to its owner and entry context.
- **In-Memory Key Handling:** The decrypted vault key exists only in browser memory while unlocked and is discarded on manual lock, inactivity auto-lock, or sign-out.
- **Google OAuth Separation:** Google OAuth is used strictly for identity authentication; OAuth users maintain a separate client-side vault passphrase so neither Google nor the VaultX server can decrypt vault entries.
- **Breach Check Privacy:** Have I Been Pwned checks execute client-side using SHA-1 k-anonymity (only a 5-character hash prefix leaves the browser).
- **Web & API Hardening:** The backend enforces `HttpOnly` JWT session cookies, Helmet headers, strict CORS allowlists, rate limiting, and Zod schema validation. Production frontend deployments enforce strict CSP, HSTS, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy`.

---

## Reporting a Vulnerability

**Do not open a public GitHub issue for security vulnerabilities.**

Please report suspected vulnerabilities privately using **GitHub Security Advisories (Private Vulnerability Reporting)** on this repository.

Include as much of the following as possible so we can reproduce and remediate the issue quickly:

- A clear description of the vulnerability and affected files or endpoints.
- Step-by-step reproduction instructions or a minimal proof of concept.
- Potential impact (for example: authentication bypass, cryptographic weakness, XSS/CSP bypass, cross-user data access, or server-side exposure).
- Any suggested mitigation or patch, if available.

### Response SLA

- **Acknowledgment:** Within **48 hours** of receipt.
- **Initial Triage & Severity Assessment:** Within **5 business days**.
- **Remediation & Coordinated Disclosure:** Critical and high-severity issues are prioritized for immediate patching; we aim for coordinated public disclosure once a fix is released (and no later than **90 days** from initial report unless agreed otherwise).

---

## Operational Security & Secret Hygiene

When self-hosting or contributing to VaultX:

- **Never commit secrets:** Do not commit `.env`, `.env.*` (other than `.env.example`), TLS private keys (`*.pem`, `*.key`), database credentials, or SMTP passwords to version control.
- **Use strong, distinct secrets:** Generate `JWT_SECRET` and `SALT_PEPPER` independently using at least 32 bytes of cryptographically secure randomness (`crypto.randomBytes(32).toString("hex")`).
- **Rotate compromised secrets immediately:**
  - If `JWT_SECRET` is exposed or suspected compromised, replace it immediately to invalidate all active session cookies and redeploy the backend.
  - If `SALT_PEPPER`, `MONGO_URI`, `GOOGLE_CLIENT_ID`, or `GMAIL_APP_PASSWORD` is exposed, rotate the credential immediately at the corresponding provider and update deployment environment variables.
  - If any secret was accidentally committed to Git history, treat it as permanently compromised: revoke and rotate the secret first, then scrub the history.
- **Protect master passphrases:** Because vault data is encrypted client-side with a non-recoverable key derived from the user's passphrase, encourage users to maintain offline encrypted vault exports before rotating credentials or changing devices.
