# Nylarion Studios — Asset Inventory & Missing Asset Registry

> **Open World Expansion Audit:** See [`docs/OPEN_WORLD_ASSET_INVENTORY.md`](./OPEN_WORLD_ASSET_INVENTORY.md), [`docs/open-world-asset-library.json`](./open-world-asset-library.json), and [`docs/open-world-contact-sheet.html`](./open-world-contact-sheet.html) for the unified Open World library (`35` extracted local CC0 GLBs + PBR materials) and license-verified external gap shortlist covering Royal Castle, Ancient Ruins, Natural Environment & Rigged Horse.

## 1. Reusable Verified Assets (Imported to `public/`)

| Asset | Original Source | Destination | Status & Notes |
|---|---|---|---|
| **Nylarion Interlocking N Emblem** | `Nylarion-studios-main/assets/images/logo.png` | `public/assets/brand/nylarion-emblem.png` | **Ready** — Primary metallic gold & electric-cyan emblem (`151 KB`) |
| **Nylarion 3D Starfield Emblem** | `Nylarion-studios-main/assets/images/center-logo.png` | `public/assets/brand/nylarion-emblem-3d.png` | **Ready** — Secondary WebGL fallback / hero emblem (`48 KB`) |
| **Nylarion Brand Lockup** | `Desktop/Nylarionstudios logo.jpeg` | `public/assets/brand/nylarion-logo-lockup.jpg` | **Ready** — Full `"NYLARION STUDIOS — Play Beyond Reality."` lockup (`57 KB`) |
| **Favicon** | `Nylarion-studios-main/assets/images/favicon.ico` | `public/favicon.ico` | **Ready** |
| **Legendary White Horse Concept Art** | `Desktop/2.png` | `public/assets/concept/legendary-white-horse.png` | **Ready** — High-res armored white & gold fantasy steed artwork (`2.1 MB`) |
| **Tripo Static Horse Mesh** | `Desktop/legendry horse mesh.fbx` | `public/models/legendary-horse-source.fbx` | **Source Only (Unrigged)** — Binary FBX 7400 (`201 KB`, `5,609` vertices, `0` bones, `0` UVs, `0` animation clips). Used to compile auto-rigged preview GLB. |
| **HIDZY Feature Banner** | `HIDZY/documentation/google_play/assets/feature_graphic_1024x500.png` | `public/assets/games/hidzy/feature-banner.png` | **Ready** — Official `1024x500` showcase artwork |
| **HIDZY Icon** | `HIDZY/documentation/google_play/assets/play_store_icon_512.png` | `public/assets/games/hidzy/icon.png` | **Ready** — Official `512x512` game icon |
| **HIDZY Nylarion Coin** | `HIDZY/assets/ui/coins/nylarion_coin.png` | `public/assets/games/hidzy/nylarion-coin.png` | **Ready** — Official virtual coin graphic |
| **HIDZY Map Previews (4)** | `HIDZY/assets/ui/map_previews/*.png` | `public/assets/games/hidzy/map-*.png` | **Ready** — `Forgotten Forest`, `Abandoned Village`, `Frozen Outpost`, `Grand Battlefield` |
| **NEMESIS Concept Wireframe** | `Desktop/NEMESIS AI FIGHTING game looks.png` | `public/assets/games/nemesis/concept-wireframe.png` | **Ready** — Authentic early UI/mode flow sketch |

---

## 2. Missing / External Assets & Gaps (Explicitly Tracked)

1. **Photorealistic Artist-Rigged White Armored Horse GLB (`public/models/nylarion-horse.glb`) — `BLOCKED (External 3D Art Needed)`**
   - **Audit Findings:** `legendry horse mesh.fbx` contains NO skeleton/armature, NO skinning weights, NO UVs, NO textures, and NO animation clips. `open world horse game/Content/Horse/Mesh/Idle.uasset` / `Idle_Anim.uasset` are Unreal Engine 5 binary `.uasset` files with only an `Idle` asset and no Blender/UE CLI exporter installed locally.
   - **Mitigation Built:**
     - Dedicated primary GLB loader integration slot at `/models/nylarion-horse.glb` supporting full `AnimationMixer` state blending (`Idle`, `Walk`, `Trot`, `Gallop`, `TurnLeft`, `TurnRight`, `Stop`).
     - Auto-rigged & skinned GLB preview compiled from the studio's `legendary-horse-source.fbx` (`public/models/nylarion-horse-preview.glb`) with a genuine 18-bone quadruped armature, linear blend skin weights, stylized PBR gold/sapphire/white materials, and baked skeletal gait clips so `THREE.AnimationMixer` drives real leg articulation until the final Blender-authored GLB is supplied.
2. **Game Trailers / Gameplay Videos (`HIDZY`, `Equinox`, `NEMESIS`) — `MISSING EXTERNAL MEDIA`**
   - No `.mp4` / `.webm` trailer files exist in the repository or sibling game directories. Portfolio detail pages and Launch Center will clearly mark trailers as `"Trailer In Production"` rather than embedding fake stock video.
3. **Equinox Web-Optimized Screenshots — `MISSING EXTERNAL MEDIA`**
   - `Equinox/Saved/AutoScreenshot.png` is an untextured UE5 test crater. No polished in-engine screenshots exist yet; Equinox detail page will clearly display verified Unreal Engine 5.8 C++ systems, breed architecture (`DA_MeadowRunner`), and development logs alongside a concept visual cleanly labeled as concept/work-in-progress.
4. **Live `OPENAI_API_KEY` & Production `ADMIN_PASSWORD_HASH` — `EXTERNAL CREDENTIALS`**
   - `.env` in `Nylarion-studios-main` held a placeholder `OPENAI_API_KEY`. The AI endpoints work automatically once a real key is added to `.env` / Render environment variables, and fail gracefully with clear fallback/status messages otherwise.
5. **Social Community URLs & Confirmed Release Dates — `UNPUBLISHED STUDIO DATA`**
   - Neither `nylarion-data.json` nor `HIDZY`/`Equinox` confirm Discord/YouTube/X links or final release calendar dates. Footer/Launch Center will avoid fabricating handles or countdown timers.

