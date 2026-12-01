import json
import os
import struct
import zipfile
from collections import defaultdict
from compression import zstd


def parse_blend(buf):
    pos = 12
    blocks = []
    ptr_map = {}
    while pos + 24 <= len(buf):
        code_b, size, old_ptr, sdna_idx, count = struct.unpack("<4sIQII", buf[pos : pos + 24])
        pos += 24
        code = code_b.rstrip(b"\x00").decode("ascii", "replace")
        data = buf[pos : pos + size]
        pos += size
        blk = (code, old_ptr, sdna_idx, count, data)
        blocks.append(blk)
        if old_ptr:
            ptr_map[old_ptr] = blk
        if code == "ENDB":
            break

    dna = next(d for c, _, _, _, d in blocks if c == "DNA1")
    p = 8

    def align4(x):
        return (x + 3) & ~3

    num_names = struct.unpack("<I", dna[p : p + 4])[0]
    p += 4
    names = []
    for _ in range(num_names):
        e = dna.index(0, p)
        names.append(dna[p:e].decode("utf-8", "replace"))
        p = e + 1
    p = align4(p) + 4
    num_types = struct.unpack("<I", dna[p : p + 4])[0]
    p += 4
    types = []
    for _ in range(num_types):
        e = dna.index(0, p)
        types.append(dna[p:e].decode("utf-8", "replace"))
        p = e + 1
    p = align4(p) + 4
    tlens = struct.unpack(f"<{num_types}H", dna[p : p + 2 * num_types])
    p = align4(p + 2 * num_types) + 4
    num_strc = struct.unpack("<I", dna[p : p + 4])[0]
    p += 4
    by_name = {}
    for _ in range(num_strc):
        t_idx, n_fields = struct.unpack("<HH", dna[p : p + 4])
        p += 4
        fields = {}
        off = 0
        for _ in range(n_fields):
            ft, fn = struct.unpack("<HH", dna[p : p + 4])
            p += 4
            fname = names[fn]
            ftype = types[ft]
            if "*" in fname or fname.startswith("(*"):
                sz = 8
            else:
                sz = tlens[ft]
                if "[" in fname:
                    for pr in fname.split("[")[1:]:
                        sz *= int(pr.split("]")[0])
            base_n = fname.split("[")[0].lstrip("*")
            fields[base_n] = (ftype, fname, off, sz)
            off += sz
        by_name[types[t_idx]] = {"size": tlens[t_idx], "fields": fields}

    return blocks, ptr_map, by_name


def scan_blend(zip_path, blend_name, is_zstd):
    with zipfile.ZipFile(zip_path) as z:
        raw = z.read(blend_name)
    buf = zstd.decompress(raw) if is_zstd else raw
    blocks, ptr_map, by_name = parse_blend(buf)

    id_name_off = by_name["ID"]["fields"]["name"][2]
    me_f = by_name["Mesh"]["fields"]
    ob_f = by_name["Object"]["fields"]
    im_f = by_name["Image"]["fields"]

    def get_name(data):
        return data[id_name_off : id_name_off + 66].split(b"\x00", 1)[0].decode("utf-8", "replace")[2:]

    # Map Object -> Mesh pointer to count object instances & see readable Object names!
    mesh_users = defaultdict(list)
    ob_data_off = ob_f["data"][2]
    for code, _ptr, _sidx, _cnt, data in blocks:
        if code == "OB" and len(data) >= ob_data_off + 8:
            ob_name = get_name(data)
            data_ptr = struct.unpack("<Q", data[ob_data_off : ob_data_off + 8])[0]
            mesh_users[data_ptr].append(ob_name)

    # Map Images
    images = []
    im_filepath_off = im_f["filepath"][2] if "filepath" in im_f else im_f["name"][2]
    for code, ptr, _sidx, _cnt, data in blocks:
        if code == "IM" and len(data) > im_filepath_off:
            im_nm = get_name(data)
            fp = data[im_filepath_off : im_filepath_off + 256].split(b"\x00", 1)[0].decode("utf-8", "replace")
            images.append((im_nm, fp))

    # Map Materials + node textures
    materials = {}
    for code, ptr, _sidx, _cnt, data in blocks:
        if code == "MA":
            materials[ptr] = get_name(data)

    # Collect all meshes with materials and object names
    tv_off = me_f["totvert"][2]
    tp_off = me_f["totpoly"][2]
    mat_off = me_f["mat"][2]
    tc_off = me_f["totcol"][2]

    mesh_rows = []
    for code, ptr, _sidx, _cnt, data in blocks:
        if code == "ME" and len(data) >= by_name["Mesh"]["size"]:
            nm = get_name(data)
            tv = struct.unpack("<i", data[tv_off : tv_off + 4])[0]
            tp = struct.unpack("<i", data[tp_off : tp_off + 4])[0]
            tc = struct.unpack("<h", data[tc_off : tc_off + 2])[0]
            mat_arr_ptr = struct.unpack("<Q", data[mat_off : mat_off + 8])[0]
            mat_names = []
            if tc > 0 and mat_arr_ptr in ptr_map:
                mblock = ptr_map[mat_arr_ptr][4]
                for i in range(min(tc, len(mblock) // 8)):
                    mp = struct.unpack("<Q", mblock[i * 8 : (i + 1) * 8])[0]
                    if mp in materials:
                        mat_names.append(materials[mp])
            users = mesh_users.get(ptr, [])
            mesh_rows.append(
                {
                    "mesh": nm,
                    "objects": users,
                    "verts": tv,
                    "polys": tp,
                    "materials": mat_names,
                    "ptr": ptr,
                }
            )

    print(f"\n==================== {blend_name} ====================")
    print(f"Images ({len(images)}):", images[:20])
    print(f"Materials ({len(materials)}):", sorted(set(materials.values())))
    print(f"All Meshes ({len(mesh_rows)}):")
    # Deduplicate same poly+material prototypes or show all unique named assets
    for r in sorted(mesh_rows, key=lambda x: -x["polys"]):
        if r["polys"] >= 30:
            obs = ",".join(r["objects"][:3]) + (f"+{len(r['objects'])-3}" if len(r["objects"]) > 3 else "")
            print(f"  {r['mesh']:36s} | obs=[{obs:32s}] | p={r['polys']:7d} v={r['verts']:7d} | mats={r['materials']}")


if __name__ == "__main__":
    scan_blend(r"C:\Users\Administrator\Downloads\pine_forest.zip", "polyhaven_pine_fir_forest.blend", False)
    scan_blend(r"C:\Users\Administrator\Downloads\verdant_trail.zip", "verdant_trail.blend", True)

