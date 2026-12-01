import io
import json
import os
import struct
import zipfile
from collections import defaultdict
from compression import zstd
from PIL import Image
from catalog_scan import parse_blend

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DOCS_DIR = os.path.join(ROOT, "docs")
THUMBS_DIR = os.path.join(DOCS_DIR, "catalogue_thumbs")
os.makedirs(THUMBS_DIR, exist_ok=True)

ZIPS = {
    "pine_forest": r"C:\Users\Administrator\Downloads\pine_forest.zip",
    "verdant_trail": r"C:\Users\Administrator\Downloads\verdant_trail.zip",
    "smugglers_cove": r"C:\Users\Administrator\Downloads\smugglers_cove_ue5.5.zip",
    "namaqualand": r"C:\Users\Administrator\Downloads\namaqualand_ue5.zip",
}

SELECTED_TEXTURE_GROUPS = {
    "forest_ground_04", "rocky_trail", "dirt_floor", "rocks_ground_01",
    "fir_bark", "fir_trunk_01", "fir_trunk_03", "fir_twig",
    "pine_bark", "pine_trunk_01", "pine_trunk_02", "pine_trunk_03", "pine_twig",
    "fern_02", "grass_medium_01", "grass_medium_02", "moss",
    "shrub_01", "shrub_02", "shrub_03", "shrub_04",
    "jacaranda_tree_trunk", "jacaranda_tree_branches", "jacaranda_tree_leaves",
    "island_tree_01", "tree_small_02",
    "rock_moss_set_01", "rock_moss_set_02", "boulder_01", "rock_07", "rock_08",
    "coastal_cliff_02", "coastal_cliff_04", "rock_face", "dead_tree", "tree_roots_01",
    "tree_roots_02", "tree_trunk", "montaigle",
}


def inspect_image_zip(zip_path, col_key):
    items = []
    with zipfile.ZipFile(zip_path) as z:
        for info in sorted(z.infolist(), key=lambda i: i.filename):
            if info.is_dir():
                continue
            ext = os.path.splitext(info.filename)[1].lower()
            if ext not in (".png", ".jpg", ".jpeg", ".hdr", ".exr"):
                continue
            name = os.path.basename(info.filename)
            sz_mb = round(info.file_size / (1024 * 1024), 2)
            dims = "EXR/HDR"
            thumb_rel = ""

            if ext in (".png", ".jpg", ".jpeg"):
                raw = z.read(info.filename)
                try:
                    im = Image.open(io.BytesIO(raw))
                    dims = f"{im.width}x{im.height}"
                    # Create lightweight preview thumbnail for diffuse / alpha / mask / screenshot
                    is_preview = any(k in name.lower() for k in ["diff", "diffuse", "alpha", "mask", "screenshot"])
                    if is_preview:
                        im_thumb = im.copy()
                        if im_thumb.mode in ("RGBA", "LA") and "_diff" in name.lower():
                            pass
                        elif im_thumb.mode not in ("RGB", "RGBA"):
                            im_thumb = im_thumb.convert("RGB")
                        im_thumb.thumbnail((320, 320))
                        tname = f"{col_key}_{os.path.splitext(name)[0]}.png"
                        im_thumb.save(os.path.join(THUMBS_DIR, tname), optimize=True)
                        thumb_rel = f"catalogue_thumbs/{tname}"
                except Exception as exc:
                    dims = f"err:{exc}"
            items.append({
                "collection": col_key,
                "name": name,
                "path": info.filename,
                "ext": ext,
                "size_mb": sz_mb,
                "resolution": dims,
                "thumb": thumb_rel,
            })
    return items


def inspect_blend_meshes(zip_path, blend_name, is_zstd, col_key):
    with zipfile.ZipFile(zip_path) as z:
        raw = z.read(blend_name)
    buf = zstd.decompress(raw) if is_zstd else raw
    blocks, ptr_map, by_name = parse_blend(buf)

    id_name_off = by_name["ID"]["fields"]["name"][2]
    me_f = by_name["Mesh"]["fields"]
    ob_f = by_name["Object"]["fields"]

    def get_name(data):
        return data[id_name_off : id_name_off + 66].split(b"\x00", 1)[0].decode("utf-8", "replace")[2:]

    mesh_users = defaultdict(list)
    ob_data_off = ob_f["data"][2]
    for code, _ptr, _sidx, _cnt, data in blocks:
        if code == "OB" and len(data) >= ob_data_off + 8:
            ob_name = get_name(data)
            dptr = struct.unpack("<Q", data[ob_data_off : ob_data_off + 8])[0]
            mesh_users[dptr].append(ob_name)

    materials = {ptr: get_name(data) for code, ptr, _, _, data in blocks if code == "MA"}

    tv_off = me_f["totvert"][2]
    tp_off = me_f["totpoly"][2]
    mat_off = me_f["mat"][2]
    tc_off = me_f["totcol"][2]

    rows = []
    for code, ptr, _sidx, _cnt, data in blocks:
        if code == "ME" and len(data) >= by_name["Mesh"]["size"]:
            nm = get_name(data)
            tv = struct.unpack("<i", data[tv_off : tv_off + 4])[0]
            tp = struct.unpack("<i", data[tp_off : tp_off + 4])[0]
            tc = struct.unpack("<h", data[tc_off : tc_off + 2])[0]
            mptr = struct.unpack("<Q", data[mat_off : mat_off + 8])[0]
            mats = []
            if tc > 0 and mptr in ptr_map:
                mb = ptr_map[mptr][4]
                for i in range(min(tc, len(mb) // 8)):
                    mp = struct.unpack("<Q", mb[i * 8 : (i + 1) * 8])[0]
                    if mp in materials:
                        mats.append(materials[mp])
            obs = mesh_users.get(ptr, [])
            if tp < 20:
                continue
            rows.append({
                "collection": col_key,
                "mesh": nm,
                "objects": obs,
                "verts": tv,
                "polys": tp,
                "materials": mats,
            })
    return rows


def inspect_ue5_uassets(zip_path, col_key):
    assets = []
    with zipfile.ZipFile(zip_path) as z:
        for info in sorted(z.infolist(), key=lambda i: i.filename):
            if info.is_dir():
                continue
            fn = info.filename
            if "/Saved/" in fn or "/Intermediate/" in fn or "/Config/" in fn:
                continue
            if not fn.endswith(".uasset"):
                continue
            name = os.path.basename(fn).replace(".uasset", "")
            kind = "Material"
            if "/Meshes/" in fn or "/meshes/" in fn:
                kind = "StaticMesh (.uasset)"
            elif "/Textures/" in fn or "/textures/" in fn:
                kind = "Texture2D (.uasset)"
            elif "/HDRIs/" in fn:
                kind = "HDRI (.uasset)"
            elif "/FoliageType/" in fn:
                kind = "FoliageType (.uasset)"
            assets.append({
                "collection": col_key,
                "name": name,
                "kind": kind,
                "path": fn,
                "size_mb": round(info.file_size / (1024 * 1024), 2),
            })
    return assets


def classify_mesh_suitability(m):
    nm = (m["objects"][0] if m["objects"] else m["mesh"]).lower()
    mats = " ".join(m["materials"]).lower()
    if any(k in nm for k in ["proxy", "shadow_tree", "shadow_cubes", "rubber_duck"]):
        return ("Skip", "Proxy/helper or unrelated asset (rubber duck / shadow cube)")
    if "lod1" in nm or m["polys"] <= 18000:
        if any(k in nm or k in mats for k in ["fern", "shrub", "grass", "moss", "ivy"]):
            return ("Selected", "Clean ground/understory vegetation mesh suitable for instancing")
        if any(k in nm or k in mats for k in ["rock", "cliff", "boulder", "stone"]):
            return ("Selected", "Natural mossy rock / cliff formation for terrain & waterfall banks")
        if any(k in nm or k in mats for k in ["jacaranda", "island_tree", "tree_small", "pine", "fir", "dead_tree", "root", "trunk"]):
            return ("Selected", "Hero or secondary tree/trunk/root structure")
    if any(k in nm for k in ["montaigle_ruins_01", "montaigle_ruins_02", "pine_trunk", "fir_trunk", "pine_sapling", "fir_sapling", "dead_tree_lod0", "tree_roots_a_lod0", "tree_roots_b_lod0", "root_cluster", "fallen_log"]):
        return ("Selected (Decimate)", "High-poly hero asset — selected with web LOD decimation")
    return ("Candidate", "Available in .blend scene")


def build_html(textures, blend_meshes, ue5_assets):
    cards_tex = []
    for t in textures:
        if not t["thumb"] and t["ext"] not in (".hdr", ".exr"):
            continue
        img_tag = f'<img src="{t["thumb"]}" loading="lazy" alt="{t["name"]}">' if t["thumb"] else '<div class="hdr-badge">HDRI / EXR SKY</div>'
        cards_tex.append(
            f'<div class="card" data-col="{t["collection"]}" data-q="{t["name"].lower()}">'
            f'{img_tag}'
            f'<div class="meta"><strong>{t["name"]}</strong>'
            f'<span>{t["collection"]} · {t["resolution"]} · {t["size_mb"]} MB</span></div></div>'
        )

    mesh_rows_html = []
    for m in sorted(blend_meshes, key=lambda x: (x["collection"], -x["polys"])):
        status, note = classify_mesh_suitability(m)
        cls = "sel" if status.startswith("Selected") else ("skip" if status == "Skip" else "cand")
        ob_str = ", ".join(m["objects"][:2]) or m["mesh"]
        mesh_rows_html.append(
            f'<tr class="{cls}" data-col="{m["collection"]}">'
            f'<td>{m["collection"]}</td>'
            f'<td><strong>{ob_str}</strong><br><small>{m["mesh"]}</small></td>'
            f'<td>{m["polys"]:,}</td>'
            f'<td>{m["verts"]:,}</td>'
            f'<td>{", ".join(m["materials"])}</td>'
            f'<td><span class="pill {cls}">{status}</span> {note}</td></tr>'
        )

    ue5_rows_html = []
    for u in ue5_assets:
        if u["kind"] not in ("StaticMesh (.uasset)", "HDRI (.uasset)") and "water" not in u["name"].lower() and "flower" not in u["name"].lower():
            continue
        ue5_rows_html.append(
            f'<tr><td>{u["collection"]}</td><td>{u["kind"]}</td>'
            f'<td><strong>{u["name"]}</strong></td><td>{u["size_mb"]} MB</td>'
            f'<td><span class="pill blk">UE5 Binary (.uasset)</span> Requires Unreal Engine 5.5+ editor export to .glb/.fbx</td></tr>'
        )

    html = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Nylarion Studios — Poly Haven Visual Asset Catalogue</title>
<style>
  body {{ font-family: Inter, system-ui, sans-serif; background:#050914; color:#e6eefc; margin:0; padding:28px; }}
  h1,h2 {{ font-family: Cinzel, Georgia, serif; color:#f7d889; }}
  .summary {{ display:grid; grid-template-columns:repeat(auto-fit,minmax(220px,1fr)); gap:14px; margin:20px 0 30px; }}
  .stat {{ background:#0b132b; border:1px solid #1e3a8a; border-radius:12px; padding:16px; }}
  .stat strong {{ display:block; font-size:26px; color:#5ce1e6; }}
  .grid {{ display:grid; grid-template-columns:repeat(auto-fill,minmax(230px,1fr)); gap:14px; }}
  .card {{ background:#0b132b; border:1px solid #1e293b; border-radius:12px; overflow:hidden; }}
  .card img {{ width:100%; height:170px; object-fit:cover; background:#02050d; display:block; }}
  .hdr-badge {{ height:170px; display:flex; align-items:center; justify-content:center; background:linear-gradient(135deg,#0f172a,#1e3a8a); color:#f7d889; font-weight:700; letter-spacing:2px; }}
  .meta {{ padding:10px 12px; font-size:12px; }}
  .meta strong {{ display:block; color:#fff; word-break:break-word; margin-bottom:4px; }}
  .meta span {{ color:#94a3b8; }}
  table {{ width:100%; border-collapse:collapse; margin-top:16px; font-size:13px; }}
  th, td {{ border-bottom:1px solid #1e293b; padding:9px 10px; text-align:left; vertical-align:top; }}
  th {{ color:#f7d889; background:#0b132b; position:sticky; top:0; }}
  .pill {{ display:inline-block; padding:2px 8px; border-radius:999px; font-size:11px; font-weight:700; }}
  .pill.sel {{ background:#065f46; color:#a7f3d0; }}
  .pill.skip {{ background:#7f1d1d; color:#fecaca; }}
  .pill.cand {{ background:#1e3a8a; color:#bfdbfe; }}
  .pill.blk {{ background:#78350f; color:#fde68a; }}
  .controls {{ margin:14px 0; display:flex; gap:10px; flex-wrap:wrap; }}
  button {{ background:#1e293b; color:#e2e8f0; border:1px solid #334155; padding:8px 14px; border-radius:8px; cursor:pointer; }}
  button:hover {{ border-color:#5ce1e6; color:#fff; }}
</style>
</head>
<body>
<h1>Nylarion Studios — Phase 1 Poly Haven Asset Catalogue</h1>
<p>Scanned directly from local downloads without modifying original archives: <code>pine_forest.zip</code>, <code>verdant_trail.zip</code>, <code>smugglers_cove_ue5.5.zip</code>, and <code>namaqualand_ue5.zip</code>.</p>

<div class="summary">
  <div class="stat"><span>Texture &amp; Sky Resources</span><strong>{len(textures)}</strong></div>
  <div class="stat"><span>Blender 3D Mesh Blocks</span><strong>{len(blend_meshes)}</strong></div>
  <div class="stat"><span>UE5 Assets Cataloged</span><strong>{len(ue5_assets)}</strong></div>
  <div class="stat"><span>Selected Forest Assets</span><strong>{sum(1 for m in blend_meshes if classify_mesh_suitability(m)[0].startswith("Selected"))}</strong></div>
</div>

<h2>1. Visual Texture, Foliage Alpha &amp; HDRI Previews</h2>
<div class="controls">
  <button onclick="filterCol('all')">All Collections</button>
  <button onclick="filterCol('pine_forest')">Pine Forest</button>
  <button onclick="filterCol('verdant_trail')">Verdant Trail</button>
  <button onclick="filterCol('smugglers_cove')">Smuggler's Cove (Preview)</button>
  <button onclick="filterCol('namaqualand')">Namaqualand (Preview)</button>
</div>
<div class="grid" id="tex-grid">
  {''.join(cards_tex)}
</div>

<h2>2. Blender 3D Meshes, Polygon Counts &amp; Visual Suitability</h2>
<table>
  <thead><tr><th>Collection</th><th>Object / Mesh</th><th>Polys</th><th>Verts</th><th>Materials</th><th>Suitability Assessment</th></tr></thead>
  <tbody>{''.join(mesh_rows_html)}</tbody>
</table>

<h2>3. Unreal Engine 5 Collection Assets (.uasset Inventory)</h2>
<p>Note: Unreal Engine editor binaries are not installed on this workstation; UE5 <code>.uasset</code> static meshes &amp; Oodle-compressed textures are cataloged below and flagged honestly for future Unreal export or Poly Haven <code>.blend/.gltf</code> download.</p>
<table>
  <thead><tr><th>Collection</th><th>Type</th><th>Asset Name</th><th>Size</th><th>Status</th></tr></thead>
  <tbody>{''.join(ue5_rows_html)}</tbody>
</table>

<script>
function filterCol(col) {{
  document.querySelectorAll('#tex-grid .card').forEach(el => {{
    el.style.display = (col === 'all' || el.dataset.col === col) ? 'block' : 'none';
  }});
}}
</script>
</body>
</html>"""

    out_html = os.path.join(DOCS_DIR, "asset-catalogue.html")
    with open(out_html, "w", encoding="utf-8") as f:
        f.write(html)
    print("Wrote", out_html)


def main():
    textures = []
    textures += inspect_image_zip(ZIPS["pine_forest"], "pine_forest")
    textures += inspect_image_zip(ZIPS["verdant_trail"], "verdant_trail")
    textures += inspect_image_zip(ZIPS["smugglers_cove"], "smugglers_cove")
    textures += inspect_image_zip(ZIPS["namaqualand"], "namaqualand")

    blend_meshes = []
    blend_meshes += inspect_blend_meshes(ZIPS["pine_forest"], "polyhaven_pine_fir_forest.blend", False, "pine_forest")
    blend_meshes += inspect_blend_meshes(ZIPS["verdant_trail"], "verdant_trail.blend", True, "verdant_trail")

    ue5_assets = []
    ue5_assets += inspect_ue5_uassets(ZIPS["smugglers_cove"], "smugglers_cove")
    ue5_assets += inspect_ue5_uassets(ZIPS["namaqualand"], "namaqualand")

    build_html(textures, blend_meshes, ue5_assets)

    with open(os.path.join(DOCS_DIR, "asset-catalogue.json"), "w", encoding="utf-8") as f:
        json.dump(
            {
                "textures_count": len(textures),
                "blend_meshes_count": len(blend_meshes),
                "ue5_assets_count": len(ue5_assets),
                "textures": textures,
                "blend_meshes": blend_meshes,
                "ue5_assets": ue5_assets,
            },
            f,
            indent=2,
        )
    print("Wrote docs/asset-catalogue.json")


if __name__ == "__main__":
    main()

