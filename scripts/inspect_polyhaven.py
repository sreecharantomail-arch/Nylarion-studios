import os
import struct
import zipfile
from compression import zstd


def parse_dna(buf):
    pos = 12
    blocks = []
    while pos + 24 <= len(buf):
        code_b, size, old_ptr, sdna_idx, count = struct.unpack("<4sIQII", buf[pos : pos + 24])
        pos += 24
        code = code_b.rstrip(b"\x00").decode("ascii", "replace")
        data = buf[pos : pos + size]
        pos += size
        blocks.append((code, old_ptr, sdna_idx, count, data))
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
    p = align4(p)
    assert dna[p : p + 4] == b"TYPE"
    p += 4
    num_types = struct.unpack("<I", dna[p : p + 4])[0]
    p += 4
    types = []
    for _ in range(num_types):
        e = dna.index(0, p)
        types.append(dna[p:e].decode("utf-8", "replace"))
        p = e + 1
    p = align4(p)
    assert dna[p : p + 4] == b"TLEN"
    p += 4
    tlens = struct.unpack(f"<{num_types}H", dna[p : p + 2 * num_types])
    p = align4(p + 2 * num_types)
    assert dna[p : p + 4] == b"STRC"
    p += 4
    num_strc = struct.unpack("<I", dna[p : p + 4])[0]
    p += 4
    structs = []
    by_name = {}
    for _ in range(num_strc):
        t_idx, n_fields = struct.unpack("<HH", dna[p : p + 4])
        p += 4
        fields = []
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
            fields.append((ftype, fname, off, sz))
            off += sz
        st = {"type": types[t_idx], "size": tlens[t_idx], "fields": fields}
        structs.append(st)
        by_name[types[t_idx]] = st
    return blocks, structs, by_name


def inspect_blend(zip_path, blend_name, is_zstd):
    with zipfile.ZipFile(zip_path) as z:
        raw = z.read(blend_name)
    buf = zstd.decompress(raw) if is_zstd else raw
    blocks, _structs, by_name = parse_dna(buf)
    id_st = by_name["ID"]
    name_off = next(off for _, fn, off, _ in id_st["fields"] if fn.startswith("name["))
    me_st = by_name["Mesh"]
    me_fields = {fn: (ft, off, sz) for ft, fn, off, sz in me_st["fields"]}
    print(f"\n=== {blend_name} ===")
    print("  Mesh fields:", [fn for fn in me_fields if any(k in fn for k in ["tot", "num", "data", "mat", "flag", "id"])])

    totvert_off = me_fields["totvert"][1] if "totvert" in me_fields else me_fields.get("verts_num", (None, -1))[1]
    totpoly_off = me_fields["totpoly"][1] if "totpoly" in me_fields else me_fields.get("faces_num", (None, -1))[1]

    meshes = []
    for code, ptr, sidx, cnt, data in blocks:
        if code == "ME" and len(data) >= me_st["size"]:
            nm = data[name_off : name_off + 66].split(b"\x00", 1)[0].decode("utf-8", "replace")[2:]
            tv = struct.unpack("<i", data[totvert_off : totvert_off + 4])[0] if totvert_off >= 0 else -1
            tp = struct.unpack("<i", data[totpoly_off : totpoly_off + 4])[0] if totpoly_off >= 0 else -1
            meshes.append((nm, tv, tp, ptr))

    print(f"  Total Mesh blocks: {len(meshes)}")
    for nm, tv, tp, _ in sorted(meshes, key=lambda x: -x[2])[:60]:
        print(f"    {nm:44s} verts={tv:7d} polys={tp:7d}")


if __name__ == "__main__":
    inspect_blend(r"C:\Users\Administrator\Downloads\pine_forest.zip", "polyhaven_pine_fir_forest.blend", False)
    inspect_blend(r"C:\Users\Administrator\Downloads\verdant_trail.zip", "verdant_trail.blend", True)

