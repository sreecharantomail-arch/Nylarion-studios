# Nylarion Studios — Render Deployment Guide

Nylarion Studios runs as a single Node.js 24 Web Service serving the Vite-built React/Three.js frontend (`dist/`), hardened REST/SSE APIs, and SQLite WAL persistence.

## Render Service Settings
- **Runtime:** Node (`>=20`, recommended Node 24)
- **Build Command:** `npm install && npm run build`
- **Start Command:** `npm start`
- **Health Check Path:** `/api/health`

## Required Production Environment Variables
1. `NODE_ENV=production`
2. `TRUST_PROXY=true`
3. `CORS_ORIGIN=https://nylarion-studios.onrender.com` (and any custom domain)
4. `OPENAI_API_KEY` — OpenAI / compatible API key (server-side only; never exposed to client)
5. `OPENAI_MODEL=gpt-6-luna` (or your configured compatible model)
6. `ADMIN_USERNAME=admin`
7. `ADMIN_PASSWORD_HASH` — generate locally with `npm run create-admin` (scrypt hash; never store plaintext passwords)
8. `SESSION_SECRET` — random 64-char hex string

## Persistent Disk Note
On Render Free plans, local filesystem storage resets across deploys. Attach a small Render Persistent Disk mounted at `/var/data` and set `SQLITE_PATH=/var/data/nylarion.db`, or configure external persistence (`MONGODB_URI`) when ready.
