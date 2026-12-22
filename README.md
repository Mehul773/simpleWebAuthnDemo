# simpleWebAuthnDemo

An educational full-stack project for learning how **WebAuthn** and **Passkeys** work internally using **React + Vite**, **Node.js + Express**, **MongoDB + Mongoose**, **`@simplewebauthn/browser`**, and **`@simplewebauthn/server`**.

## Documentation

- [Phase 1: Architecture, Concepts, Database Schema & Flow Diagrams](docs/PHASE_1_ARCHITECTURE.md)

## Development Phases

- [x] **Phase 1:** Architecture, project structure, core concepts, and Mermaid sequence diagrams
- [x] **Phase 2:** React, Express, MongoDB, and email/password authentication
- [ ] **Phase 3:** Passkey registration (+ list & delete passkeys)
- [ ] **Phase 4:** Email-first passkey authentication
- [ ] **Phase 5:** Usernameless passkey authentication (discoverable credentials)
- [ ] **Phase 6:** Session management and logout
- [ ] **Phase 7:** Failure-case testing (invalid signatures, wrong/expired/replayed challenges, origin/RP ID mismatches)

## Local Setup (Phase 2)

1. **Backend (`server/`):**
   ```powershell
   cd server
   copy .env.example .env
   npm install
   npm run dev
   ```
   *(Requires a running MongoDB instance matching `MONGODB_URI` in `server/.env`.)*

2. **Frontend (`client/`):**
   ```powershell
   cd client
   npm install
   npm run dev
   ```
   Open `http://localhost:5173`. Vite proxies `/api/*` to `http://localhost:4000` so cookies remain same-origin.

