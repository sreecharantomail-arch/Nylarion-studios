import struct
import zipfile
from compression import zstd
from catalog_scan import parse_blend


def inspect_scene_objects(zip_path, blend_name, is_zstd):
    with zipfile.ZipFile(zip_path) as z:
        raw = z.read(blend_name)
    buf = zstd.decompress(raw) if is_zstd else raw
    blocks, ptr_map, by_name = parse_blend(buf)

    id_name_off = by_name["ID"]["fields"]["name"][2]
    ob_f = by_name["Object"]["fields"]
    parent_off = ob_f["parent"][2]
    data_off = ob_f["data"][2]
    loc_off = ob_f["loc"][2]
    rot_off = ob_f["rot"][2]
    scale_off = ob_f["size"][2] if "size" in ob_f else ob_f["scale"][2]

    def get_name(data):
        return data[id_name_off : id_name_off + 66].split(b"\x00", 1)[0].decode("utf-8", "replace")[2:]

    ptr_to_name = {}
    obs = []
    for code, ptr, _sidx, _cnt, data in blocks:
        if code in ("OB", "ME"):
            ptr_to_name[ptr] = get_name(data)
        if code == "OB":
            nm = get_name(data)
            par = struct.unpack("<Q", data[parent_off : parent_off + 8])[0]
            dp = struct.unpack("<Q", data[data_off : data_off + 8])[0]
            loc = struct.unpack("<3f", data[loc_off : loc_off + 12])
            rot = struct.unpack("<3f", data[rot_off : rot_off + 12])
            scl = struct.unpack("<3f", data[scale_off : scale_off + 12])
            obs.append((nm, par, dp, loc, rot, scl))

    print(f"\n=== OBJECT HIERARCHY & RIVER/WATER/TREES IN {blend_name} ===")
    for nm, par, dp, loc, rot, scl in sorted(obs, key=lambda x: x[0]):
        par_nm = ptr_to_name.get(par, "-")
        me_nm = ptr_to_name.get(dp, "-")
        if any(k in nm.lower() for k in ["tree", "pine", "fir", "jacaranda", "island", "river", "water", "ruin", "fern", "shrub", "rock_moss", "terrain", "cliff", "log", "root"]):
            if "." not in nm or nm.endswith(".001"):
                print(f"  {nm:34s} parent={par_nm:22s} mesh={me_nm:28s} loc=({loc[0]:+.1f},{loc[1]:+.1f},{loc[2]:+.1f}) scl=({scl[0]:.2f},{scl[1]:.2f},{scl[2]:.2f})")


if __name__ == "__main__":
    inspect_scene_objects(r"C:\Users\Administrator\Downloads\pine_forest.zip", "polyhaven_pine_fir_forest.blend", False)
    inspect_scene_objects(r"C:\Users\Administrator\Downloads\verdant_trail.zip", "verdant_trail.blend", True)
