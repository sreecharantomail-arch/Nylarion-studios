# Nylarion Studios — Proposed Final System Architecture

## 1. Architectural Principles
- **Preserve & Harden Proven Foundations:** Keep the single Render Web Service deployment model (`Node.js 24 + Express 5 + OpenAI Responses API`), grounded in verified studio knowledge, while fixing all static exposure, CORS, rate-limit, and input-validation flaws.
- **Zero Unnecessary External Dependencies:** Use Node.js 24's built-in `node:sqlite` (`DatabaseSync`) with WAL mode and indexed tables for persistent storage (projects, dev journal, announcements, community subscribers, playtesters, contact inquiries, analytics events, AI config/knowledge, admin sessions), with a clean repository layer that optionally supports `MONGODB_URI` if external scaling is provisioned later.
- **Modular Frontend + Lazy 3D Universe:** React 18 + TypeScript + Vite + Tailwind CSS + Three.js / React Three Fiber / Drei + GSAP (`ScrollTrigger`) with dedicated modules for UI pages, 3D chapters, skeletal `AnimationMixer` controllers, audio engine, and AI companions.
- **Hardware-Conscious Rendering:** Automatic and user-selectable graphics tiers (`low`, `medium`, `high`), `IntersectionObserver` + `document.hidden` loop suspension, adaptive DPR, and full non-WebGL / `prefers-reduced-motion` fallback mode.

---

## 2. Directory Structure

```text
nylrionstudios/
├── docs/                           # Audit, Architecture, Asset Inventory, Roadmap, Feature Checklist
├── public/
│   ├── assets/
│   │   ├── brand/                  # Official logos & emblems
│   │   ├── concept/                # Legendary horse concept art
│   │   └── games/                  # Verified game art (HIDZY, NEMESIS)
│   ├── models/
│   │   ├── nylarion-horse-preview.glb  # Auto-rigged GLB generated from legendary-horse-source.fbx
│   │   └── (nylarion-horse.glb)    # Primary drop-in slot for artist-rigged Blender GLB
│   ├── robots.txt
│   └── sitemap.xml
├── scripts/
│   ├── rig-horse-glb.py            # Converts Tripo FBX -> rigged SkinnedMesh GLB with skeletal gait animations
│   ├── create-admin.mjs            # CLI utility to generate scrypt admin password hash for .env
│   └── load-test.mjs               # Local load & concurrency verification script
├── server/
│   ├── config/
│   │   └── env.js                  # Validated environment config, security guards, AI model settings
│   ├── db/
│   │   ├── database.js             # Node built-in SQLite (WAL, indexes, migrations, seed data)
│   │   └── seed.js                 # Authentic studio seed data (HIDZY, Equinox, NEMESIS, tech, process)
│   ├── middleware/
│   │   ├── auth.js                 # Signed HttpOnly HMAC-SHA256 + CSRF-protected admin session middleware
│   │   ├── rateLimit.js            # Sliding-window rate limiters (global, AI, auth, forms)
│   │   └── security.js             # Helmet-style headers, strict CORS, upload validation
│   ├── routes/
│   │   ├── public.js               # /api/health, /api/nylarion, /api/projects, /api/journal, /api/community, /api/contact, /api/analytics
│   │   ├── ai.js                   # /api/chat, /api/ai/guide/stream (SSE), /api/ai/forge
│   │   └── admin.js                # /api/admin/auth/*, /api/admin/projects/*, /api/admin/updates/*, /api/admin/media, /api/admin/inquiries, /api/admin/ai-config
│   ├── services/
│   │   ├── aiService.js            # OpenAI Responses API wrapper, streaming, prompt-injection firewall, token caps, verified grounding
│   │   └── knowledgeService.js     # Curated verified studio KB builder from SQLite + static core rules
│   ├── uploads/                    # Validated admin-uploaded media (outside static root)
│   └── app.js                      # Express app factory (serves Vite dist/ in production, never exposes repo root)
├── src/
│   ├── components/
│   │   ├── layout/                 # Header, Footer, RouteShell, ErrorBoundary, ScrollToTop
│   │   ├── ui/                     # Cinematic buttons, section headers, adaptive quality/audio controls, SEO Head
│   │   ├── ai/                     # Nylarion AI Guide drawer + Voice Companion
│   │   └── games/                  # Game showcase cards, gallery, status badges
│   ├── context/
│   │   ├── StudioContext.tsx       # Live studio catalog, quality preset, reduced-motion, navigation state
│   │   └── AudioContext.tsx        # Muted-by-default Web Audio API ambient/SFX synthesizer & volume controller
│   ├── pages/
│   │   ├── HomePage.tsx            # 5-chapter cinematic realm + integrated sections
│   │   ├── UniversePage.tsx        # Fullscreen 5-chapter Realm Tour / Free Exploration
│   │   ├── AboutPage.tsx
│   │   ├── GamesPage.tsx
│   │   ├── GameDetailPage.tsx
│   │   ├── JournalPage.tsx
│   │   ├── TechnologyPage.tsx
│   │   ├── ProcessPage.tsx
│   │   ├── CommunityPage.tsx
│   │   ├── LaunchCenterPage.tsx
│   │   ├── ContactPage.tsx
│   │   ├── IdeaForgePage.tsx
│   │   ├── AdminPage.tsx
│   │   ├── PrivacyPage.tsx
│   │   └── TermsPage.tsx
│   ├── three/
│   │   ├── HorseController.ts      # GLTFLoader + AnimationMixer state machine (Idle/Walk/Trot/Gallop/Turn/Stop)
│   │   ├── RealmScene.tsx          # Persistent 5-chapter Three.js / R3F universe (Celestial Arrival -> Kingdom Reveal)
│   │   ├── chapters/               # Modular chapter scenery & lighting configurations
│   │   └── AudioEngine.ts          # Procedural Web Audio forest ambiance, hoof cadence, magical chimes
│   ├── services/
│   │   └── api.ts                  # Typed REST & SSE client
│   ├── types/
│   │   └── studio.ts               # Shared TypeScript interfaces
│   ├── App.tsx
│   └── main.tsx
├── tests/
│   ├── api.test.mjs                # Backend API, auth, validation & security integration tests
│   └── e2e.spec.mjs                # Playwright browser verification across desktop & mobile viewports
├── server.js                       # Entry point booting server/app.js
├── vite.config.ts
└── render.yaml
```

---

## 3. API & Security Design
- **Static Serving Hardening:** Express ONLY serves `dist/` (built frontend) and validated `/uploads/` files; `.env`, `server/`, `docs/`, and SQLite files live completely outside static serving paths.
- **Admin Authentication:** Password hashed using Node's native `crypto.scryptSync` with random salt (`ADMIN_PASSWORD_HASH` env var — zero hardcoded passwords in code or git). Signed HttpOnly `SameSite=Lax` cookies + double-submit/header CSRF check for state-changing admin APIs + strict login rate limiting.
- **AI Firewall & Grounding:** Separate system instructions from user prompt; sanitize and length-limit conversation history (`<= 12` turns, `<= 2,000` chars); set `max_output_tokens` and `timeout`; fail gracefully with non-sensitive client errors when `OPENAI_API_KEY` is missing or upstream fails; never invent studio dates/games.
- **Scalability Path:** Indexed SQLite WAL handles single-node Render traffic cleanly; stateless API routes (`Cache-Control` headers on immutable assets & `/api/projects`), `compression`/ETag caching, and database repository abstraction allow seamless horizontal scaling with MongoDB Atlas (`MONGODB_URI`) + CDN when traffic approaches 100k concurrent target (never claimed until load-tested).

