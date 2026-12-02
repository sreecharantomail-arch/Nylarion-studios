# Nylarion Studios — Open World Model Selection & Horse Preservation Report

**Phase Gate:** Completed prior to acquiring castle packs, enhancing the existing horse, or extending the continuous world loader (`docs/MODEL_SELECTION_REPORT.md`).

---

## 1. Existing Hero Horse — Strict Preservation & Enhancement Plan

Per studio direction, **no external horse replacement (`henry_7` Sketchfab or otherwise) is imported.** The existing Tripo mesh (`public/models/legendary-horse-source.fbx`, `196 KB`) and `20`-bone quadruped skeleton compiled in [`scripts/rig-horse-glb.py`](../scripts/rig-horse-glb.py) -> `public/models/nylarion-horse-preview.glb` (`5,609` verts, `9,500` tris, `20` bones, `9` clips: `Idle`, `Walk`, `Trot`, `Gallop`, `TurnLeft`, `TurnRight`, `Stop`, `Jump`, `Land`) are **100% preserved** (same character identity, mesh topology, bone hierarchy, WASD controller, and third-person anti-clip chase camera).

### In-Depth Enhancement Plan (Preserving Rig & Identity)
1. **Genuine UV Unwrapping + High-Resolution (`2048×1024`) PBR Texture Baking inside `scripts/rig-horse-glb.py`:**
   - Replace coarse flat vertex-color zone bleeding with deterministic anatomical UV coordinates + procedural 2K PBR maps (`Albedo`, `Normal`, `Roughness`, `Metalness`, `Emissive`) baked directly in Python (`numpy` + `Pillow`) into `public/models/nylarion-horse-preview.glb`:
     - **Coat:** Warm ivory-pearl equine coat with subtle muscle relief (shoulder blade, barrel ribcage, hindquarters), subtle coat hair grain, and `MeshPhysicalMaterial` velvet `sheen` in [`RiggedWhiteHorse.tsx`](../src/three/RiggedWhiteHorse.tsx).
     - **Face & Living Eyes:** Soft rose-taupe velvet muzzle & nostrils, tapered facial blaze, gilded brow-crest crown trim, plus separate glossy layered sclera/sapphire-amber iris/cornea specular eyeballs parented cleanly to `Head` (`node 5`) without changing the `20`-bone `EquineSkeleton` count.
     - **Mane & Tail:** Anisotropic gold-and-platinum flowing lock relief in normal & roughness maps instead of blocky flat yellow shading.
     - **Legs, Fetlocks & Hooves:** Sharp coronet separation into dark obsidian keratin hooves (`#232120`, low sheen, semi-gloss keratin roughness) beneath gleaming gold-trimmed greaves (`metalness: 0.9`, `roughness: 0.22`).
     - **Barding & Saddle:** Quilted midnight-sapphire cloth/leather diamond-stitched normal relief framed by raised 24K gold filigree trim.
2. **Skeletal Animation Quality Upgrade (`scripts/rig-horse-glb.py`):**
   - Increase animation keyframe density (`36–48` frames per gait loop with smooth Hermite/cubic weighting instead of coarse 12–24 steps).
   - Refine 4-beat `Walk`, 2-beat diagonal `Trot`, asymmetric 3-beat `Gallop` suspension lead with dynamic `Neck`/`Head` counterbalance and whiplike `TailBase`/`TailTip` lag, deeper foreleg tuck & hind coil in `Jump`, fetlock spring absorption in `Land`, and organic breathing/weight-shift in `Idle`.

---

## 2. Royal Luxury Castle Evaluation & Selection

### Candidates Inspected
| Candidate | Source & Author | Inspected Telemetry / Access | License | Verdict |
| :--- | :--- | :--- | :--- | :--- |
| **Fénis Castle** | Sketchfab (`jmch`, UID `7c4e3bf...`) | `922,176` faces / `461,040` verts, `0` anims; `/download` HTTP `401` (requires authenticated Sketchfab token) | `CC Attribution (CC-BY 4.0)` | **Rejected** — Excessive raw polygon count (`~18×` target web budget) + unnavigable exterior photogrammetry + credential-gated download |
| **Fantastic Castle** | Sketchfab (`lepkarepka14`, UID `08a018e...`) | `53,724` faces / `26,807` verts; `/download` HTTP `401` (requires authenticated Sketchfab token) | `CC Attribution (CC-BY 4.0)` | **Deferred (Optional Landmark)** — Balanced outer silhouette, but closed exterior shell (no enterable hall/courtyard) & login-gated `/download` |
| **Modular Royal Sunspire Palace + Poly Haven CC0 Suite** | **Selected Architecture** | Directly accessible CC0 glTF `1K` kits + inspected PBR sets (`marble_01`, `medieval_blocks_03`, `roof_slates_02`, `floor_tiles_06`) | `CC0 1.0 Public Domain` | **Selected** — Full ride-through gatehouse, courtyard marble fountain, terraced flower gardens, towers with conical slate/gold spires, and enterable Chandelier Throne Hall |

### Rationale for Modular Palace Selection
Per Section 2 (*"Select the best suitable model or combine appropriate modular architectural components"*), combining custom precision modular architectural masonry (tall pointed arches, grand balustrades, vaulted Throne Gallery, multi-tiered marble courtyard fountain with live water shaders, sapphire-gold spires) with decimated genuine **Poly Haven CC0** architectural & interior glTFs (`large_castle_door`, `large_iron_gate`, `gothic_statue`, `horse_statue_01`, `Chandelier_01`, `lantern_chandelier_01`, `GothicCabinet_01`, `round_wooden_table_01`, `brass_candleholders`, `brass_goblets`) lets players **ride across the threshold, inside the gatehouse, around the courtyard fountain, and straight into the lit throne room** at `< 120` draw calls and `60 FPS`.

---

## 3. Ancient Forgotten Castle Evaluation & Selection

### Candidates Inspected
| Candidate | Source & Author | Inspected Telemetry / Access | License | Verdict |
| :--- | :--- | :--- | :--- | :--- |
| **Poly Haven `modular_fort_01`** | Poly Haven (from `smugglers_cove`, native glTF 1K) | **Inspected directly (`28,218` tris total across `22` modular nodes):** `tower_round` (`4,772` tris, `12.7m` wide × `13.5m` tall), `wall_thin_gate_01` (`1,368` tris), `wall_thick_straight_01/02`, `wall_stairs_straight_01` (`1,196` tris), `wall_walkway_*`, `wall_thick_corner_*`; shared `1K` `wall` / `plaster` / `trim` PBR sets | `CC0 1.0 Public Domain` | **Selected Primary Base** — Game-ready polygon density, clean 22-node modular kit, verified commercial `CC0` license, walk-through gatehouse & courtyard scale |
| **Ruined Tower** | Sketchfab (`Cianon`, UID `a345f23...`) | `1,666` faces / `813` verts; `/download` HTTP `401` (requires authenticated Sketchfab token) | `CC Attribution (CC-BY 4.0)` | **Not Required / Deferred** — Low-poly `1.6k` single exterior shell + login-gated download; outclassed in silhouette & modular composability by `modular_fort_01` (`28.2k` tris) paired with `ancient_ruins_01/02/03.glb` |

### Selected Ancient Citadel Assembly
Combine modular GLBs extracted directly from **`modular_fort_01` (`CC0`)** (`ancient_fort_tower.glb`, `ancient_fort_gate.glb`, `ancient_fort_wall_thick.glb`, `ancient_fort_wall_thin.glb`, `ancient_fort_stairs.glb`, `ancient_fort_corner.glb`) with our existing Montaigle ruins (`public/models/forest/ancient_ruins_01..03.glb`), rusted `large_iron_gate`, `stone_fire_pit` (`3,887` tris), `wooden_lantern_01` (`3,000` tris), climbing `ivy` alpha strips, `brick_moss_001` & `castle_brick_02_red` PBR maps, a ruined stone arch bridge spanning the northern gorge stream, overgrown sunken flagstones, and an enterable shadowed Crypt Sanctum beneath the main broken keep.

---

## 4. Required Supporting Assets & Web Optimization Targets

All external downloads below were verified via `api.polyhaven.com/files/<id>` (`1K` glTF & PBR JPEG/PNG, zero UE5 `.uasset` conversion needed):

| Asset Slug | Source | Raw Tris | Target Web Budget | Purpose & World Placement |
| :--- | :--- | ---: | ---: | :--- |
| `modular_fort_01` (modular subsets) | Poly Haven (`CC0`) | 28,218 (total) | Keep modular (`400–4,800` tris/piece) | Ancient Forgotten Citadel walls, round broken keep, gatehouse, parapet stairs |
| `large_castle_door` | Poly Haven (`CC0`) | 12,640 | Decimate `~4,800` tris | Open double oak doors at Royal Gatehouse & Throne Gallery entrance |
| `large_iron_gate` | Poly Haven (`CC0`) | 38,140 | Decimate `~6,200` tris | Royal courtyard portcullis + weathered iron gatehouse leaf at Ancient Citadel |
| `gothic_statue` | Poly Haven (`CC0`) | 27,739 | Decimate `~5,800` tris | Courtyard plinth guardians & royal colonnade sculptures |
| `horse_statue_01` | Poly Haven (`CC0`) | 22,388 | Decimate `~4,800` tris (`~8.5×` scale) | Monumental white-marble equine centerpiece sculpture in Royal Plaza |
| `Chandelier_01` | Poly Haven (`CC0`) | 26,860 | Decimate `~5,800` tris | Vaulted Royal Throne Gallery suspended golden chandeliers |
| `lantern_chandelier_01` | Poly Haven (`CC0`) | 5,971 | Keep as-is (`5,971` tris) | Gatehouse archway & Ancient Citadel hanging iron lantern |
| `GothicCabinet_01` | Poly Haven (`CC0`) | 12,170 | Decimate `~4,200` tris | Royal Throne Gallery carved reliquary cabinets |
| `round_wooden_table_01` | Poly Haven (`CC0`) | 8,640 | Decimate `~2,600` tris | Royal War/Council Alcove & Ancient Ruins dusty artifact table |
| `brass_candleholders` | Poly Haven (`CC0`) | 41,936 | Extract hero holder `~4,000` tris | Lit Royal Banquet / Throne Altar taper candles |
| `brass_goblets` | Poly Haven (`CC0`) | 9,600 | Extract goblet set `~2,200` tris | Royal Council table accents |
| `wooden_lantern_01` | Poly Haven (`CC0`) | 8,321 | Decimate `~3,000` tris | Bridge pillars, ancient stair landings, royal garden path posts |
| `stone_fire_pit` | Poly Haven (`CC0`) | 3,887 | Keep as-is (`3,887` tris) | Ancient Citadel courtyard & Crypt braziers |
| `flower_empodium` + `flower_ursinia` | Poly Haven (`CC0`) | 3,053 / 24,933 | `3,053` / decimate `~2,800` tris | Royal palace rose/floral beds & sunny meadow carpets |
| `mountainside` | Poly Haven (`CC0`) | 153,472 | Decimate `~8,500` tris | Distant alpine horizon ridges behind both citadels |
| **PBR Material Sets (`1K`)** | Poly Haven (`CC0`) | — | `1024×1024` JPG | `marble_01`, `medieval_blocks_03`, `floor_tiles_06`, `roof_slates_02`, `brick_moss_001`, `castle_brick_02_red` |

### Quality & Optimization Standards
- **Format:** Binary `.glb` (`1K` sRGB Diffuse + Linear Normal + Metalness/Roughness/AO ORM packed or split channels), zero raw `.uasset`/`.umap` files.
- **Mesh Optimization:** Weld seam vertices for smooth normals without cracks, preserve continuous UV borders, decimate high-poly scans (`mountainside`, `brass_candleholders`, `large_iron_gate`) cleanly via quadratic/vertex-grid decimation to `< 7,000` tris per prop.
- **Scale & Origin:** Unified glTF Y-up meters (`y = 0` grounded base on props/furniture, negative sink bias on exterior masonry/cliffs so slopes never show floating bases).
- **WebGL Batching:** Use `THREE.InstancedMesh` for repeated castle modular segments, lanterns, statues, garden flora, and forest rings so total frame draw calls remain low across `low`/`medium`/`high` quality presets.

---

## 5. Licence & Attribution Status

- Every downloaded asset in this build phase (`modular_fort_01`, all Poly Haven architectural props, and all Poly Haven PBR material sets) carries a **verified `CC0 1.0 Public Domain`** license allowing commercial, derivative, and web distribution without restrictive terms.
- `Fantastic Castle`, `Fénis Castle`, and `Ruined Tower` (`CC-BY 4.0`) remain **external optional enhancements** requiring both authenticated Sketchfab download by the studio owner and attribution lines in [`docs/OPEN_WORLD_ASSET_INVENTORY.md`](./OPEN_WORLD_ASSET_INVENTORY.md) if ever imported later; they are NOT bundled in the unauthenticated build.
- **All `CC-BY-NC*` assets remain strictly excluded.**

---

## 6. Remaining Missing Assets (Handled Procedurally & Modularly)
1. **Gilded Royal Throne Seat & Gothic Palace Shell Spires:** Poly Haven provides Gothic beds/cabinets/tables (`GothicCabinet_01`, `round_wooden_table_01`) and brass candelabra, while lacking a carved velvet royal throne or tall conical gilded palace roof spires — **resolved via high-detail procedural marble/slate/gold architectural glTF/mesh assemblies textured with Poly Haven `marble_01`, `roof_slates_02`, and `medieval_blocks_03` PBR maps**.
2. **Ruined Stone Arch Bridge & Palace Tiered Fountain:** **Resolved via bespoke modular masonry meshes** mapped with Poly Haven `medieval_blocks_03`, `brick_moss_001`, `marble_01`, and driven by [`WaterSystem.tsx`](../src/three/forest/WaterSystem.tsx) live GLSL water ripples.
3. **Navigable Continuous World Boundaries:** Current `forestTerrain.ts` bounds (`X ∈ [-40, 40], Z ∈ [-93, 38]`) are expanded seamlessly to **`X ∈ [-68, 68], Z ∈ [-134, 46]`** so both citadels live inside the exact same explorable forest world (Royal Castle on the Sunlit Eastern Highland Promenade; Ancient Forgotten Castle beyond the Northern Ruined Bridge), while preserving Chapters I–V and Explore Mode verbatim.

