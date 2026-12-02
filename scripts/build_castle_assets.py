"""Download, decimate, ground-align, and pack CC0 Poly Haven castle & interior GLBs + PBR maps.

Downloads strictly from verified CC0 Poly Haven API endpoints into a local scratch cache,
never duplicates existing forest/open-world packs, optimizes mesh topology & 1K textures,
and writes web-ready binary GLBs under public/models/castles/ plus shared textures under
public/assets/castles/textures/.
"""

from __future__ import annotations

import json
import math
import pathlib
import struct
import sys
import urllib.request
from typing import Dict, List, Optional, Tuple

import numpy as np
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

from export_forest_assets import RawMesh, compute_smooth_normals, decimate_mesh  # noqa: E402

CACHE_DIR = pathlib.Path(r"C:\Users\Administrator\.gemini\antigravity\brain\4480a1ca-d040-4d9d-84e6-fa3b39b0eadd\scratch\ph_cache")
CASTLE_MODEL_OUT = ROOT / "public" / "models" / "castles"
CASTLE_MODEL_TEX = CASTLE_MODEL_OUT / "textures"
CASTLE_MAT_TEX = ROOT / "public" / "assets" / "castles" / "textures"


def fetch_json(url: str) -> Dict:
    req = urllib.request.Request(url, headers={"User-Agent": "NylarionCastleBuilder/1.0"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read().decode("utf-8"))


def download_cached(url: str, dst: pathlib.Path) -> pathlib.Path:
    dst.parent.mkdir(parents=True, exist_ok=True)
    if not dst.exists():
        req = urllib.request.Request(url, headers={"User-Agent": "NylarionCastleBuilder/1.0"})
        with urllib.request.urlopen(req, timeout=60) as r:
            dst.write_bytes(r.read())
    return dst


def download_ph_gltf(slug: str) -> Tuple[pathlib.Path, Dict]:
    """Download 1k Poly Haven glTF + .bin + textures into scratch cache cleanly."""
    base = CACHE_DIR / slug
    gltf_p = base / f"{slug}.gltf"
    files = fetch_json(f"https://api.polyhaven.com/files/{slug}")
    res_dict = files.get("gltf") or {}
    res_key = "1k" if "1k" in res_dict else sorted(res_dict.keys())[0]
    g_entry = res_dict[res_key]["gltf"]
    download_cached(g_entry["url"], gltf_p)
    for rel, meta in (g_entry.get("include") or {}).items():
        download_cached(meta["url"], base / rel)
    return base, json.loads(gltf_p.read_text(encoding="utf-8"))


def read_accessor(gltf: Dict, bin_data: bytes, acc_idx: int) -> np.ndarray:
    acc = gltf["accessors"][acc_idx]
    bv = gltf["bufferViews"][acc["bufferView"]]
    offset = int(bv.get("byteOffset", 0)) + int(acc.get("byteOffset", 0))
    count = int(acc["count"])
    ct = int(acc["componentType"])
    t = acc["type"]
    dtype_map = {
        5120: np.int8,
        5121: np.uint8,
        5122: np.int16,
        5123: np.uint16,
        5125: np.uint32,
        5126: np.float32,
    }
    comp_map = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}
    dt = dtype_map[ct]
    nc = comp_map[t]
    stride = bv.get("byteStride")
    item_sz = np.dtype(dt).itemsize * nc
    if stride and stride != item_sz:
        out = np.empty((count, nc), dtype=dt)
        for i in range(count):
            p = offset + i * stride
            out[i] = np.frombuffer(bin_data, dtype=dt, count=nc, offset=p)
    else:
        out = np.frombuffer(bin_data, dtype=dt, count=count * nc, offset=offset).copy()
        if nc > 1:
            out = out.reshape(count, nc)
    if acc.get("normalized") and dt in (np.uint8, np.uint16):
        out = out.astype(np.float32) / (255.0 if dt == np.uint8 else 65535.0)
    return out


def node_matrix(node: Dict) -> np.ndarray:
    if "matrix" in node:
        return np.array(node["matrix"], dtype=np.float32).reshape(4, 4).T
    t = np.array(node.get("translation", [0.0, 0.0, 0.0]), dtype=np.float32)
    s = np.array(node.get("scale", [1.0, 1.0, 1.0]), dtype=np.float32)
    qx, qy, qz, qw = node.get("rotation", [0.0, 0.0, 0.0, 1.0])
    rot = np.array(
        [
            [1 - 2 * (qy * qy + qz * qz), 2 * (qx * qy - qz * qw), 2 * (qx * qz + qy * qw), 0.0],
            [2 * (qx * qy + qz * qw), 1 - 2 * (qx * qx + qz * qz), 2 * (qy * qz - qx * qw), 0.0],
            [2 * (qx * qz - qy * qw), 2 * (qy * qz + qx * qw), 1 - 2 * (qx * qx + qy * qy), 0.0],
            [0.0, 0.0, 0.0, 1.0],
        ],
        dtype=np.float32,
    )
    scale_m = np.diag([s[0], s[1], s[2], 1.0]).astype(np.float32)
    trans_m = np.eye(4, dtype=np.float32)
    trans_m[:3, 3] = t
    return trans_m @ rot @ scale_m


def extract_gltf_nodes_to_raw(
    base_dir: pathlib.Path,
    gltf: Dict,
    node_filter: Optional[set[str]] = None,
    apply_node_transforms: bool = True,
) -> Tuple[RawMesh, List[Dict]]:
    """Load selected nodes from a Poly Haven glTF into one combined RawMesh + original glTF material table."""
    buf_uri = gltf["buffers"][0]["uri"]
    bin_data = (base_dir / buf_uri).read_bytes()
    nodes = gltf.get("nodes", [])

    # Build parent chain for world transform if root hierarchy exists
    parent_map: Dict[int, int] = {}
    for pi, nd in enumerate(nodes):
        for ci in nd.get("children", []):
            parent_map[ci] = pi

    def world_mat(ni: int) -> np.ndarray:
        if not apply_node_transforms:
            return np.eye(4, dtype=np.float32)
        m = node_matrix(nodes[ni])
        cur = ni
        while cur in parent_map:
            cur = parent_map[cur]
            m = node_matrix(nodes[cur]) @ m
        return m

    verts_list, tris_list, uvs_list, mats_list = [], [], [], []
    v_off = 0
    for ni, nd in enumerate(nodes):
        if "mesh" not in nd:
            continue
        nname = nd.get("name", f"node_{ni}")
        if node_filter is not None and nname not in node_filter:
            continue
        wm = world_mat(ni)
        mesh = gltf["meshes"][nd["mesh"]]
        for pr in mesh.get("primitives", []):
            pos = read_accessor(gltf, bin_data, pr["attributes"]["POSITION"]).astype(np.float32)
            pos_h = np.hstack([pos, np.ones((len(pos), 1), dtype=np.float32)])
            pos_w = (pos_h @ wm.T)[:, :3]
            if "TEXCOORD_0" in pr["attributes"]:
                uv = read_accessor(gltf, bin_data, pr["attributes"]["TEXCOORD_0"]).astype(np.float32)
            else:
                uv = np.zeros((len(pos), 2), dtype=np.float32)
            if "indices" in pr:
                idx = read_accessor(gltf, bin_data, pr["indices"]).astype(np.int32).reshape(-1, 3)
            else:
                idx = np.arange(len(pos), dtype=np.int32).reshape(-1, 3)
            mat_i = int(pr.get("material", 0))
            verts_list.append(pos_w)
            tris_list.append(idx + v_off)
            uvs_list.append(uv[idx])
            mats_list.append(np.full(len(idx), mat_i, dtype=np.int32))
            v_off += len(pos_w)

    all_verts = np.vstack(verts_list).astype(np.float32)
    all_tris = np.vstack(tris_list).astype(np.int32)
    all_uvs = np.vstack(uvs_list).astype(np.float32)
    all_mats = np.concatenate(mats_list).astype(np.int32)
    orig_mats = gltf.get("materials", [{"name": "default"}])
    return (
        RawMesh(
            mesh_name="castle_part",
            obj_name="castle_part",
            verts=all_verts,
            tris=all_tris,
            tri_uvs=all_uvs,
            tri_mats=all_mats,
            mat_names=[m.get("name", f"mat_{i}") for i, m in enumerate(orig_mats)],
        ),
        orig_mats,
    )


def copy_opt_tex(
    src_path: pathlib.Path,
    out_name: str,
    max_res: int = 512,
    tex_dir: pathlib.Path = CASTLE_MODEL_TEX,
) -> str:
    """Normalize downloaded texture into tex_dir as compact web JPEG/PNG."""
    tex_dir.mkdir(parents=True, exist_ok=True)
    dst = tex_dir / out_name
    if src_path.exists():
        im = Image.open(src_path)
        if dst.suffix.lower() == ".png":
            im = im.convert("RGBA")
        else:
            im = im.convert("RGB")
        if max(im.size) > max_res:
            im.thumbnail((max_res, max_res), Image.Resampling.LANCZOS)
        if dst.suffix.lower() == ".png":
            im.save(dst, optimize=True)
        else:
            im.save(dst, quality=82, optimize=True)
    return f"textures/{out_name}"


def export_castle_glb(
    out_path: pathlib.Path,
    raw: RawMesh,
    src_dir: pathlib.Path,
    src_gltf: Dict,
    orig_mats: List[Dict],
    max_tex_res: int = 512,
    emissive_mats: Optional[Dict[str, List[float]]] = None,
    tex_dir: Optional[pathlib.Path] = None,
) -> Dict:
    """Write an optimized glTF 2.0 binary (.glb) preserving full ORM/Normal/Emissive materials."""
    out_path.parent.mkdir(parents=True, exist_ok=True)
    resolved_tex_dir = tex_dir or (out_path.parent / "textures")
    smooth_n = compute_smooth_normals(raw.verts, raw.tris)

    used_mat_indices = sorted(set(int(x) for x in raw.tri_mats))
    remap_mat = {old_i: new_i for new_i, old_i in enumerate(used_mat_indices)}

    images: List[Dict] = []
    img_map: Dict[str, int] = {}
    textures: List[Dict] = []

    def add_src_tex(tex_info: Optional[Dict]) -> Optional[int]:
        if not tex_info:
            return None
        ti = tex_info["index"]
        img_idx = src_gltf["textures"][ti]["source"]
        src_uri = src_gltf["images"][img_idx]["uri"]
        fname = pathlib.Path(src_uri).name
        rel = copy_opt_tex(src_dir / src_uri, fname, max_res=max_tex_res, tex_dir=resolved_tex_dir)
        if rel not in img_map:
            img_map[rel] = len(images)
            images.append({"uri": rel})
        ii = img_map[rel]
        t_out_idx = len(textures)
        textures.append({"sampler": 0, "source": ii})
        return t_out_idx

    gltf_mats = []
    for old_i in used_mat_indices:
        om = orig_mats[old_i]
        m_name = om.get("name", f"mat_{old_i}")
        pbr = om.get("pbrMetallicRoughness", {})
        new_pbr: Dict = {}
        if "baseColorFactor" in pbr:
            new_pbr["baseColorFactor"] = pbr["baseColorFactor"]
        bc_i = add_src_tex(pbr.get("baseColorTexture"))
        if bc_i is not None:
            new_pbr["baseColorTexture"] = {"index": bc_i}
        mr_i = add_src_tex(pbr.get("metallicRoughnessTexture"))
        if mr_i is not None:
            new_pbr["metallicRoughnessTexture"] = {"index": mr_i}
        new_pbr["metallicFactor"] = pbr.get("metallicFactor", 0.0 if mr_i is None else 1.0)
        new_pbr["roughnessFactor"] = pbr.get("roughnessFactor", 0.85 if mr_i is None else 1.0)

        mat_def: Dict = {"name": m_name, "pbrMetallicRoughness": new_pbr}
        nor_i = add_src_tex(om.get("normalTexture"))
        if nor_i is not None:
            mat_def["normalTexture"] = {"index": nor_i, "scale": om["normalTexture"].get("scale", 1.0)}
        occ_i = add_src_tex(om.get("occlusionTexture"))
        if occ_i is not None:
            mat_def["occlusionTexture"] = {"index": occ_i, "strength": om["occlusionTexture"].get("strength", 0.85)}
        if om.get("alphaMode"):
            mat_def["alphaMode"] = om["alphaMode"]
        if om.get("alphaCutoff") is not None:
            mat_def["alphaCutoff"] = om["alphaCutoff"]
        if om.get("doubleSided"):
            mat_def["doubleSided"] = True
        if emissive_mats and any(k in m_name.lower() for k in emissive_mats):
            for k, ev in emissive_mats.items():
                if k in m_name.lower():
                    mat_def["emissiveFactor"] = ev
                    break
        elif om.get("emissiveFactor"):
            mat_def["emissiveFactor"] = om["emissiveFactor"]
        gltf_mats.append(mat_def)

    bin_chunks = bytearray()
    buffer_views = []
    accessors = []
    primitives = []

    def push_buf(arr: np.ndarray, target: int) -> int:
        raw_b = np.ascontiguousarray(arr).tobytes()
        off = len(bin_chunks)
        bin_chunks.extend(raw_b)
        pad = (4 - (len(bin_chunks) % 4)) % 4
        bin_chunks.extend(b"\x00" * pad)
        idx = len(buffer_views)
        buffer_views.append({"buffer": 0, "byteOffset": off, "byteLength": len(raw_b), "target": target})
        return idx

    for old_i in used_mat_indices:
        mask = raw.tri_mats == old_i
        if not np.any(mask):
            continue
        sub_t = raw.tris[mask]
        c_pos = raw.verts[sub_t].reshape(-1, 3).astype(np.float32)
        c_nrm = smooth_n[sub_t].reshape(-1, 3).astype(np.float32)
        c_uv = raw.tri_uvs[mask].reshape(-1, 2).astype(np.float32)
        n_v = len(c_pos)
        if n_v < 65535:
            c_idx = np.arange(n_v, dtype=np.uint16)
            idx_ct = 5123
        else:
            c_idx = np.arange(n_v, dtype=np.uint32)
            idx_ct = 5125

        bv_p = push_buf(c_pos, 34962)
        bv_n = push_buf(c_nrm, 34962)
        bv_u = push_buf(c_uv, 34962)
        bv_i = push_buf(c_idx, 34963)

        acc_p = len(accessors)
        accessors.append(
            {
                "bufferView": bv_p,
                "componentType": 5126,
                "count": n_v,
                "type": "VEC3",
                "min": c_pos.min(axis=0).tolist(),
                "max": c_pos.max(axis=0).tolist(),
            }
        )
        acc_n = len(accessors)
        accessors.append({"bufferView": bv_n, "componentType": 5126, "count": n_v, "type": "VEC3"})
        acc_u = len(accessors)
        accessors.append({"bufferView": bv_u, "componentType": 5126, "count": n_v, "type": "VEC2"})
        acc_i = len(accessors)
        accessors.append({"bufferView": bv_i, "componentType": idx_ct, "count": n_v, "type": "SCALAR"})

        primitives.append(
            {
                "attributes": {"POSITION": acc_p, "NORMAL": acc_n, "TEXCOORD_0": acc_u},
                "indices": acc_i,
                "material": remap_mat[old_i],
            }
        )

    gltf_out: Dict = {
        "asset": {"version": "2.0", "generator": "Nylarion Studios CC0 Castle Optimizer"},
        "scene": 0,
        "scenes": [{"nodes": [0]}],
        "nodes": [{"mesh": 0, "name": out_path.stem}],
        "meshes": [{"name": out_path.stem, "primitives": primitives}],
        "materials": gltf_mats,
        "buffers": [{"byteLength": len(bin_chunks)}],
        "bufferViews": buffer_views,
        "accessors": accessors,
    }
    if images:
        gltf_out["images"] = images
        gltf_out["textures"] = textures
        gltf_out["samplers"] = [{"magFilter": 9729, "minFilter": 9987, "wrapS": 10497, "wrapT": 10497}]

    json_b = json.dumps(gltf_out, separators=(",", ":")).encode("utf-8")
    json_pad = (4 - (len(json_b) % 4)) % 4
    json_b += b" " * json_pad
    bin_pad = (4 - (len(bin_chunks) % 4)) % 4
    bin_chunks.extend(b"\x00" * bin_pad)
    tot_len = 12 + 8 + len(json_b) + 8 + len(bin_chunks)
    blob = (
        struct.pack("<3I", 0x46546C67, 2, tot_len)
        + struct.pack("<2I", len(json_b), 0x4E4F534A)
        + json_b
        + struct.pack("<2I", len(bin_chunks), 0x004E4942)
        + bin_chunks
    )
    out_path.write_bytes(blob)

    mn = raw.verts.min(axis=0)
    mx = raw.verts.max(axis=0)
    sz = [round(float(x), 2) for x in (mx - mn)]
    kb = round(out_path.stat().st_size / 1024.0, 1)
    print(f"  exported {out_path.name:28s} | tris={len(raw.tris):5d} | size={kb:6.1f} KB | dims={tuple(sz)}")
    return {"file": out_path.name, "triangles": int(len(raw.tris)), "size_kb": kb, "dimensions_m": sz}


def ground_center_raw(
    raw: RawMesh,
    sink_y: float = 0.0,
    scale: float = 1.0,
    align_top: bool = False,
    rot_y_deg: float = 0.0,
) -> RawMesh:
    v = raw.verts.astype(np.float32) * float(scale)
    if rot_y_deg:
        r = math.radians(rot_y_deg)
        c, s = math.cos(r), math.sin(r)
        rot = np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]], dtype=np.float32)
        v = v @ rot.T
    mn = v.min(axis=0)
    mx = v.max(axis=0)
    v[:, 0] -= 0.5 * (mn[0] + mx[0])
    v[:, 2] -= 0.5 * (mn[2] + mx[2])
    if align_top:
        v[:, 1] -= mx[1]
    else:
        v[:, 1] -= mn[1] + sink_y
    return RawMesh(raw.mesh_name, raw.obj_name, v, raw.tris.copy(), raw.tri_uvs.copy(), raw.tri_mats.copy(), list(raw.mat_names))


def download_pbr_texture_set(slug: str, out_dir: pathlib.Path = CASTLE_MAT_TEX) -> None:
    """Download 1K Diffuse and Normal maps from Poly Haven cleanly and downscale to compact 512px web JPEGs."""
    out_dir.mkdir(parents=True, exist_ok=True)
    files = fetch_json(f"https://api.polyhaven.com/files/{slug}")
    for map_key, out_suffix in [("Diffuse", "diff"), ("nor_gl", "nor"), ("Rough", "rough")]:
        out_p = out_dir / f"{slug}_{out_suffix}.jpg"
        m_dict = files.get(map_key) or {}
        if not isinstance(m_dict, dict):
            continue
        res = "1k" if "1k" in m_dict else ("2k" if "2k" in m_dict else sorted(m_dict.keys())[0])
        fmt_dict = m_dict[res]
        fmt = "jpg" if "jpg" in fmt_dict else ("png" if "png" in fmt_dict else list(fmt_dict.keys())[0])
        url = fmt_dict[fmt]["url"]
        tmp = CACHE_DIR / "pbr_raw" / f"{slug}_{out_suffix}.{fmt}"
        download_cached(url, tmp)
        im = Image.open(tmp).convert("RGB")
        if max(im.size) > 512:
            im.thumbnail((512, 512), Image.Resampling.LANCZOS)
        im.save(out_p, quality=82, optimize=True)
    print(f"  pbr set {slug:24s} -> ready in {out_dir.relative_to(ROOT).as_posix()}/")


def main() -> None:
    CASTLE_MODEL_OUT.mkdir(parents=True, exist_ok=True)
    manifest: List[Dict] = []

    print("=== 1. Extracting & Optimizing Poly Haven CC0 Castle PBR Sets ===")
    for tex_slug in [
        "marble_01",
        "medieval_blocks_03",
        "roof_slates_02",
        "floor_tiles_06",
        "brick_moss_001",
        "castle_brick_02_red",
    ]:
        download_pbr_texture_set(tex_slug)

    print("\n=== 2. Building Modular Ancient Fort GLBs (Poly Haven modular_fort_01 CC0) ===")
    fort_dir, fort_gltf = download_ph_gltf("modular_fort_01")
    fort_specs = [
        ("fort_tower_round.glb", {"modular_fort_01_tower_round"}, 0, 0.35, 0.0),
        ("fort_gate_wall.glb", {"modular_fort_01_wall_thin_gate_01"}, 0, 0.25, 90.0),
        ("fort_wall_thick.glb", {"modular_fort_01_wall_thick_straight_01"}, 0, 0.25, 90.0),
        ("fort_wall_short.glb", {"modular_fort_01_wall_thin_straight_04"}, 0, 0.25, 90.0),
        ("fort_wall_ruined.glb", {"modular_fort_01_wall_thick_straight_02"}, 4200, 0.25, 90.0),
        ("fort_stairs.glb", {"modular_fort_01_wall_stairs_straight_01"}, 0, 0.15, 0.0),
    ]
    for fn, nodeset, dec_target, sink_y, rot_y in fort_specs:
        raw, mats = extract_gltf_nodes_to_raw(fort_dir, fort_gltf, nodeset, apply_node_transforms=False)
        if dec_target > 0:
            raw = decimate_mesh(raw, dec_target)
        raw = ground_center_raw(raw, sink_y=sink_y, rot_y_deg=rot_y)
        entry = export_castle_glb(CASTLE_MODEL_OUT / fn, raw, fort_dir, fort_gltf, mats)
        entry["source"] = f"Poly Haven modular_fort_01 ({','.join(nodeset)})"
        entry["license"] = "CC0 1.0 Public Domain"
        manifest.append(entry)

    print("\n=== 3. Optimizing Poly Haven CC0 Gates, Statues, Interiors, Flora & Mountain ===")
    prop_specs = [
        ("large_castle_door", "castle_door_oak.glb", None, 2000, 1.0, 0.0, False, 0.0, None),
        ("large_iron_gate", "castle_iron_gate.glb", None, 2600, 1.0, 0.0, False, 0.0, None),
        ("gothic_statue", "royal_gothic_statue.glb", None, 2400, 1.45, 0.0, False, 0.0, None),
        ("horse_statue_01", "royal_horse_statue.glb", None, 2400, 9.5, 0.0, False, 0.0, None),
        ("Chandelier_01", "royal_chandelier.glb", None, 2200, 1.55, 0.0, True, 0.0, {"lamps": [2.2, 1.65, 0.78]}),
        ("lantern_chandelier_01", "lantern_chandelier.glb", None, 1800, 1.25, 0.0, True, 0.0, {"lamp": [2.4, 1.85, 0.85]}),
        ("GothicCabinet_01", "gothic_cabinet.glb", None, 1600, 1.08, 0.0, False, 0.0, None),
        ("round_wooden_table_01", "council_table.glb", None, 1200, 1.15, 0.0, False, 0.0, None),
        ("wooden_lantern_01", "courtyard_lantern.glb", None, 950, 1.15, 0.0, False, 0.0, {"glass": [1.8, 1.25, 0.45]}),
        ("stone_fire_pit", "ancient_brazier.glb", None, 1500, 1.15, 0.05, False, 0.0, None),
        ("brass_goblets", "brass_goblets.glb", None, 900, 1.15, 0.0, False, 0.0, None),
        ("flower_empodium", "meadow_flower_gold.glb", None, 1200, 1.35, 0.02, False, 0.0, None),
        ("flower_ursinia", "meadow_flower_sun.glb", None, 1100, 0.95, 0.02, False, 0.0, None),
        ("mountainside", "alpine_mountainside.glb", None, 2600, 2.35, 0.65, False, 0.0, None),
    ]
    for slug, fn, nfilter, dec_t, sc, sink, top_align, rot_y, em_map in prop_specs:
        sdir, sgltf = download_ph_gltf(slug)
        raw, mats = extract_gltf_nodes_to_raw(sdir, sgltf, nfilter, apply_node_transforms=True)
        if dec_t > 0:
            raw = decimate_mesh(raw, dec_t)
        raw = ground_center_raw(raw, sink_y=sink, scale=sc, align_top=top_align, rot_y_deg=rot_y)
        entry = export_castle_glb(CASTLE_MODEL_OUT / fn, raw, sdir, sgltf, mats, emissive_mats=em_map)
        entry["source"] = f"Poly Haven {slug}"
        entry["license"] = "CC0 1.0 Public Domain"
        manifest.append(entry)

    # Hero single candelabrum from brass_candleholders (first node avoids bundling all 3 variants + 14 maps)
    bdir, bgltf = download_ph_gltf("brass_candleholders")
    first_candle_node = {bgltf["nodes"][0].get("name", "node_0")}
    raw_c, mats_c = extract_gltf_nodes_to_raw(bdir, bgltf, first_candle_node, apply_node_transforms=False)
    raw_c = ground_center_raw(decimate_mesh(raw_c, 1400), sink_y=0.0, scale=1.25)
    c_entry = export_castle_glb(
        CASTLE_MODEL_OUT / "brass_candelabra.glb",
        raw_c,
        bdir,
        bgltf,
        mats_c,
        emissive_mats={"flame": [2.8, 1.75, 0.65]},
    )
    c_entry["source"] = "Poly Haven brass_candleholders (01)"
    c_entry["license"] = "CC0 1.0 Public Domain"
    manifest.append(c_entry)

    (ROOT / "docs" / "castle-exported-assets.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    tot_mb = sum(f.stat().st_size for f in CASTLE_MODEL_OUT.rglob("*") if f.is_file()) / (1024 * 1024)
    mat_mb = sum(f.stat().st_size for f in CASTLE_MAT_TEX.rglob("*") if f.is_file()) / (1024 * 1024)
    print(f"\nCASTLE ASSET PIPELINE COMPLETE! {len(manifest)} GLBs ({tot_mb:.2f} MB w/ textures), Architectural PBRs ({mat_mb:.2f} MB)")


if __name__ == "__main__":
    main()

