"""Acquire, inspect, decimate, and pack CC0 Spherical Planet biome assets & PBR maps.

Uses verified CC0 1.0 Poly Haven glTF 1K & AmbientCG PBR sources without redownloading
already-extracted forest/open-world/castle models, adapts grounding sink offsets for
curved spherical terrain, and emits central manifests:
  - docs/planet-exported-assets.json
  - docs/PLANET_ASSET_MANIFEST.md
"""

from __future__ import annotations

import io
import json
import math
import pathlib
import struct
import sys
import urllib.request
import zipfile
from typing import Dict, List, Optional, Tuple

import numpy as np
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

from export_forest_assets import RawMesh, compute_smooth_normals, decimate_mesh  # noqa: E402
from build_castle_assets import (  # noqa: E402
    CACHE_DIR,
    copy_opt_tex,
    download_cached,
    download_pbr_texture_set,
    download_ph_gltf,
    export_castle_glb,
    extract_gltf_nodes_to_raw,
    fetch_json,
    ground_center_raw,
    node_matrix,
    read_accessor,
)

PLANET_MODEL_OUT = ROOT / "public" / "models" / "planet"
PLANET_MODEL_TEX = PLANET_MODEL_OUT / "textures"
PLANET_MAT_TEX = ROOT / "public" / "assets" / "planet" / "textures"


def download_ambientcg_pbr(asset_id: str, out_prefix: str) -> Dict[str, str]:
    """Download 1K-JPG ZIP from AmbientCG (CC0 1.0) into scratch cache & pack 512px JPEGs."""
    PLANET_MAT_TEX.mkdir(parents=True, exist_ok=True)
    zip_path = CACHE_DIR / "acg_raw" / f"{asset_id}_1K-JPG.zip"
    if not zip_path.exists():
        url = f"https://ambientcg.com/get?file={asset_id}_1K-JPG.zip"
        req = urllib.request.Request(url, headers={"User-Agent": "NylarionPlanetBuilder/1.0"})
        zip_path.parent.mkdir(parents=True, exist_ok=True)
        with urllib.request.urlopen(req, timeout=90) as r:
            zip_path.write_bytes(r.read())

    saved: Dict[str, str] = {}
    with zipfile.ZipFile(zip_path) as zf:
        for name in zf.namelist():
            low = name.lower()
            suffix = None
            if "_color." in low:
                suffix = "diff"
            elif "_normalgl." in low:
                suffix = "nor"
            elif "_roughness." in low:
                suffix = "rough"
            if not suffix:
                continue
            out_p = PLANET_MAT_TEX / f"{out_prefix}_{suffix}.jpg"
            with zf.open(name) as fp:
                im = Image.open(io.BytesIO(fp.read())).convert("RGB")
                if max(im.size) > 512:
                    im.thumbnail((512, 512), Image.Resampling.LANCZOS)
                im.save(out_p, quality=82, optimize=True)
            saved[suffix] = out_p.name
    print(f"  acg pbr {asset_id:10s} -> {out_prefix}_* ({', '.join(sorted(saved.keys()))})")
    return saved


def read_glb_to_raw(glb_path: pathlib.Path) -> Tuple[RawMesh, Dict, bytes]:
    """Read an existing local GLB file (for derived snow/frozen variants) without re-downloading."""
    data = glb_path.read_bytes()
    j_len = struct.unpack_from("<I", data, 12)[0]
    j_start = 20
    gltf = json.loads(data[j_start : j_start + j_len].decode("utf-8"))
    b_off = j_start + j_len + 8
    bin_data = data[b_off:]

    verts_l, tris_l, uvs_l, mats_l = [], [], [], []
    v_off = 0
    for nd in gltf.get("nodes", []):
        if "mesh" not in nd:
            continue
        wm = node_matrix(nd)
        mesh = gltf["meshes"][nd["mesh"]]
        for pr in mesh.get("primitives", []):
            pos = read_accessor(gltf, bin_data, pr["attributes"]["POSITION"]).astype(np.float32)
            pos_w = (np.hstack([pos, np.ones((len(pos), 1), dtype=np.float32)]) @ wm.T)[:, :3]
            uv = (
                read_accessor(gltf, bin_data, pr["attributes"]["TEXCOORD_0"]).astype(np.float32)
                if "TEXCOORD_0" in pr["attributes"]
                else np.zeros((len(pos), 2), dtype=np.float32)
            )
            idx = (
                read_accessor(gltf, bin_data, pr["indices"]).astype(np.int32).reshape(-1, 3)
                if "indices" in pr
                else np.arange(len(pos), dtype=np.int32).reshape(-1, 3)
            )
            mi = int(pr.get("material", 0))
            verts_l.append(pos_w)
            tris_l.append(idx + v_off)
            uvs_l.append(uv[idx])
            mats_l.append(np.full(len(idx), mi, dtype=np.int32))
            v_off += len(pos_w)

    orig_mats = gltf.get("materials", [{"name": "default"}])
    raw = RawMesh(
        mesh_name=glb_path.stem,
        obj_name=glb_path.stem,
        verts=np.vstack(verts_l).astype(np.float32),
        tris=np.vstack(tris_l).astype(np.int32),
        tri_uvs=np.vstack(uvs_l).astype(np.float32),
        tri_mats=np.concatenate(mats_l).astype(np.int32),
        mat_names=[m.get("name", f"mat_{i}") for i, m in enumerate(orig_mats)],
    )
    return raw, gltf, bin_data


def build_textured_raw_glb(
    out_path: pathlib.Path,
    raw: RawMesh,
    mat_specs: List[Dict],
) -> Dict:
    """Export a clean GLB referencing textures inside PLANET_MODEL_TEX."""
    out_path.parent.mkdir(parents=True, exist_ok=True)
    PLANET_MODEL_TEX.mkdir(parents=True, exist_ok=True)
    smooth_n = compute_smooth_normals(raw.verts, raw.tris)

    images: List[Dict] = []
    img_map: Dict[str, int] = {}
    textures: List[Dict] = []

    def push_tex(uri: Optional[str]) -> Optional[int]:
        if not uri:
            return None
        if uri not in img_map:
            img_map[uri] = len(images)
            images.append({"uri": uri})
        ti = len(textures)
        textures.append({"sampler": 0, "source": img_map[uri]})
        return ti

    gltf_mats = []
    for sp in mat_specs:
        pbr: Dict = {
            "baseColorFactor": sp.get("baseColorFactor", [1.0, 1.0, 1.0, 1.0]),
            "metallicFactor": sp.get("metallicFactor", 0.0),
            "roughnessFactor": sp.get("roughnessFactor", 0.8),
        }
        di = push_tex(sp.get("diff_uri"))
        if di is not None:
            pbr["baseColorTexture"] = {"index": di}
        mdef: Dict = {"name": sp.get("name", "mat"), "pbrMetallicRoughness": pbr}
        ni = push_tex(sp.get("nor_uri"))
        if ni is not None:
            mdef["normalTexture"] = {"index": ni, "scale": 1.0}
        if sp.get("alphaMode"):
            mdef["alphaMode"] = sp["alphaMode"]
            mdef["alphaCutoff"] = sp.get("alphaCutoff", 0.35)
        if sp.get("doubleSided"):
            mdef["doubleSided"] = True
        if sp.get("emissiveFactor"):
            mdef["emissiveFactor"] = sp["emissiveFactor"]
        gltf_mats.append(mdef)

    bin_chunks = bytearray()
    bvs, accs, prims = [], [], []

    def push_buf(arr: np.ndarray, target: int) -> int:
        rb = np.ascontiguousarray(arr).tobytes()
        off = len(bin_chunks)
        bin_chunks.extend(rb)
        bin_chunks.extend(b"\x00" * ((4 - len(bin_chunks) % 4) % 4))
        idx = len(bvs)
        bvs.append({"buffer": 0, "byteOffset": off, "byteLength": len(rb), "target": target})
        return idx

    used = sorted(set(int(x) for x in raw.tri_mats))
    for old_i in used:
        mask = raw.tri_mats == old_i
        if not np.any(mask):
            continue
        sub_t = raw.tris[mask]
        c_pos = raw.verts[sub_t].reshape(-1, 3).astype(np.float32)
        c_nrm = smooth_n[sub_t].reshape(-1, 3).astype(np.float32)
        c_uv = raw.tri_uvs[mask].reshape(-1, 2).astype(np.float32)
        n_v = len(c_pos)
        c_idx = np.arange(n_v, dtype=np.uint16 if n_v < 65535 else np.uint32)
        bv_p = push_buf(c_pos, 34962)
        bv_n = push_buf(c_nrm, 34962)
        bv_u = push_buf(c_uv, 34962)
        bv_i = push_buf(c_idx, 34963)
        ap = len(accs)
        accs.append({"bufferView": bv_p, "componentType": 5126, "count": n_v, "type": "VEC3", "min": c_pos.min(axis=0).tolist(), "max": c_pos.max(axis=0).tolist()})
        an = len(accs)
        accs.append({"bufferView": bv_n, "componentType": 5126, "count": n_v, "type": "VEC3"})
        au = len(accs)
        accs.append({"bufferView": bv_u, "componentType": 5126, "count": n_v, "type": "VEC2"})
        ai = len(accs)
        accs.append({"bufferView": bv_i, "componentType": 5123 if n_v < 65535 else 5125, "count": n_v, "type": "SCALAR"})
        prims.append({"attributes": {"POSITION": ap, "NORMAL": an, "TEXCOORD_0": au}, "indices": ai, "material": old_i})

    gltf_out: Dict = {
        "asset": {"version": "2.0", "generator": "Nylarion Studios Spherical Planet Optimizer"},
        "scene": 0,
        "scenes": [{"nodes": [0]}],
        "nodes": [{"mesh": 0, "name": out_path.stem}],
        "meshes": [{"name": out_path.stem, "primitives": prims}],
        "materials": gltf_mats,
        "buffers": [{"byteLength": len(bin_chunks)}],
        "bufferViews": bvs,
        "accessors": accs,
    }
    if images:
        gltf_out["images"] = images
        gltf_out["textures"] = textures
        gltf_out["samplers"] = [{"magFilter": 9729, "minFilter": 9987, "wrapS": 10497, "wrapT": 10497}]

    jb = json.dumps(gltf_out, separators=(",", ":")).encode("utf-8")
    jb += b" " * ((4 - len(jb) % 4) % 4)
    bin_chunks.extend(b"\x00" * ((4 - len(bin_chunks) % 4) % 4))
    tot = 12 + 8 + len(jb) + 8 + len(bin_chunks)
    out_path.write_bytes(
        struct.pack("<3I", 0x46546C67, 2, tot)
        + struct.pack("<2I", len(jb), 0x4E4F534A)
        + jb
        + struct.pack("<2I", len(bin_chunks), 0x004E4942)
        + bin_chunks
    )
    mn = raw.verts.min(axis=0)
    mx = raw.verts.max(axis=0)
    sz = [round(float(x), 2) for x in (mx - mn)]
    kb = round(out_path.stat().st_size / 1024.0, 1)
    print(f"  exported {out_path.name:28s} | tris={len(raw.tris):5d} | size={kb:6.1f} KB | dims={tuple(sz)}")
    return {"file": out_path.name, "triangles": int(len(raw.tris)), "size_kb": kb, "dimensions_m": sz}


def build_snow_pine_variant(manifest: List[Dict]) -> None:
    """Create snow-dusted pine GLB directly from local pine_hero_01.glb + Poly Haven snow_02 texture."""
    src_pine = ROOT / "public" / "models" / "forest" / "pine_hero_01.glb"
    raw, gltf, _ = read_glb_to_raw(src_pine)
    forest_tex = ROOT / "public" / "models" / "forest" / "textures"

    # Dust snowy pixels across pine bough alpha sheet while preserving needle cutouts
    bough_src = forest_tex / "pine_bough_baked_diff_alpha.png"
    snow_src = PLANET_MAT_TEX / "snow_02_diff.jpg"
    bark_src = forest_tex / "pine_trunk_01_diff.jpg"
    bark_nor = forest_tex / "pine_trunk_01_nor.jpg"

    PLANET_MODEL_TEX.mkdir(parents=True, exist_ok=True)
    im_b = Image.open(bough_src).convert("RGBA")
    if max(im_b.size) > 512:
        im_b.thumbnail((512, 512), Image.Resampling.LANCZOS)
    im_s = Image.open(snow_src).convert("RGB").resize(im_b.size, Image.Resampling.BILINEAR)
    arr_b = np.array(im_b, dtype=np.float32)
    arr_s = np.array(im_s, dtype=np.float32)
    alpha = arr_b[..., 3:4]
    # Blend heavier snow frost onto brighter/top-facing needle texels
    lum = (arr_b[..., 0:1] * 0.299 + arr_b[..., 1:2] * 0.587 + arr_b[..., 2:3] * 0.114) / 255.0
    frost_w = np.clip(0.48 + lum * 0.52, 0.35, 0.90)
    snow_rgb = arr_s * 0.55 + np.array([228.0, 240.0, 255.0], dtype=np.float32) * 0.45
    blended = arr_b[..., :3] * (1.0 - frost_w) + snow_rgb * frost_w
    out_b = np.concatenate([np.clip(blended, 0, 255), alpha], axis=-1).astype(np.uint8)
    Image.fromarray(out_b, "RGBA").save(PLANET_MODEL_TEX / "snow_pine_bough_diff_alpha.png", optimize=True)

    copy_opt_tex(bark_src, "snow_pine_trunk_diff.jpg", max_res=512, tex_dir=PLANET_MODEL_TEX)
    copy_opt_tex(bark_nor, "snow_pine_trunk_nor.jpg", max_res=512, tex_dir=PLANET_MODEL_TEX)

    mat_specs = []
    for om in gltf.get("materials", []):
        mn = (om.get("name") or "").lower()
        if "bough" in mn or "branch" in mn or "twig" in mn or om.get("alphaMode"):
            mat_specs.append(
                {
                    "name": "snow_pine_boughs",
                    "diff_uri": "textures/snow_pine_bough_diff_alpha.png",
                    "alphaMode": "MASK",
                    "alphaCutoff": 0.32,
                    "doubleSided": True,
                    "roughnessFactor": 0.65,
                }
            )
        else:
            mat_specs.append(
                {
                    "name": "snow_pine_bark",
                    "diff_uri": "textures/snow_pine_trunk_diff.jpg",
                    "nor_uri": "textures/snow_pine_trunk_nor.jpg",
                    "roughnessFactor": 0.88,
                }
            )
    raw = ground_center_raw(raw, sink_y=0.35, scale=0.88)
    entry = build_textured_raw_glb(PLANET_MODEL_OUT / "snow_pine_tree.glb", raw, mat_specs)
    entry["raw_triangles"] = int(len(raw.tris))
    entry["source"] = "Derived locally from pine_forest/pine_hero_01.glb + Poly Haven snow_02"
    entry["biome"] = "Frozen Continent"
    entry["license"] = "CC0 1.0 Public Domain"
    manifest.append(entry)


def bend_skirt_for_sphere(raw: RawMesh, rot_x_deg: float = 0.0, curve_drop: float = 0.014) -> RawMesh:
    """Optionally stand elongated crags upright and curve wide rock bases downward to hug R=68 terrain."""
    v = raw.verts.copy()
    if abs(rot_x_deg) > 0.1:
        rx = math.radians(rot_x_deg)
        cx, sx = math.cos(rx), math.sin(rx)
        y1 = v[:, 1] * cx - v[:, 2] * sx
        z1 = v[:, 1] * sx + v[:, 2] * cx
        v[:, 1] = y1
        v[:, 2] = z1
    mn = v.min(axis=0)
    mx = v.max(axis=0)
    h = max(0.05, float(mx[1] - mn[1]))
    cx0 = 0.5 * (mn[0] + mx[0])
    cz0 = 0.5 * (mn[2] + mx[2])
    r2 = (v[:, 0] - cx0) ** 2 + (v[:, 2] - cz0) ** 2
    t_bot = np.clip(1.0 - (v[:, 1] - mn[1]) / (0.45 * h), 0.0, 1.0)
    # Flare wide base outward slightly & curve bottom vertices downward so zero hollow skirts hover
    v[:, 0] = cx0 + (v[:, 0] - cx0) * (1.0 + 0.14 * t_bot)
    v[:, 2] = cz0 + (v[:, 2] - cz0) * (1.0 + 0.14 * t_bot)
    v[:, 1] -= curve_drop * r2 * (0.45 + 0.55 * t_bot)
    return RawMesh(raw.mesh_name, raw.obj_name, v.astype(np.float32), raw.tris, raw.tri_uvs, raw.tri_mats, raw.mat_names)


def brighten_glacier_ice_texture() -> None:
    """Shift dark grey AmbientCG Ice003 albedo into bright crystalline glacier cyan-white while preserving crack detail."""
    for p in [PLANET_MAT_TEX / "glacier_ice_diff.jpg", PLANET_MODEL_TEX / "glacier_ice_diff.jpg"]:
        if not p.exists():
            continue
        arr = np.array(Image.open(p).convert("RGB"), dtype=np.float32)
        graded = np.stack(
            [
                arr[..., 0] * 1.12 + 56.0,
                arr[..., 1] * 1.38 + 86.0,
                arr[..., 2] * 1.52 + 106.0,
            ],
            axis=-1,
        )
        Image.fromarray(np.clip(graded, 0, 255).astype(np.uint8), "RGB").save(p, quality=85, optimize=True)


def lift_dark_foliage_textures() -> None:
    """Prevent overly dark albedo scans on arid desert brush and coastal palms from silhouetting against bright terrain."""
    adjustments = [
        ("wild_rooibos_bush_diff_1k.jpg", (1.95, 1.90, 1.65), (34.0, 28.0, 18.0)),
        ("island_tree_02_leaves_diff_1k.jpg", (1.80, 1.95, 1.55), (20.0, 32.0, 14.0)),
    ]
    for fname, mul, add in adjustments:
        p = PLANET_MODEL_TEX / fname
        if not p.exists():
            continue
        arr = np.array(Image.open(p).convert("RGB"), dtype=np.float32)
        graded = np.stack(
            [
                arr[..., 0] * mul[0] + add[0],
                arr[..., 1] * mul[1] + add[1],
                arr[..., 2] * mul[2] + add[2],
            ],
            axis=-1,
        )
        Image.fromarray(np.clip(graded, 0, 255).astype(np.uint8), "RGB").save(p, quality=85, optimize=True)


def build_glacier_and_desert_composites(manifest: List[Dict]) -> None:
    """Create sculpted glacier spire, coral mound & desert sandstone temple ruin from real Poly Haven meshes & CC0 PBRs."""
    # Copy Terrain/Material PBRs into PLANET_MODEL_TEX for self-contained GLB references
    copy_opt_tex(PLANET_MAT_TEX / "glacier_ice_diff.jpg", "glacier_ice_diff.jpg", 512, PLANET_MODEL_TEX)
    brighten_glacier_ice_texture()
    copy_opt_tex(PLANET_MAT_TEX / "glacier_ice_nor.jpg", "glacier_ice_nor.jpg", 512, PLANET_MODEL_TEX)
    copy_opt_tex(PLANET_MAT_TEX / "red_sandstone_wall_diff.jpg", "red_sandstone_wall_diff.jpg", 512, PLANET_MODEL_TEX)
    copy_opt_tex(PLANET_MAT_TEX / "red_sandstone_wall_nor.jpg", "red_sandstone_wall_nor.jpg", 512, PLANET_MODEL_TEX)
    copy_opt_tex(PLANET_MAT_TEX / "coral_ground_02_diff.jpg", "coral_ground_02_diff.jpg", 512, PLANET_MODEL_TEX)
    copy_opt_tex(PLANET_MAT_TEX / "coral_ground_02_nor.jpg", "coral_ground_02_nor.jpg", 512, PLANET_MODEL_TEX)

    # 1. Glacier Ice Spire: upright faceted glacier monoliths stood vertically with flared grounded base
    r_dir, r_gltf = download_ph_gltf("rock_07")
    raw_r, _ = extract_gltf_nodes_to_raw(r_dir, r_gltf, None, apply_node_transforms=True)
    raw_r = decimate_mesh(raw_r, 850)
    raw_r = bend_skirt_for_sphere(raw_r, rot_x_deg=82.0, curve_drop=0.0)
    parts_v, parts_t, parts_u, parts_m = [], [], [], []
    v_off = 0
    for dx, dz, sx, sy, rot_deg in [
        (0.0, 0.0, 1.25, 1.35, 0.0),
        (-0.14, 0.11, 0.92, 0.98, 55.0),
        (0.15, -0.10, 0.86, 0.85, 145.0),
        (0.02, 0.16, 0.78, 0.72, 230.0),
    ]:
        r = math.radians(rot_deg)
        c, s = math.cos(r), math.sin(r)
        v = raw_r.verts.copy()
        v[:, 0] *= sx
        v[:, 1] *= sy
        v[:, 2] *= sx
        rot_v = np.column_stack([v[:, 0] * c + v[:, 2] * s + dx, v[:, 1], -v[:, 0] * s + v[:, 2] * c + dz]).astype(np.float32)
        parts_v.append(rot_v)
        parts_t.append(raw_r.tris + v_off)
        parts_u.append(raw_r.tri_uvs)
        parts_m.append(np.zeros(len(raw_r.tris), dtype=np.int32))
        v_off += len(rot_v)
    glacier_raw = RawMesh("glacier_ice_spire", "glacier_ice_spire", np.vstack(parts_v), np.vstack(parts_t), np.vstack(parts_u), np.concatenate(parts_m), ["glacier_ice"])
    glacier_raw = ground_center_raw(glacier_raw, sink_y=0.65, scale=8.5)
    glacier_raw = bend_skirt_for_sphere(glacier_raw, rot_x_deg=0.0, curve_drop=0.02)
    g_entry = build_textured_raw_glb(
        PLANET_MODEL_OUT / "glacier_ice_spire.glb",
        glacier_raw,
        [{"name": "glacier_ice", "diff_uri": "textures/glacier_ice_diff.jpg", "nor_uri": "textures/glacier_ice_nor.jpg", "baseColorFactor": [0.88, 0.96, 1.0, 1.0], "roughnessFactor": 0.24, "metallicFactor": 0.04}],
    )
    g_entry["raw_triangles"] = int(len(raw_r.tris) * 3)
    g_entry["source"] = "Sculpted from Poly Haven rock_07 + AmbientCG Ice003 PBR"
    g_entry["biome"] = "Frozen Continent"
    g_entry["license"] = "CC0 1.0 Public Domain"
    manifest.append(g_entry)

    # 2. Coral Reef Cluster: multi-lobe reef formation sculpted from rock_09 + coral_ground_02 PBR
    r9_dir, r9_gltf = download_ph_gltf("rock_09")
    raw_r9, _ = extract_gltf_nodes_to_raw(r9_dir, r9_gltf, None, apply_node_transforms=True)
    raw_r9 = decimate_mesh(raw_r9, 750)
    c_parts_v, c_parts_t, c_parts_u, c_parts_m = [], [], [], []
    vo = 0
    for dx, dz, sx, sy, rot_deg in [(0.0, 0.0, 1.15, 2.2, 0.0), (0.1, 0.06, 0.78, 2.6, 72.0), (-0.08, -0.06, 0.72, 2.4, 165.0)]:
        r = math.radians(rot_deg)
        c, s = math.cos(r), math.sin(r)
        v = raw_r9.verts.copy()
        v[:, 0] *= sx
        v[:, 1] *= sy
        v[:, 2] *= sx
        rv = np.column_stack([v[:, 0] * c + v[:, 2] * s + dx, v[:, 1], -v[:, 0] * s + v[:, 2] * c + dz]).astype(np.float32)
        c_parts_v.append(rv)
        c_parts_t.append(raw_r9.tris + vo)
        c_parts_u.append(raw_r9.tri_uvs)
        c_parts_m.append(np.zeros(len(raw_r9.tris), dtype=np.int32))
        vo += len(rv)
    coral_raw = RawMesh("coral_reef_cluster", "coral_reef_cluster", np.vstack(c_parts_v), np.vstack(c_parts_t), np.vstack(c_parts_u), np.concatenate(c_parts_m), ["coral_reef"])
    coral_raw = ground_center_raw(coral_raw, sink_y=0.22, scale=14.0)
    coral_raw = bend_skirt_for_sphere(coral_raw, rot_x_deg=0.0, curve_drop=0.012)
    c_entry = build_textured_raw_glb(
        PLANET_MODEL_OUT / "coral_reef_cluster.glb",
        coral_raw,
        [{"name": "coral_reef", "diff_uri": "textures/coral_ground_02_diff.jpg", "nor_uri": "textures/coral_ground_02_nor.jpg", "baseColorFactor": [1.0, 0.62, 0.56, 1.0], "roughnessFactor": 0.68}],
    )
    c_entry["raw_triangles"] = int(len(raw_r9.tris) * 3)
    c_entry["source"] = "Sculpted from Poly Haven rock_09 + coral_ground_02 PBR"
    c_entry["biome"] = "Ocean & Coastal"
    c_entry["license"] = "CC0 1.0 Public Domain"
    manifest.append(c_entry)

    # 4. Sculpted Alpine Crag Peak (`mountain_crag_07.glb`): multi-lobe tapered granite outcrop instead of rectangular log
    r7_raw, r7_mats = extract_gltf_nodes_to_raw(r_dir, r_gltf, None, apply_node_transforms=True)
    r7_raw = decimate_mesh(r7_raw, 520)
    r7_raw = bend_skirt_for_sphere(r7_raw, rot_x_deg=68.0, curve_drop=0.0)
    m_v, m_t, m_u, m_m = [], [], [], []
    m_off = 0
    for dx, dz, sx, sy, rot_deg in [
        (0.0, 0.0, 1.35, 1.10, 12.0),
        (-0.18, 0.14, 1.15, 0.72, 118.0),
        (0.20, -0.09, 1.05, 0.62, 240.0),
    ]:
        r = math.radians(rot_deg)
        c, s = math.cos(r), math.sin(r)
        v = r7_raw.verts.copy()
        v[:, 0] *= sx
        v[:, 1] *= sy
        v[:, 2] *= sx
        rv = np.column_stack([v[:, 0] * c + v[:, 2] * s + dx, v[:, 1], -v[:, 0] * s + v[:, 2] * c + dz]).astype(np.float32)
        m_v.append(rv)
        m_t.append(r7_raw.tris + m_off)
        m_u.append(r7_raw.tri_uvs)
        m_m.append(np.zeros(len(r7_raw.tris), dtype=np.int32))
        m_off += len(rv)
    crag_raw = RawMesh("mountain_crag_07", "mountain_crag_07", np.vstack(m_v), np.vstack(m_t), np.vstack(m_u), np.concatenate(m_m), ["rock_07"])
    crag_raw = ground_center_raw(crag_raw, sink_y=0.65, scale=9.2)
    crag_raw = bend_skirt_for_sphere(crag_raw, rot_x_deg=0.0, curve_drop=0.018)
    crag_entry = export_castle_glb(
        PLANET_MODEL_OUT / "mountain_crag_07.glb",
        crag_raw,
        r_dir,
        r_gltf,
        r7_mats,
        max_tex_res=512,
        tex_dir=PLANET_MODEL_TEX,
    )
    crag_entry["raw_triangles"] = int(len(r7_raw.tris) * 3)
    crag_entry["source"] = "Sculpted multi-lobe outcrop from Poly Haven rock_07"
    crag_entry["biome"] = "Mountains & Frozen"
    crag_entry["license"] = "CC0 1.0 Public Domain"
    manifest.append(crag_entry)
    fort_dir, fort_gltf = download_ph_gltf("modular_fort_01")
    raw_gate, _ = extract_gltf_nodes_to_raw(fort_dir, fort_gltf, {"modular_fort_01_wall_thin_gate_01"}, apply_node_transforms=False)
    raw_gate = ground_center_raw(decimate_mesh(raw_gate, 1300), sink_y=0.35, scale=0.82, rot_y_deg=90.0)
    raw_gate.tri_mats[:] = 0
    raw_gate.mat_names = ["sandstone_ruin"]
    d_entry = build_textured_raw_glb(
        PLANET_MODEL_OUT / "desert_sandstone_ruin.glb",
        raw_gate,
        [{"name": "sandstone_ruin", "diff_uri": "textures/red_sandstone_wall_diff.jpg", "nor_uri": "textures/red_sandstone_wall_nor.jpg", "baseColorFactor": [0.96, 0.78, 0.58, 1.0], "roughnessFactor": 0.86}],
    )
    d_entry["raw_triangles"] = 1368
    d_entry["source"] = "Poly Haven modular_fort_01 gate geometry + red_sandstone_wall PBR"
    d_entry["biome"] = "Desert Continent"
    d_entry["license"] = "CC0 1.0 Public Domain"
    manifest.append(d_entry)


def main() -> None:
    PLANET_MODEL_OUT.mkdir(parents=True, exist_ok=True)
    PLANET_MAT_TEX.mkdir(parents=True, exist_ok=True)
    manifest: List[Dict] = []

    print("=== 1. Acquiring Biome PBR Texture Suites (Poly Haven + AmbientCG CC0) ===")
    for ph_tex in ["snow_02", "coast_sand_01", "coral_ground_02", "red_sandstone_wall", "red_sand"]:
        download_pbr_texture_set(ph_tex, out_dir=PLANET_MAT_TEX)
    for acg_id, prefix in [
        ("Ground093C", "desert_sand"),
        ("Rock029", "desert_rock"),
        ("Snow008A", "snow_dunes"),
        ("Ice003", "glacier_ice"),
    ]:
        download_ambientcg_pbr(acg_id, prefix)

    print("\n=== 2. Inspecting, Decimating & Ground-Adapting Poly Haven CC0 Biome GLBs ===")
    # (slug, out_glb, biome, node_filter, target_tris, scale, sink_y, rot_y, rot_x, curve_drop)
    ph_specs = [
        ("quiver_tree_01", "desert_quiver_tree.glb", "Desert Continent", None, 2000, 1.35, 0.25, 0.0, 0.0, 0.0),
        ("namaqualand_cliff_01", "desert_sandstone_cliff.glb", "Desert Continent", None, 2200, 0.72, 0.95, 0.0, 0.0, 0.015),
        ("namaqualand_boulders_01", "desert_boulder.glb", "Desert Continent", {"namaqualand_rocks_01_b"}, 1350, 4.2, 0.30, 0.0, 0.0, 0.012),
        ("othonna_cerarioides", "desert_scrub_bush.glb", "Desert Continent", {"othonna_cerarioides_b"}, 1000, 1.35, 0.12, 0.0, 0.0, 0.0),
        ("wild_rooibos_bush", "desert_dry_bush.glb", "Desert Continent", {"wild_rooibos_bush_a"}, 950, 1.25, 0.10, 0.0, 0.0, 0.0),
        ("pachira_aquatica_01", "oasis_palm_canopy.glb", "Desert Oasis / Coast", {"pachira_aquatica_01_bark_a", "pachira_aquatica_01_leaves_a"}, 2100, 1.85, 0.22, 0.0, 0.0, 0.0),
        ("island_tree_02", "coastal_island_tree.glb", "Ocean & Coastal", None, 2100, 1.25, 0.25, 0.0, 0.0, 0.0),
        ("calathea_orbifolia_01", "tropical_shore_fern.glb", "Ocean & Coastal / Oasis", {"calathea_orbifolia_01_b"}, 1050, 1.55, 0.08, 0.0, 0.0, 0.0),
        ("coastal_cliff_01", "ocean_coastal_cliff.glb", "Ocean & Coastal", None, 2200, 0.15, 0.55, 0.0, 0.0, 0.018),
        ("coastal_cliff_02", "ocean_cliff_arch.glb", "Ocean & Coastal", None, 2200, 0.22, 0.65, 0.0, 0.0, 0.018),
        ("coast_line_01", "coastal_reef_shelf.glb", "Ocean & Coastal", None, 1750, 0.18, 0.18, 0.0, 0.0, 0.018),
        ("coast_rocks_02", "underwater_reef_rock.glb", "Ocean & Coastal", None, 1400, 0.18, 0.16, 0.0, 0.0, 0.015),
        ("lambis_shell", "coral_shell_relic.glb", "Ocean & Coastal", None, 850, 4.5, 0.05, 0.0, 0.0, 0.0),
        ("rock_09", "mountain_boulder_09.glb", "Mountains & Frozen", None, 1400, 18.0, 0.35, 0.0, 0.0, 0.015),
        ("modular_wooden_pier", "harbor_wooden_pier.glb", "Ocean & Coastal", {"modular_wooden_pier_section_01"}, 1500, 0.72, 0.45, 0.0, 0.0, 0.0),
        ("ship_pinnace", "royal_harbor_ship.glb", "Ocean & Coastal", None, 2600, 0.16, 0.35, 0.0, 0.0, 0.0),
    ]

    for slug, out_fn, biome, nfilter, dec_t, sc, sink_y, rot_y, rot_x, c_drop in ph_specs:
        sdir, sgltf = download_ph_gltf(slug)
        raw, mats = extract_gltf_nodes_to_raw(sdir, sgltf, nfilter, apply_node_transforms=True)
        raw_tris = int(len(raw.tris))
        if dec_t > 0 and raw_tris > dec_t:
            raw = decimate_mesh(raw, dec_t)
        if abs(rot_x) > 0.1 or c_drop > 0.0:
            raw = bend_skirt_for_sphere(raw, rot_x_deg=rot_x, curve_drop=0.0)
        raw = ground_center_raw(raw, sink_y=sink_y, scale=sc, rot_y_deg=rot_y)
        if c_drop > 0.0:
            raw = bend_skirt_for_sphere(raw, rot_x_deg=0.0, curve_drop=c_drop)
        entry = export_castle_glb(
            PLANET_MODEL_OUT / out_fn,
            raw,
            sdir,
            sgltf,
            mats,
            max_tex_res=512,
            tex_dir=PLANET_MODEL_TEX,
        )
        entry["raw_triangles"] = raw_tris
        entry["source"] = f"Poly Haven {slug}"
        entry["biome"] = biome
        entry["license"] = "CC0 1.0 Public Domain"
        manifest.append(entry)

    print("\n=== 3. Building Derived Frozen & Reef Biome GLBs from Real CC0 Meshes ===")
    build_snow_pine_variant(manifest)
    build_glacier_and_desert_composites(manifest)
    lift_dark_foliage_textures()

    (ROOT / "docs" / "planet-exported-assets.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")

    # Generate central human-readable Planet Asset Manifest
    tot_mb = sum(f.stat().st_size for f in PLANET_MODEL_OUT.rglob("*") if f.is_file()) / (1024 * 1024)
    mat_mb = sum(f.stat().st_size for f in PLANET_MAT_TEX.rglob("*") if f.is_file()) / (1024 * 1024)

    lines = [
        "# Nylarion Studios — Spherical Planet Asset Manifest",
        "",
        "Central manifest tracking every 3D model, PBR texture material set, reused local forest/castle asset, raw-to-optimized triangle budget, and commercial license verification for the Nylarion Spherical Fantasy Planet (`/planet`).",
        "",
        f"- **Newly Built Planet GLBs (`public/models/planet/`):** `{len(manifest)}` GLBs (`{tot_mb:.2f} MB` including shared `512px` textures)",
        f"- **Newly Built Biome PBR Texture Sets (`public/assets/planet/textures/`):** `9` PBR sets (`{mat_mb:.2f} MB`, `512×512` JPEG)",
        "- **Commercial License Compliance:** `100% CC0 1.0 Public Domain` (`Poly Haven` & `AmbientCG`). Zero `CC-BY-NC*` or credential-bypassed assets.",
        "",
        "## 1. Acquired & Adapted Spherical Planet GLB Models",
        "",
        "| GLB File | Biome Role | Source & License | Raw Tris | Exported Tris | Size (KB) | Dimensions (`W × H × D` m) |",
        "| :--- | :--- | :--- | ---: | ---: | ---: | :--- |",
    ]
    for e in manifest:
        lines.append(
            f"| `{e['file']}` | {e['biome']} | {e['source']} (`{e['license']}`) | {e['raw_triangles']:,} | {e['triangles']:,} | {e['size_kb']} | `{' × '.join(str(x) for x in e['dimensions_m'])}` |"
        )
    lines.extend(
        [
            "",
            "## 2. Downloaded CC0 Biome PBR Texture Sets (`public/assets/planet/textures/`)",
            "",
            "| Prefix | Source | License | Maps Packed | Biome Role |",
            "| :--- | :--- | :--- | :--- | :--- |",
            "| `desert_sand_*` | AmbientCG `Ground093C` | `CC0 1.0` | `diff`, `nor`, `rough` | Wind-rippled golden desert dunes & flats |",
            "| `desert_rock_*` | AmbientCG `Rock029` | `CC0 1.0` | `diff`, `nor`, `rough` | Eroded orange desert sandstone cliffs |",
            "| `red_sand_*` | Poly Haven `red_sand` | `CC0 1.0` | `diff`, `nor`, `rough` | Deep ochre dune basins & canyon trails |",
            "| `red_sandstone_wall_*` | Poly Haven `red_sandstone_wall` | `CC0 1.0` | `diff`, `nor`, `rough` | Desert sandstone temple & ruin masonry |",
            "| `snow_02_*` | Poly Haven `snow_02` | `CC0 1.0` | `diff`, `nor`, `rough` | Soft arctic plateau snow & snow-dusted pines |",
            "| `snow_dunes_*` | AmbientCG `Snow008A` | `CC0 1.0` | `diff`, `nor`, `rough` | Polar wind-sculpted snow drifts |",
            "| `glacier_ice_*` | AmbientCG `Ice003` | `CC0 1.0` | `diff`, `nor`, `rough` | Fractured glacial ice peaks, cliffs & frozen lakes |",
            "| `coast_sand_01_*` | Poly Haven `coast_sand_01` | `CC0 1.0` | `diff`, `nor`, `rough` | Wet tropical/temperate beach sand |",
            "| `coral_ground_02_*` | Poly Haven `coral_ground_02` | `CC0 1.0` | `diff`, `nor`, `rough` | Shallow coral seabed & tropical reef mounds |",
            "",
            "## 3. Reused Existing Repository Assets (No Duplicate Downloads)",
            "",
            "- **Hero White-and-Gold Horse (`20`-bone `EquineSkeleton`, 9 animations):** `public/models/nylarion-horse-preview.glb` (`9,500` tris, `2,073.9 KB`, `768×768` PBR maps).",
            "- **Forest & Alpine Core (`public/models/forest/`):** `pine_hero_01.glb`, `fir_hero_01.glb`, `jacaranda_tree.glb`, `fern_cluster_01.glb`, `grass_tuft_meadow.glb`, `shrub_flower.glb`, plus terrain textures in `public/assets/forest/textures/`.",
            "- **Mountains, Caves & Castle Kits (`public/models/open-world/` & `public/models/castles/`):** `alpine_mountainside.glb`, `cavern_cliff_rock.glb`, `dark_boulder_01.glb`, `moss_boulder_03.glb`, `ancient_root_arch.glb`, `fort_tower_round.glb`, `fort_gate_wall.glb`, `fort_wall_ruined.glb`, `royal_horse_statue.glb`, `royal_gothic_statue.glb`, `ancient_ruins_01/02/03.glb`.",
            "",
            "## 4. External Source Discovery Notes",
            "",
            "- **Poly Haven (`polyhaven.com`):** Verified native `1K` glTF & PBR JSON endpoints (`CC0 1.0`); used directly for missing desert, mountain, and coastal/harbor assets.",
            "- **AmbientCG (`ambientcg.com`):** Verified native `1K-JPG` ZIP downloads (`CC0 1.0`); used for glacier ice, wind-blown snow dunes, desert dunes, and canyon sandstone.",
            "- **Quaternius (`quaternius.com`):** Verified `CC0` Google Drive pack links; stylized low-poly aesthetic deferred in favor of photorealistic Poly Haven/AmbientCG PBR scans.",
            "- **Sketchfab (`sketchfab.com`) & Fab (`fab.com`):** Inspected without bypassing credentials; unauthenticated Sketchfab `/download` endpoints return `HTTP 401`, so zero credential-gated or `CC-BY-NC*` models were bundled.",
        ]
    )
    (ROOT / "docs" / "PLANET_ASSET_MANIFEST.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"\nPLANET ASSET PIPELINE COMPLETE! {len(manifest)} GLBs ({tot_mb:.2f} MB), PBRs ({mat_mb:.2f} MB)")


if __name__ == "__main__":
    main()

