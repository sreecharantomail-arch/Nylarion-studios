# Nylarion Studios — Performance Stabilization Report (Stage 2)

**Hardware & Backend Reference:** `Intel(R) UHD Graphics (0x00009B41) Direct3D11 vs_5_0 ps_5_0, D3D11` (Headless Chrome via ANGLE D3D11)  
**Scope:** Stage 2 Performance Investigation, Stabilization, Verification, and Regression Sign-Off Only (**Phase I1 and later blueprint phases NOT started**).

---

## 1. Executive Summary

- **Overall Result:** Resolved the severe Stage 2 frame-time hitches (`316.5–633.3 ms` blocking stalls) and stabilized runtime performance across all four desktop profiles (`LOW`, `MEDIUM`, `HIGH`, `ULTRA`) as well as mobile landscape (`844×390`) and portrait (`390×844`), while preserving all cottage visual quality, shadows, castle gates/interiors, biomes, horse physics, wildlife, and mobile controls.
- **Key Outcomes (`master_bench.mjs`, 3 isolated repetitions × 6 viewports/profiles, identical warmup & camera):**
  - **Synchronous `> 100 ms` steady-state spikes eliminated (`0` across all 18 final runs vs `37` in baseline):** `LOW` max frame time improved `333.3 ms -> 33.8 ms`, `MEDIUM` `633.3 ms -> 34.1 ms`, `HIGH` `633.2 ms -> 50.1 ms` (`over100ms: 9 -> 0`), `ULTRA` `633.3 ms -> 34.2 ms`, and `Mobile Landscape` `283.4 ms -> 33.0 ms`.
  - **3-Repetition `master_bench` Mean / Median FPS Gains:**
    - `LOW`: `46.5 -> 58.0 FPS` (`59.9 -> 59.9 FPS` median, `p95: 33.43 -> 22.37 ms`)
    - `MEDIUM`: `34.8 -> 51.6 FPS` (`59.7 -> 59.9 FPS` median, `p95: 39.20 -> 33.43 ms`)
    - `HIGH`: `29.7 -> 45.6 FPS` (**median leaped `30.1 -> 59.9 FPS`**, `p95: 44.47 -> 33.43 ms`)
    - `ULTRA`: `28.6 -> 42.8 FPS` (**median leaped `30.0 -> 59.6 FPS`**, `p95: 44.73 -> 33.47 ms`, `-23.7%` triangles)
    - `Mobile Landscape`: `52.7 -> 59.9 FPS` (`p95: 22.23 -> 16.90 ms`, `over33.3ms: 12 -> 0`)
    - `Mobile Portrait`: `60.0 -> 60.0 FPS` (`p95: 16.83 -> 16.80 ms`, WebGL cleanly paused behind rotation overlay)
  - **Un-instrumented steady-state (`verify_stage2.mjs` after final edit):** `LOW 59.6 FPS (max 33.4 ms)`, `MEDIUM 53.3 FPS (max 34.3 ms)`, `HIGH 48.1 FPS (max 33.6 ms)`, `ULTRA 50.0 FPS (max 33.8 ms)`, all holding `16.7 ms` median frame times. Earlier long-settled isolated runs without instrumentation reached `55.1 FPS` (`HIGH`) and `48.6 FPS` (`ULTRA`), with `LOW` and `MEDIUM` locked at `60.0 FPS`.
- **Remaining Hardware Limitation:** On integrated `Intel(R) UHD Graphics (0x00009B41)` at `1366×738`, `HIGH` (`425.6k` tris + `1024×1024` `PCFSoftShadowMap`) and `ULTRA` (`557.6k` tris + `1280×1280` `PCFSoftShadowMap` + near-field tree shadows) still quantize `p95` frame times to the second `60 Hz` vblank (`~33.4 ms`) during frames exceeding `16.67 ms`. Early-window `HIGH` averaged `45.6 FPS` in `master_bench` and `48.1 FPS` in `verify_stage2` (short of the `52.9 FPS` single-run pre-integration baseline unless visuals/shadows were downgraded, which was intentionally avoided). `ULTRA` averaged `50.0 FPS` in `verify_stage2` (`>= 45 FPS` target) and `42.8 FPS` in `master_bench`.

---

## 2. Root Cause Analysis

### Confirmed Root Causes (Supported by Measurements)

1. **Main-Thread `gl.getProgramInfoLog()` Blocking on Runtime Shader Compiles (Primary Cause of `349.8 ms` / `633 ms` Stalls & Non-Recurring Nature)**
   - **Evidence (`trace_stalls.mjs`, `profile_hotspots.mjs`, `master_bench.mjs`):** WebGL calls `compileShader` (`0.20 ms`) and `linkProgram` (`0.60 ms`) returned asynchronously, whereas `gl.getProgramInfoLog()` blocked the JS main thread for **`657.8 ms`** (`411.0 + 246.8 ms`) during a `6.5 s` transition profile, and up to **`2,476.1 ms`** across init (`baseline` `MEDIUM` rep 0) / **`555.1–891.6 ms`** (`baseline` `HIGH`).
   - **Classification:** One-time initialization/tier-transition stall per newly compiled shader variant (`checkShaderErrors` defaulted to `true` in production). Once cached (`highSecondToggle` in `profile_perf.mjs`), `HIGH` stabilized without repeating `> 35 ms` shader spikes. After setting `gl.debug.checkShaderErrors = window.location.port === '5173'`, measured `getProgramInfoLog` time dropped to **`0.00 ms`** across all 18 final runs.

2. **Idle Background GLB Trickle & Visible Empty `MacroInstancedGroup` Texture Uploads**
   - **Evidence (`profile_hotspots.mjs`, `profile_mobile_and_cold.mjs`, `baseline_master_results.json`):** `PlanetPropInstances.tsx` loaded 18 distant non-Forest biome GLBs (`desert_*`, `frozen_*`, `oasis_*`, etc.) starting at `1.4 s` and called `setAssets()` after each GLB, mounting `MacroInstancedGroup`s with `visible={true}` even when `count === 0` (`> 1,200 m` horizon culling). Three.js uploaded unused `1k` distant textures mid-gameplay (`tex` ballooning from `90–105` -> `184–202`, `251` on pre-opt `HIGH` and `237` on mobile), triggering `147–615 ms` stalls inside settled windows.

3. **Cottage Material `doubleSided` Shadow-Pass Overdraw**
   - **Evidence (`gltf-transform inspect`):** Both `royal_artisan_cottage.glb` (`LOD0`) and `royal_artisan_cottage_lod1.glb` (`LOD1`) author `doubleSided: true` on `Cottage_Structure_Mat` and `Cottage_LeadedGlass_Mat`. With `material.shadowSide` unset (`null`), Three.js inherited `DoubleSide`, rasterizing backfaces of all 4 cottages into the `PCFSoftShadowMap`.

4. **`ULTRA` Peripheral Geometry & `1536×1536` Shadow Pass Saturated Intel UHD Fill/Vertex Throughput**
   - **Evidence (`baseline_master_results.json`, `benchmark_isolated.mjs`):** `ULTRA` submitted **`730,284–738,452` triangles** (`+71.6%` over `HIGH`'s `425,639`) and rendered a **`1536×1536` `PCFSoftShadowMap`** (`2.25×` texels of `HIGH`'s `1024×1024`), while `streamCastShadow: true` sent streamed foliage/rocks out to `325 m` into the `±48 m` directional shadow box.

5. **Mobile Landscape `20 FPS` Caused by Concurrent Multi-Context Benchmark Contention + Background Uploads**
   - **Evidence (`benchmark_isolated.mjs`, `task-6404`, `master_bench.mjs`):** Original `capture_qa.mjs` kept the desktop `1366×840` `HIGH` canvas running (`frameloop="always"`) while launching the `844×390` mobile context in the same Chromium GPU process, starving both contexts (`20.0–21.1 FPS`). When benchmarked cleanly in its own context (`LOW`, effective DPR `1.0`, `844×390`), pre-opt mobile already held `52.7 FPS` mean (`59.9 FPS` median) with occasional `199.9–283.4 ms` background upload stalls; removing the `getProgramInfoLog` and unused `MacroInstancedGroup` uploads brought Mobile Landscape to **`59.9–60.0 FPS` (`p95 16.8–16.9 ms`, `0` frames `> 33.3 ms`)**.

### Rejected Hypotheses & Reverted Changes

- **CSS `backdrop-filter: blur()` on mobile HUD:** Tested directly in `profile_mobile_and_cold.mjs` (`mob_16s` vs `mob_16s_noBackdrop`); removing `backdrop-filter` produced `0.0 ms` frame-time difference (`60.0 FPS` in both). Left intact.
- **Excessive Mobile DPR:** `LOW` already uses `dpr: [0.85, 1]`, clamping both `devicePixelRatio = 1` and `2` cleanly to **`1.0` effective DPR (`844×390` canvas pixels)**. No DPR change needed.
- **Raising Desktop `MEDIUM` Terrain Anisotropy to Avoid Tier-Switch Uploads (Tested & Reverted):** Temporarily initializing `PlanetTerrainMesh.tsx` terrain textures at `anisotropy = 4` for `MEDIUM`/`HIGH`/`ULTRA` caused an immediate regression in `stage2_verification.json` (`MEDIUM` dropped from **`60.0 FPS` -> `41.7 FPS`** and `HIGH` to **`41.9 FPS` / `84.4 ms max`**) because `MEDIUM` uses 3-axis triplanar blending (`fastTriplanar: false`) where `4×` vs `2×` anisotropic sampling doubled terrain texture bandwidth on Intel UHD. Reverted `PlanetTerrainMesh.tsx` cleanly from backup (SHA-256 verified).

---

## 3. Before / After Performance Comparison

Methodology (`master_bench.mjs`): 3 independent solo browser runs per tier/viewport on Chrome D3D11 (`1366×840` desktop, `844×390` DPR 2 mobile landscape, `390×844` DPR 2 mobile portrait), placing explorer at Royal Artisan Village (`-36.0, 15.5`), recording `120` init/transition frames, waiting `4,500 ms` warmup (`3,500 ms` mobile landscape, `1,000 ms` portrait), then recording `180` steady-state frames (`120` portrait).

### Summary Table (3-Repetition Steady-State Means & Maxima)

| Profile | Before Avg FPS | After Avg FPS | Before Med FPS | After Med FPS | Before p95 | After p95 | Before p99 | After p99 | Before Max | After Max | Improvement (Avg FPS / Max Spike) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| `LOW` | `46.5` | **`58.0`** | `59.9` | `59.9` | `33.43 ms` | **`22.37 ms`** | `194.43 ms` | **`22.60 ms`** | `333.3 ms` | **`33.8 ms`** | **`+24.7%` FPS / `-89.9%` max** |
| `MEDIUM` | `34.8` | **`51.6`** | `59.7` | `59.9` | `39.20 ms` | **`33.43 ms`** | `311.20 ms` | **`33.80 ms`** | `633.3 ms` | **`34.1 ms`** | **`+48.3%` FPS / `-94.6%` max** |
| `HIGH` | `29.7` | **`45.6`** | `30.1` | **`59.9`** | `44.47 ms` | **`33.43 ms`** | `388.87 ms` | **`39.10 ms`** | `633.2 ms` | **`50.1 ms`** | **`+53.5%` FPS / `-92.1%` max** |
| `ULTRA` | `28.6` | **`42.8`** | `30.0` | **`59.6`** | `44.73 ms` | **`33.47 ms`** | `322.27 ms` | **`33.87 ms`** | `633.3 ms` | **`34.2 ms`** | **`+49.7%` FPS / `-94.6%` max** |
| `Mobile Landscape` | `52.7` | **`59.9`** | `59.9` | `59.9` | `22.23 ms` | **`16.90 ms`** | `116.87 ms` | **`17.33 ms`** | `283.4 ms` | **`33.0 ms`** | **`+13.7%` FPS / `-88.4%` max** |
| `Mobile Portrait` | `60.0` | **`60.0`** | `59.9` | `59.9` | `16.83 ms` | **`16.80 ms`** | `17.00 ms` | **`16.87 ms`** | `17.0 ms` | **`16.9 ms`** | **Paused canvas, 0 UI drops** |

### Frame-Time Exceedance Totals (Summed Across 3 Steady-State Reps = 540 Frames/Tier, 360 Portrait)

| Profile | Before `> 33.3 ms` | After `> 33.3 ms` | Before `> 50 ms` | After `> 50 ms` | Before `> 100 ms` | After `> 100 ms` |
|---|---:|---:|---:|---:|---:|---:|
| `LOW` | `35` | **`8`** | `7` | **`0`** | `6` | **`0`** |
| `MEDIUM` | `95` | **`45`** | `16` | **`0`** | `9` | **`0`** |
| `HIGH` | `159` | **`76`** | `12` | **`1`** | `9` | **`0`** |
| `ULTRA` | `206` | **`78`** | `23` | **`0`** | `7` | **`0`** |
| `Mobile Landscape` | `12` | **`0`** | `6` | **`0`** | `6` | **`0`** |
| `Mobile Portrait` | `0` | **`0`** | `0` | **`0`** | `0` | **`0`** |

### Per-Repetition Steady-State Breakdown & Init Separation

- **`LOW`:** Baseline steady `[46.3, 47.8, 45.4] FPS` (init `[32.7, 38.5, 34.1] FPS`, `getProgramInfoLog` `[241.4, 238.8, 336.9] ms`) -> Final steady **`[54.0, 60.0, 60.0] FPS`** (init `[49.7, 45.9, 52.6] FPS`, `0 ms` infoLog).
- **`MEDIUM`:** Baseline steady `[37.1, 35.4, 31.9] FPS` (init `[18.2, 18.6, 25.1] FPS`, infoLog `[2476.1, 2367.6, 1543.3] ms`) -> Final steady **`[46.0, 52.2, 56.5] FPS`** (init `[31.2, 39.8, 38.9] FPS`, `0 ms` infoLog).
- **`HIGH`:** Baseline steady `[29.3, 29.8, 30.1] FPS` (init `[27.9, 25.4, 26.0] FPS`, infoLog `[555.1, 622.7, 891.6] ms`) -> Final steady **`[45.8, 44.4, 46.7] FPS`** (init `[45.3, 39.1, 40.7] FPS`, `0 ms` infoLog).
- **`ULTRA`:** Baseline steady `[30.3, 29.7, 25.8] FPS` (init `[25.2, 25.9, 24.8] FPS`, infoLog `[104.7, 539.4, 591.2] ms`) -> Final steady **`[41.4, 41.7, 45.2] FPS`** (init `[36.2, 39.1, 40.4] FPS`, `0 ms` infoLog).
- **`Mobile Landscape`:** Baseline steady `[51.9, 49.8, 56.5] FPS` (init `[31.7, 39.8, 52.6] FPS`, infoLog `[809.1, 513.1, 86.3] ms`) -> Final steady **`[59.7, 60.0, 60.0] FPS`** (init `[40.9, 48.0, 42.1] FPS`, `0 ms` infoLog).
- **`Mobile Portrait`:** Baseline steady `[60.0, 60.0, 60.0] FPS` -> Final steady **`[60.0, 60.0, 60.0] FPS`**.

*(Additional un-instrumented `verify_stage2.mjs` final steady-state check without `WebGL2RenderingContext` monkey-patching: `LOW 59.6 FPS [max 33.4 ms]`, `MEDIUM 53.3 FPS [max 34.3 ms]`, `HIGH 48.1 FPS [max 33.6 ms]`, `ULTRA 50.0 FPS [max 33.8 ms]`.)*

---

## 4. GPU and Rendering Analysis

### Renderer Telemetry Before vs After

| Profile | Draw Calls (B -> A) | Triangles (B -> A) | Geometries (B -> A) | Resident Textures (B -> A) | Programs (B -> A) | Canvas Px / Eff. DPR | Shadow Config (B -> A) |
|---|---:|---:|---:|---:|---:|---|---|
| `LOW` | `105 -> 105` | `90,522 -> 90,522` | `151 -> 161` | `184 -> 90` (`-51%`) | `47 -> 45` | `1366×738` / `1.0` | Off / Off |
| `MEDIUM` | `126 -> 126` | `270,593 -> 270,593` | `193 -> 158` | `185 -> 101` (`-45%`) | `33 -> 27` | `1366×738` / `1.0` | `PCF` `768²` / `768²` |
| `HIGH` | `140 -> 140` | `425,639 -> 425,639` | `243 -> 212` | `202 -> 150` (`-26%`) | `46 -> 43` | `1366×738` / `1.0` | `PCFSoft` `1024²` / `1024²` (cottage `FrontSide`) |
| `ULTRA` | `149 -> 146` | `730,524 -> 557,621` (`-23.7%`) | `247 -> 212` | `190 -> 105` (`-45%`) | `45 -> 40` | `1366×738` / `1.0` | `PCFSoft` `1536²` -> `1280²`, near-field stream `<= 58 m` |
| `Mobile Landscape` | `102 -> 102` | `89,554 -> 89,554` | `182 -> 143` | `192 -> 89` (`-54%`) | `28 -> 22` | `844×390` / `1.0` (`DPR 2` clamped) | Off / Off |
| `Mobile Portrait` | N/A (`frameloop="never"`) | N/A | N/A | N/A | N/A | `390×741` / `1.0` | Paused (`blockedByPortrait`) |

### Cottage GLB Inspection (`gltf-transform inspect`, Unmodified Source Files)

- **`royal_artisan_cottage.glb` (`LOD0`):** `642,660` bytes (`642.66 KB`), `1` mesh / `2` primitives (`3,048` tris, `6,189` verts, `315.36 KB` geometry), `2` materials (`Cottage_Structure_Mat`, `Cottage_LeadedGlass_Mat`, both `doubleSided: true`), `6` WebP textures (`3 × 1024×1024` estimated **`5.59 MB`** GPU memory each + `3 × 256×256` estimated **`349.52 KB`** each = **`~17.82 MB`** texture VRAM estimate). Measured fetch durations across `final` `HIGH`/`ULTRA` runs: `220.2–335.6 ms` typical (`1780.8 ms` once under concurrent contention in `ULTRA` rep 2).
- **`royal_artisan_cottage_lod1.glb` (`LOD1`):** `297,364` bytes (`297.36 KB`), `1` mesh / `2` primitives (`1,149` tris, `2,923` verts, `147.20 KB` geometry), same `2` materials, `6` WebP textures (`3 × 512×512` estimated **`1.40 MB`** GPU each + `3 × 256×256` **`349.52 KB`** each = **`~5.25 MB`** texture VRAM estimate). Measured fetch durations: `119.0–304.7 ms` (`483.6 ms` once in `ULTRA` rep 1).
- *Note on GPU memory:* Texture VRAM figures are estimates from `gltf-transform inspect`; exact driver physical VRAM allocations are unavailable through WebGL2 APIs.

---

## 5. Changes Made, Backup Locations & SHA-256 Hashes

**Pre-optimization backups:** `C:\Users\Administrator\.gemini\antigravity\brain\4480a1ca-d040-4d9d-84e6-fa3b39b0eadd\scratch\backups\performance_stabilization\2026-12-06_025852\src\three\planet\`  
**Final snapshot backups:** `C:\Users\Administrator\.gemini\antigravity\brain\4480a1ca-d040-4d9d-84e6-fa3b39b0eadd\scratch\backups\performance_stabilization\final_modified_snapshot\src\three\planet\`

| File | Original SHA-256 (Pre-Opt Stage 2) | Final SHA-256 | Summary of Change & Rationale |
|---|---|---|---|
| `src/three/planet/PlanetScene.tsx` | `056DE707F6922A50EA4451AC01F57974CE7F04DBA9103064472E1DF0C132B161` | `250D2CD7197750A770C5C5E9090F763719118BEE6F78D3E818412BBC507AB7C8` | Added `onCreated={({ gl }) => { gl.debug.checkShaderErrors = window.location.port === '5173'; }}` to eliminate synchronous `gl.getProgramInfoLog()` pipeline stalls on runtime compiles in production. |
| `src/three/planet/RoyalCitadelComplex.tsx` | `2459B8B00CE3AB9270AA9554D23B8FB55E0CCF43A20273E96EF5220D0408152E` | `5D52B0CF2F934BFAC207D1D28041C197B0B9345DCC14733822494D3FE9286B66` | Applied `item.shadowSide = THREE.FrontSide` for cottage GLB materials (`frontSideShadows = true`), avoiding backface double-rasterization in directional shadow maps while keeping `DoubleSide` rendering intact. |
| `src/three/planet/PlanetPropInstances.tsx` | `7477292ED737E2ECF6EA7883D1973DA7A0F59045F22904AAFFF242B07B4AB754` | `72FB1161FE9F1E6662966859FC238DD4B1948897C1905D5465F94181647689D2` | Distance-split `ULTRA` `streamCastShadow` instances (`<= 58 m` shadow batch vs `> 58 m` non-shadow batch), initialized off-continent `MacroInstancedGroup` & stream instances `visible={false}` (`visible = count > 0`) to stop uploading unused distant biome textures, and batched `pendingRest` state syncs. |
| `src/three/planet/planetQuality.ts` | `CBFB5EAD2374B74B7F716222463E21AE66D1E6A931170F719B90C20BBB3DA13D` | `3FC54096E7D5CD1A065FB7C137777A8B5F1862DD8A79AB3144D1387D90946E1B` | Refined `ULTRA` peripheral workload (`shadowMapSize: 1280`, `terrainMaxLeaves: 92`, `terrainSplitMultiplier: 3.0`, `oceanMaxLeaves: 70`, `streamRadius: 295`, `detailRadius: 155`, `propDensityFactor: 1.12`) while preserving near-field shadows, `terrainSeg: 18`, `oceanSeg: 16`, `anisotropy: 6`, `dpr: [1, 1.5]`, `shadows: 'soft'`, and `200` particles. |
| `src/three/planet/PlanetTerrainMesh.tsx` | `70B8ABD006F38E0A278915DEAF48A9566849883A56667A871503636AAC41F0A5` | `70B8ABD006F38E0A278915DEAF48A9566849883A56667A871503636AAC41F0A5` | Tested fixed `4×` terrain anisotropy (`MEDIUM`/`HIGH`/`ULTRA`) and **reverted to exact original hash** after regression testing (`MEDIUM` dropped to `41.7 FPS`). |

---

## 6. Regression Test Results (Executed After Final Edit & Build)

- `npm run typecheck` (`tsc --noEmit`): **Passed** (exit `0`)
- `npm run build` (`vite build`): **Passed** (`2245` modules built cleanly in `21.64 s`)
- `npm run test:api`: **Passed** (`5/5` tests passed, `0` failed, `0` skipped)
- `npm run test:e2e`: **Passed** (`Desktop + Mobile, 16 routes, 3D Rigged Horse, AI, Contact, Admin`)
- `npm run test:explore`: **Passed** (`WASD, Sprint/Gallop, Jump/Land, Turn, Brake, Camera Drag/Zoom, Collision, Mutual Exclusion, Mobile Touch Joystick/Sprint/Jump`)
- `npm run test:planet`: **Passed** (`5 Continents, Orbit Globe, Day/Night & Weather, Audio, Spherical Horse Physics, Living Ecosystem, Seamless Navigation`)
- `verify_stage2.mjs`: **Passed** — Independent plinth collision verified on foot (`0.45 m`) and horse (`0.85 m`) across Blacksmith (`Scale 1.04`), Bakery (`1.00`), Weaver (`0.96`), and Gate Ward (`0.92`), unobstructed Forge Hearth / Village Well / West Gate (`0 m` error), clean `LOD1`/`LOD0` switching (`2` fetches total), Mobile Portrait rotate gate visible (`true`), `0` failed HTTP requests, `0` console/page errors across all runs.

---

## 7. Visual Verification

All 9 before/after pairs were captured and visually inspected under `C:\Users\Administrator\.gemini\antigravity\brain\4480a1ca-d040-4d9d-84e6-fa3b39b0eadd\scratch\qa\master\`:

1. **Desktop Panoramic Royal Citadel (`HIGH`):** `baseline_01_desktop_panoramic.png` -> `final_01_desktop_panoramic.png`
2. **Desktop Cottage Close-Up (`HIGH`):** `baseline_02_cottage_closeup.png` -> `final_02_cottage_closeup.png`
3. **Desktop `HIGH` Quality:** `baseline_03_desktop_high.png` -> `final_03_desktop_high.png`
4. **Desktop `ULTRA` Quality:** `baseline_04_desktop_ultra.png` -> `final_04_desktop_ultra.png`
5. **Mobile Landscape (`844×390`):** `baseline_05_mobile_landscape.png` -> `final_05_mobile_landscape.png`
6. **Mobile Portrait (`390×844`):** `baseline_06_mobile_portrait.png` -> `final_06_mobile_portrait.png`
7. **Cottage Shadows & Leaded Windows:** `baseline_07_cottage_shadows_windows.png` -> `final_07_cottage_shadows_windows.png`
8. **Mounted 20-Bone Horse & Environment:** `baseline_08_horse_and_environment.png` -> `final_08_horse_and_environment.png`
9. **Outer Royal Gates & Village Structures:** `baseline_09_gates_and_village.png` -> `final_09_gates_and_village.png`

**Inspection Findings:** Side-by-side comparison shows preserved stone-slate roof textures, Tudor timber framing, glowing warm leaded-glass windows, grounded masonry plinths with firewood details, crisp directional cottage and jacaranda tree shadows (`HIGH` and `ULTRA`), intact Sunspire Outer Gate, Market Stalls, Forge Hearth, Village Well, wildlife, mounted 20-bone horse, mobile touch controls, and mobile portrait rotation overlay. Zero visible regressions introduced.

---

## 8. Final Recommendation

- **Stage 2 Performance Stabilization Status:** **Complete and ready for human review.**
- Eliminating synchronous `getProgramInfoLog()` stalls and unused off-continent texture uploads removed all `> 100 ms` steady-state spikes across every tier while keeping all visual fidelity, gameplay mechanics, and collision accuracy intact.
- **Next Gate:** Await explicit user review and authorization before starting **Phase I1** (PMREM sky environment reflections, terrain normal/roughness upgrades, procedural clouds, or water caustics) or any subsequent phase.

