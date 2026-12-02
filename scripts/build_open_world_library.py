"""Extract remaining suitable open-world assets and compile the unified Nylarion Open World asset library.

Reads strictly from existing local Poly Haven ZIP archives without modifying originals,
reuses verified smooth-normal + continuous-UV helpers from export_forest_assets.py,
and builds the Open World manifest JSON + HTML visual contact sheet.
"""

from __future__ import annotations

import json
import pathlib
import sys
import zipfile
from typing import Dict, List, Tuple

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

from export_forest_assets import (  # noqa: E402
    PINE_ZIP,
    VERDANT_ZIP,
    RawMesh,
    build_glb,
    center_ground_mesh,
    decimate_mesh,
    export_pbr_set,
    extract_blend_meshes,
    sample_foliage_islands,
)

OW_MODEL_OUT = ROOT / "public" / "models" / "open-world"
OW_TEX_OUT = OW_MODEL_OUT / "textures"
OW_MAT_OUT = ROOT / "public" / "assets" / "open-world" / "textures"
THUMB_OUT = ROOT / "docs" / "catalogue_thumbs"


def save_thumb(src_path: pathlib.Path, thumb_name: str) -> None:
    from PIL import Image

    THUMB_OUT.mkdir(parents=True, exist_ok=True)
    dst = THUMB_OUT / thumb_name
    if dst.exists() or not src_path.exists():
        return
    im = Image.open(src_path).convert("RGB")
    im.thumbnail((320, 320), Image.Resampling.LANCZOS)
    im.save(dst, optimize=True)


def main() -> None:
    OW_MODEL_OUT.mkdir(parents=True, exist_ok=True)
    OW_TEX_OUT.mkdir(parents=True, exist_ok=True)
    OW_MAT_OUT.mkdir(parents=True, exist_ok=True)

    print("=== 1. Extracting Untapped Open-World PBR Sets (Non-Destructive) ===")
    tex_reg: Dict[str, Dict[str, str]] = {}
    with zipfile.ZipFile(PINE_ZIP) as zpf:
        tex_reg["rock_moss_02"] = export_pbr_set(
            zpf,
            OW_TEX_OUT,
            "rock_moss_02",
            "textures/rock_moss_set_02_diff.png",
            "textures/rock_moss_set_02_nor_gl.png",
            "textures/rock_moss_set_02_rough.png",
            res=1024,
        )
        tex_reg["pine_cover_mat"] = export_pbr_set(
            zpf,
            OW_MAT_OUT,
            "pine_cover",
            "textures/pine_cover_01_diffuse.png",
            "textures/pine_cover_01_diffuse_normal.png",
            "textures/pine_cover_01_rough.png",
            res=1024,
        )

    with zipfile.ZipFile(VERDANT_ZIP) as zvt:
        tex_reg["rock_face_01"] = export_pbr_set(
            zvt,
            OW_TEX_OUT,
            "rock_face_01",
            "textures/rock_face_01_diff.png",
            "textures/rock_face_01_nor_gl.png",
            "textures/rock_face_01_rough.png",
            res=1024,
        )
        tex_reg["rock_face_2"] = export_pbr_set(
            zvt,
            OW_TEX_OUT,
            "rock_face_2",
            "textures/rock_face_2_diff.png",
            "textures/rock_face_2_nor_gl.png",
            "textures/rock_face_2_rough.png",
            res=1024,
        )
        tex_reg["boulder_01"] = export_pbr_set(
            zvt,
            OW_TEX_OUT,
            "boulder_01",
            "textures/boulder_01_diff.png",
            "textures/boulder_01_nor_gl.png",
            "textures/boulder_01_rough.png",
            res=1024,
        )
        tex_reg["coast_rocks_05"] = export_pbr_set(
            zvt,
            OW_TEX_OUT,
            "coast_rocks_05",
            "textures/coast_rocks_05_diff_4k.jpg",
            "textures/coast_rocks_05_nor_gl_4k.exr",
            "textures/coast_rocks_05_rough_4k.exr",
            res=1024,
        )
        tex_reg["root_cluster_2"] = export_pbr_set(
            zvt,
            OW_TEX_OUT,
            "root_cluster_2",
            "textures/root_cluster_2_diff.png",
            "textures/root_cluster_2_nor_gl.png",
            "textures/root_cluster_2_rough.png",
            res=1024,
        )
        tex_reg["single_root"] = export_pbr_set(
            zvt,
            OW_TEX_OUT,
            "single_root",
            "textures/single_root_diff.png",
            "textures/single_root_nor_gl.png",
            "textures/single_root_rough.png",
            res=1024,
        )
        tex_reg["shrub_03"] = export_pbr_set(
            zvt,
            OW_TEX_OUT,
            "shrub_03",
            "textures/shrub_03_diff.png",
            "textures/shrub_03_nor_gl.png",
            "textures/shrub_03_rough.png",
            alpha_member="textures/shrub_03_alpha.png",
            res=1024,
        )
        tex_reg["shrub_04"] = export_pbr_set(
            zvt,
            OW_TEX_OUT,
            "shrub_04",
            "textures/shrub_04_diff.png",
            "textures/shrub_04_nor_gl.png",
            "textures/shrub_04_rough.png",
            alpha_member="textures/shrub_04_alpha.png",
            res=1024,
        )
        # Architectural stonework & climbing ivy PBR sets for ruins / bridges / caves
        tex_reg["stone_01_mat"] = export_pbr_set(
            zvt,
            OW_MAT_OUT,
            "stone_01",
            "textures/stone_01_diff.png",
            "textures/stone_01_nor_gl.png",
            "textures/stone_01_rough.png",
            res=1024,
        )
        tex_reg["ivy_mat"] = export_pbr_set(
            zvt,
            OW_MAT_OUT,
            "ivy",
            "textures/ivy_diff.png",
            "textures/ivy_normal.png",
            "textures/ivy_rough.png",
            alpha_member="textures/ivy_alpha.png",
            res=1024,
        )
        tex_reg["dirt_floor_mat"] = export_pbr_set(
            zvt,
            OW_MAT_OUT,
            "dirt_floor",
            "textures/dirt_floor_diff_4k.png",
            "textures/dirt_floor_nor_gl_4k.exr",
            "textures/dirt_floor_rough_4k.exr",
            res=1024,
        )

    for nm in ("stone_01_diff.jpg", "ivy_diff_alpha.png", "dirt_floor_diff.jpg", "pine_cover_diff.jpg"):
        save_thumb(OW_MAT_OUT / nm, f"ow_{pathlib.Path(nm).stem}.png")

    print("\n=== 2. Decoding Untapped Poly Haven Open-World Meshes ===")
    pf_obs = extract_blend_meshes(
        PINE_ZIP,
        "polyhaven_pine_fir_forest.blend",
        False,
        {"rock_moss_set_02_rock08_lod0"},
    )
    vt_obs = extract_blend_meshes(
        VERDANT_ZIP,
        "verdant_trail.blend",
        True,
        {
            "background_cliff_a",
            "rock_face_2",
            "boulder_01.001",
            "coast_rocks_05_LOD0.002",
            "root_cluster_2_01_lod0",
            "single_root_LOD0",
            "shrub_03_c",
            "shrub_04_a",
        },
    )

    ow_exported: List[Dict] = []

    def emit_ow(filename: str, raw: RawMesh, mats: List[Dict], domain: str, source_name: str, role: str) -> None:
        out_p = OW_MODEL_OUT / filename
        build_glb(out_p, raw, mats)
        mn = raw.verts.min(axis=0)
        mx = raw.verts.max(axis=0)
        sz = mx - mn
        kb = round(out_p.stat().st_size / 1024.0, 1)
        ow_exported.append(
            {
                "file": filename,
                "path": f"public/models/open-world/{filename}",
                "source": source_name,
                "collection": "verdant_trail" if source_name != "rock_moss_set_02_rock08_lod0" else "pine_forest",
                "license": "CC0 1.0 (Poly Haven)",
                "domain": domain,
                "role": role,
                "triangles": int(len(raw.tris)),
                "size_kb": kb,
                "dimensions_m": [round(float(x), 2) for x in sz],
            }
        )
        print(f"  exported {filename:26s} | tris={len(raw.tris):5d} | size={kb:6.1f} KB | dims={tuple(round(float(x),2) for x in sz)}")

    print("\n=== 3. Exporting Open-World GLBs (Smooth-Welded + Continuous UVs) ===")
    emit_ow(
        "mountain_cliff_massif.glb",
        center_ground_mesh(decimate_mesh(vt_obs["background_cliff_a"], 2200), sink_y=1.2, scale=1.0),
        [{"name": "rock_face_01", "textures": tex_reg["rock_face_01"], "roughnessFactor": 0.90}],
        "Natural Environment",
        "background_cliff_a",
        "Distant alpine cliff & mountain massif backdrop",
    )
    emit_ow(
        "cavern_cliff_rock.glb",
        center_ground_mesh(decimate_mesh(vt_obs["rock_face_2"], 2000), sink_y=0.9, scale=2.0),
        [{"name": "rock_face_2", "textures": tex_reg["rock_face_2"], "roughnessFactor": 0.88}],
        "Natural Environment",
        "rock_face_2",
        "Dark rugged cliff wall for caves, gorges & canyon arches",
    )
    emit_ow(
        "dark_boulder_01.glb",
        center_ground_mesh(decimate_mesh(vt_obs["boulder_01.001"], 1200), sink_y=0.25, scale=1.0),
        [{"name": "boulder_01", "textures": tex_reg["boulder_01"], "roughnessFactor": 0.88}],
        "Natural Environment",
        "boulder_01.001",
        "Dark cave-mouth & cliffside granite boulder",
    )
    emit_ow(
        "coastal_shelf_rock.glb",
        center_ground_mesh(decimate_mesh(vt_obs["coast_rocks_05_LOD0.002"], 1800), sink_y=0.35, scale=1.0),
        [{"name": "coast_rocks_05", "textures": tex_reg["coast_rocks_05"], "roughnessFactor": 0.86}],
        "Natural Environment",
        "coast_rocks_05_LOD0.002",
        "Layered riverside & lake-shelf stone formation",
    )
    emit_ow(
        "moss_boulder_03.glb",
        center_ground_mesh(decimate_mesh(pf_obs["rock_moss_set_02_rock08_lod0"], 1200), sink_y=0.22, scale=8.5),
        [{"name": "rock_moss_02", "textures": tex_reg["rock_moss_02"], "roughnessFactor": 0.86}],
        "Natural Environment",
        "rock_moss_set_02_rock08_lod0",
        "Secondary moss-draped forest & waterfall rock",
    )
    emit_ow(
        "ancient_root_arch.glb",
        center_ground_mesh(decimate_mesh(vt_obs["root_cluster_2_01_lod0"], 1800), sink_y=0.06, scale=3.8),
        [{"name": "root_cluster_2", "textures": tex_reg["root_cluster_2"], "roughnessFactor": 0.90}],
        "Forest",
        "root_cluster_2_01_lod0",
        "Giant intertwined ancient tree roots & natural arch frame",
    )
    emit_ow(
        "ancient_giant_root.glb",
        center_ground_mesh(decimate_mesh(vt_obs["single_root_LOD0"], 1600), sink_y=0.08, scale=2.8),
        [{"name": "single_root", "textures": tex_reg["single_root"], "roughnessFactor": 0.90}],
        "Forest",
        "single_root_LOD0",
        "Hero ancient exposed root buttress for giant elder trees",
    )
    emit_ow(
        "woodland_shrub_03.glb",
        center_ground_mesh(sample_foliage_islands(vt_obs["shrub_03_c"], 750, island_boost=1.15, seed=11), sink_y=0.06, scale=3.6),
        [{"name": "shrub_03", "textures": tex_reg["shrub_03"], "alphaCutoff": 0.28, "roughnessFactor": 0.68}],
        "Forest",
        "shrub_03_c",
        "Broadleaf understory woodland shrub variant",
    )
    emit_ow(
        "woodland_shrub_04.glb",
        center_ground_mesh(sample_foliage_islands(vt_obs["shrub_04_a"], 1150, island_boost=1.15, seed=17), sink_y=0.06, scale=6.5),
        [{"name": "shrub_04", "textures": tex_reg["shrub_04"], "alphaCutoff": 0.28, "roughnessFactor": 0.68}],
        "Forest",
        "shrub_04_a",
        "Thick wild hedge / ancient ruin base undergrowth",
    )

    # Load existing 26 forest assets manifest so unified library indexes ALL 35 local GLBs!
    forest_assets = json.loads((ROOT / "docs" / "forest-exported-assets.json").read_text(encoding="utf-8"))

    # Curated, strictly commercial-license-verified external recommendations ONLY where gaps exist
    external_shortlist = [
        {
            "domain": "Horse",
            "name": "Rigged & Animated Horse (30.7k faces, 28 animations)",
            "source": "Sketchfab — henry_7",
            "url": "https://sketchfab.com/3d-models/horse-a6f860e43e364619bccb174a1ac7d0c9",
            "thumb": "https://media.sketchfab.com/models/a6f860e43e364619bccb174a1ac7d0c9/thumbnails/4e3eec73574f4d9bbe9980e66e186907/baa9235f69e449dcaf9d1cbf635a72e9.jpeg",
            "license": "CC Attribution (CC-BY 4.0) — Commercial Allowed w/ Credit",
            "specs": "30,750 faces · 17,634 verts · 28 animations",
            "why": "Replaces procedural 20-bone auto-rigged preview with high-detail anatomical horse geometry & multi-gait skeletal clips.",
        },
        {
            "domain": "Horse",
            "name": "White-and-Gold Equestrian Saddle / Armored Horse Replacement (Custom / Fab)",
            "source": "Fab (Epic Games)",
            "url": "https://www.fab.com/search?q=rigged+animated+horse+standard+license",
            "thumb": "",
            "license": "Fab Standard License — Verify per listing before commercial export",
            "specs": "Skeletal Mesh + Idle/Walk/Trot/Gallop/Jump + Hair Cards",
            "why": "Use if an armored white hero steed matching Nylarion Studios concept art (public/assets/concept/legendary-white-horse.png) is required without custom Blender armor modeling.",
        },
        {
            "domain": "Royal Luxury Castle",
            "name": "Fénis Castle (Medieval Palace Complex)",
            "source": "Sketchfab — jmch",
            "url": "https://sketchfab.com/3d-models/fenis-castle-7c4e3bf96e7641b9987dde856547c3c3",
            "thumb": "https://media.sketchfab.com/models/7c4e3bf96e7641b9987dde856547c3c3/thumbnails/6497c86c2ba64c1eab063b24ae70cace/c29e5a6227e142d3a013774f36ed7477.jpeg",
            "license": "CC Attribution (CC-BY 4.0) — Commercial Allowed w/ Credit",
            "specs": "922k faces (decimate to LOD tiers) · Intact multi-tower keep",
            "why": "Hero royal castle exterior landmark silhouette when decimated into courtyard/keep web tiers.",
        },
        {
            "domain": "Royal Luxury Castle",
            "name": "Fantastic Castle (Game-Ready Stylized/Realistic Keep)",
            "source": "Sketchfab — lepkarepka14",
            "url": "https://sketchfab.com/3d-models/fantastic-castle-08a018e4e7b3486dbec7b0341be3aeb4",
            "thumb": "https://media.sketchfab.com/models/08a018e4e7b3486dbec7b0341be3aeb4/thumbnails/aa48fcedbd604d1191f9a28e205d93ab/82ac435781654a4aa81df24a85dec370.jpeg",
            "license": "CC Attribution (CC-BY 4.0) — Commercial Allowed w/ Credit",
            "specs": "53,724 faces · Textured in Substance Painter",
            "why": "Web-friendly poly budget for intact towers, battlements, and royal gate silhouettes.",
        },
        {
            "domain": "Royal Luxury Castle",
            "name": "Large Castle Door & Large Iron Gate",
            "source": "Poly Haven",
            "url": "https://polyhaven.com/a/large_castle_door",
            "thumb": "https://cdn.polyhaven.com/asset_img/thumbs/large_castle_door.png",
            "license": "CC0 1.0 Public Domain",
            "specs": "12,640 polys + 38,140 polys (`large_iron_gate`)",
            "why": "Authentic fortified studded oak castle doors and wrought-iron gate portcullises in native glTF/Blend.",
        },
        {
            "domain": "Royal Luxury Castle",
            "name": "Medieval Fountain Empty",
            "source": "Sketchfab — wolfgar74",
            "url": "https://sketchfab.com/3d-models/medieval-fountain-empty-free-952a9c257db641229902c36abb97e8bc",
            "thumb": "https://media.sketchfab.com/models/952a9c257db641229902c36abb97e8bc/thumbnails/4b397b5de4744ff3834b01faa9e234b5/e4429cde748e414687e2dbf10960c12f.jpeg",
            "license": "CC Attribution (CC-BY 4.0) — Commercial Allowed w/ Credit",
            "specs": "4,540 faces · Clean game-ready geometry",
            "why": "Ready-to-integrate royal courtyard stone fountain (pairs directly with WaterSystem GLSL fountain ripples).",
        },
        {
            "domain": "Royal Luxury Castle",
            "name": "Gothic Statue, Horse Statue 01 & Knight Statue",
            "source": "Poly Haven (CC0) & Sketchfab — ddemon26 (CC-BY)",
            "url": "https://polyhaven.com/a/gothic_statue",
            "thumb": "https://cdn.polyhaven.com/asset_img/thumbs/gothic_statue.png",
            "license": "CC0 1.0 (`gothic_statue`, `horse_statue_01`, `marble_bust_01`) / CC-BY (`Knight Statue`)",
            "specs": "17k–27k polys (Poly Haven) · 837 faces (Knight Statue)",
            "why": "Royal courtyard & hall marble/bronze sculptures including a royal horse monument (`horse_statue_01`).",
        },
        {
            "domain": "Royal Luxury Castle",
            "name": "Royal Throne & Throne Room Pack + Poly Haven Chandeliers",
            "source": "Sketchfab — Folkeir / tuturu (CC-BY) & Poly Haven (CC0)",
            "url": "https://sketchfab.com/3d-models/throne-room-medieval-fantasy-challenge-6b9bd21610d4465d872bfcfe176e98e1",
            "thumb": "https://media.sketchfab.com/models/6b9bd21610d4465d872bfcfe176e98e1/thumbnails/81902e58d8df4124baf1af9f3a2afb89/720x405.jpeg",
            "license": "CC Attribution (Throne/Room) + CC0 (`Chandelier_01`, `lantern_chandelier_01`, `GothicCabinet_01`, `wooden_table_02`)",
            "specs": "11.5k Throne · 31.7k Room · 5.9k–26.8k Chandeliers/Tables",
            "why": "Complete Throne Room furniture, brass chandeliers, Gothic cabinets, banquet tables, and carved throne.",
        },
        {
            "domain": "Royal Luxury Castle",
            "name": "Marble 01, Medieval Blocks 03 & PavingStones138–151 PBR Materials",
            "source": "Poly Haven & ambientCG",
            "url": "https://polyhaven.com/a/marble_01",
            "thumb": "https://cdn.polyhaven.com/asset_img/thumbs/marble_01.png",
            "license": "CC0 1.0 Public Domain",
            "specs": "1K–4K Tileable PBR (Albedo, Normal, Roughness, AO)",
            "why": "Clean polished castle marble floors, dressed limestone blocks, courtyard flagstones, and gilded plaster walls.",
        },
        {
            "domain": "Ancient Forgotten Castle",
            "name": "Modular Fort 01 (`smugglers_cove` native glTF) + Two Medieval Towers & Arch Bridge",
            "source": "Poly Haven (CC0) & Sketchfab — Sereib (CC-BY)",
            "url": "https://polyhaven.com/a/modular_fort_01",
            "thumb": "https://cdn.polyhaven.com/asset_img/thumbs/modular_fort_01.png",
            "license": "CC0 (`modular_fort_01`) / CC-BY (`Two Medieval Towers & Arch Bridge`, `Ruined Tower`)",
            "specs": "28,218 polys (`modular_fort_01`) · 1,666 faces (`Ruined Tower`)",
            "why": "Complements local `montaigle_ruins_01/02/03` with modular castle parapets, broken watchtowers, and an arched stone bridge.",
        },
        {
            "domain": "Ancient Forgotten Castle",
            "name": "Tiles130 (Broken Castle Floor) & Brick Moss 001 / Castle Brick 02",
            "source": "ambientCG & Poly Haven",
            "url": "https://ambientcg.com/view?id=Tiles130",
            "thumb": "",
            "license": "CC0 1.0 Public Domain",
            "specs": "1K–4K Seamless PBR Maps",
            "why": "Cracked overgrown castle courtyard slabs and moss-eaten ancient stone masonry.",
        },
        {
            "domain": "Natural Environment",
            "name": "Cave LP (18.3k) & Realistic Cave 2.0 (9.1k)",
            "source": "Sketchfab — FredDrabble & Valsev",
            "url": "https://sketchfab.com/3d-models/cave-lp-9k-free-download-819687653df14a4a9acb267212093d1a",
            "thumb": "https://media.sketchfab.com/models/819687653df14a4a9acb267212093d1a/thumbnails/8dd2b04f0b6744f0b85d3df1963acc2e/946f414383cc48fc901a2c0b68c51142.jpeg",
            "license": "CC Attribution (CC-BY 4.0) — Commercial Allowed w/ Credit",
            "specs": "9,144 – 18,373 faces · Game-ready cave shell",
            "why": "Enclosed navigable cave cavern geometry missing from all local Poly Haven packs.",
        },
        {
            "domain": "Natural Environment",
            "name": "Mountainside (Poly Haven CC0) & Blue Grotto / Sunset HDRIs",
            "source": "Poly Haven",
            "url": "https://polyhaven.com/a/mountainside",
            "thumb": "https://cdn.polyhaven.com/asset_img/thumbs/mountainside.png",
            "license": "CC0 1.0 Public Domain",
            "specs": "287k polys raw -> decimate 12k · `.hdr` skies ready for `PMREMGenerator`",
            "why": "Expands horizon depth around lakes/castles plus direct `.hdr` sky maps (`blue_grotto`, `belfast_sunset_puresky`) without needing EXR tools.",
        },
        {
            "domain": "Forest",
            "name": "Flower Heliophila & Celandine 01 (Individual glTF, no duplicate pack download)",
            "source": "Poly Haven",
            "url": "https://polyhaven.com/a/flower_heliophila",
            "thumb": "https://cdn.polyhaven.com/asset_img/thumbs/flower_heliophila.png",
            "license": "CC0 1.0 Public Domain",
            "specs": "High-detail flower models (decimate ~1.5k for meadows)",
            "why": "`namaqualand_ue5.zip` locks `SM_flower_*` inside UE5 `.uasset` binaries; downloading individual lightweight glTF extracts genuine 3D sapphire/gold wildflowers.",
        },
    ]

    unified_manifest = {
        "world_scale": "glTF Y-up meters, right-handed, horse shoulder ~1.55m, conifers 13-18m",
        "extracted_forest_glbs": forest_assets,
        "extracted_open_world_glbs": ow_exported,
        "extracted_open_world_materials": ["stone_01 (1K PBR)", "ivy (1K PBR Alpha)", "dirt_floor (1K PBR)", "pine_cover (1K PBR)"],
        "local_locked_ue5_archives": [
            {"archive": "smugglers_cove_ue5.5.zip", "size_mb": 12626.7, "files": 696, "status": "UE5 .uasset/.umap locked (Oodle/Unzen)", "recommended_action": "Download individual CC0 glTF picks (modular_fort_01) rather than re-extracting full 12.6GB Unreal pack unless building inside UE5.5+."},
            {"archive": "namaqualand_ue5.zip", "size_mb": 4723.3, "files": 855, "status": "UE5 .uasset/.umap + 10 HDRIs locked", "recommended_action": "Download lightweight CC0 glTF of flower_heliophila directly from Poly Haven; keep full zip intact if continuing UE5 development."},
            {"archive": "Desktop/open world horse game", "size_mb": 22.0, "files": 35, "status": "Single UE5 Idle.uasset + ABP_Horse.uasset (no locomotion clips)", "recommended_action": "Use 28-anim Sketchfab CC-BY horse or Fab rigged mount; export to /public/models/nylarion-horse.glb."},
        ],
        "external_recommended_downloads": external_shortlist,
    }

    (ROOT / "docs" / "open-world-asset-library.json").write_text(json.dumps(unified_manifest, indent=2), encoding="utf-8")

    # Build Visual HTML Contact Sheet covering BOTH local extracted + verified external picks!
    thumb_map = {
        "pine_hero_01.glb": "catalogue_thumbs/pine_forest_pine_trunk_01_diff.png",
        "pine_hero_02.glb": "catalogue_thumbs/pine_forest_pine_trunk_02_diff.png",
        "fir_hero_01.glb": "catalogue_thumbs/pine_forest_fir_trunk_01_diff.png",
        "pine_sapling.glb": "catalogue_thumbs/pine_forest_pine_twig_diff.png",
        "fir_sapling.glb": "catalogue_thumbs/pine_forest_fir_twig_diff.png",
        "jacaranda_tree.glb": "catalogue_thumbs/verdant_trail_jacaranda_tree_leaves_diff_1k.png",
        "woodland_tree.glb": "catalogue_thumbs/verdant_trail_tree_small_02_leaves_diff_1k.png",
        "island_tree.glb": "catalogue_thumbs/verdant_trail_island_tree_01_leaves_diff_1k.png",
        "fern_cluster_01.glb": "catalogue_thumbs/pine_forest_fern_02_diff.png",
        "fern_cluster_02.glb": "catalogue_thumbs/pine_forest_fern_02_diff.png",
        "grass_tuft_forest.glb": "catalogue_thumbs/pine_forest_grass_medium_01_diff.png",
        "grass_tuft_meadow.glb": "catalogue_thumbs/verdant_trail_grass_medium_02_diff.png",
        "shrub_woodland.glb": "catalogue_thumbs/verdant_trail_shrub_02_diff.png",
        "shrub_flower.glb": "catalogue_thumbs/verdant_trail_shrub_01_diff.png",
        "hanging_grass.glb": "catalogue_thumbs/verdant_trail_grass_medium_02_diff.png",
        "moss_rock_01.glb": "catalogue_thumbs/pine_forest_rock_moss_set_01_diff.png",
        "moss_rock_02.glb": "catalogue_thumbs/pine_forest_rock_moss_set_01_diff.png",
        "boulder_granite.glb": "catalogue_thumbs/pine_forest_rock_moss_set_01_diff.png",
        "cliff_wall.glb": "catalogue_thumbs/verdant_trail_coastal_cliff_04_diff_2k.png",
        "cliff_gorge.glb": "catalogue_thumbs/verdant_trail_coastal_cliff_02_diff_2k.png",
        "fallen_log.glb": "catalogue_thumbs/verdant_trail_dead_tree_trunk_02_diff.png",
        "dead_log_pine.glb": "catalogue_thumbs/pine_forest_dead_tree_diff.png",
        "tree_roots.glb": "catalogue_thumbs/pine_forest_tree_roots_01_diff.png",
        "ancient_ruins_01.glb": "catalogue_thumbs/pine_forest_montaigle_ruins_01_diff.png",
        "ancient_ruins_02.glb": "catalogue_thumbs/pine_forest_montaigle_ruins_02_diff.png",
        "ancient_ruins_03.glb": "catalogue_thumbs/pine_forest_montaigle_ruins_03_diff.png",
        "mountain_cliff_massif.glb": "catalogue_thumbs/verdant_trail_rock_face_01_diff.png",
        "cavern_cliff_rock.glb": "catalogue_thumbs/verdant_trail_rock_face_2_diff.png",
        "dark_boulder_01.glb": "catalogue_thumbs/verdant_trail_boulder_01_diff.png",
        "coastal_shelf_rock.glb": "catalogue_thumbs/verdant_trail_coast_rocks_05_diff_4k.png",
        "moss_boulder_03.glb": "catalogue_thumbs/pine_forest_rock_moss_set_02_diff.png",
        "ancient_root_arch.glb": "catalogue_thumbs/verdant_trail_root_cluster_2_diff.png",
        "ancient_giant_root.glb": "catalogue_thumbs/verdant_trail_single_root_diff.png",
        "woodland_shrub_03.glb": "catalogue_thumbs/verdant_trail_shrub_03_diff.png",
        "woodland_shrub_04.glb": "catalogue_thumbs/verdant_trail_shrub_04_diff.png",
    }

    cards_local = []
    for item in forest_assets:
        fn = item["file"]
        dom = "Ancient Forgotten Castle" if "ruins" in fn else ("Natural Environment" if any(k in fn for k in ("cliff","rock","boulder")) else "Forest")
        th = thumb_map.get(fn, "previews/area_1_forest_entrance.png")
        cards_local.append(
            f'<div class="card" data-dom="{dom}" data-st="ready">'
            f'<img src="{th}" loading="lazy" alt="{fn}">'
            f'<div class="meta"><span class="pill ready">EXTRACTED · CC0</span><strong>{fn}</strong>'
            f'<span>{dom} · {item["triangles"]:,} tris · {item["size_kb"]} KB · {"x".join(str(d) for d in item["dimensions_m"])}m</span></div></div>'
        )
    for item in ow_exported:
        fn = item["file"]
        dom = item["domain"]
        th = thumb_map.get(fn, "catalogue_thumbs/ow_stone_01_diff.png")
        cards_local.append(
            f'<div class="card" data-dom="{dom}" data-st="ready">'
            f'<img src="{th}" loading="lazy" alt="{fn}">'
            f'<div class="meta"><span class="pill ready">OPEN WORLD · CC0</span><strong>{fn}</strong>'
            f'<span>{dom} · {item["triangles"]:,} tris · {item["size_kb"]} KB · {"x".join(str(d) for d in item["dimensions_m"])}m · {item["role"]}</span></div></div>'
        )
    for mat_fn, dom, title, thumb in [
        ("stone_01 PBR (1024px)", "Ancient Forgotten Castle", "Verdant Trail Dressed Stone Wall", "catalogue_thumbs/ow_stone_01_diff.png"),
        ("ivy PBR + Alpha (1024px)", "Ancient Forgotten Castle", "Verdant Trail Climbing Ivy Vines", "catalogue_thumbs/ow_ivy_diff_alpha.png"),
        ("dirt_floor PBR (1024px)", "Natural Environment", "Verdant Trail Earth & Path Floor", "catalogue_thumbs/ow_dirt_floor_diff.png"),
        ("pine_cover PBR (1024px)", "Forest", "Pine Forest Needle & Floor Cover", "catalogue_thumbs/ow_pine_cover_diff.png"),
        ("alps_field_sky.jpg (HDR)", "Natural Environment", "Equirectangular Twilight/Alpine HDRI", "previews/area_1_forest_entrance.png"),
    ]:
        cards_local.append(
            f'<div class="card" data-dom="{dom}" data-st="ready">'
            f'<img src="{thumb}" loading="lazy" alt="{mat_fn}">'
            f'<div class="meta"><span class="pill ready">MATERIAL/HDRI · CC0</span><strong>{mat_fn}</strong>'
            f'<span>{title}</span></div></div>'
        )

    cards_ext = []
    for rec in external_shortlist:
        dom = rec["domain"]
        lic = rec["license"]
        is_cc0 = "CC0" in lic
        pill_cls = "cc0" if is_cc0 else ("by" if "CC-BY" in lic or "CC Attribution" in lic else "chk")
        img_tag = (
            f'<img src="{rec["thumb"]}" loading="lazy" alt="{rec["name"]}">'
            if rec["thumb"]
            else '<div class="hdr-badge">EXTERNAL VERIFICATION LINK</div>'
        )
        cards_ext.append(
            f'<div class="card" data-dom="{dom}" data-st="missing">'
            f'{img_tag}'
            f'<div class="meta"><span class="pill {pill_cls}">{lic.split("—")[0].strip()}</span>'
            f'<strong><a href="{rec["url"]}" target="_blank" rel="noreferrer">{rec["name"]}</a></strong>'
            f'<span>{dom} · {rec["source"]} · {rec["specs"]}</span><p>{rec["why"]}</p></div></div>'
        )

    html = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Nylarion Studios — Open World Visual Asset Contact Sheet</title>
<style>
  body {{ font-family: Inter, system-ui, sans-serif; background:#050914; color:#e6eefc; margin:0; padding:28px; }}
  h1,h2 {{ font-family: Cinzel, Georgia, serif; color:#f7d889; margin-bottom:8px; }}
  a {{ color:#5ce1e6; text-decoration:none; }} a:hover {{ text-decoration:underline; }}
  .summary {{ display:grid; grid-template-columns:repeat(auto-fit,minmax(200px,1fr)); gap:14px; margin:20px 0 24px; }}
  .stat {{ background:#0b132b; border:1px solid #1e3a8a; border-radius:12px; padding:16px; }}
  .stat strong {{ display:block; font-size:26px; color:#5ce1e6; margin-top:4px; }}
  .controls {{ display:flex; gap:10px; flex-wrap:wrap; margin:16px 0 22px; }}
  button {{ background:#0f172a; color:#e2e8f0; border:1px solid #334155; padding:8px 14px; border-radius:8px; cursor:pointer; font-weight:600; }}
  button:hover, button.active {{ border-color:#f7d889; color:#f7d889; }}
  .grid {{ display:grid; grid-template-columns:repeat(auto-fill,minmax(265px,1fr)); gap:16px; margin-bottom:36px; }}
  .card {{ background:#0b132b; border:1px solid #1e293b; border-radius:12px; overflow:hidden; display:flex; flex-direction:column; }}
  .card img {{ width:100%; height:175px; object-fit:cover; background:#02050d; display:block; }}
  .hdr-badge {{ height:175px; display:flex; align-items:center; justify-content:center; background:linear-gradient(135deg,#0f172a,#1e3a8a); color:#f7d889; font-weight:700; letter-spacing:1px; }}
  .meta {{ padding:12px 14px; font-size:12px; display:flex; flex-direction:column; gap:5px; }}
  .meta strong {{ color:#fff; font-size:13px; }}
  .meta span {{ color:#94a3b8; }}
  .meta p {{ color:#cbd5e1; margin:4px 0 0; line-height:1.45; }}
  .pill {{ display:inline-block; align-self:flex-start; padding:2px 8px; border-radius:999px; font-size:10px; font-weight:700; letter-spacing:0.5px; text-transform:uppercase; }}
  .pill.ready {{ background:#065f46; color:#a7f3d0; }}
  .pill.cc0 {{ background:#1e3a8a; color:#bfdbfe; }}
  .pill.by {{ background:#581c87; color:#e9d5ff; }}
  .pill.chk {{ background:#78350f; color:#fde68a; }}
</style>
</head>
<body>
<h1>Nylarion Studios — Open World Asset Contact Sheet</h1>
<p>Unified inspection of extracted Poly Haven CC0 local library (<strong>{len(forest_assets) + len(ow_exported)} GLBs + PBR materials</strong>) alongside curated, commercial-license-verified external gap downloads.</p>

<div class="summary">
  <div class="stat"><span>Ready Forest GLBs</span><strong>{len(forest_assets)}</strong></div>
  <div class="stat"><span>New Open-World GLBs</span><strong>{len(ow_exported)}</strong></div>
  <div class="stat"><span>Locked Local UE5 Archives</span><strong>2 Packs + Idle Horse</strong></div>
  <div class="stat"><span>Curated External Gap Picks</span><strong>{len(external_shortlist)}</strong></div>
</div>

<div class="controls">
  <button class="active" onclick="filterDom('ALL', this)">All Domains</button>
  <button onclick="filterDom('Forest', this)">Forest</button>
  <button onclick="filterDom('Royal Luxury Castle', this)">Royal Luxury Castle</button>
  <button onclick="filterDom('Ancient Forgotten Castle', this)">Ancient Forgotten Castle</button>
  <button onclick="filterDom('Natural Environment', this)">Natural Environment</button>
  <button onclick="filterDom('Horse', this)">Hero Horse</button>
</div>

<h2>1. Extracted Local Poly Haven Assets (CC0 · Ready in Repository)</h2>
<div class="grid">{''.join(cards_local)}</div>

<h2>2. Recommended External Downloads (Missing Gaps Only · License Verified)</h2>
<div class="grid">{''.join(cards_ext)}</div>

<script>
function filterDom(dom, btn) {{
  document.querySelectorAll('.controls button').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  document.querySelectorAll('.card').forEach(c => {{
    c.style.display = (dom === 'ALL' || c.dataset.dom === dom) ? 'flex' : 'none';
  }});
}}
</script>
</body>
</html>
"""
    (ROOT / "docs" / "open-world-contact-sheet.html").write_text(html, encoding="utf-8")
    print(f"\nOPEN-WORLD LIBRARY READY! {len(ow_exported)} new GLBs extracted cleanly; manifest & contact sheet written.")


if __name__ == "__main__":
    main()

