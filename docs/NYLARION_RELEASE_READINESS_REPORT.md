# NYLARION STUDIOS — RELEASE READINESS AUDIT REPORT

**Date:** 2026-12-06  
**Branch:** `main` (head commit `cda8698`)  
**Audit Scope:** Read-only Release Candidate Verification (no visual redesign, optimization pass, file deletions, commits, or config mutations performed)  
**Verdict:** **READY FOR MANUAL ACCEPTANCE**  

---

## 1. Git Working Tree & Artifact Inventory

Inspected via `git status -u --porcelain` (total `481` pending working-tree entries since commit `cda8698`):

| Status | Count | Scope Summary |
|---|---:|---|
| `M` (Modified) | 131 | `src/three/**` (27 source files across `planet/`, `forest/`, `castles/`, `RealmScene.tsx`, `RealmEnvironment.tsx`, `horseLoader.ts`), `public/models/**` (99 optimized/remodeled GLBs), `docs/previews/explore_desktop.png`, `docs/previews/explore_mobile.png`, `package.json`, `package-lock.json` (`@gltf-transform/cli` devDependency) |
| `D` (Deleted) | 297 | Superseded loose external `.jpg`/`.gltf`/`.bin` texture & source files under `public/models/(forest|planet|castles|open-world)` now embedded as self-contained WebP GLB assets; pre-polish originals preserved outside repo in `scratch/backups/final_polish/` |
| `??` (Untracked) | 53 | 42 new GLB assets (`castles/*`, `planet/grass/*`, `planet/monuments/*`, LOD1 trees), 2 biome normal/roughness arrays (`public/assets/(forest|planet)/textures/*_nr_array.webp`), 4 new `src/three/*` modules (`SkyPmremSystem.ts`, `gltfLoader.ts`, `loadTerrainNrArray.ts`, `waterBasinMaterial.ts`), 4 `docs/*` reports/plans, and 1 local developer MCP config (`.agents/mcp_config.json`) |

- **Untracked / Generated Runtime Artifacts Outside Git:**
  - `dist/` (`261` files, `45.94 MB`) — properly git-ignored production bundle.
  - `server/data/nylarion.db*` (`nylarion.db`, `.db-shm`, `.db-wal`) and `server/uploads/*` — properly git-ignored local runtime data.
  - **Git Hygiene Note:** `.agents/mcp_config.json` contains a local Windows path (`C:/AI-Studio/blender-mcp/src/mcp-server/dist/index.js`) and `127.0.0.1:9876` settings for local Blender MCP tooling. It is neither bundled into `dist/` nor served by Express, and should be excluded when staging a release commit.

---

## 2. Reproducible Production Build Verification

Verified deterministic Vite build output on the release candidate:

1. `npm run typecheck` (`tsc --noEmit`) — **PASS** (`0` errors).
2. Two consecutive clean `npm run build` executions (`17.26 s` and `14.35 s`; `2,249` modules transformed) generated `dist/` (`261` files, `45.94 MB`).
3. SHA-256 comparison (`Compare-Object`) across all `261` files in `dist/` between Build 1 and Build 2 recorded **0 hash differences** (bit-for-bit reproducible output).

---

## 3. Automated Regression Suites (`6 / 6` Passing)

All six verification commands were re-run directly on the final release candidate with zero edits in between:

| Suite | Command | Result |
|---|---|---|
| TypeScript Check | `npm run typecheck` | **PASS** (0 errors) |
| Production Build | `npm run build` | **PASS** (`261` reproducible files) |
| Backend API & Security | `npm run test:api` | **PASS** (`5` passed, `0` failed, `1356.2 ms`) |
| Full Site E2E | `npm run test:e2e` | **PASS** (`Desktop + Mobile, 16 routes, 3D Rigged Horse, AI, Contact, Admin`) |
| Explore Mode E2E | `npm run test:explore` | **PASS** (`WASD, Sprint/Gallop, Jump/Land, Turn, Brake, Camera Drag/Zoom, Collision, Mutual Exclusion, Mobile Touch Joystick/Sprint/Jump` — original `5.0 s` portrait-to-landscape timeout intact) |
| Spherical Planet E2E | `npm run test:planet` | **PASS** (`5 Continents, Orbit Globe, Day/Night & Weather, Audio, Spherical Horse Physics, Living Ecosystem, Seamless Navigation`) |

---

## 4. Runtime Hygiene (Dev Paths, Debug Overlays & Temporary Assets)

- Static source scan across `src/`, `server/`, and `index.html`:
  - **0** references to `C:\Users`, `C:/Users`, `file://`, `scratch/`, `antigravity/brain`, `.user_uploaded`, or temporary staging assets in runtime code or HTML.
  - `server/app.js` serves strictly from `dist/` (`env.distDir`), `/uploads/` (`env.uploadsDir`), and `/api/*`; neither `server/`, `.env`, repo root files, nor `.agents/` are exposed statically.
  - `window.__NYLARION_PLANET_DEBUG__` and `window.__NYLARION_PLANET_ACTIONS__` in [PlanetScene.tsx](file:///C:/Users/Administrator/OneDrive/Desktop/nylrionstudios/src/three/planet/PlanetScene.tsx) are non-visual window hooks (read-only telemetry object + programmatic travel handler used by the World Atlas modal and automated test suites) — no developer overlay UI renders on screen.
  - `server/config/env.js:23` falls back to `'http://localhost:5173,http://localhost:3000'` only when `CORS_ORIGIN` is unset; same-origin hosts and `*.onrender.com` (`nylarion*`) are handled explicitly in [security.js](file:///C:/Users/Administrator/OneDrive/Desktop/nylrionstudios/server/middleware/security.js#L43-L59).

---

## 5. Production Asset Resolution (GLB, WebP & Static Media)

- Verified all **180** unique static and dynamically templated runtime URLs referenced in `src/` and `index.html` (including `/favicon.ico`, Forest GLBs & LOD1s, Discovery Monuments, Planet props, Castle props, Wildlife rigs, Terrain arrays, Hero horse, Explorer knight, and seeded Project media) against both `public/` and built `dist/`:
  - `missingPublicCount: 0`
  - `missingDistCount: 0`
- Prior full-inventory scan across all **143** `.glb` files in `public/models/` confirmed `uriRefs: 0`, `missing: 0`, `mimeMismatches: 0` (all textures embedded cleanly with valid WebP/JPEG/PNG headers matching glTF MIME declarations and `EXT_texture_webp` registered where required).

---

## 6. Live Browser Console, Network & Mobile Viewport Audit

Executed a full 18-route Chromium D3D11 sweep (`rc_browser_audit.mjs`) covering Desktop (`1366×840`) and Mobile Portrait (`390×844`) + Mobile Landscape (`844×390`):

- **Routes Checked (`18`):** `/`, `/about`, `/games`, `/games/hidzy`, `/games/equinox`, `/games/nemesis`, `/journal`, `/technology`, `/process`, `/community`, `/launch-center`, `/contact`, `/idea-forge`, `/admin`, `/privacy`, `/terms`, `/universe`, `/planet`.
- **Console Errors / Page Errors / HTTP `>= 400` Responses:** `0` / `0` / `0`.
- **Desktop Layout & Interactive State:** `0` horizontal overflows (`scrollWidth <= innerWidth + 2`), `0` empty routes, World Atlas (`KeyJ`) modal opens cleanly after Desert Oasis and Sapphire Harbor teleports.
- **Mobile Portrait & Landscape Handling:**
  - Content routes (`/`, `/games`, `/about`, `/contact`) at `390×844`: `0` horizontal overflow.
  - `/planet` and `/universe` at `390×844` Portrait: `[data-testid="mobile-rotate-overlay"]` cleanly blocks gameplay (`planetPortraitBlocked: true`, `universePortraitBlocked: true`) and detaches within `< 5.0 s` upon rotation to `844×390` Landscape with `0` horizontal overflow (`planetLandscapeOverflow: false`, `universeLandscapeOverflow: false`).
- **Observed Non-Blocking Warnings:**
  1. `3` `net::ERR_ABORTED` requests on external `https://fonts.gstatic.com/*.woff2` during the rapid 450 ms automated route-switching loop (caused cleanly by client cancellation upon navigation, not server errors or missing assets).
  2. `12` WebGL warnings (`2` `glTexSubImage3DRobustANGLE: Offset overflows texture dimensions.` on desktop `/planet` from `DataArrayTexture` `1x1 -> sliceSize` upload in [loadTerrainNrArray.ts](file:///C:/Users/Administrator/OneDrive/Desktop/nylrionstudios/src/three/planet/loadTerrainNrArray.ts#L21-L55), and `10` `"Texture marked for update but no image data found"` warnings during async WebGL initialization on mobile). These do not generate console errors, break visuals, or fail tests.

---

## 7. Environment Variables & Production Configuration Audit

Reviewed [server.js](file:///C:/Users/Administrator/OneDrive/Desktop/nylrionstudios/server.js), [server/app.js](file:///C:/Users/Administrator/OneDrive/Desktop/nylrionstudios/server/app.js), [server/config/env.js](file:///C:/Users/Administrator/OneDrive/Desktop/nylrionstudios/server/config/env.js), [.env.example](file:///C:/Users/Administrator/OneDrive/Desktop/nylrionstudios/.env.example), [.gitignore](file:///C:/Users/Administrator/OneDrive/Desktop/nylrionstudios/.gitignore), [render.yaml](file:///C:/Users/Administrator/OneDrive/Desktop/nylrionstudios/render.yaml), [RENDER-DEPLOY.md](file:///C:/Users/Administrator/OneDrive/Desktop/nylrionstudios/RENDER-DEPLOY.md), [security.js](file:///C:/Users/Administrator/OneDrive/Desktop/nylrionstudios/server/middleware/security.js), and [auth.js](file:///C:/Users/Administrator/OneDrive/Desktop/nylrionstudios/server/middleware/auth.js) (without reading `.env` secrets; `.env` is not present in the workspace):

- **Security Controls Verified:**
  - `.env` and `.env.*` (except `.env.example`) are git-ignored; `ADMIN_PASSWORD_HASH` uses `scrypt$` salted hashing and `/api/admin/auth/login` fails closed (`HTTP 503`) if unconfigured (no default password).
  - Admin session cookie (`nylarion_admin_session`) is HMAC-SHA256 signed with `HttpOnly`, `SameSite=Lax`, 8h TTL, and sets `Secure` automatically when `NODE_ENV=production`; mutating admin routes enforce CSRF (`X-CSRF-Token`).
  - Helmet CSP restricts `defaultSrc`, `scriptSrc`, `baseUri`, and `formAction` to `'self'`, blocks `frameAncestors`/`objectSrc` (`'none'`), allows `'self' data: blob:` for WebGL/worker media and Google Fonts stylesheets/woff2, and keeps `OPENAI_API_KEY` strictly server-side with offline knowledge fallback when unset.
  - Rate limiting and `128 kb` JSON body cap are enabled on API routes.

---

## 8. Deployment Requirements & Blocker Assessment

- **Release Blockers:** **None (`0` blockers found).**

### Required Production Deployment Checklist
1. **Use Node.js `24` (`>= 22.5`) Runtime:** [server/db/database.js](file:///C:/Users/Administrator/OneDrive/Desktop/nylrionstudios/server/db/database.js#L3) imports built-in `node:sqlite` (`DatabaseSync`), which is stabilized in Node `24` (note that [package.json](file:///C:/Users/Administrator/OneDrive/Desktop/nylrionstudios/package.json#L49) still declares `"engines": { "node": ">=20" }`, whereas [RENDER-DEPLOY.md](file:///C:/Users/Administrator/OneDrive/Desktop/nylrionstudios/RENDER-DEPLOY.md#L6) recommends Node `24` — deploy on Node `24`, and optionally tighten `engines.node` in a future maintenance commit).
2. **Set Required Environment Variables:** Configure `NODE_ENV=production`, `TRUST_PROXY=true`, `CORS_ORIGIN` (production domain), persistent `SESSION_SECRET` (64-char hex), `ADMIN_USERNAME`, `ADMIN_PASSWORD_HASH` (generated via `npm run create-admin`), and `OPENAI_API_KEY` (if AI streaming is desired live instead of offline studio responses).
3. **Configure Persistent Storage for SQLite:** Mount a persistent disk (e.g., `/var/data`) and set `SQLITE_PATH=/var/data/nylarion.db` so contact submissions, playtest registrations, discovery records, and admin updates persist across deployments.
4. **Build Step Dependencies:** Run `npm install && npm run build` with devDependencies installed (`vite`, `typescript`, `@vitejs/plugin-react` live in `devDependencies`), then start with `npm start` (`node server.js`).
5. **Commit Hygiene:** Exclude untracked developer config `.agents/mcp_config.json` from any release commit.

---

**Final Status:** **READY FOR MANUAL ACCEPTANCE**

