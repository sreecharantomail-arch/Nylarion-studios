# Nylarion Studios — Production Release Checklist

**Repository:** `https://github.com/sreecharantomail-arch/Nylarion-studios`  
**Target Branch:** `main`  
**Target Platform:** Render Web Service (Node.js 24)

---

## 1. Pre-Release Repository & Security Checklist

- [x] `.gitignore` excludes `.env`, `.env.*` (except `.env.example`), `.agents/`, `node_modules/`, `dist/`, `server/data/*.db*`, and `server/uploads/*` (except `.gitkeep`).
- [x] Personal workstation paths scrubbed from `docs/*.md` and `scripts/*.py`.
- [x] Zero API keys, tokens, passwords, or private keys in tracked files or Git history.
- [x] All `143` `.glb` models are self-contained (`0` external image dependencies).
- [x] `server/config/env.js` supports configurable `SQLITE_PATH` and `UPLOADS_DIR` for persistent disk storage.

---

## 2. Build & Regression Validation Checklist

- [ ] `npm run typecheck` (`tsc --noEmit`) passes.
- [ ] `npm run build` (`vite build`) passes and outputs `dist/`.
- [ ] `npm run test:api` (`5 / 5`) passes.
- [ ] `npm run test:e2e` passes (desktop + mobile, 16 routes, AI, Contact, Admin).
- [ ] `npm run test:explore` passes (Explore Mode physics + mobile landscape).
- [ ] `npm run test:planet` passes (5 biomes, Royal Citadel, Forgotten Keep, Atlas).

---

## 3. Render Service Configuration Checklist

- [ ] **Runtime:** Node.js 24 (`engines.node >=20` in `package.json`).
- [ ] **Build Command:** `npm ci && npm run build`
- [ ] **Start Command:** `npm start` (`node server.js`, binds `0.0.0.0` via `app.listen(env.port)`).
- [ ] **Health Check Path:** `/api/health`
- [ ] **Persistent Disk (Starter+ plan required; not available on Free tier):**
  - Mount Path: `/var/data`
  - `SQLITE_PATH=/var/data/nylarion.db`
  - `UPLOADS_DIR=/var/data/uploads`
- [ ] **Secrets Configured in Render Dashboard:** `SESSION_SECRET`, `ADMIN_PASSWORD_HASH` (generated via `npm run create-admin`), `OPENAI_API_KEY` (optional; falls back to curated knowledge service if omitted), `CORS_ORIGIN`.

---

## 4. Post-Deployment Verification

- [ ] `GET /api/health` returns `200 OK`.
- [ ] Homepage (`/`), `/universe`, and `/planet` load with zero console errors or 404s.
- [ ] Admin login (`/admin`) and image upload (`/api/admin/upload`) persist across service restarts.

