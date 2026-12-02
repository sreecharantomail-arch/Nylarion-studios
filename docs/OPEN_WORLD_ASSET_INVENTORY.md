# Nylarion Studios — Open World Asset Inspection & Unified Library Inventory

**Scope:** Step-by-step audit, non-destructive extraction, visual contact sheet, gap analysis, and verified commercial-license shortlist across all five Nylarion Open World pillars (**Forest**, **Royal Luxury Castle**, **Ancient Forgotten Castle**, **Natural Environment**, and **Rigged Hero Horse**) — completed prior to 3D open-world scene assembly.

**Generated Deliverables:**
- Extractor & Manifest Builder: [`scripts/build_open_world_library.py`](../scripts/build_open_world_library.py)
- Unified Machine Manifest: [`docs/open-world-asset-library.json`](./open-world-asset-library.json)
- Interactive Visual Contact Sheet: [`docs/open-world-contact-sheet.html`](./open-world-contact-sheet.html)
- Forest & Open-World GLB Libraries: `public/models/forest/` (`26` GLBs, `2.84 MB`) + `public/models/open-world/` (`9` GLBs, `0.87 MB`)

---

## 1. Local Archive Audit (Originals Preserved Untouched)

All four Poly Haven collections in `C:\Users\Administrator\Downloads\` and the local UE5 horse project on Desktop were scanned recursively without modifying any source ZIP or project directory:

| Local Source | Size | Contents Audited | Web/Three.js Accessibility | Action Taken |
| :--- | :--- | :--- | :--- | :--- |
| `pine_forest.zip` | `2,619.1 MB` | `.blend` (`polyhaven_pine_fir_forest.blend`) + PBR texture maps | Directly decodable to Y-up `.glb` & web PBR | Primary source for conifers, forest rocks, moss boulders, ruins, `pine_cover` |
| `verdant_trail.zip` | `1,829.8 MB` | `.blend` (`verdant_trail.blend`) + PBR texture maps | Directly decodable to Y-up `.glb` & web PBR | Primary source for broadleaf trees, shrubs, cliffs, boulders, giant roots, `stone_01`, `ivy`, `dirt_floor` |
| `smugglers_cove_ue5.5.zip` | `12,626.7 MB` | `696` total files (`455` UE5 `.uasset`/`.umap` binaries) | Locked inside UE5.5 binary packages | Preserved untouched; fetch individual lightweight CC0 glTF picks (e.g. `modular_fort_01`) instead of re-downloading the pack |
| `namaqualand_ue5.zip` | `4,723.3 MB` | `855` total files (`726` UE5 `.uasset`/`.umap` + 10 HDRIs) | Locked inside UE5.5 binary packages | Preserved untouched; fetch individual lightweight CC0 glTF picks (e.g. `flower_heliophila`) instead of re-downloading the pack |
| `Desktop/open world horse game/Content` | `22.0 MB` | `35` non-Mannequin files (`Horse/Mesh/Idle.uasset`, `Idle_Anim.uasset`, `ABP_Horse.uasset`, `DA_MeadowRunner.uasset`, 4K `BasicColor/Normal/Spec`) | UE5 binary + only an `Idle` clip (no Walk/Trot/Gallop/Jump) | Preserved untouched; supplement with multi-animation CC-BY/Fab rigged mount for live Three.js locomotion |

> **HDRI Technical Note:** Python `OpenEXR` is not installed locally to decode DWAA-compressed `.exr` HDRIs (`evening_road_01_puresky_8k.exr`, `kloofendal_48d_partly_cloudy_puresky_8k.exr`), whereas `.hdr` equirectangular files (`alps_field_2k.hdr`) decode directly and feed `public/assets/forest/textures/alps_field_sky.jpg`.

---

## 2. Extracted Local Asset Inventory (CC0 · Ready in Repository)

All `35` local GLBs share a unified **glTF Y-up meter coordinate system** (`horse` shoulder height `~1.55m`, hero pines `13–18m`), welded smooth vertex normals, continuous UV seams, and `1K` web-optimized PBR texture maps (plus alpha cutouts for foliage).

### 2.1 Existing Forest & Ruin Core (`public/models/forest/` — `26` GLBs, `2.84 MB`)

| File | Category | Triangles | Size | Dimensions (`W x H x D` m) |
| :--- | :--- | ---: | ---: | :--- |
| `pine_hero_01.glb` | Forest | 2,967 | 113.5 KB | `7.42 x 17.09 x 7.17` |
| `pine_hero_02.glb` | Forest | 2,843 | 112.8 KB | `7.78 x 13.27 x 6.9` |
| `fir_hero_01.glb` | Forest | 2,904 | 99.2 KB | `7.07 x 18.35 x 6.69` |
| `pine_sapling.glb` | Forest | 1,548 | 54.2 KB | `1.7 x 2.93 x 1.68` |
| `fir_sapling.glb` | Forest | 1,554 | 55.4 KB | `1.64 x 2.82 x 1.61` |
| `jacaranda_tree.glb` | Forest | 8,396 | 286.3 KB | `10.43 x 10.61 x 7.88` |
| `woodland_tree.glb` | Forest | 5,096 | 165.4 KB | `2.12 x 3.74 x 2.81` |
| `island_tree.glb` | Forest | 4,750 | 154.9 KB | `3.41 x 3.62 x 3.43` |
| `fern_cluster_01.glb` | Forest | 603 | 21.9 KB | `1.15 x 0.46 x 0.92` |
| `fern_cluster_02.glb` | Forest | 745 | 22.7 KB | `0.8 x 0.26 x 0.76` |
| `grass_tuft_forest.glb` | Forest | 925 | 52.3 KB | `1.46 x 0.56 x 1.19` |
| `grass_tuft_meadow.glb` | Forest | 923 | 44.3 KB | `1.47 x 0.78 x 0.97` |
| `shrub_woodland.glb` | Forest | 1,560 | 44.6 KB | `1.46 x 1.84 x 1.78` |
| `shrub_flower.glb` | Forest | 918 | 29.8 KB | `1.91 x 0.86 x 1.71` |
| `hanging_grass.glb` | Forest | 941 | 32.8 KB | `0.65 x 1.28 x 0.7` |
| `moss_rock_01.glb` | Natural Environment | 3,372 | 77.7 KB | `1.34 x 0.89 x 2.2` |
| `moss_rock_02.glb` | Natural Environment | 3,018 | 69.3 KB | `1.44 x 1.2 x 1.34` |
| `boulder_granite.glb` | Natural Environment | 3,604 | 76.7 KB | `1.6 x 1.06 x 2.42` |
| `cliff_wall.glb` | Natural Environment | 8,422 | 190.0 KB | `12.83 x 4.15 x 6.98` |
| `cliff_gorge.glb` | Natural Environment | 11,528 | 252.5 KB | `16.74 x 10.92 x 5.21` |
| `fallen_log.glb` | Forest | 2,374 | 59.7 KB | `4.6 x 1.18 x 0.98` |
| `dead_log_pine.glb` | Forest | 1,798 | 58.0 KB | `4.6 x 0.41 x 0.43` |
| `tree_roots.glb` | Forest | 2,222 | 65.5 KB | `3.85 x 0.29 x 1.92` |
| `ancient_ruins_01.glb` | Ancient Forgotten Castle | 9,430 | 280.7 KB | `8.74 x 6.13 x 8.8` |
| `ancient_ruins_02.glb` | Ancient Forgotten Castle | 7,534 | 216.3 KB | `5.84 x 4.37 x 4.38` |
| `ancient_ruins_03.glb` | Ancient Forgotten Castle | 9,485 | 273.4 KB | `9.11 x 7.8 x 6.96` |

### 2.2 Newly Extracted Open-World Expansion (`public/models/open-world/` — `9` GLBs, `0.87 MB` + `27` Textures, `6.89 MB`)

| File | Source Mesh | Collection | Domain | Triangles | Size | Dimensions (`W x H x D` m) | World Role |
| :--- | :--- | :--- | :--- | ---: | ---: | :--- | :--- |
| `mountain_cliff_massif.glb` | `background_cliff_a` | `verdant_trail` | Natural Environment | 8,508 | 174.1 KB | `25.27 x 16.14 x 17.96` | Distant alpine cliff & mountain massif backdrop |
| `cavern_cliff_rock.glb` | `rock_face_2` | `verdant_trail` | Natural Environment | 6,526 | 146.7 KB | `5.42 x 4.94 x 4.17` | Dark rugged cliff wall for caves, gorges & canyon arches |
| `dark_boulder_01.glb` | `boulder_01.001` | `verdant_trail` | Natural Environment | 3,386 | 89.7 KB | `1.23 x 0.99 x 1.79` | Dark cave-mouth & cliffside granite boulder |
| `coastal_shelf_rock.glb` | `coast_rocks_05_LOD0.002` | `verdant_trail` | Natural Environment | 5,343 | 127.7 KB | `3.02 x 0.98 x 2.74` | Layered riverside & lake-shelf stone formation |
| `moss_boulder_03.glb` | `rock_moss_set_02_rock08_lod0` | `pine_forest` | Natural Environment | 3,182 | 70.7 KB | `2.26 x 0.99 x 1.85` | Secondary moss-draped forest & waterfall rock |
| `ancient_root_arch.glb` | `root_cluster_2_01_lod0` | `verdant_trail` | Forest | 5,486 | 127.2 KB | `1.17 x 0.44 x 3.7` | Giant intertwined ancient tree roots & natural arch frame |
| `ancient_giant_root.glb` | `single_root_LOD0` | `verdant_trail` | Forest | 4,467 | 108.3 KB | `1.51 x 0.46 x 5.06` | Hero ancient exposed root buttress for giant elder trees |
| `woodland_shrub_03.glb` | `shrub_03_c` | `verdant_trail` | Forest | 782 | 22.7 KB | `0.36 x 0.96 x 0.4` | Broadleaf understory woodland shrub variant |
| `woodland_shrub_04.glb` | `shrub_04_a` | `verdant_trail` | Forest | 741 | 23.8 KB | `0.65 x 0.75 x 0.58` | Thick wild hedge / ancient ruin base undergrowth |

### 2.3 Extracted Open-World & Forest Environment PBR Textures

- **Forest & Sky Maps (`public/assets/forest/textures/`):** `dirt_floor` (`diff`/`nor`/`rough`), `forest_ground_04`, `forest_leaves_04`, `rocks_ground_01`, `rocky_trail`, plus `alps_field_sky.jpg` (`131.1 KB`).
- **Open-World Masonry, Foliage & Ground Maps (`public/assets/open-world/textures/`, `12` files / `2.00 MB`):**
  - `stone_01` (`diff` `184.4 KB`, `nor` `325.5 KB`, `rough` `198.3 KB`) — dressed masonry walls for ruins, bridges, and castle foundations.
  - `ivy` (`diff_alpha` RGBA + `nor` `39.5 KB`, `rough` `12.2 KB`) — climbing castle & cliff vine overlay.
  - `dirt_floor` (`diff` `280.3 KB`, `nor` `297.1 KB`, `rough` `73.7 KB`) — compacted earth road & cavern floor PBR.
  - `pine_cover` (`diff` `149.0 KB`, `nor` `139.2 KB`, `rough` `47.0 KB`) — forest needle carpet PBR.

---

## 3. Cross-World Gap Analysis

| World Domain | Covered Locally (`35` GLBs + PBR) | Verified Missing Gaps |
| :--- | :--- | :--- |
| **1. Forest** | Hero pines/firs, saplings, jacaranda, woodland/island broadleaf trees, 2 fern types, forest/meadow/hanging grass, 4 shrubs, giant root clusters, fallen logs, pine floor PBR | 3D sapphire/gold wildflower models (`flower_heliophila`, `celandine_01`) because `namaqualand_ue5.zip` locks `SM_flower_*` in `.uasset` binaries |
| **2. Royal Luxury Castle** | `stone_01` masonry PBR only | Intact multi-tower castle exterior, studded castle door & iron gate portcullis, courtyard stone fountain, noble/horse statues, throne & chandeliers, polished marble/flagstone PBRs |
| **3. Ancient Forgotten Castle** | `ancient_ruins_01/02/03.glb` (Montaigle ruins), `stone_01` PBR, `ivy` Alpha PBR | Modular citadel parapet & watchtower (`modular_fort_01`), arched stone bridge & ruined tower, broken/overgrown floor tiles & mossy brick PBRs |
| **4. Natural Environment** | `mountain_cliff_massif.glb`, `cliff_wall.glb`, `cliff_gorge.glb`, `cavern_cliff_rock.glb`, `coastal_shelf_rock.glb`, 5 boulders/moss rocks | Enclosed navigable cave shell geometry, expanded horizon mountain ridge, bright `.hdr` grotto/sunset sky maps (`PMREMGenerator`-compatible) |
| **5. Hero Rigged Horse** | Procedural Three.js 20-bone horse preview (`Desktop/open world horse game` has only `Idle.uasset` / `ABP_Horse.uasset`) | High-detail skeletal horse with genuine multi-gait skeletal clips (`Idle`, `Walk`, `Trot`, `Gallop`, `Jump`) and optional white-and-gold barding/saddle |

---

## 4. Curated External Download Recommendations (Verified Commercial Licenses Only)

All external links below were checked individually against source APIs/listings before inclusion. **All `CC-BY-NC*` (NonCommercial) listings—such as Sketchfab `Home at Sea`—were explicitly excluded.**

### 4.1 Rigged & Animated Horse

| Asset | Source | Verified License | Specs & Integration Role | URL |
| :--- | :--- | :--- | :--- | :--- |
| **Horse** (by `henry_7`) | Sketchfab | `CC Attribution (CC-BY 4.0)` — Commercial Allowed w/ Credit | `30,750` faces, `17,634` verts, **28 skeletal animations** | https://sketchfab.com/3d-models/horse-a6f860e43e364619bccb174a1ac7d0c9 |
| **retopologized horse** (by `hueeeee`) | Sketchfab | `CC Attribution (CC-BY 4.0)` — Commercial Allowed w/ Credit | `34,922` faces, clean topology backup (`1` anim) | https://sketchfab.com/3d-models/retopologized-horse-6cb836a5972e446fa1902cb2683c676a |
| **Armored / Saddled Horse Search** | Fab (Epic Games) | `Fab Standard License` — Verify individual listing terms before export | Search target if pre-armored white/gold barding is preferred over custom Blender armor | https://www.fab.com/search?q=rigged+animated+horse+standard+license |

### 4.2 Royal Luxury Castle & Courtyard Interiors

| Asset | Source | Verified License | Specs & Integration Role | URL |
| :--- | :--- | :--- | :--- | :--- |
| **Fénis Castle** (by `jmch`) | Sketchfab | `CC Attribution (CC-BY 4.0)` — Commercial Allowed w/ Credit | `922,176` faces (decimate to LOD tiers) — multi-tower castle exterior silhouette | https://sketchfab.com/3d-models/fenis-castle-7c4e3bf96e7641b9987dde856547c3c3 |
| **Fantastic Castle** (by `lepkarepka14`) | Sketchfab | `CC Attribution (CC-BY 4.0)` — Commercial Allowed w/ Credit | `53,724` faces — web-friendly intact castle towers & keep | https://sketchfab.com/3d-models/fantastic-castle-08a018e4e7b3486dbec7b0341be3aeb4 |
| **Large Castle Door** & **Large Iron Gate** | Poly Haven | `CC0 1.0 Public Domain` | `12,640` polys / `38,140` polys (`large_iron_gate`), native glTF | https://polyhaven.com/a/large_castle_door |
| **Medieval Fountain Empty** (by `wolfgar74`) | Sketchfab | `CC Attribution (CC-BY 4.0)` — Commercial Allowed w/ Credit | `4,540` faces — royal courtyard water centerpiece | https://sketchfab.com/3d-models/medieval-fountain-empty-free-952a9c257db641229902c36abb97e8bc |
| **Gothic Statue**, **Horse Statue 01**, **Marble Bust 01** + **Knight Statue** (`ddemon26`) | Poly Haven + Sketchfab | `CC0 1.0` (Poly Haven) / `CC-BY 4.0` (`Knight Statue`) | `17k–27k` polys (PH), `837` faces (Knight) — courtyard & gallery sculptures | https://polyhaven.com/a/gothic_statue |
| **Throne Room Challenge Pack** (`tuturu`) + **Throne** (`Folkeir`) + **Chandelier 01**, **Lantern Chandelier 01**, **Lantern 01**, **GothicCabinet 01**, **Wooden Table 02**, **Round Wooden Table 01**, **Treasure Chest** | Sketchfab + Poly Haven | `CC-BY 4.0` (Sketchfab) / `CC0 1.0` (Poly Haven) | `31.7k` Throne Room, `11.5k` Throne, `196–103k` Poly Haven hero props (decimate `treasure_chest`) | https://sketchfab.com/3d-models/throne-room-medieval-fantasy-challenge-6b9bd21610d4465d872bfcfe176e98e1 |
| **Marble 01**, **Medieval Blocks 03**, **Floor Tiles 06**, **Oak Veneer 01**, **Marble012/016/021**, **PavingStones138/141/150/151** | Poly Haven + ambientCG | `CC0 1.0 Public Domain` | `1K–4K` seamless PBR sets (Albedo, Normal, Roughness, AO) | https://polyhaven.com/a/marble_01 |

### 4.3 Ancient Forgotten Castle, Bridges & Natural Environment

| Asset | Source | Verified License | Specs & Integration Role | URL |
| :--- | :--- | :--- | :--- | :--- |
| **Modular Fort 01** (native `smugglers_cove` glTF) | Poly Haven | `CC0 1.0 Public Domain` | `28,218` polys — parapets & weathered masonry matching `montaigle_ruins` | https://polyhaven.com/a/modular_fort_01 |
| **Two Medieval Towers & Arch Bridge** (`Sereib`) + **Ruined Tower** (`Cianon`) | Sketchfab | `CC Attribution (CC-BY 4.0)` — Commercial Allowed w/ Credit | `273,684` faces (decimate Bridge) + `1,666` faces (`Ruined Tower`) | https://sketchfab.com/3d-models/two-medieval-towers-and-an-arch-bridge-34b6ec56138540ae9a88d3b1462156cc |
| **Tiles130**, **Brick Moss 001**, **Castle Brick 02 Red**, **Rustic Stone Wall 02**, **Stone Brick Wall 001**, **Rock064**, **Ground068** | ambientCG + Poly Haven | `CC0 1.0 Public Domain` | `1K–4K` cracked castle floor slabs, mossy masonry & cavern rock PBRs | https://ambientcg.com/view?id=Tiles130 |
| **Cave LP (9k)** (`FredDrabble`) + **Realistic Cave 2.0** (`Valsev`) | Sketchfab | `CC Attribution (CC-BY 4.0)` — Commercial Allowed w/ Credit | `18,373` / `9,144` faces — enclosed walkable cave shell geometry | https://sketchfab.com/3d-models/cave-lp-9k-free-download-819687653df14a4a9acb267212093d1a |
| **Mountainside** + **Blue Grotto / Belfast Sunset `.hdr` Skies** | Poly Haven | `CC0 1.0 Public Domain` | `287,755` polys raw -> decimate `~12k`; native `.hdr` for `PMREMGenerator` | https://polyhaven.com/a/mountainside |
| **Flower Heliophila**, **Celandine 01**, **Dandelion 01** | Poly Haven | `CC0 1.0 Public Domain` | Individual glTFs (`324k`/`1.74M`/`64k` raw -> decimate `~1.5k` per meadow clump) | https://polyhaven.com/a/flower_heliophila |

---

## 5. Unified World Standards Before Scene Assembly

1. **Single Continuous Fantasy Realm:** Merge assets from `/public/models/forest/`, `/public/models/open-world/`, and approved external downloads into one seamless heightfield/world coordinate frame rather than four disconnected maps.
2. **Consistent Naming & Folders:** Store static props as `public/models/open-world/<slug>.glb`, external rigged horse as `public/models/nylarion-horse.glb`, shared environment textures under `public/assets/open-world/textures/`, and credit `CC-BY 4.0` Sketchfab creators in an attribution manifest/credits modal.
3. **WebGL Performance Envelope:** Keep `1K` diffuse/normal/roughness textures for environment props, preserve glTF `alphaCutoff` (never `alphaTest = 0` opaque silhouettes on leaves/vines), batch repeated foliage/rocks via `THREE.InstancedMesh` LOD tiers, and target `< 120` draw calls for smooth 60 FPS exploration.

