# Nylarion Studios — Spherical Planet Asset Manifest

Central manifest tracking every 3D model, PBR texture material set, reused local forest/castle asset, raw-to-optimized triangle budget, and commercial license verification for the Nylarion Spherical Fantasy Planet (`/planet`).

- **Newly Built Planet GLBs (`public/models/planet/`):** `21` GLBs (`8.18 MB` including shared `512px` textures)
- **Newly Built Biome PBR Texture Sets (`public/assets/planet/textures/`):** `9` PBR sets (`1.16 MB`, `512×512` JPEG)
- **Commercial License Compliance:** `100% CC0 1.0 Public Domain` (`Poly Haven` & `AmbientCG`). Zero `CC-BY-NC*` or credential-bypassed assets.

## 1. Acquired & Adapted Spherical Planet GLB Models

| GLB File | Biome Role | Source & License | Raw Tris | Exported Tris | Size (KB) | Dimensions (`W × H × D` m) |
| :--- | :--- | :--- | ---: | ---: | ---: | :--- |
| `desert_quiver_tree.glb` | Desert Continent | Poly Haven quiver_tree_01 (`CC0 1.0 Public Domain`) | 150,124 | 1,987 | 200.7 | `1.5 × 3.63 × 1.26` |
| `desert_sandstone_cliff.glb` | Desert Continent | Poly Haven namaqualand_cliff_01 (`CC0 1.0 Public Domain`) | 94,369 | 2,223 | 223.0 | `7.12 × 3.62 × 3.34` |
| `desert_boulder.glb` | Desert Continent | Poly Haven namaqualand_boulders_01 (`CC0 1.0 Public Domain`) | 24,792 | 1,322 | 133.3 | `1.49 × 0.86 × 2.64` |
| `desert_scrub_bush.glb` | Desert Continent | Poly Haven othonna_cerarioides (`CC0 1.0 Public Domain`) | 29,175 | 990 | 101.2 | `1.24 × 2.3 × 1.32` |
| `desert_dry_bush.glb` | Desert Continent | Poly Haven wild_rooibos_bush (`CC0 1.0 Public Domain`) | 13,151 | 961 | 99.4 | `0.79 × 0.59 × 0.99` |
| `oasis_palm_canopy.glb` | Desert Oasis / Coast | Poly Haven pachira_aquatica_01 (`CC0 1.0 Public Domain`) | 23,167 | 2,067 | 208.7 | `1.35 × 2.4 × 1.17` |
| `coastal_island_tree.glb` | Ocean & Coastal | Poly Haven island_tree_02 (`CC0 1.0 Public Domain`) | 1,072,213 | 2,032 | 206.3 | `4.79 × 4.13 × 4.82` |
| `tropical_shore_fern.glb` | Ocean & Coastal / Oasis | Poly Haven calathea_orbifolia_01 (`CC0 1.0 Public Domain`) | 3,446 | 1,053 | 106.5 | `0.53 × 0.46 × 0.68` |
| `ocean_coastal_cliff.glb` | Ocean & Coastal | Poly Haven coastal_cliff_01 (`CC0 1.0 Public Domain`) | 461,824 | 2,187 | 219.4 | `17.13 × 2.4 × 1.66` |
| `ocean_cliff_arch.glb` | Ocean & Coastal | Poly Haven coastal_cliff_02 (`CC0 1.0 Public Domain`) | 943,284 | 2,254 | 226.1 | `11.26 × 2.41 × 2.08` |
| `coastal_reef_shelf.glb` | Ocean & Coastal | Poly Haven coast_line_01 (`CC0 1.0 Public Domain`) | 539,491 | 1,762 | 177.1 | `11.98 × 1.22 × 8.48` |
| `underwater_reef_rock.glb` | Ocean & Coastal | Poly Haven coast_rocks_02 (`CC0 1.0 Public Domain`) | 1,260,423 | 1,422 | 143.2 | `9.84 × 0.85 × 10.25` |
| `coral_shell_relic.glb` | Ocean & Coastal | Poly Haven lambis_shell (`CC0 1.0 Public Domain`) | 12,498 | 850 | 86.2 | `0.61 × 0.21 × 0.32` |
| `mountain_boulder_09.glb` | Mountains & Frozen | Poly Haven rock_09 (`CC0 1.0 Public Domain`) | 12,416 | 1,414 | 142.4 | `1.36 × 0.6 × 3.13` |
| `harbor_wooden_pier.glb` | Ocean & Coastal | Poly Haven modular_wooden_pier (`CC0 1.0 Public Domain`) | 23,280 | 1,408 | 143.0 | `1.75 × 3.03 × 2.51` |
| `royal_harbor_ship.glb` | Ocean & Coastal | Poly Haven ship_pinnace (`CC0 1.0 Public Domain`) | 168,317 | 2,728 | 280.4 | `1.43 × 5.19 × 6.2` |
| `snow_pine_tree.glb` | Frozen Continent | Derived locally from pine_forest/pine_hero_01.glb + Poly Haven snow_02 (`CC0 1.0 Public Domain`) | 2,967 | 2,967 | 298.0 | `6.53 × 15.04 × 6.31` |
| `glacier_ice_spire.glb` | Frozen Continent | Sculpted from Poly Haven rock_07 + AmbientCG Ice003 PBR (`CC0 1.0 Public Domain`) | 2,556 | 3,408 | 340.9 | `3.78 × 3.75 × 3.85` |
| `coral_reef_cluster.glb` | Ocean & Coastal | Sculpted from Poly Haven rock_09 + coral_ground_02 PBR (`CC0 1.0 Public Domain`) | 2,280 | 2,280 | 228.6 | `4.08 × 1.16 × 3.31` |
| `mountain_crag_07.glb` | Mountains & Frozen | Sculpted multi-lobe outcrop from Poly Haven rock_07 (`CC0 1.0 Public Domain`) | 1,584 | 1,584 | 159.3 | `4.46 × 3.33 × 4.03` |
| `desert_sandstone_ruin.glb` | Desert Continent | Poly Haven modular_fort_01 gate geometry + red_sandstone_wall PBR (`CC0 1.0 Public Domain`) | 1,368 | 790 | 80.2 | `6.08 × 7.06 × 2.19` |

## 2. Downloaded CC0 Biome PBR Texture Sets (`public/assets/planet/textures/`)

| Prefix | Source | License | Maps Packed | Biome Role |
| :--- | :--- | :--- | :--- | :--- |
| `desert_sand_*` | AmbientCG `Ground093C` | `CC0 1.0` | `diff`, `nor`, `rough` | Wind-rippled golden desert dunes & flats |
| `desert_rock_*` | AmbientCG `Rock029` | `CC0 1.0` | `diff`, `nor`, `rough` | Eroded orange desert sandstone cliffs |
| `red_sand_*` | Poly Haven `red_sand` | `CC0 1.0` | `diff`, `nor`, `rough` | Deep ochre dune basins & canyon trails |
| `red_sandstone_wall_*` | Poly Haven `red_sandstone_wall` | `CC0 1.0` | `diff`, `nor`, `rough` | Desert sandstone temple & ruin masonry |
| `snow_02_*` | Poly Haven `snow_02` | `CC0 1.0` | `diff`, `nor`, `rough` | Soft arctic plateau snow & snow-dusted pines |
| `snow_dunes_*` | AmbientCG `Snow008A` | `CC0 1.0` | `diff`, `nor`, `rough` | Polar wind-sculpted snow drifts |
| `glacier_ice_*` | AmbientCG `Ice003` | `CC0 1.0` | `diff`, `nor`, `rough` | Fractured glacial ice peaks, cliffs & frozen lakes |
| `coast_sand_01_*` | Poly Haven `coast_sand_01` | `CC0 1.0` | `diff`, `nor`, `rough` | Wet tropical/temperate beach sand |
| `coral_ground_02_*` | Poly Haven `coral_ground_02` | `CC0 1.0` | `diff`, `nor`, `rough` | Shallow coral seabed & tropical reef mounds |

## 3. Reused Existing Repository Assets (No Duplicate Downloads)

- **Hero White-and-Gold Horse (`20`-bone `EquineSkeleton`, 9 animations):** `public/models/nylarion-horse-preview.glb` (`9,500` tris, `2,073.9 KB`, `768×768` PBR maps).
- **Forest & Alpine Core (`public/models/forest/`):** `pine_hero_01.glb`, `fir_hero_01.glb`, `jacaranda_tree.glb`, `fern_cluster_01.glb`, `grass_tuft_meadow.glb`, `shrub_flower.glb`, plus terrain textures in `public/assets/forest/textures/`.
- **Mountains, Caves & Castle Kits (`public/models/open-world/` & `public/models/castles/`):** `alpine_mountainside.glb`, `cavern_cliff_rock.glb`, `dark_boulder_01.glb`, `moss_boulder_03.glb`, `ancient_root_arch.glb`, `fort_tower_round.glb`, `fort_gate_wall.glb`, `fort_wall_ruined.glb`, `royal_horse_statue.glb`, `royal_gothic_statue.glb`, `ancient_ruins_01/02/03.glb`.

## 4. External Source Discovery Notes

- **Poly Haven (`polyhaven.com`):** Verified native `1K` glTF & PBR JSON endpoints (`CC0 1.0`); used directly for missing desert, mountain, and coastal/harbor assets.
- **AmbientCG (`ambientcg.com`):** Verified native `1K-JPG` ZIP downloads (`CC0 1.0`); used for glacier ice, wind-blown snow dunes, desert dunes, and canyon sandstone.
- **Quaternius (`quaternius.com`):** Verified `CC0` Google Drive pack links; stylized low-poly aesthetic deferred in favor of photorealistic Poly Haven/AmbientCG PBR scans.
- **Sketchfab (`sketchfab.com`) & Fab (`fab.com`):** Inspected without bypassing credentials; unauthenticated Sketchfab `/download` endpoints return `HTTP 401`, so zero credential-gated or `CC-BY-NC*` models were bundled.

---

## Stage 2 Wildlife GLB Models (`public/models/wildlife/*.glb`)

All 22 wildlife models below were verified visually in headless Chromium + checked against upstream license declarations (`CC0 1.0 Public Domain`).

| File | Asset ID | Source Collection | License | Size |
| :--- | :--- | :--- | :--- | ---: |
| `deer.glb` | `deer` | Quaternius Ultimate Animated Animal Pack | CC0 1.0 | 646.6 KB |
| `stag.glb` | `stag` | Quaternius Ultimate Animated Animal Pack | CC0 1.0 | 669.1 KB |
| `fox.glb` | `fox` | Quaternius Ultimate Animated Animal Pack | CC0 1.0 | 576.3 KB |
| `wolf.glb` | `wolf` | Quaternius Ultimate Animated Animal Pack | CC0 1.0 | 594.4 KB |
| `alpaca.glb` | `alpaca` | Quaternius Ultimate Animated Animal Pack | CC0 1.0 | 632.3 KB |
| `rabbit.glb` | `rabbit` | OpenGameArt Rabbit (Snabisch) | CC0 1.0 | 990.5 KB |
| `bird.glb` | `bird` | OpenGameArt 5 Low Poly Animals (styno333) | CC0 1.0 | 30.5 KB |
| `eagle.glb` | `eagle` | OpenGameArt Animated Low-Poly Eagle (HR78) | CC0 1.0 | 196.0 KB |
| `raven.glb` | `raven` | OpenGameArt Raven | CC0 1.0 | 146.9 KB |
| `owl.glb` | `owl` | Polygonal Mind MomusPark (`Owl.glb`) | CC0 1.0 | 903.9 KB |
| `butterfly.glb` | `butterfly` | OpenGameArt Butterfly Animated (Zuxal) | CC0 1.0 | 75.6 KB |
| `bee.glb` | `bee` | Quaternius Platformer Pack (`Bee.glb`) | CC0 1.0 | 188.7 KB |
| `crab.glb` | `crab` | Quaternius Platformer Pack (`Crab.glb`) | CC0 1.0 | 214.3 KB |
| `dolphin.glb` | `dolphin` | Quaternius Animated Fish Pack (`Dolphin.glb`) | CC0 1.0 | 59.0 KB |
| `fish.glb` | `fish` | Quaternius Animated Fish Pack (`Fish1.glb`) | CC0 1.0 | 68.6 KB |
| `manta.glb` | `manta` | Quaternius Animated Fish Pack (`Manta_ray.glb`) | CC0 1.0 | 99.4 KB |
| `whale.glb` | `whale` | Quaternius Animated Fish Pack (`Whale.glb`) | CC0 1.0 | 67.2 KB |
| `snake.glb` | `snake` | Quaternius Easy Enemy Pack (`Snake.glb`) | CC0 1.0 | 211.6 KB |
| `frog.glb` | `frog` | Quaternius Easy Enemy Pack (`Frog.glb`) | CC0 1.0 | 573.6 KB |
| `mountain_lynx.glb` | `mountain_lynx` | Polygonal Mind MomusPark (`MountainLion.glb`) | CC0 1.0 | 1058.1 KB |
| `polar_bear.glb` | `polar_bear` | OpenGameArt White Bear Low-Poly | CC0 1.0 | 48.3 KB |
| `penguin.glb` | `penguin` | OpenGameArt Penguin Low-Poly | CC0 1.0 | 14.9 KB |

### Documented CC0 Asset Inspection Rejections & Gaps (Stage 2)

- **Rejected Broken / Corrupted Candidates:** OpenGameArt `oryx.glb` (fragmented mesh shreds), `flying-squirrel` (untextured glider sheet), `armadillo.glb`, `sheep_oga.glb`, and `croc_oga.glb` failed Chromium visual/geometry checks and were removed prior to bundling.
- **Rejected Non-Commercial Candidates:** Ro.Me bird candidates (`Flamingo`, `Stork`, `Parrot`) were rejected because license terms did not match pure `CC0 1.0 Public Domain`.
- **Open True-Species CC0 Gaps:**
  1. **True Desert Lizard GLB:** No clean standalone CC0 low-poly lizard passed inspection; Quaternius `snake.glb` (Dune Viper) + `frog.glb` (Oasis Lagoon Frog) cover desert reptile/amphibian niches meanwhile.
  2. **True Forest Squirrel GLB:** Candidate flying-squirrel sheet failed geometry/texture checks; `forest_rabbit`, `forest_fox`, `forest_deer`, `forest_stag`, `forest_songbird`, `forest_butterfly`, and `forest_bee` populate Emerald Forest instead.
  3. **True Horned Mountain Goat GLB:** Candidate `oryx.glb` failed geometry checks; Quaternius `alpaca.glb` (`mountain_goat` Highland Cliff Grazer) + `mountain_lynx.glb` + `eagle.glb` + `raven.glb` populate Highland Peaks meanwhile.

---

## Stage 3D Explorer Character GLB (`public/models/knight_explorer.glb`)

Verified in Chromium alongside the preserved Nylarion horse (`steedScale = 1.05`).

| File | Source Collection | License | Size | Rig & Verified Clips |
| :--- | :--- | :--- | ---: | :--- |
| `knight_explorer.glb` | Quaternius Animated Knight Pack (`single_knight_pack/KnightCharacter.glb`) | CC0 1.0 | 383.8 KB (`393,060 B`) | `31`-bone `HumanArmature`, `+Z` facing, grounded feet (`-0.003 m`), `Idle`, `Walking`, `Run`, `Jump`, `Roll`, `Idle_swordRight` (world scale `0.315` → `~1.74 m`) |


