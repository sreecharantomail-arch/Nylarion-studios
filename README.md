# Nylarion Studios — Official Web Universe

Official website and interactive 3D fantasy showcase for **Nylarion Studios** (`nylarionstudios@gmail.com`).

## Architecture Highlights
- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, Three.js / React Three Fiber / Drei, GSAP.
- **3D Horse & Five Realms:** Genuine `THREE.AnimationMixer` skeletal animation pipeline (`public/models/nylarion-horse.glb` primary artist slot + `public/models/nylarion-horse-preview.glb` 20-bone skinned GLB compiled from the studio's Tripo mesh) traversing five connected chapters (*Celestial Arrival*, *Enchanted Forest*, *Legendary Forest Path*, *Ancient Fantasy City*, *Kingdom Reveal*).
- **Backend & Security:** Node.js 24, Express 5, built-in `node:sqlite` (WAL mode), Helmet CSP, strict CORS, sliding-window rate limits, scrypt-hashed Admin auth + HttpOnly signed sessions + CSRF validation, and validated uploads.
- **AI Suite:** Server-side OpenAI Responses API grounding for **Nylarion AI Studio Guide** (SSE streaming + optional user-triggered Voice Companion) and **Idea Forge**, anchored in verified studio facts with graceful fallback when `OPENAI_API_KEY` is absent.

## Quick Local Setup
```powershell
npm install
copy .env.example .env
npm run create-admin   # paste generated ADMIN_PASSWORD_HASH into .env
npm run build
npm start
```
Then open `http://localhost:3000`.

## Development Mode (Frontend HMR + Backend Watch)
Terminal 1: `npm run dev:server` (port `3000`)  
Terminal 2: `npm run dev` (port `5173`, proxying `/api` and `/uploads`)

## Verification Commands
- `npm run typecheck` — TypeScript strict verification
- `npm run build` — Production Vite bundle build
- `npm run test:api` — Backend API, auth, validation & security integration suite
- `npm run test:e2e` — Playwright browser suite across desktop & mobile viewports
- `npm run load-test` — Local concurrency & latency verification benchmark
