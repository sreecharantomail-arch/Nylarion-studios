# Nylarion Studios — Safe Release Commit Plan

**Status:** STAGING PLAN READY — **AWAITING MANUAL APPROVAL**  
**Branch:** `main`  
**HEAD Commit:** `cda869818c5c38fa0ec46d85d3987dc59b3c3b3b` (`cda8698`)  
**Prepared Against Working Tree:** `482` pre-plan entries (`131 M`, `297 D`, `54 ??`), plus this plan (`docs/NYLARION_RELEASE_COMMIT_PLAN.md`, bringing untracked docs to `6` and total pending entries to `483`)  
**Staged Entries at Audit Time:** `0` (no `git add`, `git commit`, `git push`, `git reset`, file deletions, or configuration changes were executed)

---

## 1. Executive Audit Summary

All pending working-tree entries on `main` have been classified, verified against Git `HEAD`, inspected inside every `.glb` binary JSON header, checked against all application source references (`src/`, `server/`, `index.html`, `vite.config.ts`), and checked against `.gitignore` and local backup directories.

Key audit findings:
- **Zero suspicious or unexplained deletions:** Out of `297` deleted texture files (`D`) under `public/models/*/textures/`, `268` were directly referenced via external image URIs in `HEAD` `.glb` assets and are now embedded as self-contained WebP/JPEG payloads inside their replacement `.glb` files. The remaining `29` deleted files in `public/models/forest/textures/` were already unreferenced leftover assets in `HEAD` (zero references across `HEAD`, `d74ee16`, `HEAD~1` `.glb`s, or application code).
- **Zero broken asset or source references:** All `101` `HEAD` `.glb` paths (`100` modified + `1` unmodified `public/models/nylarion-horse-preview.glb`) and all `42` new `.glb` paths exist on disk with **zero external image URIs** (`0` across all `143` `.glb` files). Zero source files reference any deleted `public/models/*/textures/*` path.
- **Zero hardcoded secrets or workstation paths in source changes:** Static diff and new-file scans of `src/` and `package.json` returned zero matches (`SRC_SECRET_LOCALPATH_HITS=[]`).
- **One critical staging hazard identified:** `.agents/mcp_config.json` (`374` bytes, local Blender MCP workstation configuration) is currently untracked (`??`) and is **not** ignored by `.gitignore`. Running an unscoped `git add -A` or `git add .` from repository root would stage it accidentally. Scoped staging commands below exclude `.agents/` completely.
- **Note on prior count wording:** [docs/NYLARION_RELEASE_READINESS_REPORT.md](file:///c:/Users/Administrator/OneDrive/Desktop/nylrionstudios/docs/NYLARION_RELEASE_READINESS_REPORT.md) noted "99" modified GLBs; the exact count from `git status -u --porcelain` is **100** modified GLBs (`1` root + `21` castles + `26` forest + `9` open-world + `21` planet + `22` wildlife), totaling `131` modified (`M`) files alongside `27` source files, `2` package manifest/lock files, and `2` preview PNGs.

---

## 2. Classification of All Working-Tree & Local Files

### 2.1 Files to Stage (Manifest Summary)

| Category | Count | Status Types | Action |
| --- | ---: | --- | --- |
| Required production source & dependencies | `33` | `29 M`, `4 ??` | Stage |
| Required production assets (GLBs + WebP NR strips) | `144` | `100 M`, `44 ??` | Stage |
| Superseded loose GLB textures (embedded in GLBs) | `297` | `297 D` | Stage deletion |
| Documentation, audit reports & test preview PNGs | `8` | `2 M`, `6 ??` | Stage (`docs/previews/*` optional; matches commit `2ac0b86`) |
| **Total Proposed Commit Changeset** | **`482` (`483` incl. `.agents/` minus `1` excluded = `482`)** | **`131 M`, `297 D`, `54 ??` (incl. this plan)** | **Stage selectively** |

Exact count reconciliation:
- `M`: `29` (source/deps) + `100` (GLBs) + `2` (`docs/previews/*`) = **`131 M`**
- `D`: **`297 D`** (all under `public/models/*/textures/`)
- `??` staged: `4` (new `src/three/**`) + `44` (`42` new GLBs + `2` WebP NR strips) + `6` (`docs/*.md` incl. this plan) = **`54 ??` staged** (`55 ??` total before commit minus `.agents/mcp_config.json`)
- **Total staged entries after running recommended commands:** **`482` changes (`131 M + 297 D + 54 A`)**, with **only `.agents/mcp_config.json` left untracked**.

---

#### A. Required Production Source & Dependency Changes (`33` files: `29 M` + `4 ??`)

**Root Package Manifest & Lockfile (`2 M`):**
- `package.json` (`M` — adds `"@gltf-transform/cli": "^4.5.1"`)
- `package-lock.json` (`M`)

**`src/three/` Root & Loaders (`3 M`, `2 ??`):**
- `src/three/RealmEnvironment.tsx` (`M`)
- `src/three/RealmScene.tsx` (`M`)
- `src/three/horseLoader.ts` (`M`)
- `src/three/SkyPmremSystem.ts` (`??`)
- `src/three/gltfLoader.ts` (`??`)

**`src/three/castles/` (`5 M`):**
- `src/three/castles/AncientForgottenCastle.tsx` (`M`)
- `src/three/castles/CastleModelInstances.tsx` (`M`)
- `src/three/castles/CastlePbrMaterials.ts` (`M`)
- `src/three/castles/RoyalLuxuryCastle.tsx` (`M`)
- `src/three/castles/castleLayout.ts` (`M`)

**`src/three/forest/` (`5 M`):**
- `src/three/forest/ForestAssets.tsx` (`M`)
- `src/three/forest/ForestAtmosphere.tsx` (`M`)
- `src/three/forest/ForestTerrainMesh.tsx` (`M`)
- `src/three/forest/WaterSystem.tsx` (`M`)
- `src/three/forest/forestTerrain.ts` (`M`)

**`src/three/planet/` (`14 M`, `2 ??`):**
- `src/three/planet/DiscoveryMonumentsLayer.tsx` (`M`)
- `src/three/planet/ForgottenKeepComplex.tsx` (`M`)
- `src/three/planet/PlanetAtmosphere.tsx` (`M`)
- `src/three/planet/PlanetPropInstances.tsx` (`M`)
- `src/three/planet/PlanetScene.tsx` (`M`)
- `src/three/planet/PlanetTerrainMesh.tsx` (`M`)
- `src/three/planet/PlanetWildlifeRig.tsx` (`M`)
- `src/three/planet/RoyalCitadelComplex.tsx` (`M`)
- `src/three/planet/SphericalOceanMesh.tsx` (`M`)
- `src/three/planet/SphericalPlayerRig.tsx` (`M`)
- `src/three/planet/planetCastleData.ts` (`M`)
- `src/three/planet/planetDiscovery.ts` (`M`)
- `src/three/planet/planetMath.ts` (`M`)
- `src/three/planet/planetQuality.ts` (`M`)
- `src/three/planet/loadTerrainNrArray.ts` (`??`)
- `src/three/planet/waterBasinMaterial.ts` (`??`)

---

#### B. Required Production Assets (`144` files: `100 M` + `44 ??`)

**Modified Terrain & Prop/Character/Wildlife GLBs (`100 M`):**
- **Root (`1`):** `public/models/knight_explorer.glb` *(note: `public/models/nylarion-horse-preview.glb` is the 101st `HEAD` GLB and remains unmodified)*
- **`public/models/castles/` (`21`):** `alpine_mountainside.glb`, `ancient_brazier.glb`, `brass_candelabra.glb`, `brass_goblets.glb`, `castle_door_oak.glb`, `castle_iron_gate.glb`, `council_table.glb`, `courtyard_lantern.glb`, `fort_gate_wall.glb`, `fort_stairs.glb`, `fort_tower_round.glb`, `fort_wall_ruined.glb`, `fort_wall_short.glb`, `fort_wall_thick.glb`, `gothic_cabinet.glb`, `lantern_chandelier.glb`, `meadow_flower_gold.glb`, `meadow_flower_sun.glb`, `royal_chandelier.glb`, `royal_gothic_statue.glb`, `royal_horse_statue.glb`
- **`public/models/forest/` (`26`):** `ancient_ruins_01.glb`, `ancient_ruins_02.glb`, `ancient_ruins_03.glb`, `boulder_granite.glb`, `cliff_gorge.glb`, `cliff_wall.glb`, `dead_log_pine.glb`, `fallen_log.glb`, `fern_cluster_01.glb`, `fern_cluster_02.glb`, `fir_hero_01.glb`, `fir_sapling.glb`, `grass_tuft_forest.glb`, `grass_tuft_meadow.glb`, `hanging_grass.glb`, `island_tree.glb`, `jacaranda_tree.glb`, `moss_rock_01.glb`, `moss_rock_02.glb`, `pine_hero_01.glb`, `pine_hero_02.glb`, `pine_sapling.glb`, `shrub_flower.glb`, `shrub_woodland.glb`, `tree_roots.glb`, `woodland_tree.glb`
- **`public/models/open-world/` (`9`):** `ancient_giant_root.glb`, `ancient_root_arch.glb`, `cavern_cliff_rock.glb`, `coastal_shelf_rock.glb`, `dark_boulder_01.glb`, `moss_boulder_03.glb`, `mountain_cliff_massif.glb`, `woodland_shrub_03.glb`, `woodland_shrub_04.glb`
- **`public/models/planet/` (`21`):** `coastal_island_tree.glb`, `coastal_reef_shelf.glb`, `coral_reef_cluster.glb`, `coral_shell_relic.glb`, `desert_boulder.glb`, `desert_dry_bush.glb`, `desert_quiver_tree.glb`, `desert_sandstone_cliff.glb`, `desert_sandstone_ruin.glb`, `desert_scrub_bush.glb`, `glacier_ice_spire.glb`, `harbor_wooden_pier.glb`, `mountain_boulder_09.glb`, `mountain_crag_07.glb`, `oasis_palm_canopy.glb`, `ocean_cliff_arch.glb`, `ocean_coastal_cliff.glb`, `royal_harbor_ship.glb`, `snow_pine_tree.glb`, `tropical_shore_fern.glb`, `underwater_reef_rock.glb`
- **`public/models/wildlife/` (`22`):** `alpaca.glb`, `bee.glb`, `bird.glb`, `butterfly.glb`, `crab.glb`, `deer.glb`, `dolphin.glb`, `eagle.glb`, `fish.glb`, `fox.glb`, `frog.glb`, `manta.glb`, `mountain_lynx.glb`, `owl.glb`, `penguin.glb`, `polar_bear.glb`, `rabbit.glb`, `raven.glb`, `snake.glb`, `stag.glb`, `whale.glb`, `wolf.glb`

**New Production Terrain Normal/Roughness Arrays (`2 ??`):**
- `public/assets/forest/textures/forest_nr_array.webp` *(verified referenced by `src/three/forest/ForestTerrainMesh.tsx`)*
- `public/assets/planet/textures/biome_nr_array.webp` *(verified referenced by `src/three/planet/PlanetTerrainMesh.tsx`)*

**New Production GLB Assets (`42 ??`):**
- **`public/models/castles/` (`21`):** `bridge_marble_arch.glb`, `bridge_ruined_arch.glb`, `keep_obsidian_throne.glb`, `keep_rune_stele.glb`, `keep_sarcophagus.glb`, `royal_artisan_cottage.glb`, `royal_artisan_cottage_lod1.glb`, `royal_canopy_bed.glb`, `royal_fountain_hero.glb`, `royal_gate_lantern.glb`, `royal_granary.glb`, `royal_market_stall.glb`, `royal_market_stall_blue.glb`, `royal_smithy_forge.glb`, `royal_topiary_hedge.glb`, `royal_village_well.glb`, `royal_wall_sconce.glb`, `royal_watchtower.glb`, `sovereign_throne.glb`, `timber_fence_seg.glb`, `village_supply_cart.glb`
- **`public/models/forest/` (`6` LOD1 meshes):** `fir_hero_01_lod1.glb`, `island_tree_lod1.glb`, `jacaranda_tree_lod1.glb`, `pine_hero_01_lod1.glb`, `pine_hero_02_lod1.glb`, `woodland_tree_lod1.glb`
- **`public/models/planet/` (`2` LOD1s):** `coastal_island_tree_lod1.glb`, `snow_pine_tree_lod1.glb`
- **`public/models/planet/grass/` (`6` biome grass models):** `grass_alpine_tuft.glb`, `grass_coastal_marram.glb`, `grass_desert_steppe.glb`, `grass_emerald_clump.glb`, `grass_frost_tundra.glb`, `grass_oasis_reed.glb`
- **`public/models/planet/monuments/` (`7` discovery monuments):** `monument_beacon.glb`, `monument_cairn.glb`, `monument_caravan.glb`, `monument_grotto.glb`, `monument_monastery.glb`, `monument_observatory.glb`, `monument_shrine.glb`

---

#### C. Documentation, Audit Reports & Preview Images (`8` files: `2 M`, `6 ??`)

- `docs/NYLARION_COMPLETE_REALISM_TRANSFORMATION_PLAN.md` (`??`)
- `docs/NYLARION_TRANSFORMATION_REPORT.md` (`??`)
- `docs/PERFORMANCE_STABILIZATION_REPORT.md` (`??`)
- `docs/NYLARION_FINAL_POLISH_REPORT.md` (`??`)
- `docs/NYLARION_RELEASE_READINESS_REPORT.md` (`??`)
- `docs/NYLARION_RELEASE_COMMIT_PLAN.md` (`??` — this document)
- `docs/previews/explore_desktop.png` (`M` — updated by `tests/explore.spec.mjs`; repo history e.g. commit `2ac0b86` tracks updated preview snapshots, so recommended to stage; can be excluded without affecting runtime build)
- `docs/previews/explore_mobile.png` (`M` — same as above)

---

### 2.2 Files to Exclude (`DO NOT STAGE OR COMMIT`)

| File / Path | Classification | Reason to Exclude | Git Ignore Status |
| --- | --- | --- | --- |
| `.agents/mcp_config.json` (`374` bytes) | Local developer config | Contains machine-specific local Blender/MCP configuration (`C:/AI-Studio/...`, `127.0.0.1:9876`) | **NOT IGNORED by `.gitignore`** (must exclude manually) |
| `.env`, `.env.local`, `.env.production` | Local environment / secrets | Environment-specific secrets; `.env` is currently absent in repo | Ignored (`.gitignore:2`, `.gitignore:3`) |
| `dist/` (`261` files, `45.94 MB`) | Build output | Reproducible Vite production bundle generated at build/deploy time | Ignored (`.gitignore:8`) |
| `server/data/nylarion.db`, `.db-wal`, `.db-shm` | Local SQLite state | Local development database and WAL/SHM files | Ignored (`.gitignore:9-11`) |
| `server/uploads/*` (except tracked `.gitkeep`) | Runtime upload artifacts | User/test upload scratch directory | Ignored (`.gitignore:12`) |
| `C:\Users\Administrator\.gemini\antigravity\brain\4480a1ca-d040-4d9d-84e6-fa3b39b0eadd\scratch\` | QA / backups / screenshots | Outside Git repository; preserves rollback backups and QA artifacts | External to Git working tree |

Verified `git check-ignore -v` output on local/generated patterns:
- `.env` -> `.gitignore:2:.env`
- `.env.local` / `.env.production` -> `.gitignore:3:.env.*`
- `dist` -> `.gitignore:8:dist/`
- `server/data/nylarion.db` -> `.gitignore:9:server/data/*.db`
- `server/data/nylarion.db-shm` -> `.gitignore:10:server/data/*.db-shm`
- `server/data/nylarion.db-wal` -> `.gitignore:11:server/data/*.db-wal`
- `server/uploads/test.png` -> `.gitignore:12:server/uploads/*`
- `.agents/mcp_config.json` -> **NOT IGNORED**

---

## 3. Intentional Deletions & Deletion Verification (`297 D`)

All `297` pending deletions are inside four loose texture folders that have already been removed on disk (`public/models/*/textures` all report `False` / nonexistent):

| Deleted Directory | Deleted Files | Linked to `HEAD` GLB URIs | Already Unlinked in `HEAD` | Explanation |
| --- | ---: | ---: | ---: | --- |
| `public/models/castles/textures/` | `64` | `64` | `0` | Embedded inside updated `castles/*.glb` files |
| `public/models/forest/textures/` | `113` | `84` | `29` | `84` embedded in updated `forest/*.glb` files; `29` already orphaned in `HEAD` (`53ac86a` / `d74ee16` swaps) |
| `public/models/open-world/textures/` | `27` | `27` | `0` | Embedded inside updated `open-world/*.glb` files |
| `public/models/planet/textures/` | `93` | `93` | `0` | Embedded inside updated `planet/*.glb` files |
| **Total** | **`297`** | **`268`** | **`29`** | **0 suspicious/unexplained deletions** |

### Verification Checks Performed

1. **`HEAD` GLB -> Disk GLB Embedding Check (`101` `HEAD` GLBs + `42` new GLBs):**
   - Parsed raw glTF 2.0 JSON chunks directly across all `101` GLBs in `git ls-tree -r --name-only HEAD public/models` and all `42` new `.glb` files on disk.
   - `HEAD_GLB_COUNT=101`, `MISSING_ON_DISK=[]`, `DISK_GLB_EXTERNAL_IMAGES=[]`, `UNTRACKED_GLB_COUNT=42`, `WITH_EXTERNAL_IMAGES=[]`. Every single `.glb` on disk uses embedded buffer views (`bufferView`) rather than external `textures/*` URIs.
2. **Codebase Reference Audit (`FULL_PATH_CODE_REFS_TO_DELETED=[]`):**
   - Scanned all `.ts`, `.tsx`, `.js`, `.jsx`, `.html`, `.css`, `.json` files in `src/`, `server/`, `index.html`, and `vite.config.ts` for all `297` deleted `/models/*/textures/*` paths: **zero matches**.
   - Note on basename overlaps: [PlanetTerrainMesh.tsx](file:///c:/Users/Administrator/OneDrive/Desktop/nylrionstudios/src/three/planet/PlanetTerrainMesh.tsx) loads `coral_ground_02_diff.jpg` and `glacier_ice_diff.jpg` from `/assets/planet/textures/` (not `/models/planet/textures/`). All `9` terrain texture/array paths in `PlanetTerrainMesh.tsx` and all `5` paths in [ForestTerrainMesh.tsx](file:///c:/Users/Administrator/OneDrive/Desktop/nylrionstudios/src/three/forest/ForestTerrainMesh.tsx) (`/assets/forest/textures/...`) were confirmed present on disk (`exists: true`).
3. **29 Unlinked Deleted Files (`public/models/forest/textures/`):**
   - Explicitly checked against `HEAD`, `d74ee16`, `HEAD~1` `.glb`s (`REF_MATCHES_IN_d74ee16=0`, `REF_MATCHES_IN_HEAD~1=0`) and all source files (`0` hits). These `29` textures (`boulder_01_*`, `dry_branches_*`, `fir_twig_*`, `jacaranda_leaves_diff_alpha.png`, `moss_01_diff_alpha.png`, `pine_cover_*`, `pine_twig_*`, `rock_face_*`, `rock_moss_02_*`, `shrub_03_*`, `shrub_04_*`) were pre-transformation orphaned files left behind when commits `53ac86a` and `d74ee16` introduced `boulder_granite.glb`, `fir_hero_01.glb` (`fir_bough_baked`), `jacaranda_tree.glb` (`jacaranda_blossom_diff_alpha.png`), `cliff_gorge.glb`/`cliff_wall.glb`, `shrub_flower.glb`, and `shrub_woodland.glb`.
4. **11 GLBs With Reduced Embedded Image Count vs `HEAD` (`HEAD` -> `DISK`):**
   - Verified raw JSON `images[]` lists on disk vs `HEAD`:
     - `fern_cluster_01.glb`, `fern_cluster_02.glb` (`3 -> 2`), `jacaranda_tree.glb` (`6 -> 4`), `woodland_tree.glb` (`6 -> 5`): packed/embedded WebP textures replacing separate external JPG/PNG maps.
     - `coastal_island_tree.glb` (`9 -> 2`), `harbor_wooden_pier.glb` (`6 -> 2`), `oasis_palm_canopy.glb` (`6 -> 3`), `royal_harbor_ship.glb` (`21 -> 3`), `tropical_shore_fern.glb` (`3 -> 1`): intentionally rebuilt/retextured self-contained assets using packed WebP/JPEG oak, frond, canvas, and bark atlases.
     - `mountain_lynx.glb` (`2 -> 1`), `owl.glb` (`2 -> 1`): unused `Paint_Dark_Albedo` slot consolidated, retaining embedded `Lynx_Albedo.006` / `Owl_Albedo.005` WebP textures.

---

## 4. Backup Verification

1. **Git Object Database (`HEAD` `cda8698`):**
   - All `131` modified files (`M`) and all `297` deleted files (`D`) remain intact in Git `HEAD` (`cda869818c5c38fa0ec46d85d3987dc59b3c3b3b`). None of the pending deletions are irreversible before committing, and Git history remains intact even after committing.
2. **External Scratch Backups (`C:\Users\Administrator\.gemini\antigravity\brain\4480a1ca-d040-4d9d-84e6-fa3b39b0eadd\scratch\backups\`):**
   Verified present outside the repository on disk:
   - `tex_b2f/` -> `239` files, `35.19 MB`
   - `orphaned_tex/` -> `231` files, `34.79 MB`
   - `models_h/` -> `24` files, `10.28 MB`
   - `final_polish/` -> `102` files, `7.46 MB`
   - `models_cde/` -> `109` files, `7.23 MB`
   - `models_b2f/` -> `47` files, `4.46 MB`
   - `master_start_i1_1/` -> `41` files, `0.79 MB`
   - `performance_stabilization/` -> `13` files, `0.49 MB`
   - `phase_i1_1/` -> `14` files, `0.36 MB`
   - `stage2_pre_perf/` -> `4` files, `0.16 MB`
   - Standalone snapshots: `RoyalCitadelComplex.tsx` (`44.59 KB`), `planetCastleData.ts` (`34.09 KB`), `castleLayout.ts` (`21.39 KB`)
   - Empty directory noted: `tex_cde/` (`0` files, `0.00 MB`)

Do **not** delete scratch backups until the release tag/commit is verified pushed and accepted.

---

## 5. Remaining Risks & Pre-Commit Safety Notes

1. **Do NOT use `git add -A` or `git add .` at repository root:** `.agents/mcp_config.json` is untracked and NOT covered by `.gitignore`. Always use the scoped pathspecs in Section 6, and verify `.agents/mcp_config.json` remains in `??` before committing. *(Recommended post-release cleanup in a separate PR/chore: add `.agents/` to `.gitignore` if team policy wants local agent configs ignored permanently.)*
2. **Binary Asset Size Check (`142` modified/new `.glb` + `2` `.webp` + `2` `.png`):** Direct scan of all `143` `.glb` files under `public/models/` shows a combined size of `29.23 MB`, with the largest single `.glb` at `2.03 MB` (`public/models/nylarion-horse-preview.glb`), well below standard 100 MB single-file Git limits, while preserving regular Git object tracking without introducing Git LFS.
3. **Windows CRLF Line-Ending Warnings:** Git emitted `LF will be replaced by CRLF` warnings on `17` modified text files (`package.json`, `src/three/**`) during `git diff`. This is normal Git autocrlf behavior on Windows; inspect `git diff --cached --stat` before committing to confirm only intended files are staged.
4. **Runtime & Environment Configuration Left Untouched (Per Authorization):**
   - Local Node runtime verified during audit: `v24.18.0` (`package.json` `engines.node` and `render.yaml` remain unmodified per release-prep rules).
   - No `.env` file exists locally; production secrets (`JWT_SECRET`, `ADMIN_PASSWORD`, etc.) must be supplied in target host environment variables as documented in `.env.example` and `RENDER-DEPLOY.md`.
5. **Working Tree Validity After Release Readiness Audit:** Zero code or production asset files have been modified since the full 6-suite pass recorded in `docs/NYLARION_RELEASE_READINESS_REPORT.md` (only documentation files `docs/NYLARION_RELEASE_READINESS_REPORT.md` and `docs/NYLARION_RELEASE_COMMIT_PLAN.md` were added).

---

## 6. Recommended Git Commands (`DO NOT RUN WITHOUT USER APPROVAL`)

> [!IMPORTANT]
> The commands below are **for review and manual execution only after explicit user authorization**. Zero commands below have been executed. Run them in PowerShell from `C:\Users\Administrator\OneDrive\Desktop\nylrionstudios`.

### Step 1 — Stage Scoped Production Changes, Assets, Deletions & Documentation

```powershell
# 1. Stage dependency manifest & lockfile
git add -- package.json package-lock.json

# 2. Stage modified and new Three.js scene/loader source files
git add -- src/three

# 3. Stage new biome terrain normal/roughness WebP array strips
git add -- public/assets/forest/textures/forest_nr_array.webp public/assets/planet/textures/biome_nr_array.webp

# 4. Stage all modified GLBs (100 M), intentional loose texture deletions (297 D), and new GLBs (42 ??) under public/models
git add -A -- public/models

# 5. Stage transformation, audit & commit-plan documentation plus updated preview snapshots
git add -- docs/NYLARION_COMPLETE_REALISM_TRANSFORMATION_PLAN.md docs/NYLARION_TRANSFORMATION_REPORT.md docs/PERFORMANCE_STABILIZATION_REPORT.md docs/NYLARION_FINAL_POLISH_REPORT.md docs/NYLARION_RELEASE_READINESS_REPORT.md docs/NYLARION_RELEASE_COMMIT_PLAN.md docs/previews/explore_desktop.png docs/previews/explore_mobile.png
```

*(Alternative if you prefer to omit the auto-generated `docs/previews/*.png` images from this release commit: drop the two `docs/previews/*.png` arguments from step 5.)*

### Step 2 — Mandatory Pre-Commit Safety Verification

```powershell
# Confirm ONLY .agents/mcp_config.json remains untracked/unstaged, and zero index mistakes exist
git status

# Confirm .agents/mcp_config.json does NOT appear in staged changes
git diff --cached --name-only | Select-String "\.agents"

# Review summary counts (expect 482 files changed: 131 M, 297 D, 54 A)
git diff --cached --stat
```

### Step 3 — Create Release Commit (After Verifying Step 2)

```powershell
git commit -m "feat(realism): complete cinematic realism transformation and release candidate polish"
```

*(Do not push until ready to deploy or after final manual verification.)*
