"""Export web-optimized Poly Haven forest GLBs and PBR textures.

Reads directly from the user's four downloaded Poly Haven ZIP archives
without modifying original files, targeting 8 GB RAM / integrated GPU budgets.
"""

from __future__ import annotations

import json
import math
import pathlib
import struct
import sys
import zipfile
from dataclasses import dataclass
from typing import Dict, List, Optional, Tuple

import numpy as np
from PIL import Image

try:
    from compression import zstd
except ImportError:  # pragma: no cover
    import zstandard as zstd  # type: ignore

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
from catalog_scan import parse_blend  # noqa: E402

PINE_ZIP = pathlib.Path(r"C:\Users\Administrator\Downloads\pine_forest.zip")
VERDANT_ZIP = pathlib.Path(r"C:\Users\Administrator\Downloads\verdant_trail.zip")

MODEL_OUT = ROOT / "public" / "models" / "forest"
MODEL_TEX_OUT = MODEL_OUT / "textures"
TERRAIN_TEX_OUT = ROOT / "public" / "assets" / "forest" / "textures"


@dataclass
class RawMesh:
    mesh_name: str
    obj_name: str
    verts: np.ndarray  # (N, 3) float32 glTF Y-up
    tris: np.ndarray  # (M, 3) int32 indices into verts
    tri_uvs: np.ndarray  # (M, 3, 2) float32 glTF UV (top-left origin)
    tri_mats: np.ndarray  # (M,) int32 material index
    mat_names: List[str]


def decode_rgbe(hdr_bytes: bytes) -> np.ndarray:
    """Decode an uncompressed or RLE-compressed Radiance .hdr file to linear RGB float32."""
    idx = 0
    while True:
        nl = hdr_bytes.find(b"\n", idx)
        if nl < 0:
            raise ValueError("Invalid .hdr header")
        line = hdr_bytes[idx:nl].decode("ascii", "replace").strip()
        idx = nl + 1
        if line == "":
            break
    nl = hdr_bytes.find(b"\n", idx)
    res_line = hdr_bytes[idx:nl].decode("ascii", "replace").strip()
    idx = nl + 1
    parts = res_line.split()
    h = int(parts[1])
    w = int(parts[3])
    data = memoryview(hdr_bytes)[idx:]
    pos = 0
    scanlines = np.zeros((h, w, 4), dtype=np.uint8)
    for y in range(h):
        if pos + 4 <= len(data) and data[pos] == 2 and data[pos + 1] == 2:
            sw = (int(data[pos + 2]) << 8) | int(data[pos + 3])
            if sw != w:
                raise ValueError(f"Scanline width mismatch {sw} != {w}")
            pos += 4
            for ch in range(4):
                x = 0
                while x < w:
                    code = int(data[pos])
                    pos += 1
                    if code > 128:
                        count = code - 128
                        val = int(data[pos])
                        pos += 1
                        scanlines[y, x : x + count, ch] = val
                        x += count
                    else:
                        count = code
                        scanlines[y, x : x + count, ch] = np.frombuffer(data[pos : pos + count], dtype=np.uint8)
                        pos += count
                        x += count
        else:
            row_bytes = w * 4
            scanlines[y] = np.frombuffer(data[pos : pos + row_bytes], dtype=np.uint8).reshape(w, 4)
            pos += row_bytes

    rgbe = scanlines.astype(np.float32)
    exp = rgbe[..., 3:4]
    valid = exp > 0
    scale = np.where(valid, np.ldexp(1.0, (exp - 128.0 - 8.0).astype(np.int32)), 0.0)
    rgb = rgbe[..., :3] * scale
    return rgb


def export_hdr_sky(zip_path: pathlib.Path, member: str, out_path: pathlib.Path, size=(1024, 512)) -> None:
    """Tonemap a Poly Haven HDR sky into an enchanted twilight/emerald forest sky dome texture."""
    if out_path.exists():
        return
    with zipfile.ZipFile(zip_path) as z:
        raw = z.read(member)
    rgb = decode_rgbe(raw)
    # ACES Filmic tonemap + slight cool/golden twilight balance for Nylarion Enchanted Forest
    exposure = 0.68
    c = np.maximum(rgb * exposure, 0.0)
    a, b, c_k, d, e = 2.51, 0.03, 2.43, 0.59, 0.14
    mapped = np.clip((c * (a * c + b)) / (c * (c_k * c + d) + e), 0.0, 1.0)
    # Subtle gamma sRGB encoding
    srgb = np.power(mapped, 1.0 / 2.2)
    img = Image.fromarray((np.clip(srgb, 0.0, 1.0) * 255).astype(np.uint8), mode="RGB")
    img = img.resize(size, Image.Resampling.LANCZOS)
    img.save(out_path, quality=88, optimize=True)


def sobel_normal_and_rough(img_rgb: Image.Image) -> Tuple[Image.Image, Image.Image]:
    """Derive a clean tangent-space normal map and roughness map when source nor/rough are EXR DWAA."""
    arr = np.asarray(img_rgb.convert("RGB"), dtype=np.float32) / 255.0
    lum = 0.2126 * arr[..., 0] + 0.7152 * arr[..., 1] + 0.0722 * arr[..., 2]
    # Sobel derivatives with wrap boundary
    up = np.roll(lum, -1, axis=0)
    dn = np.roll(lum, 1, axis=0)
    lf = np.roll(lum, -1, axis=1)
    rt = np.roll(lum, 1, axis=1)
    dx = (rt - lf) * 2.2
    dy = (dn - up) * 2.2
    nz = np.ones_like(dx)
    inv = 1.0 / np.sqrt(dx * dx + dy * dy + nz * nz)
    nx = (-dx * inv) * 0.5 + 0.5
    ny = (dy * inv) * 0.5 + 0.5
    nz_n = (nz * inv) * 0.5 + 0.5
    nor = np.stack([nx, ny, nz_n], axis=-1)
    nor_img = Image.fromarray((np.clip(nor, 0.0, 1.0) * 255).astype(np.uint8), mode="RGB")
    # Roughness: darker crevices rougher, exposed edges slightly smoother
    rough = np.clip(0.86 - lum * 0.24, 0.52, 0.96)
    rough_img = Image.fromarray((rough * 255).astype(np.uint8), mode="L")
    return nor_img, rough_img


def load_zip_image(z: zipfile.ZipFile, member: str) -> Image.Image:
    from io import BytesIO

    return Image.open(BytesIO(z.read(member)))


def export_pbr_set(
    z: zipfile.ZipFile,
    prefix_out: pathlib.Path,
    name: str,
    diff_member: str,
    nor_member: Optional[str] = None,
    rough_member: Optional[str] = None,
    alpha_member: Optional[str] = None,
    res: int = 512,
    jpg_quality: int = 84,
) -> Dict[str, str]:
    """Export web-sized diffuse (with optional embedded cutout alpha PNG), normal, and roughness maps."""
    prefix_out.mkdir(parents=True, exist_ok=True)
    diff_name = f"{name}_diff_alpha.png" if alpha_member else f"{name}_diff.jpg"
    nor_name = f"{name}_nor.jpg" if (nor_member or rough_member) else None
    rough_name = f"{name}_rough.jpg" if (rough_member or nor_member) else None

    files: Dict[str, str] = {"baseColor": diff_name}
    if nor_name:
        files["normal"] = nor_name
    if rough_name:
        files["roughness"] = rough_name

    needed = [prefix_out / f for f in files.values()]
    if all(p.exists() for p in needed):
        return files

    diff = load_zip_image(z, diff_member).convert("RGB").resize((res, res), Image.Resampling.LANCZOS)
    if alpha_member:
        alp = load_zip_image(z, alpha_member).convert("L").resize((res, res), Image.Resampling.LANCZOS)
        r, g, b = diff.split()
        rgba = Image.merge("RGBA", (r, g, b, alp))
        rgba.save(prefix_out / diff_name, optimize=True)
    else:
        diff.save(prefix_out / diff_name, quality=jpg_quality, optimize=True)

    if nor_member and not nor_member.lower().endswith(".exr"):
        nor = load_zip_image(z, nor_member).convert("RGB").resize((res, res), Image.Resampling.LANCZOS)
        nor.save(prefix_out / nor_name, quality=jpg_quality, optimize=True)
    elif nor_name is not None:
        nor_img, rough_img = sobel_normal_and_rough(diff)
        nor_img.save(prefix_out / nor_name, quality=jpg_quality, optimize=True)
        rough_img.save(prefix_out / rough_name, quality=80, optimize=True)

    if rough_member and not rough_member.lower().endswith(".exr") and not (prefix_out / rough_name).exists():
        rough = load_zip_image(z, rough_member).convert("L").resize((res, res), Image.Resampling.LANCZOS)
        rough.save(prefix_out / rough_name, quality=80, optimize=True)

    return files


def extract_blend_meshes(zip_path: pathlib.Path, blend_name: str, is_zstd: bool, wanted_obs: set[str]) -> Dict[str, RawMesh]:
    """Decode requested Blender objects (mesh geometry + UVs + materials) from a .blend inside a ZIP."""
    with zipfile.ZipFile(zip_path) as z:
        raw = z.read(blend_name)
    buf = zstd.decompress(raw) if is_zstd else raw
    blocks, ptr_map, by_name = parse_blend(buf)

    id_name_off = by_name["ID"]["fields"]["name"][2]
    me_f = by_name["Mesh"]["fields"]
    ob_f = by_name["Object"]["fields"]
    cd_f = by_name["CustomData"]["fields"]
    cdl_st = by_name["CustomDataLayer"]
    cdl_f = cdl_st["fields"]

    def get_name(data: bytes) -> str:
        return data[id_name_off : id_name_off + 66].split(b"\x00", 1)[0].decode("utf-8", "replace")[2:]

    mat_names_by_ptr: Dict[int, str] = {}
    mesh_by_ptr: Dict[int, tuple] = {}
    ob_by_name: Dict[str, int] = {}

    for code, ptr, _s, _c, data in blocks:
        if code == "MA":
            mat_names_by_ptr[ptr] = get_name(data)
        elif code == "ME":
            mesh_by_ptr[ptr] = (get_name(data), data)
        elif code == "OB":
            oname = get_name(data)
            dptr = struct.unpack_from("<Q", data, ob_f["data"][2])[0]
            ob_by_name[oname] = dptr

    def read_cd_layers(cd_bytes: bytes):
        tot = struct.unpack_from("<i", cd_bytes, cd_f["totlayer"][2])[0]
        lptr = struct.unpack_from("<Q", cd_bytes, cd_f["layers"][2])[0]
        out = []
        if lptr in ptr_map and tot > 0:
            ldata = ptr_map[lptr][4]
            lsz = cdl_st["size"]
            for i in range(tot):
                lb = ldata[i * lsz : (i + 1) * lsz]
                lt = struct.unpack_from("<i", lb, cdl_f["type"][2])[0]
                ln = lb[cdl_f["name"][2] : cdl_f["name"][2] + 64].split(b"\x00", 1)[0].decode("utf-8", "replace")
                dp = struct.unpack_from("<Q", lb, cdl_f["data"][2])[0]
                out.append((lt, ln, dp))
        return out

    result: Dict[str, RawMesh] = {}
    has_poly_offsets = "poly_offset_indices" in me_f

    for oname in sorted(wanted_obs):
        mptr = ob_by_name.get(oname)
        if not mptr or mptr not in mesh_by_ptr:
            raise KeyError(f"Missing Blender object {oname} in {blend_name}")
        mname, data = mesh_by_ptr[mptr]
        totvert = struct.unpack_from("<i", data, me_f["totvert"][2])[0]
        totpoly = struct.unpack_from("<i", data, me_f["totpoly"][2])[0]
        totloop = struct.unpack_from("<i", data, me_f["totloop"][2])[0]
        totcol = struct.unpack_from("<h", data, me_f["totcol"][2])[0]
        mat_arr_ptr = struct.unpack_from("<Q", data, me_f["mat"][2])[0]

        mat_names: List[str] = []
        if totcol > 0 and mat_arr_ptr in ptr_map:
            mbytes = ptr_map[mat_arr_ptr][4]
            for mi in range(min(totcol, len(mbytes) // 8)):
                mp = struct.unpack_from("<Q", mbytes, mi * 8)[0]
                mat_names.append(mat_names_by_ptr.get(mp, f"mat_{mi}"))
        if not mat_names:
            mat_names = ["default"]

        vlayers = read_cd_layers(data[me_f["vdata"][2] :])
        players = read_cd_layers(data[me_f["pdata"][2] :])
        llayers = read_cd_layers(data[me_f["ldata"][2] :])

        # 1. Vertices (Blender Z-up -> glTF Y-up: (x, z, -y))
        co_b = None
        for lt, ln, dp in vlayers:
            if dp not in ptr_map:
                continue
            raw_v = ptr_map[dp][4]
            cnt = max(1, ptr_map[dp][3])
            stride = len(raw_v) // cnt if cnt > 0 else 0
            if (lt == 0 or (lt == 48 and ln == "position")) and stride in (12, 16) and len(raw_v) >= totvert * stride:
                co_b = np.frombuffer(raw_v[: totvert * stride], dtype="<f4").reshape(totvert, stride // 4)[:, :3].copy()
                break
        if co_b is None:
            raise ValueError(f"No vertex positions found for {oname} ({mname})")

        verts_gl = np.empty_like(co_b)
        verts_gl[:, 0] = co_b[:, 0]
        verts_gl[:, 1] = co_b[:, 2]
        verts_gl[:, 2] = -co_b[:, 1]
        np.nan_to_num(verts_gl, copy=False, nan=0.0, posinf=0.0, neginf=0.0)

        # 2. Loops & UVs
        loop_verts = None
        loop_uvs = None
        if has_poly_offsets:
            # Blender 4.0
            poff_ptr = struct.unpack_from("<Q", data, me_f["poly_offset_indices"][2])[0]
            raw_po = ptr_map[poff_ptr][4]
            po_cnt = min(totpoly + 1, len(raw_po) // 4)
            poly_offsets = np.frombuffer(raw_po[: po_cnt * 4], dtype="<i4").copy()
            for lt, ln, dp in llayers:
                if dp not in ptr_map:
                    continue
                raw_l = ptr_map[dp][4]
                if lt == 11 and ln == ".corner_vert":
                    n = min(totloop, len(raw_l) // 4)
                    loop_verts = np.frombuffer(raw_l[: n * 4], dtype="<i4").copy()
                elif lt == 49 and loop_uvs is None:
                    n = min(totloop, len(raw_l) // 8)
                    loop_uvs = np.zeros((totloop, 2), dtype=np.float32)
                    loop_uvs[:n] = np.frombuffer(raw_l[: n * 8], dtype="<f4").reshape(n, 2)
            poly_mats = np.zeros(max(0, len(poly_offsets) - 1), dtype=np.int32)
            for lt, ln, dp in players:
                if lt == 11 and ln == "material_index" and dp in ptr_map:
                    raw_m = ptr_map[dp][4]
                    nm = min(len(poly_mats), len(raw_m) // 4)
                    poly_mats[:nm] = np.frombuffer(raw_m[: nm * 4], dtype="<i4")
                    break
        else:
            # Blender 3.5
            mpoly_arr = None
            for lt, _ln, dp in players:
                if lt == 25 and dp in ptr_map:
                    mpoly_arr = ptr_map[dp][4]
                    break
            if mpoly_arr is None:
                raise ValueError(f"Missing MPoly pdata for {oname}")
            np_cnt = min(totpoly, len(mpoly_arr) // 12)
            poly_starts = np.frombuffer(mpoly_arr[: np_cnt * 12], dtype=np.dtype([("ls", "<i4"), ("tl", "<i4"), ("mat", "<i2"), ("pad", "<u2")]))
            poly_offsets = np.empty(np_cnt + 1, dtype=np.int32)
            poly_offsets[:-1] = poly_starts["ls"]
            poly_offsets[-1] = poly_starts["ls"][-1] + poly_starts["tl"][-1] if np_cnt > 0 else 0
            poly_mats = poly_starts["mat"].astype(np.int32)

            for lt, _ln, dp in llayers:
                if dp not in ptr_map:
                    continue
                raw_l = ptr_map[dp][4]
                if lt == 26:
                    n = min(totloop, len(raw_l) // 8)
                    mloop = np.frombuffer(raw_l[: n * 8], dtype="<i4").reshape(n, 2)
                    loop_verts = mloop[:, 0].copy()
                elif lt == 16 and loop_uvs is None:
                    n = min(totloop, len(raw_l) // 12)
                    muv = np.frombuffer(raw_l[: n * 12], dtype="<f4").reshape(n, 3)
                    loop_uvs = np.zeros((totloop, 2), dtype=np.float32)
                    loop_uvs[:n] = muv[:, :2]

        if loop_verts is None:
            raise ValueError(f"Missing loop vertex indices for {oname}")
        if loop_uvs is None:
            loop_uvs = np.zeros((len(loop_verts), 2), dtype=np.float32)
        if len(loop_uvs) < len(loop_verts):
            padded = np.zeros((len(loop_verts), 2), dtype=np.float32)
            padded[: len(loop_uvs)] = loop_uvs
            loop_uvs = padded

        # Convert Blender bottom-left UV to glTF top-left UV
        loop_uvs[:, 1] = 1.0 - loop_uvs[:, 1]
        np.nan_to_num(loop_uvs, copy=False, nan=0.0, posinf=0.0, neginf=0.0)

        # 3. Vectorized polygon fan triangulation (handles tris, quads, and ngons)
        ls = poly_offsets[:-1]
        tl = np.diff(poly_offsets)
        valid_poly = (ls >= 0) & (tl >= 3) & ((ls + tl) <= len(loop_verts))
        ls = ls[valid_poly]
        tl = tl[valid_poly]
        poly_mats = poly_mats[valid_poly]
        totpoly_valid = len(ls)
        tri_count_est = int(np.maximum(tl - 2, 0).sum())
        tris = np.empty((tri_count_est, 3), dtype=np.int32)
        tri_uvs = np.empty((tri_count_est, 3, 2), dtype=np.float32)
        tri_mats = np.empty(tri_count_est, dtype=np.int32)

        if totpoly_valid > 0 and np.all((tl == 3) | (tl == 4)):
            is_q = tl == 4
            is_t = tl == 3
            nt = int(is_t.sum())
            nq = int(is_q.sum())
            cur = 0
            if nt > 0:
                t_ls = ls[is_t]
                i0, i1, i2 = t_ls, t_ls + 1, t_ls + 2
                tris[cur : cur + nt, 0] = loop_verts[i0]
                tris[cur : cur + nt, 1] = loop_verts[i1]
                tris[cur : cur + nt, 2] = loop_verts[i2]
                tri_uvs[cur : cur + nt, 0] = loop_uvs[i0]
                tri_uvs[cur : cur + nt, 1] = loop_uvs[i1]
                tri_uvs[cur : cur + nt, 2] = loop_uvs[i2]
                tri_mats[cur : cur + nt] = poly_mats[is_t]
                cur += nt
            if nq > 0:
                q_ls = ls[is_q]
                qi0, qi1, qi2, qi3 = q_ls, q_ls + 1, q_ls + 2, q_ls + 3
                qm = poly_mats[is_q]
                tris[cur : cur + nq, 0] = loop_verts[qi0]
                tris[cur : cur + nq, 1] = loop_verts[qi1]
                tris[cur : cur + nq, 2] = loop_verts[qi2]
                tri_uvs[cur : cur + nq, 0] = loop_uvs[qi0]
                tri_uvs[cur : cur + nq, 1] = loop_uvs[qi1]
                tri_uvs[cur : cur + nq, 2] = loop_uvs[qi2]
                tri_mats[cur : cur + nq] = qm
                cur += nq
                tris[cur : cur + nq, 0] = loop_verts[qi0]
                tris[cur : cur + nq, 1] = loop_verts[qi2]
                tris[cur : cur + nq, 2] = loop_verts[qi3]
                tri_uvs[cur : cur + nq, 0] = loop_uvs[qi0]
                tri_uvs[cur : cur + nq, 1] = loop_uvs[qi2]
                tri_uvs[cur : cur + nq, 2] = loop_uvs[qi3]
                tri_mats[cur : cur + nq] = qm
                cur += nq
        else:
            cur = 0
            for p in range(totpoly_valid):
                s = int(ls[p])
                n = int(tl[p])
                m = int(poly_mats[p])
                v0 = int(loop_verts[s])
                u0 = loop_uvs[s]
                for k in range(1, n - 1):
                    tris[cur, 0] = v0
                    tris[cur, 1] = int(loop_verts[s + k])
                    tris[cur, 2] = int(loop_verts[s + k + 1])
                    tri_uvs[cur, 0] = u0
                    tri_uvs[cur, 1] = loop_uvs[s + k]
                    tri_uvs[cur, 2] = loop_uvs[s + k + 1]
                    tri_mats[cur] = m
                    cur += 1

        # Remove NaN/degenerate vertices/triangles
        v_valid = np.all(np.isfinite(verts_gl), axis=1) & (np.abs(verts_gl).max(axis=1) < 1e4)
        valid_tri = (
            (tris[:, 0] >= 0)
            & (tris[:, 1] >= 0)
            & (tris[:, 2] >= 0)
            & (tris[:, 0] < totvert)
            & (tris[:, 1] < totvert)
            & (tris[:, 2] < totvert)
            & (tris[:, 0] != tris[:, 1])
            & (tris[:, 1] != tris[:, 2])
            & (tris[:, 2] != tris[:, 0])
            & v_valid[tris[:, 0]]
            & v_valid[tris[:, 1]]
            & v_valid[tris[:, 2]]
        )
        tris = tris[valid_tri]
        tri_uvs = tri_uvs[valid_tri]
        tri_mats = np.clip(tri_mats[valid_tri], 0, len(mat_names) - 1)

        # Compact unused vertices (especially fixes meshes like moss_patch with orphan NaN verts)
        used = np.unique(tris)
        remap = np.full(totvert, -1, dtype=np.int32)
        remap[used] = np.arange(len(used), dtype=np.int32)
        verts_gl = verts_gl[used]
        tris = remap[tris]

        result[oname] = RawMesh(
            mesh_name=mname,
            obj_name=oname,
            verts=verts_gl,
            tris=tris,
            tri_uvs=tri_uvs,
            tri_mats=tri_mats,
            mat_names=mat_names,
        )
        print(f"  loaded {oname:30s} -> verts={len(verts_gl):6d} tris={len(tris):7d} mats={mat_names}")
    return result


def decimate_mesh(mesh: RawMesh, target_tris: int, preserve_uv_seams: bool = True) -> RawMesh:
    """Fast UV-preserving spatial grid vertex clustering down to target_tris."""
    if len(mesh.tris) <= target_tris:
        return mesh

    v = mesh.verts
    tris = mesh.tris
    mn = v.min(axis=0)
    mx = v.max(axis=0)
    diag = float(np.linalg.norm(mx - mn))
    if diag < 1e-6:
        return mesh

    # Binary search spatial grid divisions N along diag to hit ~target_tris
    lo, hi = 6.0, 140.0
    best = None
    for _ in range(10):
        mid = 0.5 * (lo + hi)
        cell = diag / mid
        q = np.floor((v - mn) / cell).astype(np.int64)
        # Pack (qx, qy, qz) -> single int64 hash
        max_dim = int(mid) + 4
        h = (q[:, 0] * max_dim + q[:, 1]) * max_dim + q[:, 2]
        tri_h = h[tris]
        keep = (tri_h[:, 0] != tri_h[:, 1]) & (tri_h[:, 1] != tri_h[:, 2]) & (tri_h[:, 2] != tri_h[:, 0])
        cnt = int(keep.sum())
        best = (mid, h, keep)
        if cnt > target_tris:
            hi = mid
        else:
            lo = mid

    _, h, keep = best
    # Compute averaged centroid per spatial cluster so silhouette doesn't bias
    uniq_h, inv = np.unique(h, return_inverse=True)
    new_verts = np.zeros((len(uniq_h), 3), dtype=np.float32)
    counts = np.bincount(inv, minlength=len(uniq_h)).astype(np.float32)[:, None]
    np.add.at(new_verts, inv, v)
    new_verts /= np.maximum(counts, 1.0)

    new_tris = inv[tris[keep]].astype(np.int32)
    new_uvs = mesh.tri_uvs[keep]
    new_mats = mesh.tri_mats[keep]

    # Drop any residual degenerate zero-area triangles
    e1 = new_verts[new_tris[:, 1]] - new_verts[new_tris[:, 0]]
    e2 = new_verts[new_tris[:, 2]] - new_verts[new_tris[:, 0]]
    area2 = np.linalg.norm(np.cross(e1, e2), axis=1)
    nz = area2 > 1e-9
    new_tris = new_tris[nz]
    new_uvs = new_uvs[nz]
    new_mats = new_mats[nz]

    # Compact
    used = np.unique(new_tris)
    remap = np.full(len(new_verts), -1, dtype=np.int32)
    remap[used] = np.arange(len(used), dtype=np.int32)
    out_verts = new_verts[used]
    out_tris = remap[new_tris]

    # Apply Taubin smoothing when aggressively decimated to eliminate voxel staircase facets
    if len(out_tris) < len(mesh.tris) * 0.45 and len(out_verts) > 12:
        nv = len(out_verts)
        i0, i1, i2 = out_tris[:, 0], out_tris[:, 1], out_tris[:, 2]
        src = np.concatenate([i0, i1, i2, i1, i2, i0])
        dst = np.concatenate([i1, i2, i0, i0, i1, i2])
        deg = np.maximum(np.bincount(src, minlength=nv).astype(np.float32), 1.0)[:, None]
        for lam in (0.45, -0.42, 0.35, -0.32):
            acc = np.zeros_like(out_verts)
            np.add.at(acc, src, out_verts[dst])
            avg = acc / deg
            out_verts = out_verts + lam * (avg - out_verts)

    return RawMesh(
        mesh_name=mesh.mesh_name,
        obj_name=mesh.obj_name,
        verts=out_verts.astype(np.float32),
        tris=out_tris,
        tri_uvs=new_uvs,
        tri_mats=new_mats,
        mat_names=mesh.mat_names,
    )


def filter_material(mesh: RawMesh, mat_idx: int) -> RawMesh:
    """Keep only faces belonging to mat_idx."""
    mask = mesh.tri_mats == mat_idx
    tris = mesh.tris[mask]
    used = np.unique(tris)
    remap = np.full(len(mesh.verts), -1, dtype=np.int32)
    remap[used] = np.arange(len(used), dtype=np.int32)
    return RawMesh(
        mesh_name=mesh.mesh_name,
        obj_name=mesh.obj_name,
        verts=mesh.verts[used],
        tris=remap[tris],
        tri_uvs=mesh.tri_uvs[mask],
        tri_mats=np.zeros(int(mask.sum()), dtype=np.int32),
        mat_names=[mesh.mat_names[mat_idx]],
    )


def transform_mesh(
    mesh: RawMesh,
    offset: Tuple[float, float, float] = (0.0, 0.0, 0.0),
    rot_xyz: Tuple[float, float, float] = (0.0, 0.0, 0.0),
    scale: Tuple[float, float, float] | float = 1.0,
) -> RawMesh:
    """Apply scale, XYZ Euler rotation (radians), and translation in glTF Y-up space."""
    s = (scale, scale, scale) if isinstance(scale, (int, float)) else scale
    v = mesh.verts * np.array(s, dtype=np.float32)
    rx, ry, rz = rot_xyz
    if rx or ry or rz:
        cx, sx = math.cos(rx), math.sin(rx)
        cy, sy = math.cos(ry), math.sin(ry)
        cz, sz = math.cos(rz), math.sin(rz)
        mx = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]], dtype=np.float32)
        my = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]], dtype=np.float32)
        mz = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]], dtype=np.float32)
        rot = mz @ my @ mx
        v = v @ rot.T
    v = v + np.array(offset, dtype=np.float32)
    return RawMesh(mesh.mesh_name, mesh.obj_name, v, mesh.tris.copy(), mesh.tri_uvs.copy(), mesh.tri_mats.copy(), list(mesh.mat_names))


def center_ground_mesh(mesh: RawMesh, sink_y: float = 0.0, scale: float = 1.0, flatten_longest_xz: bool = False) -> RawMesh:
    """Center mesh in XZ and align min_y = -sink_y (optionally laying longest axis flat on XZ plane)."""
    v = mesh.verts * float(scale)
    if flatten_longest_xz and len(v) > 3:
        # Align primary elongation axis smoothly onto horizontal +X so fallen logs lie flat on terrain
        vc = v - v.mean(axis=0, keepdims=True)
        _, _, vh = np.linalg.svd(vc, full_matrices=False)
        axis = vh[0]
        if abs(axis[1]) > 0.15:
            up_target = np.array([1.0, 0.0, 0.0], dtype=np.float32)
            if axis[0] < 0:
                axis = -axis
            cross = np.cross(axis, up_target)
            cn = np.linalg.norm(cross)
            dot = float(np.clip(np.dot(axis, up_target), -1.0, 1.0))
            if cn > 1e-5:
                k = cross / cn
                kx = np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]], dtype=np.float32)
                rot = np.eye(3, dtype=np.float32) + math.sqrt(max(0.0, 1.0 - dot * dot)) * kx + (1.0 - dot) * (kx @ kx)
                v = vc @ rot.T
    mn = v.min(axis=0)
    mx = v.max(axis=0)
    cx = 0.5 * (mn[0] + mx[0])
    cz = 0.5 * (mn[2] + mx[2])
    v[:, 0] -= cx
    v[:, 2] -= cz
    v[:, 1] -= mn[1] + sink_y
    return RawMesh(mesh.mesh_name, mesh.obj_name, v.astype(np.float32), mesh.tris.copy(), mesh.tri_uvs.copy(), mesh.tri_mats.copy(), list(mesh.mat_names))


def merge_parts(parts: List[Tuple[RawMesh, int]]) -> Tuple[RawMesh, Dict[int, str]]:
    """Combine multiple (RawMesh, global_material_id) pieces into one multi-material RawMesh."""
    v_list, t_list, uv_list, m_list = [], [], [], []
    v_off = 0
    for rm, gmat in parts:
        v_list.append(rm.verts)
        t_list.append(rm.tris + v_off)
        uv_list.append(rm.tri_uvs)
        m_list.append(np.full(len(rm.tris), gmat, dtype=np.int32))
        v_off += len(rm.verts)
    combined = RawMesh(
        mesh_name="assembled",
        obj_name="assembled",
        verts=np.vstack(v_list).astype(np.float32),
        tris=np.vstack(t_list).astype(np.int32),
        tri_uvs=np.vstack(uv_list).astype(np.float32),
        tri_mats=np.concatenate(m_list).astype(np.int32),
        mat_names=[],
    )
    return combined, {}


def compute_smooth_normals(verts: np.ndarray, tris: np.ndarray) -> np.ndarray:
    """Compute area-weighted smooth vertex normals across shared positions."""
    p0 = verts[tris[:, 0]]
    p1 = verts[tris[:, 1]]
    p2 = verts[tris[:, 2]]
    fn = np.cross(p1 - p0, p2 - p0)
    vn = np.zeros_like(verts, dtype=np.float32)
    np.add.at(vn, tris[:, 0], fn)
    np.add.at(vn, tris[:, 1], fn)
    np.add.at(vn, tris[:, 2], fn)
    ln = np.linalg.norm(vn, axis=1, keepdims=True)
    safe = ln > 1e-8
    vn = np.where(safe, vn / np.maximum(ln, 1e-8), np.array([0.0, 1.0, 0.0], dtype=np.float32))
    return vn


def build_glb(
    out_path: pathlib.Path,
    mesh: RawMesh,
    materials_spec: List[Dict],
) -> None:
    """Write a valid glTF 2.0 binary (.glb) referencing external web textures under textures/."""
    out_path.parent.mkdir(parents=True, exist_ok=True)
    smooth_n = compute_smooth_normals(mesh.verts, mesh.tris)

    # Split into primitives per material index and flatten corner vertices so UV seams are exact!
    images: List[Dict] = []
    image_idx_map: Dict[str, int] = {}
    textures: List[Dict] = []
    tex_idx_map: Dict[Tuple[int, bool], int] = {}

    def get_tex(uri: str, wrap: bool = True) -> int:
        full_uri = f"textures/{uri}"
        if full_uri not in image_idx_map:
            image_idx_map[full_uri] = len(images)
            images.append({"uri": full_uri})
        ii = image_idx_map[full_uri]
        key = (ii, wrap)
        if key not in tex_idx_map:
            tex_idx_map[key] = len(textures)
            textures.append({"sampler": 0, "source": ii})
        return tex_idx_map[key]

    gltf_mats = []
    for ms in materials_spec:
        mat_def: Dict = {
            "name": ms["name"],
            "pbrMetallicRoughness": {
                "baseColorTexture": {"index": get_tex(ms["textures"]["baseColor"])},
                "metallicFactor": 0.0,
                "roughnessFactor": ms.get("roughnessFactor", 0.88),
            },
        }
        if "normal" in ms["textures"]:
            mat_def["normalTexture"] = {"index": get_tex(ms["textures"]["normal"]), "scale": ms.get("normalScale", 1.0)}
        if "roughness" in ms["textures"]:
            # Note: glTF metallicRoughnessTexture reads roughness from G channel; grayscale JPG works when exported via RGB/G!
            # We only attach if roughnessFactor stays faithful; actually RGB grayscale JPG has G = L!
            mat_def["pbrMetallicRoughness"]["metallicRoughnessTexture"] = {"index": get_tex(ms["textures"]["roughness"])}
            mat_def["pbrMetallicRoughness"]["metallicFactor"] = 0.0
            mat_def["pbrMetallicRoughness"]["roughnessFactor"] = 1.0
        if ms.get("alphaCutoff") is not None:
            mat_def["alphaMode"] = "MASK"
            mat_def["alphaCutoff"] = ms["alphaCutoff"]
            mat_def["doubleSided"] = True
        elif ms.get("doubleSided"):
            mat_def["doubleSided"] = True
        gltf_mats.append(mat_def)

    bin_chunks = bytearray()
    buffer_views = []
    accessors = []
    primitives = []

    def push_buffer(arr: np.ndarray, target: int) -> int:
        raw_b = np.ascontiguousarray(arr).tobytes()
        offset = len(bin_chunks)
        bin_chunks.extend(raw_b)
        pad = (4 - (len(bin_chunks) % 4)) % 4
        bin_chunks.extend(b"\x00" * pad)
        bv_idx = len(buffer_views)
        buffer_views.append({"buffer": 0, "byteOffset": offset, "byteLength": len(raw_b), "target": target})
        return bv_idx

    uniq_mats = sorted(int(m) for m in np.unique(mesh.tri_mats))
    for mid in uniq_mats:
        mask = mesh.tri_mats == mid
        t_sub = mesh.tris[mask]
        uv_sub = mesh.tri_uvs[mask]
        k = len(t_sub)
        if k == 0:
            continue

        # Deduplicate corners by (vertex_index, quantized_uv) for compact indexed glTF buffers
        flat_v = t_sub.reshape(-1)
        flat_uv = uv_sub.reshape(-1, 2)
        q_uv = np.round(flat_uv * 2048.0).astype(np.int64)
        keys = np.column_stack([flat_v.astype(np.int64), q_uv])
        _, first_idx, inv_idx = np.unique(keys, axis=0, return_index=True, return_inverse=True)

        u_v = flat_v[first_idx]
        pos = mesh.verts[u_v].astype(np.float32)
        nor = smooth_n[u_v].astype(np.float32)
        uv = flat_uv[first_idx].astype(np.float32)

        use_u16 = len(pos) < 65535
        idx = inv_idx.astype(np.uint16 if use_u16 else np.uint32)
        idx_comp_type = 5123 if use_u16 else 5125

        bv_pos = push_buffer(pos, 34962)
        bv_nor = push_buffer(nor, 34962)
        bv_uv = push_buffer(uv, 34962)
        bv_idx = push_buffer(idx, 34963)

        v_count = len(pos)
        acc_pos = len(accessors)
        accessors.append({
            "bufferView": bv_pos,
            "componentType": 5126,
            "count": int(v_count),
            "type": "VEC3",
            "min": [float(x) for x in pos.min(axis=0)],
            "max": [float(x) for x in pos.max(axis=0)],
        })
        acc_nor = len(accessors)
        accessors.append({"bufferView": bv_nor, "componentType": 5126, "count": int(v_count), "type": "VEC3"})
        acc_uv = len(accessors)
        accessors.append({"bufferView": bv_uv, "componentType": 5126, "count": int(v_count), "type": "VEC2"})
        acc_idx = len(accessors)
        accessors.append({"bufferView": bv_idx, "componentType": idx_comp_type, "count": int(k * 3), "type": "SCALAR"})

        primitives.append({
            "attributes": {"POSITION": acc_pos, "NORMAL": acc_nor, "TEXCOORD_0": acc_uv},
            "indices": acc_idx,
            "material": min(mid, len(gltf_mats) - 1),
        })

    gltf = {
        "asset": {"version": "2.0", "generator": "Nylarion Studios Poly Haven Asset Pipeline"},
        "scene": 0,
        "scenes": [{"nodes": [0]}],
        "nodes": [{"mesh": 0, "name": out_path.stem}],
        "meshes": [{"name": out_path.stem, "primitives": primitives}],
        "materials": gltf_mats,
        "textures": textures,
        "images": images,
        "samplers": [{"magFilter": 9729, "minFilter": 9987, "wrapS": 10497, "wrapT": 10497}],
        "bufferViews": buffer_views,
        "accessors": accessors,
        "buffers": [{"byteLength": len(bin_chunks)}],
    }

    json_bytes = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    jpad = (4 - (len(json_bytes) % 4)) % 4
    json_bytes += b" " * jpad

    bpad = (4 - (len(bin_chunks) % 4)) % 4
    bin_chunks.extend(b"\x00" * bpad)

    total_len = 12 + 8 + len(json_bytes) + 8 + len(bin_chunks)
    with open(out_path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, total_len))
        f.write(struct.pack("<II", len(json_bytes), 0x4E4F534A))
        f.write(json_bytes)
        f.write(struct.pack("<II", len(bin_chunks), 0x004E4942))
        f.write(bytes(bin_chunks))


def build_conifer_tree(
    trunk: RawMesh,
    twigs: List[RawMesh],
    start_y_frac: float,
    end_y_frac: float,
    levels: int,
    branches_per_level: int,
    base_branch_scale: float,
    tip_branch_scale: float,
    droop_rad: float,
    seed: int,
) -> RawMesh:
    """Attach genuine Poly Haven twig cards in natural botanical whorls around a decimated trunk."""
    rng = np.random.default_rng(seed)
    trunk_clean = center_ground_mesh(trunk, sink_y=0.22)
    ymax = float(trunk_clean.verts[:, 1].max())
    parts: List[Tuple[RawMesh, int]] = [(trunk_clean, 0)]

    for lv in range(levels):
        t = lv / max(1, levels - 1)
        y = ymax * (start_y_frac + (end_y_frac - start_y_frac) * t)
        scl = base_branch_scale * (1.0 - t) + tip_branch_scale * t
        yaw_off = lv * 0.87 + float(rng.uniform(-0.18, 0.18))
        n_b = branches_per_level if t < 0.78 else max(3, branches_per_level - 1)
        for bi in range(n_b):
            ang = yaw_off + (bi / n_b) * math.tau + float(rng.uniform(-0.16, 0.16))
            twig = twigs[(lv + bi + seed) % len(twigs)]
            # Normalize twig pivot so base sits slightly embedded inside trunk core
            tw_mn = twig.verts.min(axis=0)
            tw_mx = twig.verts.max(axis=0)
            tw_c = 0.5 * (tw_mn + tw_mx)
            tw_local = transform_mesh(twig, offset=(-tw_c[0] * 0.25, -tw_c[1], -tw_mn[2] * 0.85))
            pitch = droop_rad + float(rng.uniform(-0.12, 0.12)) - t * 0.25
            roll = float(rng.uniform(-0.14, 0.14))
            sc = scl * float(rng.uniform(0.86, 1.16))
            placed = transform_mesh(
                tw_local,
                offset=(0.12 * math.sin(ang), y + float(rng.uniform(-0.18, 0.18)), 0.12 * math.cos(ang)),
                rot_xyz=(pitch, ang, roll),
                scale=sc,
            )
            parts.append((placed, 1))

    # Add crown leader spray at very top
    leader = twigs[0]
    tw_mn = leader.verts.min(axis=0)
    tw_mx = leader.verts.max(axis=0)
    top = transform_mesh(
        transform_mesh(leader, offset=(-(tw_mn[0] + tw_mx[0]) * 0.5, -(tw_mn[1] + tw_mx[1]) * 0.5, -(tw_mn[2] + tw_mx[2]) * 0.5)),
        offset=(0.0, ymax * 0.96, 0.0),
        rot_xyz=(-0.85, 0.4, 0.0),
        scale=tip_branch_scale * 1.15,
    )
    parts.append((top, 1))
    merged, _ = merge_parts(parts)
    return merged


def sample_crown_anchors(verts: np.ndarray, y_thresh_frac: float, count: int, seed: int) -> np.ndarray:
    """Select well-distributed outermost branch vertices on the upper tree canopy."""
    rng = np.random.default_rng(seed)
    mn_y, mx_y = float(verts[:, 1].min()), float(verts[:, 1].max())
    y_cut = mn_y + (mx_y - mn_y) * y_thresh_frac
    cand = verts[verts[:, 1] >= y_cut]
    if len(cand) < count:
        cand = verts
    # Prefer outer radial branches rather than inner trunk core
    r2 = cand[:, 0] ** 2 + cand[:, 2] ** 2
    top_idx = np.argsort(r2)[int(len(r2) * 0.35) :]
    pool = cand[top_idx] if len(top_idx) >= count else cand
    if len(pool) > 1800:
        pool = pool[rng.choice(len(pool), 1800, replace=False)]

    # Greedy farthest-point sampling for even natural foliage clusters
    chosen = [int(rng.integers(0, len(pool)))]
    dists = np.sum((pool - pool[chosen[0]]) ** 2, axis=1)
    for _ in range(1, min(count, len(pool))):
        nxt = int(np.argmax(dists))
        chosen.append(nxt)
        d2 = np.sum((pool - pool[nxt]) ** 2, axis=1)
        dists = np.minimum(dists, d2)
    return pool[chosen]


def build_broadleaf_tree(
    trunk: RawMesh,
    leaf_cards: List[RawMesh],
    y_thresh_frac: float,
    cluster_count: int,
    leaf_scale: float,
    seed: int,
) -> RawMesh:
    """Attach genuine Poly Haven leaf/blossom clusters onto outer crown branch vertices."""
    rng = np.random.default_rng(seed)
    trunk_clean = center_ground_mesh(trunk, sink_y=0.14)
    anchors = sample_crown_anchors(trunk_clean.verts, y_thresh_frac, cluster_count, seed)
    parts: List[Tuple[RawMesh, int]] = [(trunk_clean, 0)]

    for i, pos in enumerate(anchors):
        lf = leaf_cards[i % len(leaf_cards)]
        leaf_mat_indices = [idx for idx, mname in enumerate(lf.mat_names) if 'leave' in mname.lower() or 'leaf' in mname.lower()]
        lf_idx = leaf_mat_indices[0] if leaf_mat_indices else 0
        lf_sub = filter_material(lf, lf_idx) if len(lf.mat_names) > 1 else lf
        mn, mx = lf_sub.verts.min(axis=0), lf_sub.verts.max(axis=0)
        c = 0.5 * (mn + mx)
        lf_centered = transform_mesh(lf_sub, offset=(-c[0], -c[1], -c[2]))
        ang_y = float(rng.uniform(0.0, math.tau))
        tilt_x = float(rng.uniform(-0.45, 0.45))
        roll_z = float(rng.uniform(-0.4, 0.4))
        sc = leaf_scale * float(rng.uniform(0.8, 1.35))
        placed = transform_mesh(
            lf_centered,
            offset=(float(pos[0]), float(pos[1]), float(pos[2])),
            rot_xyz=(tilt_x, ang_y, roll_z),
            scale=sc,
        )
        parts.append((placed, 1))
    merged, _ = merge_parts(parts)
    return merged


def main() -> None:
    MODEL_OUT.mkdir(parents=True, exist_ok=True)
    MODEL_TEX_OUT.mkdir(parents=True, exist_ok=True)
    TERRAIN_TEX_OUT.mkdir(parents=True, exist_ok=True)

    print("=== 1. Exporting Web-Optimized Poly Haven PBR Textures ===")
    tex_registry: Dict[str, Dict[str, str]] = {}
    with zipfile.ZipFile(PINE_ZIP) as zpf:
        tex_registry["pine_trunk_01"] = export_pbr_set(
            zpf, MODEL_TEX_OUT, "pine_trunk_01", "textures/pine_trunk_01_diff.png",
            "textures/pine_trunk_01_nor_gl.png", "textures/pine_trunk_01_rough.png", res=512
        )
        tex_registry["pine_trunk_02"] = export_pbr_set(
            zpf, MODEL_TEX_OUT, "pine_trunk_02", "textures/pine_trunk_02_diff.png",
            "textures/pine_trunk_02_nor_gl.png", "textures/pine_trunk_02_rough.png", res=512
        )
        tex_registry["fir_trunk_01"] = export_pbr_set(
            zpf, MODEL_TEX_OUT, "fir_trunk_01", "textures/fir_trunk_01_diff.png",
            "textures/fir_trunk_01_nor_gl.png", "textures/fir_trunk_01_rough.png", res=512
        )
        tex_registry["pine_bark"] = export_pbr_set(
            zpf, MODEL_TEX_OUT, "pine_bark", "textures/pine_bark_diff.png",
            "textures/pine_bark_nor_gl.png", "textures/pine_bark_rough.png", res=512
        )
        tex_registry["fir_bark"] = export_pbr_set(
            zpf, MODEL_TEX_OUT, "fir_bark", "textures/fir_bark_diff.png",
            "textures/fir_bark_nor_gl.png", "textures/fir_bark_rough.png", res=512
        )
        tex_registry["pine_twig"] = export_pbr_set(
            zpf, MODEL_TEX_OUT, "pine_twig", "textures/pine_twig_diff.png",
            "textures/pine_twig_nor_gl.png", "textures/pine_twig_rough.png",
            alpha_member="textures/pine_twig_alpha.png", res=512
        )
        tex_registry["fir_twig"] = export_pbr_set(
            zpf, MODEL_TEX_OUT, "fir_twig", "textures/fir_twig_diff.png",
            "textures/fir_twig_nor_gl.png", "textures/fir_twig_rough.png",
            alpha_member="textures/fir_twig_alpha.png", res=512
        )
        tex_registry["fern_02"] = export_pbr_set(
            zpf, MODEL_TEX_OUT, "fern_02", "textures/fern_02_diff.png",
            "textures/fern_02_nor_gl.png", "textures/fern_02_rough.png",
            alpha_member="textures/fern_02_alpha.png", res=512
        )
        tex_registry["grass_01"] = export_pbr_set(
            zpf, MODEL_TEX_OUT, "grass_01", "textures/grass_medium_01_diff.png",
            "textures/grass_medium_01_nor_gl.png", "textures/grass_medium_01_rough.png",
            alpha_member="textures/grass_medium_01_alpha.png", res=512
        )
        tex_registry["moss_01"] = export_pbr_set(
            zpf, MODEL_TEX_OUT, "moss_01", "textures/moss_diff.png",
            alpha_member="textures/moss_mask.png", res=512
        )
        tex_registry["rock_moss_01"] = export_pbr_set(
            zpf, MODEL_TEX_OUT, "rock_moss_01", "textures/rock_moss_set_01_diff.png",
            "textures/rock_moss_set_01_nor_gl.png", "textures/rock_moss_set_01_rough.png", res=512
        )
        tex_registry["rock_moss_02"] = export_pbr_set(
            zpf, MODEL_TEX_OUT, "rock_moss_02", "textures/rock_moss_set_02_diff.png",
            "textures/rock_moss_set_02_nor_gl.png", "textures/rock_moss_set_02_rough.png", res=512
        )
        tex_registry["tree_roots_01"] = export_pbr_set(
            zpf, MODEL_TEX_OUT, "tree_roots_01", "textures/tree_roots_01_diff.png",
            "textures/tree_roots_01_nor_gl.png", "textures/tree_roots_01_rough.png", res=512
        )
        tex_registry["dead_tree"] = export_pbr_set(
            zpf, MODEL_TEX_OUT, "dead_tree", "textures/dead_tree_diff.png",
            "textures/dead_tree_nor_gl.png", "textures/dead_tree_rough.png", res=512
        )
        tex_registry["ruins_01"] = export_pbr_set(
            zpf, MODEL_TEX_OUT, "ruins_01", "textures/montaigle_ruins_01_diff.jpg",
            "textures/montaigle_ruins_01_nor_gl.jpg", "textures/montaigle_ruins_01_rough.jpg", res=1024
        )
        tex_registry["ruins_02"] = export_pbr_set(
            zpf, MODEL_TEX_OUT, "ruins_02", "textures/montaigle_ruins_02_diff.jpg",
            "textures/montaigle_ruins_02_nor_gl.jpg", "textures/montaigle_ruins_02_rough.jpg", res=1024
        )
        # Terrain PBR sets (1024px)
        export_pbr_set(
            zpf, TERRAIN_TEX_OUT, "forest_ground_04", "textures/forest_ground_04_diff.png",
            "textures/forest_ground_04_nor_gl.png", "textures/forest_ground_04_rough.png", res=1024
        )
        export_pbr_set(
            zpf, TERRAIN_TEX_OUT, "rocky_trail", "textures/rocky_trail_diff.png",
            "textures/rocky_trail_nor_gl.png", "textures/rocky_trail_rough.png", res=1024
        )

    with zipfile.ZipFile(VERDANT_ZIP) as zvt:
        tex_registry["jacaranda_trunk"] = export_pbr_set(
            zvt, MODEL_TEX_OUT, "jacaranda_trunk", "textures/jacaranda_tree_trunk_diff_1k.png",
            "textures/jacaranda_tree_trunk_nor_gl_1k.png", "textures/jacaranda_tree_trunk_rough_1k.png", res=512
        )
        tex_registry["jacaranda_leaves"] = export_pbr_set(
            zvt, MODEL_TEX_OUT, "jacaranda_leaves", "textures/jacaranda_tree_leaves_diff_1k.png",
            "textures/jacaranda_tree_leaves_nor_gl_1k.png", "textures/jacaranda_tree_leaves_rough_1k.png",
            alpha_member="textures/jacaranda_tree_leaves_alpha_1k.png", res=512
        )
        tex_registry["island_trunk"] = export_pbr_set(
            zvt, MODEL_TEX_OUT, "island_trunk", "textures/island_tree_01_diff_1k.jpg",
            "textures/island_tree_01_nor_gl_1k.exr", "textures/island_tree_01_rough_1k.exr", res=512
        )
        tex_registry["island_leaves"] = export_pbr_set(
            zvt, MODEL_TEX_OUT, "island_leaves", "textures/island_tree_01_leaves_diff_1k.png",
            "textures/island_tree_01_leaves_nor_gl_1k.png", "textures/island_tree_01_leaves_rough_1k.png",
            alpha_member="textures/island_tree_01_leaves_alpha_1k.png", res=512
        )
        tex_registry["tree_small_trunk"] = export_pbr_set(
            zvt, MODEL_TEX_OUT, "tree_small_trunk", "textures/tree_small_02_diff_1k.jpg",
            "textures/tree_small_02_nor_gl_1k.exr", "textures/tree_small_02_rough_1k.exr", res=512
        )
        tex_registry["tree_small_leaves"] = export_pbr_set(
            zvt, MODEL_TEX_OUT, "tree_small_leaves", "textures/tree_small_02_leaves_diff_1k.png",
            "textures/tree_small_02_leaves_nor_gl_1k.png", "textures/tree_small_02_leaves_rough_1k.png",
            alpha_member="textures/tree_small_02_leaves_alpha_1k.png", res=512
        )
        tex_registry["shrub_01"] = export_pbr_set(
            zvt, MODEL_TEX_OUT, "shrub_01", "textures/shrub_01_diff.png",
            "textures/shrub_01_nor_gl.png", "textures/shrub_01_rough.png",
            alpha_member="textures/shrub_01_alpha.png", res=512
        )
        tex_registry["shrub_03"] = export_pbr_set(
            zvt, MODEL_TEX_OUT, "shrub_03", "textures/shrub_03_diff.png",
            "textures/shrub_03_nor_gl.png", "textures/shrub_03_rough.png",
            alpha_member="textures/shrub_03_alpha.png", res=512
        )
        tex_registry["grass_02"] = export_pbr_set(
            zvt, MODEL_TEX_OUT, "grass_02", "textures/grass_medium_02_diff.png",
            "textures/grass_medium_02_nor_gl.png", "textures/grass_medium_02_rough.png",
            alpha_member="textures/grass_medium_02_alpha.png", res=512
        )
        tex_registry["boulder_01"] = export_pbr_set(
            zvt, MODEL_TEX_OUT, "boulder_01", "textures/boulder_01_diff.png",
            "textures/boulder_01_nor_gl.png", "textures/boulder_01_rough.png", res=512
        )
        tex_registry["cliff_02"] = export_pbr_set(
            zvt, MODEL_TEX_OUT, "cliff_02", "textures/coastal_cliff_02_diff_2k.jpg",
            "textures/coastal_cliff_02_nor_gl_2k.exr", "textures/coastal_cliff_02_rough_2k.exr", res=1024
        )
        tex_registry["cliff_04"] = export_pbr_set(
            zvt, MODEL_TEX_OUT, "cliff_04", "textures/coastal_cliff_04_diff_2k.jpg",
            "textures/coastal_cliff_04_nor_gl_2k.exr", "textures/coastal_cliff_04_rough_2k.exr", res=1024
        )
        tex_registry["dead_trunk_02"] = export_pbr_set(
            zvt, MODEL_TEX_OUT, "dead_trunk_02", "textures/dead_tree_trunk_02_diff.png",
            "textures/dead_tree_trunk_02_nor_gl.png", "textures/dead_tree_trunk_02_rough.png", res=512
        )
        export_pbr_set(
            zvt, TERRAIN_TEX_OUT, "dirt_floor", "textures/dirt_floor_diff_4k.png",
            "textures/dirt_floor_nor_gl_4k.png", "textures/dirt_floor_rough_4k.png", res=1024
        )
    export_hdr_sky(VERDANT_ZIP, "textures/alps_field_2k.hdr", TERRAIN_TEX_OUT / "alps_field_sky.jpg", size=(1024, 512))

    print("\n=== 2. Extracting Blender Meshes ===")
    pf_obs = extract_blend_meshes(
        PINE_ZIP,
        "polyhaven_pine_fir_forest.blend",
        False,
        {
            "pine_trunk_01",
            "pine_trunk_02",
            "fir_trunk_01",
            "fir_trunk_03",
            "pine_branch_07",
            "pine_branch_05",
            "pine_branch_04",
            "fir_twig_main_b",
            "fir_twig_tip_b",
            "pine_sapling_small_a",
            "fir_sapling_small_01",
            "fern_02_b_lod1",
            "fern_01_d_lod1",
            "fern_01_a_lod1",
            "grass_medium_01_mid_a_lod1",
            "moss_patch_01_lod1",
            "rock_moss_set_01_rock05_lod1",
            "rock_moss_set_01_rock01_lod1",
            "rock_moss_set_01_rock04_lod1",
            "dead_tree_lod1",
            "tree_roots_a_lod1",
            "montaigle_ruins_01",
            "montaigle_ruins_02",
        },
    )

    vt_obs = extract_blend_meshes(
        VERDANT_ZIP,
        "verdant_trail.blend",
        True,
        {
            "jacaranda_tree_trunk",
            "jacaranda_tree_leaves_a",
            "jacaranda_tree_leaves_b",
            "island_tree_01_a",
            "island_tree_01_leaves_a",
            "tree_small_02_a",
            "tree_small_02_leaves_d",
            "shrub_01_f",
            "shrub_03_c",
            "grass_medium_02_c",
            "coastal_cliff_04_LOD1.002",
            "coastal_cliff_02_LOD1.001",
            "main_dead_tree_trunk",
        },
    )

    print("\n=== 3. Building & Exporting Web-Optimized Forest GLBs ===")
    manifest = []

    def emit(filename: str, raw: RawMesh, mats: List[Dict]) -> None:
        out_p = MODEL_OUT / filename
        build_glb(out_p, raw, mats)
        mn = raw.verts.min(axis=0)
        mx = raw.verts.max(axis=0)
        sz = mx - mn
        kb = out_p.stat().st_size / 1024.0
        manifest.append((filename, len(raw.tris), kb, tuple(round(float(x), 2) for x in sz)))
        print(f"  exported {filename:24s} | tris={len(raw.tris):5d} | size={kb:6.1f} KB | dims=({sz[0]:.2f}, {sz[1]:.2f}, {sz[2]:.2f})")

    # Hero Conifers (Use artist-authored clean low-poly Poly Haven branches UN-DECIMATED where compact, gently tuned for Fir)
    pine_twigs = [pf_obs["pine_branch_05"], pf_obs["pine_branch_04"]]
    fir_twigs = [decimate_mesh(pf_obs["fir_twig_tip_b"], 320), decimate_mesh(pf_obs["fir_twig_main_b"], 420)]

    emit(
        "pine_hero_01.glb",
        build_conifer_tree(decimate_mesh(pf_obs["pine_trunk_01"], 950), pine_twigs, 0.24, 0.96, 6, 4, 4.9, 2.0, 0.10, seed=11),
        [
            {"name": "pine_trunk_01", "textures": tex_registry["pine_trunk_01"], "roughnessFactor": 0.92},
            {"name": "pine_twig", "textures": tex_registry["pine_twig"], "alphaCutoff": 0.35, "roughnessFactor": 0.68},
        ],
    )
    emit(
        "pine_hero_02.glb",
        build_conifer_tree(decimate_mesh(pf_obs["pine_trunk_02"], 900), pine_twigs, 0.22, 0.95, 6, 4, 4.4, 1.8, 0.12, seed=29),
        [
            {"name": "pine_trunk_02", "textures": tex_registry["pine_trunk_02"], "roughnessFactor": 0.92},
            {"name": "pine_twig", "textures": tex_registry["pine_twig"], "alphaCutoff": 0.35, "roughnessFactor": 0.68},
        ],
    )
    emit(
        "fir_hero_01.glb",
        build_conifer_tree(decimate_mesh(pf_obs["fir_trunk_01"], 900), fir_twigs, 0.12, 0.96, 7, 4, 3.0, 0.95, 0.20, seed=41),
        [
            {"name": "fir_trunk_01", "textures": tex_registry["fir_trunk_01"], "roughnessFactor": 0.92},
            {"name": "fir_twig", "textures": tex_registry["fir_twig"], "alphaCutoff": 0.35, "roughnessFactor": 0.64},
        ],
    )

    # Saplings (trunk from sapling + crisp UN-DECIMATED twigs!)
    pine_sap_trunk = decimate_mesh(filter_material(pf_obs["pine_sapling_small_a"], 0), 260)
    emit(
        "pine_sapling.glb",
        build_conifer_tree(pine_sap_trunk, [pf_obs["pine_branch_04"], pf_obs["pine_branch_05"]], 0.26, 0.94, 4, 4, 1.4, 0.65, 0.12, seed=71),
        [
            {"name": "pine_bark", "textures": tex_registry["pine_bark"], "roughnessFactor": 0.92},
            {"name": "pine_twig", "textures": tex_registry["pine_twig"], "alphaCutoff": 0.35, "roughnessFactor": 0.68},
        ],
    )
    fir_sap_trunk = decimate_mesh(filter_material(pf_obs["fir_sapling_small_01"], 0), 260)
    emit(
        "fir_sapling.glb",
        build_conifer_tree(fir_sap_trunk, [decimate_mesh(pf_obs["fir_twig_tip_b"], 240)], 0.16, 0.95, 4, 3, 1.15, 0.5, 0.18, seed=83),
        [
            {"name": "fir_bark", "textures": tex_registry["fir_bark"], "roughnessFactor": 0.92},
            {"name": "fir_twig", "textures": tex_registry["fir_twig"], "alphaCutoff": 0.35, "roughnessFactor": 0.64},
        ],
    )

    # Broadleaf & Flowering Trees (use UN-DECIMATED leaf cards so every leaf & flower petal stays crisp!)
    emit(
        "jacaranda_tree.glb",
        build_broadleaf_tree(
            decimate_mesh(vt_obs["jacaranda_tree_trunk"], 1400),
            [vt_obs["jacaranda_tree_leaves_a"], vt_obs["jacaranda_tree_leaves_b"]],
            y_thresh_frac=0.45,
            cluster_count=24,
            leaf_scale=2.05,
            seed=101,
        ),
        [
            {"name": "jacaranda_trunk", "textures": tex_registry["jacaranda_trunk"], "roughnessFactor": 0.9},
            {"name": "jacaranda_leaves", "textures": tex_registry["jacaranda_leaves"], "alphaCutoff": 0.36, "roughnessFactor": 0.62},
        ],
    )
    emit(
        "woodland_tree.glb",
        build_broadleaf_tree(
            decimate_mesh(vt_obs["tree_small_02_a"], 950),
            [vt_obs["tree_small_02_leaves_d"]],
            y_thresh_frac=0.55,
            cluster_count=22,
            leaf_scale=1.65,
            seed=109,
        ),
        [
            {"name": "tree_small_trunk", "textures": tex_registry["tree_small_trunk"], "roughnessFactor": 0.9},
            {"name": "tree_small_leaves", "textures": tex_registry["tree_small_leaves"], "alphaCutoff": 0.36, "roughnessFactor": 0.66},
        ],
    )
    emit(
        "island_tree.glb",
        build_broadleaf_tree(
            decimate_mesh(vt_obs["island_tree_01_a"], 950),
            [decimate_mesh(vt_obs["island_tree_01_leaves_a"], 380)],
            y_thresh_frac=0.55,
            cluster_count=14,
            leaf_scale=1.9,
            seed=127,
        ),
        [
            {"name": "island_trunk", "textures": tex_registry["island_trunk"], "roughnessFactor": 0.9},
            {"name": "island_leaves", "textures": tex_registry["island_leaves"], "alphaCutoff": 0.36, "roughnessFactor": 0.66},
        ],
    )

    # Understory Foliage (native clean Poly Haven LOD1 meshes UN-DECIMATED for razor-sharp alpha cutouts)
    fern_a = center_ground_mesh(pf_obs["fern_01_a_lod1"], sink_y=0.02, scale=2.2)
    fern_b = center_ground_mesh(pf_obs["fern_02_b_lod1"], sink_y=0.02, scale=2.2)
    fern_cluster, _ = merge_parts([(fern_b, 0), (transform_mesh(fern_a, offset=(0.24, 0.0, 0.16), rot_xyz=(0, 1.3, 0), scale=0.9), 0)])
    emit("fern_cluster_01.glb", fern_cluster, [{"name": "fern_02", "textures": tex_registry["fern_02"], "alphaCutoff": 0.38, "roughnessFactor": 0.64}])

    emit(
        "fern_cluster_02.glb",
        center_ground_mesh(pf_obs["fern_01_d_lod1"], sink_y=0.02, scale=2.3),
        [{"name": "fern_02", "textures": tex_registry["fern_02"], "alphaCutoff": 0.38, "roughnessFactor": 0.64}],
    )
    emit(
        "grass_tuft_forest.glb",
        center_ground_mesh(pf_obs["grass_medium_01_mid_a_lod1"], sink_y=0.03, scale=2.35),
        [{"name": "grass_01", "textures": tex_registry["grass_01"], "alphaCutoff": 0.36, "roughnessFactor": 0.72}],
    )
    emit(
        "grass_tuft_meadow.glb",
        center_ground_mesh(vt_obs["grass_medium_02_c"], sink_y=0.03, scale=2.35),
        [{"name": "grass_02", "textures": tex_registry["grass_02"], "alphaCutoff": 0.36, "roughnessFactor": 0.72}],
    )
    emit(
        "shrub_flower.glb",
        center_ground_mesh(vt_obs["shrub_01_f"], sink_y=0.04, scale=4.2),
        [{"name": "shrub_01", "textures": tex_registry["shrub_01"], "alphaCutoff": 0.36, "roughnessFactor": 0.66}],
    )
    emit(
        "shrub_woodland.glb",
        center_ground_mesh(vt_obs["shrub_03_c"], sink_y=0.04, scale=2.5),
        [{"name": "shrub_03", "textures": tex_registry["shrub_03"], "alphaCutoff": 0.36, "roughnessFactor": 0.68}],
    )
    emit(
        "moss_patch.glb",
        center_ground_mesh(pf_obs["moss_patch_01_lod1"], sink_y=0.02, scale=1.5),
        [{"name": "moss_01", "textures": tex_registry["moss_01"], "alphaCutoff": 0.35, "roughnessFactor": 0.85}],
    )

    # Rocks, Cliffs, Logs, Roots & Ancient Ruins (native clean LOD1 + Taubin-smoothed hero cliffs/ruins)
    emit(
        "moss_rock_01.glb",
        center_ground_mesh(pf_obs["rock_moss_set_01_rock05_lod1"], sink_y=0.14, scale=9.5),
        [{"name": "rock_moss_01", "textures": tex_registry["rock_moss_01"], "roughnessFactor": 0.86}],
    )
    emit(
        "moss_rock_02.glb",
        center_ground_mesh(pf_obs["rock_moss_set_01_rock04_lod1"], sink_y=0.14, scale=8.8),
        [{"name": "rock_moss_01", "textures": tex_registry["rock_moss_01"], "roughnessFactor": 0.86}],
    )
    emit(
        "boulder_granite.glb",
        center_ground_mesh(pf_obs["rock_moss_set_01_rock01_lod1"], sink_y=0.2, scale=9.2),
        [{"name": "rock_moss_01", "textures": tex_registry["rock_moss_01"], "roughnessFactor": 0.86}],
    )
    emit(
        "cliff_wall.glb",
        center_ground_mesh(decimate_mesh(vt_obs["coastal_cliff_04_LOD1.002"], 9500), sink_y=1.2, scale=1.0),
        [{"name": "cliff_04", "textures": tex_registry["cliff_04"], "roughnessFactor": 0.9}],
    )
    emit(
        "cliff_gorge.glb",
        center_ground_mesh(decimate_mesh(vt_obs["coastal_cliff_02_LOD1.001"], 12000), sink_y=1.8, scale=1.0),
        [{"name": "cliff_02", "textures": tex_registry["cliff_02"], "roughnessFactor": 0.9}],
    )
    emit(
        "fallen_log.glb",
        center_ground_mesh(decimate_mesh(vt_obs["main_dead_tree_trunk"], 3200), sink_y=0.22, scale=1.1, flatten_longest_xz=True),
        [{"name": "dead_trunk_02", "textures": tex_registry["dead_trunk_02"], "roughnessFactor": 0.92}],
    )
    emit(
        "dead_log_pine.glb",
        center_ground_mesh(decimate_mesh(pf_obs["dead_tree_lod1"], 2400), sink_y=0.12, scale=1.45),
        [{"name": "dead_tree", "textures": tex_registry["dead_tree"], "roughnessFactor": 0.92}],
    )
    emit(
        "tree_roots.glb",
        center_ground_mesh(decimate_mesh(pf_obs["tree_roots_a_lod1"], 2800), sink_y=0.08, scale=3.2),
        [{"name": "tree_roots_01", "textures": tex_registry["tree_roots_01"], "roughnessFactor": 0.9}],
    )
    emit(
        "ancient_ruins_01.glb",
        center_ground_mesh(decimate_mesh(pf_obs["montaigle_ruins_01"], 14000), sink_y=0.65, scale=0.38),
        [{"name": "ruins_01", "textures": tex_registry["ruins_01"], "roughnessFactor": 0.92}],
    )
    emit(
        "ancient_ruins_02.glb",
        center_ground_mesh(decimate_mesh(pf_obs["montaigle_ruins_02"], 10500), sink_y=0.55, scale=0.42),
        [{"name": "ruins_02", "textures": tex_registry["ruins_02"], "roughnessFactor": 0.92}],
    )

    # Save asset export manifest JSON for documentation and runtime verification
    out_manifest = ROOT / "docs" / "forest-exported-assets.json"
    out_manifest.write_text(
        json.dumps(
            [
                {"file": fn, "triangles": tr, "size_kb": round(kb, 1), "dimensions_m": list(dims)}
                for fn, tr, kb, dims in manifest
            ],
            indent=2,
        ),
        encoding="utf-8",
    )
    total_kb = sum(m[2] for m in manifest)
    tex_kb = sum(p.stat().st_size for p in MODEL_TEX_OUT.glob("*")) / 1024.0
    terr_kb = sum(p.stat().st_size for p in TERRAIN_TEX_OUT.glob("*")) / 1024.0
    print(f"\nDONE! {len(manifest)} GLBs = {total_kb/1024:.2f} MB | model textures = {tex_kb/1024:.2f} MB | terrain/sky = {terr_kb/1024:.2f} MB")


if __name__ == "__main__":
    main()

