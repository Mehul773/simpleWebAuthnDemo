# Phase 1: WebAuthn & Passkey Architecture Guide

This document is the blueprint for our **Passkey Authentication Learning Project**. It maps out every component, how data moves during registration and login, the core cryptographic concepts behind WebAuthn, the database schema, and the security/logging design.

---

## 1. The Five Components & Where SimpleWebAuthn Fits

WebAuthn relies on a trust triangle between your **web app**, the **browser**, the **device authenticator**, your **backend server**, and your **database**.

```mermaid
flowchart TB
    subgraph ClientSide["User Device"]
        React["1. React Frontend (Vite)\nUI, forms, session state,\nfetch() calls, safe console logs"]
        SWB["@simplewebauthn/browser\nThin wrapper: Base64URL ↔ ArrayBuffer\n& browser compatibility helpers"]
        Browser["2. Browser WebAuthn API\nnavigator.credentials.create()\nnavigator.credentials.get()\nEnforces origin & RP ID checks"]
        Auth["3. Device Authenticator\n(Windows Hello, Touch ID, Android,\nYubiKey, iCloud/Google Password Mgr)\nStores private keys & verifies user"]
    end

    subgraph ServerSide["Backend Server (localhost / HTTPS)"]
        Express["4. Express Backend\nRoutes, Morgan HTTP logs,\nsession cookies, challenge lifecycle"]
        SWS["@simplewebauthn/server\nChallenge CSPRNG, CBOR/COSE parsing,\nsignature / origin / RP ID verification"]
        DB[("5. MongoDB (Mongoose)\nUsers, Passkeys, Challenges\n(No private keys or biometrics!)")]
    end

    React <-->|"JSON options &\nJSON response"| SWB
    SWB <-->|"ArrayBuffer / PublicKeyCredential"| Browser
    Browser <-->|"CTAP2 / OS API\n(user gesture + RP ID)"| Auth
    React <-->|"HTTPS / localhost JSON API\n+ HTTP-only session cookie"| Express
    Express <-->|"Options generation &\ncryptographic verification"| SWS
    Express <-->|"Mongoose queries &\nTTL challenge cleanup"| DB
```

### Responsibilities of Each Component

| Component | Primary Responsibility | What It NEVER Does |
| --- | --- | --- |
| **1. React Frontend** | Renders login/register/dashboard/settings UI, calls backend endpoints with `credentials: 'include'`, passes server JSON to `@simplewebauthn/browser`, logs high-level flow steps. | Never generates challenges, never verifies signatures, never touches private keys or biometrics. |
| **`@simplewebauthn/browser`** | Wraps the native WebAuthn API via `startRegistration({ optionsJSON })` and `startAuthentication({ optionsJSON })`. Converts JSON Base64URL strings into binary `ArrayBuffer`s required by the browser, and converts the browser's binary response back into JSON-serializable Base64URL strings. | Never performs cryptography, never communicates with your server directly. |
| **2. Browser WebAuthn API** | Bridges JavaScript to the OS/hardware authenticator (`navigator.credentials.create` / `.get`). **Crucially**, it reads the real page `window.location.origin`, validates `rp.id` matches the current domain (phishing protection), builds `clientDataJSON`, and mediates the user prompt. | Never reveals private keys or biometric data to JavaScript. |
| **3. Device Authenticator** | Prompts the user locally (fingerprint, Face ID, PIN, security key touch). Generates a unique asymmetric key pair per RP ID + user, stores the private key securely, signs authentication challenges, and increments its signature counter (when applicable). | Never sends the private key or biometric template off the device to the browser or server. |
| **4. Express Backend** | Serves REST endpoints, logs HTTP traffic with **Morgan**, manages password auth (`bcrypt`/`argon2` hash), manages HTTP-only session cookies, stores/consumes single-use challenges with expiration, and enforces authorization. | Never accepts unverified passkey responses from the client as proof of identity. |
| **`@simplewebauthn/server`** | Generates cryptographically random challenges and WebAuthn options (`generateRegistrationOptions`, `generateAuthenticationOptions`). Parses CBOR/COSE binary formats and verifies signatures, challenge equality, origin, RP ID hash, user presence/verification flags, and counters (`verifyRegistrationResponse`, `verifyAuthenticationResponse`). | Never manages your database, sessions, or HTTP routes for you. |
| **5. MongoDB (Mongoose)** | Persists `Users`, `Passkeys` (public keys + metadata), and temporary `Challenges` (with TTL expiration). | Never stores private keys, plaintext passwords, or biometric data. |

---

## 2. Proposed Project Structure

Minimal, clear separation between frontend and backend — no extra debugging panels or debug-only APIs.

```text
simpleWebAuthnDemo/
├── docs/
│   └── PHASE_1_ARCHITECTURE.md     # This document
├── client/                         # React + Vite (JavaScript)
│   ├── index.html
│   ├── vite.config.js              # Proxy /api -> http://localhost:4000
│   ├── package.json
│   └── src/
│       ├── main.jsx
│       ├── App.jsx                 # Routing / view state (Login, Register, Dashboard, Security)
│       ├── api/
│       │   └── client.js           # Shared fetch wrapper (credentials: 'include', safe logging)
│       ├── pages/
│       │   ├── LoginPage.jsx       # Email/password, email-first passkey, usernameless passkey
│       │   ├── RegisterPage.jsx    # Name, email, password registration
│       │   ├── DashboardPage.jsx   # Authenticated home, session info, logout
│       │   └── SecurityPage.jsx    # Add passkey, list passkeys, delete passkeys
│       └── utils/
│           └── logger.js           # Consistent frontend step logger (no sensitive data)
├── server/                         # Node.js + Express (ESM JavaScript)
│   ├── .env.example                # PORT, MONGODB_URI, SESSION_SECRET, RP_NAME, RP_ID, ORIGIN
│   ├── package.json
│   └── src/
│       ├── server.js               # Entry point: connect DB, start HTTP server
│       ├── app.js                  # Express setup: CORS, JSON, cookies, Morgan, routes, error handler
│       ├── config/
│       │   ├── env.js              # Validated env variables (RP_ID, ORIGIN, cookie flags)
│       │   └── db.js               # Mongoose connection helper
│       ├── models/
│       │   ├── User.js             # Users collection schema
│       │   ├── Passkey.js          # Passkeys collection schema
│       │   └── Challenge.js        # Temporary challenges with TTL index
│       ├── middleware/
│       │   ├── requireAuth.js      # Validates HTTP-only session cookie
│       │   └── errorHandler.js     # Safe structured error responses & logs
│       ├── routes/
│       │   ├── authRoutes.js       # Register, login, logout, current user (/api/auth/*)
│       │   └── passkeyRoutes.js    # Registration, login, list, delete (/api/passkeys/*)
│       ├── controllers/
│       │   ├── authController.js
│       │   └── passkeyController.js
│       └── utils/
│           └── logger.js           # Safe structured backend logger (redacts secrets, short previews)
├── .gitignore
└── README.md
```

> **Development origin note:** In development, the Vite dev server runs on `http://localhost:5173` and proxies `/api` requests to Express on `http://localhost:4000`. That keeps frontend and backend same-origin (`http://localhost:5173`), simplifies HTTP-only cookies, and satisfies WebAuthn's secure-context requirement (`localhost` is treated as a secure context by browsers; production must use HTTPS).

---

## 3. Sequence Diagrams

### Flow A: Passkey Registration (Authenticated User)

The user is already logged in with email + password (holding a valid HTTP-only session cookie) and clicks **Setup Passkey**.

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant React as React Frontend
    participant SWB as @simplewebauthn/browser
    participant Browser as Browser WebAuthn API
    participant Auth as Device Authenticator
    participant Express as Express Backend
    participant SWS as @simplewebauthn/server
    participant DB as MongoDB

    User->>React: Click "Setup Passkey" (optional displayName)
    React->>Express: POST /api/passkeys/register/options (with session cookie)
    Express->>DB: Load user & existing passkeys (for excludeCredentials)
    Express->>SWS: generateRegistrationOptions({ rpName, rpID, userName, userID, excludeCredentials, residentKey: 'required' })
    SWS-->>Express: PublicKeyCredentialCreationOptionsJSON (includes random challenge)
    Express->>DB: Save Challenge (challenge, type: 'registration', userId, expiresAt)
    Note over Express: Log safe challenge preview & TTL
    Express-->>React: 200 OK (optionsJSON)

    React->>SWB: startRegistration({ optionsJSON })
    SWB->>Browser: Convert Base64URL -> ArrayBuffer, call navigator.credentials.create()
    Browser->>Browser: Verify page origin matches rp.id
    Browser->>Auth: Forward creation request + SHA-256 clientDataJSON
    Auth->>User: Prompt biometric / PIN / touch
    User-->>Auth: User verified locally
    Auth->>Auth: Generate new asymmetric key pair (private key stays here!)
    Auth-->>Browser: Attestation object (credentialId, publicKey, counter, flags)
    Browser-->>SWB: PublicKeyCredential object
    SWB-->>React: JSON-ready registrationResponse (Base64URL strings)

    React->>Express: POST /api/passkeys/register/verify ({ response, displayName })
    Express->>DB: Atomically findOneAndDelete Challenge (single-use + check expiresAt)
    alt Challenge missing or expired
        Express-->>React: 400 Bad Request (Challenge expired or already used)
    else Challenge found
        Express->>SWS: verifyRegistrationResponse({ response, expectedChallenge, expectedOrigin, expectedRPID })
        SWS->>SWS: Verify challenge, origin, RP ID hash, CBOR attestation & flags
        SWS-->>Express: { verified, registrationInfo: { credential, credentialDeviceType, credentialBackedUp } }
        Express->>DB: Insert Passkey (userId, credentialId, publicKey, counter, transports, deviceType, backedUp, displayName)
        Note over Express: Log registration success (credentialId preview, deviceType)
        Express-->>React: 201 Created (saved passkey metadata, never raw secrets)
    end
```

### Flow B1: Email-First Passkey Authentication

The user enters their email first, so the server knows which passkeys belong to that user and populates `allowCredentials`.

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant React as React Frontend
    participant SWB as @simplewebauthn/browser
    participant Browser as Browser WebAuthn API
    participant Auth as Device Authenticator
    participant Express as Express Backend
    participant SWS as @simplewebauthn/server
    participant DB as MongoDB

    User->>React: Enter email & click "Sign in with Passkey"
    React->>Express: POST /api/passkeys/login/options { email }
    Express->>DB: Find user by email & load their Passkeys
    Express->>SWS: generateAuthenticationOptions({ rpID, allowCredentials: userPasskeys, userVerification: 'preferred' })
    SWS-->>Express: PublicKeyCredentialRequestOptionsJSON (fresh challenge + allowCredentials)
    Express->>DB: Save Challenge (challenge, type: 'authentication', userId, expiresAt)
    Express-->>React: 200 OK { challengeId, optionsJSON }

    React->>SWB: startAuthentication({ optionsJSON })
    SWB->>Browser: navigator.credentials.get()
    Browser->>Auth: Match RP ID + allowCredentials, request signature over authData + clientDataHash
    Auth->>User: Prompt biometric / PIN / touch
    User-->>Auth: User verified locally
    Auth->>Auth: Sign with private key matching credentialId
    Auth-->>Browser: Assertion (credentialId, authenticatorData, clientDataJSON, signature)
    Browser-->>SWB: PublicKeyCredential assertion
    SWB-->>React: JSON-ready authenticationResponse

    React->>Express: POST /api/passkeys/login/verify { challengeId, response }
    Express->>DB: Atomically findOneAndDelete Challenge by challengeId (single-use + TTL)
    Express->>DB: Find Passkey by response.id (credentialId)
    Express->>SWS: verifyAuthenticationResponse({ response, expectedChallenge, expectedOrigin, expectedRPID, credential })
    SWS->>SWS: Verify challenge, origin, RP ID hash, signature with stored publicKey, counter
    SWS-->>Express: { verified, authenticationInfo: { newCounter, credentialDeviceType, credentialBackedUp } }
    Express->>DB: Update Passkey counter (and backedUp flag if changed)
    Express->>Express: Create authenticated session (set HTTP-only cookie)
    Express-->>React: 200 OK { user }
```

### Flow B2: Usernameless Passkey Authentication (Discoverable Credentials)

The user does **not** enter an email. The server sends **no `allowCredentials`**, and the authenticator discovers which passkeys exist for the current `rpID`.

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant React as React Frontend
    participant SWB as @simplewebauthn/browser
    participant Browser as Browser WebAuthn API
    participant Auth as Device Authenticator
    participant Express as Express Backend
    participant SWS as @simplewebauthn/server
    participant DB as MongoDB

    User->>React: Click "Sign in with a Passkey" (no email entered!)
    React->>Express: POST /api/passkeys/login/options {} (empty body)
    Express->>SWS: generateAuthenticationOptions({ rpID, userVerification: 'preferred' })
    Note over SWS: allowCredentials is omitted/empty
    SWS-->>Express: PublicKeyCredentialRequestOptionsJSON (fresh challenge only)
    Express->>DB: Save Challenge (challenge, type: 'authentication', userId: null, expiresAt)
    Express-->>React: 200 OK { challengeId, optionsJSON }

    React->>SWB: startAuthentication({ optionsJSON })
    SWB->>Browser: navigator.credentials.get()
    Browser->>Auth: "List all discoverable passkeys for rpID = localhost"
    Auth->>User: Show picker of accounts saved for this site
    User->>Auth: Choose account + verify with biometric / PIN
    Auth->>Auth: Sign with chosen credential's private key
    Auth-->>Browser: Assertion (credentialId + userHandle + signature)
    Browser-->>SWB: PublicKeyCredential assertion
    SWB-->>React: JSON-ready authenticationResponse

    React->>Express: POST /api/passkeys/login/verify { challengeId, response }
    Express->>DB: Atomically findOneAndDelete Challenge by challengeId
    Express->>DB: Find Passkey by response.id (credentialId)
    Express->>DB: Load owning User via passkey.userId
    Express->>SWS: verifyAuthenticationResponse({ response, expectedChallenge, expectedOrigin, expectedRPID, credential })
    SWS-->>Express: { verified, authenticationInfo }
    Express->>DB: Update Passkey counter (and backedUp flag if changed)
    Express->>Express: Create authenticated session (set HTTP-only cookie)
    Express-->>React: 200 OK { user }
```

> **Note on `challengeId`:** Storing challenges in MongoDB (instead of an anonymous login cookie) lets both email-first and usernameless login look up and atomically consume the exact challenge row using a random opaque `challengeId` — even before the user is authenticated. The actual `challenge` value is still verified strictly inside `verifyAuthenticationResponse()` and can never be reused.

---

## 4. Core Concepts Explained

### 4.1 What is a Challenge?
A **challenge** is a freshly generated, cryptographically random string (usually 32 random bytes encoded as Base64URL) created by the server for **one single ceremony**.

- **What it looks like:** `"dGhpcy1pcy1hLXJhbmRvbS0zMi1ieXRlLW5vbmNlLTEyMzQ"` (Base64URL, ~43 characters, no `+`, `/`, or `=`).
- **Why it is generated:** It prevents **replay attacks**. If an attacker intercepts a valid login signature today and replays it tomorrow, the server rejects it because the challenge inside the signed `clientDataJSON` does not match the fresh challenge the server just issued.
- **Where it is stored:** Temporarily on the backend in MongoDB's `Challenges` collection with:
  - A short expiration (`expiresAt`, e.g., 5 minutes + MongoDB TTL index for automatic cleanup).
  - **Single-use enforcement:** On `/verify`, the server calls `findOneAndDelete(...)` so the exact same challenge can **never** be verified twice — even under concurrent requests.

### 4.2 How Does the Authenticator Generate Public/Private Keys?
During registration, the backend sends `pubKeyCredParams` (via `@simplewebauthn/server`, defaulting to modern algorithms such as **ES256 / P-256 (`-7`)**, **EdDSA (`-8`)**, and **RS256 (`-257`)**).

1. The authenticator picks the highest-priority algorithm it supports (usually ECDSA P-256 / ES256).
2. Inside its secure hardware/OS module, it generates a **mathematically linked pair** scoped strictly to this `rp.id` and `user.id`:
   - **Private Key:** Used only to **sign** data.
   - **Public Key:** Sent to the server (encoded in **COSE** format inside the attestation object) and used only to **verify** signatures.
3. Every site gets its own **unique key pair**, so a breach or tracking on Site A cannot affect or correlate with Site B.

### 4.3 Where Does the Private Key Stay?
The private key **never leaves the authenticator's protected boundary** as plaintext:
- **Hardware-bound (single-device):** Stored inside a TPM (Windows Hello), Secure Enclave (older Touch ID), Android StrongBox, or a YubiKey chip.
- **Synced passkey (multi-device):** Stored inside an end-to-end encrypted OS/cloud vault (iCloud Keychain, Google Password Manager, 1Password, etc.) so it syncs across the user's own devices while remaining inaccessible to the website.
- Neither React JavaScript, the browser DOM, Express, nor MongoDB ever sees the private key.

### 4.4 How Can the Backend Verify a Signature Using Only the Public Key?
Asymmetric cryptography has a one-way property:
1. During login, the browser builds `clientDataJSON`:
   ```json
   {
     "type": "webauthn.get",
     "challenge": "dGhpcy1pcy1hLXJhbmRvbS0zMi1ieXRlLW5vbmNlLTEyMzQ",
     "origin": "http://localhost:5173",
     "crossOrigin": false
   }
   ```
2. The authenticator builds `authenticatorData` (containing `SHA-256(rpId)`, user-presence/user-verification flags, and the signature counter).
3. The authenticator computes:
   ```text
   signature = Sign(privateKey, authenticatorData || SHA-256(clientDataJSON))
   ```
4. The server holds the stored `publicKey` from registration and runs the mathematical inverse via `verifyAuthenticationResponse()`:
   ```text
   isValid = Verify(publicKey, authenticatorData || SHA-256(clientDataJSON), signature)
   ```
Because only the matching private key could produce a valid signature over those exact bytes, verification proves:
- The user possesses the private key (no secret had to travel over the network).
- Neither `origin`, `rpId`, nor `challenge` was tampered with.

### 4.5 What is a Credential ID and How Does It Identify a User?
When an authenticator creates a key pair, it returns a unique, opaque byte string called the **credential ID** (stored and transmitted as Base64URL, e.g. `"8F3k9xL...Q2w"`).

- It is **not** secret (it acts like a key label / lookup index).
- In MongoDB, `Passkeys.credentialId` has a **unique index** and stores a foreign key `userId` pointing to `Users._id`.
- On login, the authenticator returns `response.id` (= `credentialId`). The server looks up `Passkey.findOne({ credentialId: response.id })`, retrieves its `publicKey` and `userId`, and knows exactly **which user** is logging in — even when no email was typed!
- During registration, we also send an opaque `userID` (called the **user handle** when returned on login) containing no personal data (never the email address).

### 4.6 What Are RP ID and Origin?
| Concept | Example (Dev) | Example (Prod) | Purpose |
| --- | --- | --- | --- |
| **RP ID** (Relying Party ID) | `localhost` | `example.com` | Domain name (no protocol, no port, no path) that **owns** the passkey. Subdomains like `app.example.com` can share `example.com`, but `evil-example.com` cannot. |
| **Origin** | `http://localhost:5173` | `https://app.example.com` | Exact scheme + host + port of the page making the request. |

**Why both matter (phishing resistance):**
The browser itself populates `clientDataJSON.origin` from the real address bar and refuses to talk to the authenticator if `rp.id` does not match the current domain. Even if a user is tricked into visiting `https://login-example-secure.com`, their real passkey for `example.com` will simply **not appear** — and even if forged JSON reached our server, `verifyAuthenticationResponse()` rejects any mismatch against `expectedOrigin` or `expectedRPID`.

### 4.7 What Are Discoverable Credentials & How Do They Enable Usernameless Login?
- **Non-discoverable (server-side) credential:** The authenticator doesn't keep a searchable list of `(rpId, userId, displayName)` records — the site must tell it which `credentialId`s to try via `allowCredentials` (email-first flow).
- **Discoverable credential (resident key / passkey):** By setting `authenticatorSelection.residentKey: 'required'` during registration, we instruct the authenticator to store the credential metadata (RP ID, user handle, display name) internally.
- During **usernameless login**, the server omits `allowCredentials`. The browser asks the authenticator *"Which passkeys do you have for `localhost`?"*, the authenticator shows a picker, the user selects an account and verifies, and the authenticator sends back the `credentialId` so the server can look up the user.

### 4.8 What Is the Difference Between a Passkey and a Fingerprint?
| Fingerprint / Face ID / PIN | Passkey |
| --- | --- |
| A **local unlock mechanism** (like unlocking your phone). | A **cryptographic credential** (asymmetric public/private key pair). |
| Proves *"the device owner is physically here."* | Proves *"this device controls the private key registered for this website."* |
| Never leaves the device sensor/OS enclave. | Public key is shared with the website; private key stays inside the authenticator. |
| Same fingerprint can unlock thousands of passkeys. | Every website gets its own completely separate passkey. |

You can even use a passkey with a **PIN** or **hardware key tap** and no biometrics at all.

### 4.9 How Does Session Management Prevent Asking for Biometrics on Every API Request?
Passkey verification is an **authentication ceremony** — you run it **once** at login time (just like typing a password once):
1. `POST /api/passkeys/login/verify` confirms the passkey signature.
2. Express creates a server-side (or signed) session and sends an **HTTP-only cookie** (e.g., `Set-Cookie: sid=...; HttpOnly; SameSite=Lax; Path=/; Max-Age=86400`). `Secure` is enabled in production HTTPS.
3. On every subsequent request (`GET /api/auth/me`, `GET /api/passkeys`, `DELETE /api/passkeys/:id`), the browser automatically attaches the cookie. Express verifies the session — **no WebAuthn prompt needed**.
4. When the session expires or the user clicks **Logout**, the cookie is cleared and the session is invalidated on the server.

> Note: Deleting a passkey or adding a new passkey requires a valid active session, and users can keep email/password login as account recovery (plus register multiple passkeys across devices).

---

## 5. Database Schema Design (MongoDB + Mongoose)

### `Users` Collection
| Field | Type | Indexes / Constraints | Notes |
| --- | --- | --- | --- |
| `name` | `String` | required, trimmed | Display name shown in dashboard & authenticator prompt |
| `email` | `String` | required, **unique**, lowercase, trimmed | Normalized email used for login & lookup |
| `passwordHash` | `String` | required | Salted bcrypt/argon2 hash — **never** returned in API responses or logs |
| `createdAt` / `updatedAt` | `Date` | timestamps: true | Automatic Mongoose timestamps |

### `Passkeys` Collection (1-to-many with `Users`)
| Field | Type | Indexes / Constraints | Notes |
| --- | --- | --- | --- |
| `userId` | `ObjectId` (ref `User`) | required, **indexed** | Owner of this passkey (supports multiple passkeys per user) |
| `credentialId` | `String` | required, **unique** | Base64URL credential ID returned by `registrationInfo.credential.id` |
| `publicKey` | `Buffer` | required | Raw COSE public key bytes (converted to `Uint8Array` when passed to `@simplewebauthn/server`) |
| `counter` | `Number` | required, default `0` | Signature counter (`registrationInfo.credential.counter`, updated to `authenticationInfo.newCounter`) |
| `transports` | `[String]` | default `[]` | e.g. `['internal']`, `['usb']`, `['hybrid']` — hints for future prompts |
| `deviceType` | `String` | enum `['singleDevice', 'multiDevice']` | From `registrationInfo.credentialDeviceType` |
| `backedUp` | `Boolean` | default `false` | From `registrationInfo.credentialBackedUp` (cloud-synced status) |
| `displayName` | `String` | required, trimmed | Friendly label chosen by user (e.g., "Work Laptop Windows Hello") |
| `createdAt` / `updatedAt` | `Date` | timestamps: true | Automatic Mongoose timestamps |

### `Challenges` Collection (Temporary, Single-Use, TTL)
| Field | Type | Indexes / Constraints | Notes |
| --- | --- | --- | --- |
| `challenge` | `String` | required, unique | Base64URL random string generated by `@simplewebauthn/server` |
| `type` | `String` | enum `['registration', 'authentication']`, required | Prevents a login challenge from being replayed on registration (and vice versa) |
| `userId` | `ObjectId` (ref `User`) | nullable, default `null` | Set for registration & email-first login; `null` for usernameless login |
| `expiresAt` | `Date` | required, **TTL index** (`expireAfterSeconds: 0`) | Auto-removed by MongoDB after expiration (e.g., 5 min); also explicitly checked in code |

> **Important note on signature counters:** Single-device authenticators (e.g., YubiKeys) typically increment `counter` on every login, helping detect cloned keys. Synced multi-device passkeys (e.g., iCloud Keychain / Google Password Manager) often keep `counter` at `0` because syncing across devices makes monotonic counters impractical. `@simplewebauthn/server` handles this automatically when we pass the stored `counter` into `verifyAuthenticationResponse()`.

---

## 6. Planned API Endpoints (Minimal & Clean)

| Method | Path | Auth Required | Purpose |
| --- | --- | --- | --- |
| `POST` | `/api/auth/register` | No | Create account (`name`, `email`, `password`), create session cookie |
| `POST` | `/api/auth/login` | No | Email + password login, create session cookie |
| `POST` | `/api/auth/logout` | Yes | Invalidate session & clear HTTP-only cookie |
| `GET` | `/api/auth/me` | Yes | Return current user + session metadata (expiry time) |
| `POST` | `/api/passkeys/register/options` | Yes | Generate registration options & store challenge |
| `POST` | `/api/passkeys/register/verify` | Yes | Verify registration response & save passkey |
| `POST` | `/api/passkeys/login/options` | No | Generate login options (email-first if `email` sent, usernameless if empty) |
| `POST` | `/api/passkeys/login/verify` | No | Verify assertion, update counter, create session cookie |
| `GET` | `/api/passkeys` | Yes | List current user's passkeys (metadata only, no `publicKey` bytes) |
| `DELETE` | `/api/passkeys/:id` | Yes | Delete a passkey owned by the current user |

*(No debug endpoints or separate debugging UI panel.)*

---

## 7. Logging & Safety Rules

- **HTTP Logging:** `morgan` logs method, URL, status code, and response time for every incoming API request.
- **Backend WebAuthn Logs:** Clear prefixed logs (`[WebAuthn][Register]`, `[WebAuthn][Auth]`, `[Challenge]`, `[Session]`) covering challenge generation (safe truncated preview + TTL), verification outcomes, counter updates, and failure reasons with context.
- **Frontend Console Logs:** Clear prefixed logs (`[Passkey][Register]`, `[Passkey][Auth]`, `[Auth]`) showing each step of the ceremony (requesting options, calling `startRegistration`/`startAuthentication`, sending response, result/error).
- **Never Log:** Passwords, `passwordHash`, private keys, raw session cookies/IDs, `SESSION_SECRET`, or full sensitive payloads.

---

## 8. Development Phases

1. **Phase 1 (Current):** Architecture, project structure, flow diagrams, and concept guide.
2. **Phase 2:** React, Express, MongoDB setup + email/password registration & login + Morgan & safe logging.
3. **Phase 3:** Passkey registration + view & delete passkeys in Security Settings.
4. **Phase 4:** Email-first passkey authentication.
5. **Phase 5:** Usernameless passkey authentication (discoverable credentials).
6. **Phase 6:** Session management polish, expiration handling, and logout verification.
7. **Phase 7:** Failure-case testing (invalid signatures, wrong challenge, expired/replayed challenge, wrong origin/RP ID).
