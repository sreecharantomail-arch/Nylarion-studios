# Nylarion Studios — Existing Repository & Studio Asset Audit Report

**Audit Date:** 2026-12-01  
**Baseline Source:** `C:\Users\Administrator\OneDrive\Desktop\Nylarion-studios-main` (preserved intact on disk and committed as baseline `c7db65f` in `nylrionstudios`)  
**Sibling Studio Projects Verified:** `HIDZY` (Godot 4.7), `open world horse game` / `Equinox` (Unreal Engine 5.8), Desktop media/3D assets  
**Official Contact:** `nylarionstudios@gmail.com`  
**Production Hosting Target:** Render Web Service (`render.yaml`, `https://nylarion-studios.onrender.com/`)

---

## 1. Existing Website Architecture Assessment (`Nylarion-studios-main`)

### Stack & Runtime
- **Backend:** Node.js (`>=20`, tested locally on `v24.18.0`), Express `^5.1.0`, CORS `^2.8.5`, `dotenv ^16.6.1`, `openai ^6.16.0` (ES Modules in `server.js`).
- **Frontend:** Static `index.html` (`428` lines), `css/styles.css` (`1,807` lines), `js/main.js` (`676` lines), Google Fonts (`Orbitron`, `Rajdhani`, `Inter`), Three.js `r128` via cdnjs CDN.
- **Data / Knowledge Source:** `nylarion-data.json` (`66` lines) loaded into memory at server startup.
- **AI Integration:** OpenAI Responses API (`client.responses.create`) using `OPENAI_API_KEY` and `OPENAI_MODEL` (configured default `gpt-6-luna`), grounded in `nylarion-data.json`.
- **Deployment Config:** `render.yaml` single-service Render Web Service (`npm install` -> `npm start`, health check `/api/health`).

### Existing Working Features to Preserve & Upgrade
1. Single Render Web Service model serving frontend + API cleanly under one origin.
2. `/api/health` diagnostics endpoint reporting `backend`, `aiConfigured`, `provider`, `model`, `knowledgeBaseLoaded`.
3. `/api/nylarion` studio metadata endpoint.
4. `/api/chat` grounded OpenAI Responses API endpoint keeping `OPENAI_API_KEY` strictly server-side.
5. `prefers-reduced-motion` awareness in the AI assistant.
6. Authentic studio copy in `nylarion-data.json` (`Nylarion Studios`, founded `2026`, `"Play Beyond Reality."`, Creativity/Innovation/Quality/Community values, `nylarionstudios@gmail.com`).

---

## 2. Critical Bugs, Security Risks & Gaps Identified

### Security Risks
1. **Critical Static Root Exposure (`server.js:20`):** `app.use(express.static(__dirname))` served the entire repository root publicly, exposing `/.env`, `/server.js`, `/package.json`, and `/nylarion-data.json` to arbitrary HTTP `GET` requests.
2. **Unrestricted Wildcard CORS (`server.js:18`):** `app.use(cors())` permitted cross-origin requests from any origin to `/api/chat`.
3. **Missing Security Middleware:** No Helmet/CSP headers, no per-IP or AI rate limiting, no request timeouts on upstream OpenAI calls, no `max_output_tokens` cap, and raw provider `error?.message` leaked to clients (`server.js:85`).
4. **No Version Control:** `Nylarion-studios-main` lacked a `.git` repository.

### Functional & UX Defects
1. **Text Replies Hidden (`css/styles.css:1480, 1483, 1729`):** `.ny-ai-msg.bot { display: none !important; }` suppressed all visible text answers from Nylarion AI, breaking accessibility and muted-device usability.
2. **Unsolicited Auto-Voice (`js/main.js:416-433, 586-588`):** `speakWelcome()` triggered speech synthesis on page load or first click anywhere on the page, violating user-initiated audio rules.
3. **Global Click Hijacking (`js/main.js:622`):** `document.addEventListener('pointerdown', moveRobotToTouch)` closed an open chat panel and redirected the floating robot on any click/scroll interaction outside the widget.
4. **Artificial Blocking Preloader (`js/main.js:4-36`):** Hardcoded `setInterval` simulated progress (`1.5s+`) blocking initial paint regardless of actual asset readiness.
5. **Broken Navigation & Placeholder Portfolio:** Navbar linked `#about` twice (`About` and `Philosophy`); `#careers` pointed to an empty placeholder banner; `nylarion-data.json` listed generic `"Debut Titles"` despite real active projects (`HIDZY`, `Equinox`, `NEMESIS`).
6. **Missing Pages & Systems:** No individual game pages, no dev journal, no creative process timeline, no technology breakdown, no community/newsletter/playtest capture, no contact form backend, no Privacy Policy/Terms (needed by HIDZY Play Store compliance too), no Idea Forge, and no Studio Admin Dashboard.

### Performance & Rendering Issues
1. Render-blocking Three.js `r128` CDN script in `<head>`.
2. Main-thread pixel loop (`getImageData` / `putImageData`) cutting out dark pixels from `logo.png` on every page load to paint 3 stacked 2D `PlaneGeometry` sheets.
3. Unthrottled `requestAnimationFrame` loop with no visibility/off-screen pause and no adaptive graphics tiers.
4. Missing SEO metadata (`description`, Open Graph, canonical, `robots.txt`, `sitemap.xml`, JSON-LD).

---

## 3. Verified Studio Projects & Hardware Context

| Project | Verified Local Source | Engine / Stack | Verified Status |
|---|---|---|---|
| **HIDZY** | `C:\Users\Administrator\OneDrive\Desktop\HIDZY` | Godot `4.7.2` (`gl_compatibility`, Jolt Physics), Kotlin Android v2 plugins (`HidzyKeystore`, `HidzyAdMob`, `HidzyClarity`), Node.js `24` / TypeScript / Fastify / SQLite WAL | **Testing Ready / Pre-Release (`v1.0.0`)** — `14/14` Godot suites & `28/28` control server tests documented passing; pending release keystore, live HTTPS/WSS server, AdMob release IDs, hosted Privacy Policy URL, physical device sign-off. |
| **Equinox** | `C:\Users\Administrator\OneDrive\Desktop\open world horse game` | Unreal Engine `5.8` C++ (`EnhancedInput`, `GameplayAbilities`, `PCG`, `Niagara`, `Water`, `Landmass`) | **Active Development / Prototype** — Core C++ subsystems (`Horse`, `AI`, `World`, `Wildlife`, `Quest`, `Save`, `UI`), `DA_MeadowRunner` breed config, `MainMenu.umap`, Python asset/test scripts (`phase11`/`phase12`). |
| **NEMESIS** | `C:\Users\Administrator\OneDrive\Desktop\NEMESIS AI FIGHTING game looks.png` | Concept stage (AI fighting game UI wireframe) | **Concept / Pre-Production** — Early screen flow sketch (`name`, `characters`, `start`, `multi palyer`, `private room`, `final boss`); engine and release details unconfirmed. |

**Local Development Hardware:** Windows, 8 GB RAM, integrated GPU — requires adaptive graphics tiers (`Low`, `Medium`, `High`), compressed/lightweight 3D meshes, lazy-loaded routes/scenes, and background loop pausing.

