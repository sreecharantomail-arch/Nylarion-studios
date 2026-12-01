import struct
import zipfile
from compression import zstd
from catalog_scan import parse_blend


def inspect_mesh_details(zip_path, blend_name, is_zstd, target_meshes):
    with zipfile.ZipFile(zip_path) as z:
        raw = z.read(blend_name)
    buf = zstd.decompress(raw) if is_zstd else raw
    blocks, ptr_map, by_name = parse_blend(buf)

    id_name_off = by_name["ID"]["fields"]["name"][2]
    me_f = by_name["Mesh"]["fields"]
    cd_f = by_name["CustomData"]["fields"]
    cdl_st = by_name["CustomDataLayer"]
    cdl_f = cdl_st["fields"]

    def get_name(data):
        return data[id_name_off : id_name_off + 66].split(b"\x00", 1)[0].decode("utf-8", "replace")[2:]

    def dump_cd(label, cd_bytes):
        tot = struct.unpack("<i", cd_bytes[cd_f["totlayer"][2] : cd_f["totlayer"][2] + 4])[0]
        lptr = struct.unpack("<Q", cd_bytes[cd_f["layers"][2] : cd_f["layers"][2] + 8])[0]
        layers = []
        if lptr in ptr_map and tot > 0:
            ldata = ptr_map[lptr][4]
            lsz = cdl_st["size"]
            for i in range(tot):
                lb = ldata[i * lsz : (i + 1) * lsz]
                ltype = struct.unpack("<i", lb[cdl_f["type"][2] : cdl_f["type"][2] + 4])[0]
                lname = lb[cdl_f["name"][2] : cdl_f["name"][2] + 64].split(b"\x00", 1)[0].decode("utf-8", "replace")
                dptr = struct.unpack("<Q", lb[cdl_f["data"][2] : cdl_f["data"][2] + 8])[0]
                dblk = ptr_map.get(dptr)
                dlen = len(dblk[4]) if dblk else 0
                dcnt = dblk[3] if dblk else 0
                layers.append((ltype, lname, dcnt, dlen))
        print(f"    {label} ({tot}): {layers}")

    print(f"\n=== DETAILS {blend_name} ===")
    print("  Mesh ptr fields:", [k for k in me_f if k in ("mvert", "mpoly", "mloop", "poly_offset_indices", "mat", "vdata", "pdata", "ldata")])
    for code, ptr, _sidx, _cnt, data in blocks:
        if code == "ME":
            nm = get_name(data)
            if nm in target_meshes:
                tv = struct.unpack("<i", data[me_f["totvert"][2] : me_f["totvert"][2] + 4])[0]
                tp = struct.unpack("<i", data[me_f["totpoly"][2] : me_f["totpoly"][2] + 4])[0]
                tl = struct.unpack("<i", data[me_f["totloop"][2] : me_f["totloop"][2] + 4])[0]
                print(f"  MESH {nm}: verts={tv} polys={tp} loops={tl}")
                for dkey in ("vdata", "pdata", "ldata"):
                    off = me_f[dkey][2]
                    sz = me_f[dkey][3]
                    dump_cd(dkey, data[off : off + sz])


if __name__ == "__main__":
    inspect_mesh_details(
        r"C:\Users\Administrator\Downloads\pine_forest.zip",
        "polyhaven_pine_fir_forest.blend",
        False,
        {"Plane.024", "modelShape.012", "Cylinder.061", "mesh.001"},
    )
    inspect_mesh_details(
        r"C:\Users\Administrator\Downloads\verdant_trail.zip",
        "verdant_trail.blend",
        True,
        {"Plane.021", "tree_small_02_DECIMATE.001", "jakaranda_01_remesh", "Circle.014"},
    )

