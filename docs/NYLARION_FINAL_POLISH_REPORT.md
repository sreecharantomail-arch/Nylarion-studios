# NYLARION STUDIOS — FINAL CINEMATIC REALISM POLISH REPORT

**Date:** 2026-12-06  
**Scope:** Authorized Final Targeted Visual Corrections & Performance Stabilization (Fixes 1–6)  
**Status:** Complete & Verified — All 6 Regression Test Suites Passing, 0 Asset Integrity Errors, 8 Benchmarks Recorded  

---

## 1. Executive Summary

All six authorized visual, spatial, and performance fixes have been implemented, visually verified against matching Before/After captures in headless D3D11 Chromium, validated across all 5 planet regions and 25 discovery landmarks, and regression-tested across all six automated test suites (`typecheck`, `build`, `test:api`, `test:e2e`, `test:explore`, `test:planet`). All completed Stage 2 optimizations, Phase I1.1 PMREM reflections, MEDIUM `anisotropy: 2` / `fastTriplanar` thresholds, shadows, and gameplay systems remain preserved.

---

## 2. Implemented Fixes Summary

### Fix 1 — Mountain Terrain & Rock Realism
- **Root Cause Eliminated:** `floor(vRockPos * 1.4)` in `PlanetPropInstances.tsx` and `floor(vFRockPos * 1.6)` in `ForestAssets.tsx` produced discrete `~0.7 m` cubic moss blocks on boulders/cliffs; mountain GLB `ARM` blue-channel values (`129–255`) gave matte boulders a plastic metallic specular sheen; stretched `mountain_root_arch` (`9.0–9.6x`) enlarged coarse texels.
- **Changes Applied:**
  - Replaced blocky integer hash noise with continuous C1 3D value-noise + 3-octave FBM (`rockSmooth3`/`rockFbm3` in [PlanetPropInstances.tsx](file:///C:/Users/Administrator/OneDrive/Desktop/nylrionstudios/src/three/planet/PlanetPropInstances.tsx) under cache keys `nylarion-planet-rock-moss-snow-v2` / `-arid-v2`; `forestSmooth3`/`forestFbm3` in [ForestAssets.tsx](file:///C:/Users/Administrator/OneDrive/Desktop/nylrionstudios/src/three/forest/ForestAssets.tsx) under `nylarion-forest-rock-moss-noenv-v2`) with dielectric roughness clamping (`0.76–0.96`, `metalness = 0.0`, `std.roughness >= 0.88`, `envMapIntensity = 0.06` on planet rocks / `0.14` on forest rocks).
  - Added low-pass mineral & organic lichen tint breakup reusing existing `detailPatch` noise with zero extra texture fetches in [PlanetTerrainMesh.tsx](file:///C:/Users/Administrator/OneDrive/Desktop/nylrionstudios/src/three/planet/PlanetTerrainMesh.tsx).
  - Corrected oversized `mountain_root_arch` scales (`9.0/9.6 -> 3.6/3.9` hero, `6.2..9.2 -> 2.4..3.5` streamed) and `mountain_cavern_cliff` `dyOff` (`-5.2 -> -1.8`) in [planetMath.ts](file:///C:/Users/Administrator/OneDrive/Desktop/nylrionstudios/src/three/planet/planetMath.ts).
  - Normalized `ARM` textures (`Blue = 0` non-metallic, `Green = 204..250` matte stone) across all 8 mountain/cliff/boulder GLBs (`mountain_cliff_massif.glb`, `cavern_cliff_rock.glb`, `ancient_root_arch.glb`, `dark_boulder_01.glb`, `moss_boulder_03.glb`, `coastal_shelf_rock.glb`, `mountain_boulder_09.glb`, `mountain_crag_07.glb`).

### Fix 2 — Desert Oasis Palms & Wet Soil Specular
- **Root Cause Eliminated:**
  1. `shoreWet` roughness was set to `0.14` in `PlanetTerrainMesh.tsx`, creating an artificial mirror sun streak across flat damp oasis sand banks.
  2. Oasis interior dipped below `biomes.desert > 0.45` inside `getPlanetRegionAtDir`, leaving teleported players in `forest-royal` priority so desert oasis palms waited in the deferred queue.
  3. `oasis_palm_canopy.glb` (`palm_fronds` card texture) had thin `2 px` leaflets (`14.3%` alpha `>= 128`), causing GPU mipmaps at medium distance (`35–100 m`) to drop below `alphaTest` and leave palm trunks headless.
- **Changes Applied:**
  - Replaced glossy `0.14` wet bank roughness with granular matte `wetGranularR` (`0.40..0.74`) and sand roughness `0.68` in [PlanetTerrainMesh.tsx](file:///C:/Users/Administrator/OneDrive/Desktop/nylrionstudios/src/three/planet/PlanetTerrainMesh.tsx).
  - Updated radial palm probing (`72..290 m`, requiring `height >= 0.58 && height <= 6.2`, `slopeSin < 0.22`) and `getPlanetRegionAtDir` (`surf.biomes.desert > 0.45 || surf.oasisBowl > 0.15`) in [planetMath.ts](file:///C:/Users/Administrator/OneDrive/Desktop/nylrionstudios/src/three/planet/planetMath.ts).
  - Dilated `palm_fronds` leaflet alpha coverage (`14.3% -> 35.5%`) in [oasis_palm_canopy.glb](file:///C:/Users/Administrator/OneDrive/Desktop/nylrionstudios/public/models/planet/oasis_palm_canopy.glb) (`109.6 KB`, backup hashed in manifest) and tuned palm frond `alphaTest = 0.14` in [PlanetPropInstances.tsx](file:///C:/Users/Administrator/OneDrive/Desktop/nylrionstudios/src/three/planet/PlanetPropInstances.tsx).

### Fix 3 — Sculpted Blacksmith Forge, Royal Gate Lanterns & Grand Throne Hall Sconces
- **Changes Applied (zero added real-time per-lamp `PointLight`s):**
  - Sculpted and deployed [royal_smithy_forge.glb](file:///C:/Users/Administrator/OneDrive/Desktop/nylrionstudios/public/models/castles/royal_smithy_forge.glb) (`292.0 KB`, `2,352` tris): timber canopy, stone hearth & stepped chimney, glowing open ember arch, bellows bench, anvil stump & iron bands, placed clearly in Blacksmith Courtyard (`[-38.0, gY, 20.5]`, `rotY: -Math.PI * 0.65`).
  - Sculpted and deployed [royal_gate_lantern.glb](file:///C:/Users/Administrator/OneDrive/Desktop/nylrionstudios/public/models/castles/royal_gate_lantern.glb) (`148.4 KB`, `480` tris): fluted stone/iron pedestal with 4-pane cage and warm emissive amber glass, moved cleanly outside the Gatehouse Twin Tower masonry (`LX = -26.2, LZ = ±4.35`, `scale: 1.15`; previously `LX = -23.3, LZ = ±4.1` intersected the `r = 3.424 m` tower bases).
  - Sculpted and deployed [royal_wall_sconce.glb](file:///C:/Users/Administrator/OneDrive/Desktop/nylrionstudios/public/models/castles/royal_wall_sconce.glb) (`65.7 KB`, `632` tris): bronze backplate shield, 3 scrolled arms, gilded candle saucers, wax candles, and emissive flame tips mounted flush on all 6 Grand Throne Hall marble columns (`px ∈ [12.8, 18.6, 24.4]`, `LZ = ±4.76`).
  - Replaced primitive Stables ceiling warm spheres with hanging `courtyard_lantern.glb` instances (`[0, 3.72, -35.5]` and `[0, 3.72, -26.5]`) and removed all replaced `addBox`/`addSphere` primitives in [RoyalCitadelComplex.tsx](file:///C:/Users/Administrator/OneDrive/Desktop/nylrionstudios/src/three/planet/RoyalCitadelComplex.tsx). Confirmed [RoyalLuxuryCastle.tsx](file:///C:/Users/Administrator/OneDrive/Desktop/nylrionstudios/src/three/castles/RoyalLuxuryCastle.tsx) (`lines 185–288`) contains no primitive box/sphere gate lanterns or sconces.

### Fix 4 — Forgotten Keep Bridge & Wall Footings
- **Root Cause Eliminated:** Legacy 10-segment box/curb causeway in `ForgottenKeepComplex.tsx` overlapped the arched stone bridge model, while outer Gatehouse walls/towers floated ~0.4–1.0 m above the `-1.98 m` grass apron.
- **Changes Applied:**
  - Sculpted and deployed [bridge_ruined_arch.glb](file:///C:/Users/Administrator/OneDrive/Desktop/nylrionstudios/public/models/castles/bridge_ruined_arch.glb) (`563.9 KB`, `5,192` tris, `doubleSided: false` on solid stone, 4 stone voussoir arches + cutwater piers + crumbled battlements).
  - Anchored `bridge_ruined_arch` at `[-37.5, 0.0, 0.0]` (`X = -49.3 .. -22.2`, matching `keep_approach_ramp` ramp slope `-1.98 m -> 0.0 m` flush into Gatehouse threshold), removed the legacy 10-box causeway loop, and extended outer Keep walls and bastion towers down to `-2.4..-2.85 m` footing in [ForgottenKeepComplex.tsx](file:///C:/Users/Administrator/OneDrive/Desktop/nylrionstudios/src/three/planet/ForgottenKeepComplex.tsx).
  - Added protective bridge parapet rails (`z = ±3.15`, `x = -48.5..-22.5`) in [planetCastleData.ts](file:///C:/Users/Administrator/OneDrive/Desktop/nylrionstudios/src/three/planet/planetCastleData.ts).

### Fix 5 — Camera, Teleport & Spawn Position Audit & Safe Resolution
- **Changes Applied:**
  - Added optional `spawnLatDeg` / `spawnLonDeg` overrides in [planetDiscovery.ts](file:///C:/Users/Administrator/OneDrive/Desktop/nylrionstudios/src/three/planet/planetDiscovery.ts) (preserving original monument `dir`/`latDeg`/`lonDeg` beacon coordinates):
    - `sunspire_royal_citadel`: `12.02580, -1.51416` (`Royal [-11.0, +9.5]`, wide South Courtyard with clear behind-camera margin).
    - `secret_royal_crown_vault`: `12.13419, -1.51418` (`Royal [-11.0, -9.5]`).
    - `mist_keep_bastion` & `secret_keep_astral_relic`: `18.49972, -6.82405` (`Keep [-54.0, 0.0]`, dry western approach facing Keep bridge & gatehouse).
    - `desert_whispering_oasis`: `12.21523, 72.49788` (dry sandy overlook `+1.57 m` facing oasis lagoon & palms, replacing `-0.54 m` underwater coordinate).
    - `sapphire_harbor_pier`: `10.30416, -31.78000` (dry sandy beach `+0.90 m` clear of pier beams, facing NNW along the pier toward both moored galleons).
  - Added solid perimeter/footprint colliders in `ROYAL_CITADEL_SPEC` and `FORGOTTEN_KEEP_SPEC` (`Royal Fountain`, `Charter Obelisk`, `Market Stalls`, `Village Well`, `Royal Smithy Forge`, `West Watchtower`, `Marble Gazebo` columns, solidified Cottage footprints, Keep NW Outpost & Bridge Parapets) in [planetCastleData.ts](file:///C:/Users/Administrator/OneDrive/Desktop/nylrionstudios/src/three/planet/planetCastleData.ts).
  - Implemented radial collision/water/obstacle spiral resolution (`isSafeAt` / `isSafeGeo`), automatic camera look-toward-monument framing on `onTravelToLandmark`, and decoupled `activeBiomeRegion` tracking inside [PlanetScene.tsx](file:///C:/Users/Administrator/OneDrive/Desktop/nylrionstudios/src/three/planet/PlanetScene.tsx).

### Fix 6 — Asset Loading Staggering, WebP Conversion & `InstancedMesh` Deduplication
- **Changes Applied:**
  - Added `yieldToNextFrame` + `runStaggeredQueue` scheduler in [gltfLoader.ts](file:///C:/Users/Administrator/OneDrive/Desktop/nylrionstudios/src/three/gltfLoader.ts) and replaced concurrent `Promise.all` bursts across [ForestAssets.tsx](file:///C:/Users/Administrator/OneDrive/Desktop/nylrionstudios/src/three/forest/ForestAssets.tsx), [CastleModelInstances.tsx](file:///C:/Users/Administrator/OneDrive/Desktop/nylrionstudios/src/three/castles/CastleModelInstances.tsx), [RoyalLuxuryCastle.tsx](file:///C:/Users/Administrator/OneDrive/Desktop/nylrionstudios/src/three/castles/RoyalLuxuryCastle.tsx), [AncientForgottenCastle.tsx](file:///C:/Users/Administrator/OneDrive/Desktop/nylrionstudios/src/three/castles/AncientForgottenCastle.tsx), [PlanetPropInstances.tsx](file:///C:/Users/Administrator/OneDrive/Desktop/nylrionstudios/src/three/planet/PlanetPropInstances.tsx), [PlanetWildlifeRig.tsx](file:///C:/Users/Administrator/OneDrive/Desktop/nylrionstudios/src/three/planet/PlanetWildlifeRig.tsx), and [DiscoveryMonumentsLayer.tsx](file:///C:/Users/Administrator/OneDrive/Desktop/nylrionstudios/src/three/planet/DiscoveryMonumentsLayer.tsx).
  - Refactored `RoyalCitadelGlbProps` and `ForgottenKeepGlbProps` to per-key `React.memo` groups (`CitadelInstancedKeyGroup`, `KeepInstancedKeyGroup`) eliminating `O(N²)` `InstancedMesh` recreate/dispose thrashing during progressive loading.
  - Gated background GLB streaming behind `!blockedByPortrait` in [RealmScene.tsx](file:///C:/Users/Administrator/OneDrive/Desktop/nylrionstudios/src/three/RealmScene.tsx), [RealmEnvironment.tsx](file:///C:/Users/Administrator/OneDrive/Desktop/nylrionstudios/src/three/RealmEnvironment.tsx), and [PlanetScene.tsx](file:///C:/Users/Administrator/OneDrive/Desktop/nylrionstudios/src/three/planet/PlanetScene.tsx), resolving the `/universe` portrait-to-landscape `tests/explore.spec.mjs:242` transition stall naturally without altering test timeouts.
  - Converted heavy secondary embedded JPEGs (`768x768 -> 512x512` WebP) and fixed `21` previously URI-linked GLBs (`castles/*`, `coastal_reef_shelf.glb`, `underwater_reef_rock.glb`) to genuine self-contained `256–512 px` `WebP` (`EXT_texture_webp` required), removing unreferenced external `models/(castles|planet)/textures/` duplicates after backing them up (`143 GLBs verified: 0 missing URIs, 0 MIME/magic mismatches`).

---

## 3. Visual Verification — Before vs After Screenshots

All screenshots were captured in headless Chromium (D3D11 WebGL) and visually inspected directly via image reads:

| # | Comparison Scope | Before | After |
|---|---|---|---|
| 1 | Mountain Pass Rock & Moss | [before_01_mountain_rock_moss.png](file:///C:/Users/Administrator/.gemini/antigravity/brain/4480a1ca-d040-4d9d-84e6-fa3b39b0eadd/scratch/qa/final_polish/before/before_01_mountain_rock_moss.png) | [after_01_mountain_rock_moss.png](file:///C:/Users/Administrator/.gemini/antigravity/brain/4480a1ca-d040-4d9d-84e6-fa3b39b0eadd/scratch/qa/final_polish/after/after_01_mountain_rock_moss.png) |
| 2 | Desert Oasis Palms & Wet Soil (+ Atlas Overlook) | [before_02_desert_oasis_palms_shore.png](file:///C:/Users/Administrator/.gemini/antigravity/brain/4480a1ca-d040-4d9d-84e6-fa3b39b0eadd/scratch/qa/final_polish/before/before_02_desert_oasis_palms_shore.png) | [after_02_desert_oasis_palms_shore.png](file:///C:/Users/Administrator/.gemini/antigravity/brain/4480a1ca-d040-4d9d-84e6-fa3b39b0eadd/scratch/qa/final_polish/after/after_02_desert_oasis_palms_shore.png) / [after_02b_desert_oasis_atlas.png](file:///C:/Users/Administrator/.gemini/antigravity/brain/4480a1ca-d040-4d9d-84e6-fa3b39b0eadd/scratch/qa/final_polish/after/after_02b_desert_oasis_atlas.png) |
| 3 | Blacksmith Forge Workshop (+ Live Front View) | [before_03_forge_workshop.png](file:///C:/Users/Administrator/.gemini/antigravity/brain/4480a1ca-d040-4d9d-84e6-fa3b39b0eadd/scratch/qa/final_polish/before/before_03_forge_workshop.png) | [after_03_forge_workshop.png](file:///C:/Users/Administrator/.gemini/antigravity/brain/4480a1ca-d040-4d9d-84e6-fa3b39b0eadd/scratch/qa/final_polish/after/after_03_forge_workshop.png) / [after_03b_forge_hero.png](file:///C:/Users/Administrator/.gemini/antigravity/brain/4480a1ca-d040-4d9d-84e6-fa3b39b0eadd/scratch/qa/final_polish/after/after_03b_forge_hero.png) |
| 4 | Royal Gate flanking Pedestal Lanterns | [before_04_royal_gate_lanterns.png](file:///C:/Users/Administrator/.gemini/antigravity/brain/4480a1ca-d040-4d9d-84e6-fa3b39b0eadd/scratch/qa/final_polish/before/before_04_royal_gate_lanterns.png) | [after_04_royal_gate_lanterns.png](file:///C:/Users/Administrator/.gemini/antigravity/brain/4480a1ca-d040-4d9d-84e6-fa3b39b0eadd/scratch/qa/final_polish/after/after_04_royal_gate_lanterns.png) |
| 5 | Grand Throne Hall Forged Sconces | [before_05_throne_hall_sconces.png](file:///C:/Users/Administrator/.gemini/antigravity/brain/4480a1ca-d040-4d9d-84e6-fa3b39b0eadd/scratch/qa/final_polish/before/before_05_throne_hall_sconces.png) | [after_05_throne_hall_sconces.png](file:///C:/Users/Administrator/.gemini/antigravity/brain/4480a1ca-d040-4d9d-84e6-fa3b39b0eadd/scratch/qa/final_polish/after/after_05_throne_hall_sconces.png) |
| 6 | Forgotten Keep Vaulted Bridge & Footings | [before_06_forgotten_keep_bridge.png](file:///C:/Users/Administrator/.gemini/antigravity/brain/4480a1ca-d040-4d9d-84e6-fa3b39b0eadd/scratch/qa/final_polish/before/before_06_forgotten_keep_bridge.png) | [after_06_forgotten_keep_bridge.png](file:///C:/Users/Administrator/.gemini/antigravity/brain/4480a1ca-d040-4d9d-84e6-fa3b39b0eadd/scratch/qa/final_polish/after/after_06_forgotten_keep_bridge.png) |
| 7 | Citadel Fountain Spawn Pushout (+ Atlas Plaza) | [before_07_citadel_fountain_spawn.png](file:///C:/Users/Administrator/.gemini/antigravity/brain/4480a1ca-d040-4d9d-84e6-fa3b39b0eadd/scratch/qa/final_polish/before/before_07_citadel_fountain_spawn.png) | [after_07_citadel_fountain_spawn.png](file:///C:/Users/Administrator/.gemini/antigravity/brain/4480a1ca-d040-4d9d-84e6-fa3b39b0eadd/scratch/qa/final_polish/after/after_07_citadel_fountain_spawn.png) / [after_07b_citadel_atlas_plaza.png](file:///C:/Users/Administrator/.gemini/antigravity/brain/4480a1ca-d040-4d9d-84e6-fa3b39b0eadd/scratch/qa/final_polish/after/after_07b_citadel_atlas_plaza.png) |
| 8 | Village Spawn & Cottage Pushout (`-50, 14`) | [before_08_village_spawn.png](file:///C:/Users/Administrator/.gemini/antigravity/brain/4480a1ca-d040-4d9d-84e6-fa3b39b0eadd/scratch/qa/final_polish/before/before_08_village_spawn.png) | [after_08_village_spawn.png](file:///C:/Users/Administrator/.gemini/antigravity/brain/4480a1ca-d040-4d9d-84e6-fa3b39b0eadd/scratch/qa/final_polish/after/after_08_village_spawn.png) / [after_08b_cottage_safe_pushout.png](file:///C:/Users/Administrator/.gemini/antigravity/brain/4480a1ca-d040-4d9d-84e6-fa3b39b0eadd/scratch/qa/final_polish/after/after_08b_cottage_safe_pushout.png) |
| 9 | Sapphire Harbor Pier (+ Atlas Framing) | [before_09_harbor_camera_view.png](file:///C:/Users/Administrator/.gemini/antigravity/brain/4480a1ca-d040-4d9d-84e6-fa3b39b0eadd/scratch/qa/final_polish/before/before_09_harbor_camera_view.png) | [after_09_harbor_camera_view.png](file:///C:/Users/Administrator/.gemini/antigravity/brain/4480a1ca-d040-4d9d-84e6-fa3b39b0eadd/scratch/qa/final_polish/after/after_09_harbor_camera_view.png) / [after_09b_harbor_atlas.png](file:///C:/Users/Administrator/.gemini/antigravity/brain/4480a1ca-d040-4d9d-84e6-fa3b39b0eadd/scratch/qa/final_polish/after/after_09b_harbor_atlas.png) |
| 10 | Mobile Landscape Explore View | [before_10_mobile_landscape.png](file:///C:/Users/Administrator/.gemini/antigravity/brain/4480a1ca-d040-4d9d-84e6-fa3b39b0eadd/scratch/qa/final_polish/before/before_10_mobile_landscape.png) | [after_10_mobile_landscape.png](file:///C:/Users/Administrator/.gemini/antigravity/brain/4480a1ca-d040-4d9d-84e6-fa3b39b0eadd/scratch/qa/final_polish/after/after_10_mobile_landscape.png) |
| 11 | `/universe` Ch.1 Settled View | [before_11_universe_settled.png](file:///C:/Users/Administrator/.gemini/antigravity/brain/4480a1ca-d040-4d9d-84e6-fa3b39b0eadd/scratch/qa/final_polish/before/before_11_universe_settled.png) | [after_11_universe_settled.png](file:///C:/Users/Administrator/.gemini/antigravity/brain/4480a1ca-d040-4d9d-84e6-fa3b39b0eadd/scratch/qa/final_polish/after/after_11_universe_settled.png) |

---

## 4. Automated Test & Validation Results

All checks below were executed cleanly **after the final code and GLB edits**:

| Check Command | Scope | Result |
|---|---|---|
| `npm run typecheck` | TypeScript strict check (`tsc --noEmit`) | **PASS** (0 errors) |
| `npm run build` | Production Vite build (`2,249` modules) | **PASS** (15.87s) |
| `npm run test:api` | Server health, security headers/CORS, form validation, AI SSE, Admin Auth+CSRF+CRUD | **PASS** (5/5 tests passed, 0 failed) |
| `npm run test:e2e` | Desktop + Mobile 16-route navigation, `/universe` 3D horse, AI, Contact, Admin | **PASS** |
| `npm run test:explore` | `/universe` Explore Mode (WASD, Sprint/Gallop, Jump, Brake, Drag/Zoom, Collisions, Mobile Portrait->Landscape < 5.0 s original timeout, Touch Joystick) | **PASS** (`EXPLORE_EXIT=0`) |
| `npm run test:planet` | `/planet` 5 continents, Orbit Globe, Weather/Day-Night, Web Audio, Mounted/On-Foot Horse Physics, Living Ecosystem, Royal Citadel & Forgotten Keep Walkthrough + Atlas | **PASS** (`EXIT=0`) |
| `audit_spawns.mjs` | Mathematical verification of all 5 `PLANET_REGIONS` and 25 `WORLD_DISCOVERY_LANDMARKS` | **PASS** (0 underwater, 0 obstacle intersections) |
| Full GLB URI/MIME Check | Inspection across all `143` `.glb` files in `public/models/` | **PASS** (`uriRefs: 0`, `missing: 0`, `mimeMismatches: 0`) |

---

## 5. Performance Benchmark Results (Final Build — D3D11 Headless Chromium)

Measurements from [final_polish_benchmarks.json](file:///C:/Users/Administrator/.gemini/antigravity/brain/4480a1ca-d040-4d9d-84e6-fa3b39b0eadd/scratch/qa/final_polish/final_polish_benchmarks.json) (3 isolated cold runs per environment; **every frame and spike retained without filtering**):
- Desktop `/planet` scene camera positioned in Royal Village (`placeOnFootAtCompound('royal', -36.0, 15.5, 0.0, 142)`, `1366×840`, `dpr=1`, settled after `5.5 s`).
- Prior audit baseline referenced from [final_master_results.json](file:///C:/Users/Administrator/.gemini/antigravity/brain/4480a1ca-d040-4d9d-84e6-fa3b39b0eadd/scratch/qa/final_master/final_master_results.json) (captured on `1280×800` default Meadow spawn, hence not an identical camera frustum — direct settled comparisons noted explicitly).

| Environment | Viewport / DPR | Avg FPS | Median FPS | p95 Frame (ms) | p99 Frame (ms) | Max Frame (ms) | >100 ms Frames (3 reps) | Draw Calls / Tris | Console / Page Errs |
|---|---|---|---|---|---|---|---|---|---|
| **Planet LOW (Settled)** | 1366×738 (dpr=1) | **60.0** | 59.9 | **16.8** | 16.8 | **16.9** | 0 | 118–125 / 108k–139k | 0 / 0 |
| **Planet MEDIUM (Settled)** | 1366×738 (dpr=1) | **54.7** | 59.9 | **33.27** | 33.43 | **33.6** | 0 | 136–142 / 254k–258k | 0 / 0 |
| **Planet HIGH (Settled)** | 1366×738 (dpr=1) | **43.5** | 59.8 | **33.6** | 33.83 | **35.9** | 0 | 150 / 439k | 0 / 0 |
| **Planet ULTRA (Settled)** | 1366×738 (dpr=1) | **41.7** | 59.7 | **33.57** | 33.73 | **34.0** | 0 | 156–157 / 530k–532k | 0 / 0 |
| **Mobile Landscape Early** | 844×390 (`effDpr=1`) | **37.7** | 59.9 | **83.3** | 261.17 | **1083.3** *(rep0: 1083.3, rep1: 333.2, rep2: 333.3)* | 13 | 133 / 145k | 0 / 0 |
| **Mobile Landscape Settled** | 844×390 (`effDpr=1`) | **60.0** | 59.9 | **16.8** | 16.8 | **16.9** | 0 | 124 / 139k | 0 / 0 |
| **Mobile Portrait (Rotate Guard)** | 390×741 (`effDpr=1`) | **60.0** | 59.9 | **16.83** | 16.97 | **17.0** | 0 | Guard active (`0` WebGL compiles / `0` `texSubImage2D`) | 0 / 0 |
| **`/universe` Cold Start** | 1280×703 (dpr=1) | **33.8** | 59.8 | **127.8** | 222.23 | **500.0** *(rep0: 500.0, rep1: 200.0, rep2: 183.4)* | 13 | — | 0 / 0 |
| **`/universe` Settled** | 1280×703 (dpr=1) | **36.3** | 30.0 | **33.57** | 33.73 | **33.9** | 0 | — (`0` LongTasks) | 0 / 0 |

### Key Performance Findings
- **Zero Post-Settle Stutter Across All 7 Settled Environments:** Once assets finish streaming, `LOW`, `MEDIUM`, `HIGH`, `ULTRA`, `Mobile Landscape Settled`, `Mobile Portrait`, and `/universe Settled` all recorded **0 frames > 100 ms** and **0 main-thread `longtask` events (`maxLongTaskMs = 0`)**.
- **HIGH/MEDIUM Max Spike Elimination:** Eliminating `O(N²)` `InstancedMesh` rebuilds and fixing real WebP payloads across the 21 formerly URI-linked GLBs reduced worst-case desktop settled frame times from prior spikes (`349.8 ms` on HIGH / `700 ms` intermediate on MEDIUM) down to `35.9 ms` (`HIGH`) and `33.6 ms` (`MEDIUM`).
- **Settled Mobile & `/universe` Gains:** `Mobile Landscape Settled` runs at a locked **60.0 FPS** (`16.9 ms` max) vs `46.8 FPS` / `216.7 ms` max in the prior final acceptance report; `/universe Settled` averages **36.3 FPS** (`p95 = 33.57 ms`, `0` spikes > 34 ms) compared to `30.8 FPS` mean (`1,333.4 ms` max in rep#1) in the prior audit.

---

## 6. Backups & Modified File Inventory

### Pre-Edit Backups (`94` files preserved)
- Root backup directory: `C:\Users\Administrator\.gemini\antigravity\brain\4480a1ca-d040-4d9d-84e6-fa3b39b0eadd\scratch\backups\final_polish\`
- Verified key original SHA-256 checksum prefixes:
  - `src\three\gltfLoader.ts` (`81C3B7CCD5E4`) -> current `A2A92A547E35...`
  - `src\three\RealmScene.tsx` (`FC4448AD3E6D`) -> current `2581FAFC2C10...`
  - `src\three\forest\ForestAssets.tsx` (`2CE969196674`) -> current `A45AAB59DBA7...`
  - `src\three\castles\RoyalLuxuryCastle.tsx` (`B044FD45EA8B`) -> current `C1542240F4C8...`
  - `src\three\castles\AncientForgottenCastle.tsx` (`F47E2DE2E802`) -> current `68C674842267...`
  - `src\three\planet\PlanetScene.tsx` (`752ED5F6CEFD`) -> current `A2F971061329...`
  - `src\three\planet\PlanetTerrainMesh.tsx` (`D7CB5FDA5152`) -> current `E4E94F2726BC...`
  - `src\three\planet\PlanetPropInstances.tsx` (`9AADA5EFBE72`) -> current `02AE1C9FB943...`
  - `src\three\planet\planetMath.ts` (`E9652DEDE027`) -> current `146B78BF4C09...`
  - `src\three\planet\planetDiscovery.ts` (`A69D2268554D`) -> current `9082D6EB03B0...`
  - `src\three\planet\planetCastleData.ts` (`E1F7C2319AC9`) -> current `67D18A1CFF9C...`
  - `src\three\planet\RoyalCitadelComplex.tsx` (`EDF8021C44D6`) -> current `B8C8104BCA29...`
  - `src\three\planet\ForgottenKeepComplex.tsx` (`ACCB1BBC1A8B`) -> current `CC59AAF82A6D...`
  - Original GLBs & textures: `royal_smithy_forge.glb` (`4D211E842CB4`), `bridge_ruined_arch.glb` (`10BBED4FFCEC`), `courtyard_lantern.glb` (`35645F7B7E37`), `brass_candelabra.glb` (`D9782BA96F66`), `oasis_palm_canopy.glb` (`7D79798F5914`), plus all `58` `public/models/castles/textures/*` and `8` `public/models/planet/textures/*` files.
- **Note on Existing Assets Left Intact:** `royal_artisan_cottage.glb`, `royal_artisan_cottage_lod1.glb`, `knight_explorer.glb`, and `nylarion-horse-preview.glb` were not modified.

---

## 7. Remaining Known Observations & Trade-offs

1. **Cold Browser Cache Shader Link on First Paint:** During `Mobile Landscape Early` `rep#0` (`1,083.3 ms` max on first cold browser launch) and `/universe Cold Start` (`500.0 ms` max on `rep#0`), Chromium ANGLE D3D11 cold shader compilation across the initial frame produces a one-time startup stall that drops to `333 ms` (`/planet` mobile) and `183–200 ms` (`/universe`) once browser shader cache warms (`rep#1–rep#2`), and reaches `0` spikes once settled. Pre-warming additional material variants over more idle frames could reduce `rep#0` further but would delay visual population slightly longer after landing.
2. **Per-Frame Texture Uploads on `/planet`:** Telemetry shows `~32–36 texSubImage2D` calls per frame (`5,892–6,444` per 180 frames) during steady `/planet` rendering even at idle (`0` shader compiles), primarily from dynamic environmental/surface/tracking updates; frame pacing stays well within budget (`16.8–33.6 ms`), so no intrusive rewrite of Stage 2/I1.1 dynamic updates was performed.

