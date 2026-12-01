"""Compile Nylarion Studios' unrigged Tripo horse FBX into a genuine rigged,
skinned GLB with 20 skeletal bones, anatomical PBR vertex coloring, and
real skeletal animation clips (Idle, Walk, Trot, Gallop, TurnLeft, TurnRight, Stop, Jump, Land)
for THREE.AnimationMixer.

NOTE: This produces a clean auto-rigged preview asset at
public/models/nylarion-horse-preview.glb until the studio's artist-rigged
Blender GLB is placed at public/models/nylarion-horse.glb.
"""

import json
import math
import os
import struct
import zlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC_FBX = os.path.join(ROOT, "public", "models", "legendary-horse-source.fbx")
OUT_GLB = os.path.join(ROOT, "public", "models", "nylarion-horse-preview.glb")


def read_fbx_geometry(path):
    with open(path, "rb") as f:
        data = f.read()
    version = struct.unpack("<I", data[23:27])[0]
    is_64 = version >= 7500
    pos = 27

    def read_node(p):
        if is_64:
            e, _np, pl, nl = struct.unpack("<QQQB", data[p : p + 25])
            p += 25
        else:
            e, _np, pl, nl = struct.unpack("<IIIB", data[p : p + 13])
            p += 13
        if e == 0:
            return None, p
        name = data[p : p + nl].decode("utf-8", "replace")
        p += nl
        props = []
        pe = p + pl
        while p < pe:
            tc = chr(data[p])
            p += 1
            if tc == "Y":
                props.append(struct.unpack("<h", data[p : p + 2])[0]); p += 2
            elif tc == "C":
                props.append(bool(data[p])); p += 1
            elif tc == "I":
                props.append(struct.unpack("<i", data[p : p + 4])[0]); p += 4
            elif tc == "F":
                props.append(struct.unpack("<f", data[p : p + 4])[0]); p += 4
            elif tc == "D":
                props.append(struct.unpack("<d", data[p : p + 8])[0]); p += 8
            elif tc == "L":
                props.append(struct.unpack("<q", data[p : p + 8])[0]); p += 8
            elif tc in ("S", "R"):
                l = struct.unpack("<I", data[p : p + 4])[0]
                p += 4 + l
                props.append("")
            elif tc in ("f", "d", "l", "i", "b"):
                al, enc, cl = struct.unpack("<III", data[p : p + 12])
                p += 12
                raw = data[p : p + cl]
                p += cl
                if enc == 1:
                    raw = zlib.decompress(raw)
                props.append((tc, al, raw))
        children = []
        while p < e:
            c, p = read_node(p)
            if c is None:
                break
            children.append(c)
        return (name, props, children), e

    verts_raw = None
    poly_raw = None
    norms_raw = None

    def walk(node):
        nonlocal verts_raw, poly_raw, norms_raw
        name, props, ch = node
        if name == "Vertices" and props and isinstance(props[0], tuple):
            verts_raw = struct.unpack(f"<{props[0][1]}d", props[0][2])
        elif name == "PolygonVertexIndex" and props and isinstance(props[0], tuple):
            poly_raw = struct.unpack(f"<{props[0][1]}i", props[0][2])
        elif name == "Normals" and props and isinstance(props[0], tuple):
            norms_raw = struct.unpack(f"<{props[0][1]}d", props[0][2])
        for c in ch:
            walk(c)

    while pos < len(data) - 16:
        n, pos = read_node(pos)
        if n is None:
            break
        walk(n)

    # Convert FBX poly indices (negative last vertex index bitwise ~idx) into triangles
    tris = []
    poly = []
    for idx in poly_raw:
        if idx < 0:
            poly.append(~idx)
            for k in range(1, len(poly) - 1):
                tris.extend([poly[0], poly[k], poly[k + 1]])
            poly = []
        else:
            poly.append(idx)

    # Transform (-x, (z + 0.334), y) * 2.5 -> upright, +Z forward, hooves on Y=0, ~1.67m high
    scale = 2.5
    y_shift = 0.334
    positions = []
    for i in range(0, len(verts_raw), 3):
        x = -verts_raw[i] * scale
        y = (verts_raw[i + 2] + y_shift) * scale
        z = verts_raw[i + 1] * scale
        positions.append((x, y, z))

    # Recompute clean smooth vertex normals from triangles to guarantee outward consistency
    acc = [[0.0, 0.0, 0.0] for _ in range(len(positions))]
    for t in range(0, len(tris), 3):
        i0, i1, i2 = tris[t], tris[t + 1], tris[t + 2]
        p0, p1, p2 = positions[i0], positions[i1], positions[i2]
        ux, uy, uz = p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]
        vx, vy, vz = p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]
        nx = uy * vz - uz * vy
        ny = uz * vx - ux * vz
        nz = ux * vy - uy * vx
        for idx in (i0, i1, i2):
            acc[idx][0] += nx
            acc[idx][1] += ny
            acc[idx][2] += nz

    normals = []
    for nx, ny, nz in acc:
        l = math.sqrt(nx * nx + ny * ny + nz * nz) or 1.0
        normals.append((nx / l, ny / l, nz / l))

    return positions, normals, tris


# 20-bone quadruped hierarchy: (name, parent_idx, world_pos)
BONES = [
    ("Root", -1, (0.0, 0.92, 0.0)),           # 0
    ("Pelvis", 0, (0.0, 0.92, -0.46)),        # 1
    ("Spine", 1, (0.0, 0.94, -0.02)),         # 2
    ("Chest", 2, (0.0, 0.98, 0.52)),          # 3
    ("Neck", 3, (0.0, 1.20, 0.86)),           # 4
    ("Head", 4, (0.0, 1.42, 1.08)),           # 5
    ("TailBase", 1, (0.0, 0.98, -0.90)),      # 6
    ("TailTip", 6, (0.0, 0.54, -1.08)),       # 7
    ("FL_Upper", 3, (0.13, 0.82, 0.60)),      # 8
    ("FL_Lower", 8, (0.13, 0.40, 0.61)),      # 9
    ("FL_Hoof", 9, (0.13, 0.04, 0.61)),       # 10
    ("FR_Upper", 3, (-0.13, 0.82, 0.58)),     # 11
    ("FR_Lower", 11, (-0.13, 0.40, 0.58)),    # 12
    ("FR_Hoof", 12, (-0.13, 0.04, 0.58)),     # 13
    ("BL_Upper", 1, (0.14, 0.80, -0.50)),     # 14
    ("BL_Lower", 14, (0.14, 0.40, -0.52)),    # 15
    ("BL_Hoof", 15, (0.14, 0.04, -0.48)),     # 16
    ("BR_Upper", 1, (-0.14, 0.80, -0.56)),    # 17
    ("BR_Lower", 17, (-0.14, 0.40, -0.60)),   # 18
    ("BR_Hoof", 18, (-0.14, 0.04, -0.60)),    # 19
]


def euler_x_quat(deg):
    rad = math.radians(deg) * 0.5
    return [math.sin(rad), 0.0, 0.0, math.cos(rad)]


def euler_xyz_quat(rx, ry, rz):
    cx, sx = math.cos(math.radians(rx) * 0.5), math.sin(math.radians(rx) * 0.5)
    cy, sy = math.cos(math.radians(ry) * 0.5), math.sin(math.radians(ry) * 0.5)
    cz, sz = math.cos(math.radians(rz) * 0.5), math.sin(math.radians(rz) * 0.5)
    return [
        sx * cy * cz + cx * sy * sz,
        cx * sy * cz - sx * cy * sz,
        cx * cy * sz + sx * sy * cz,
        cx * cy * cz - sx * sy * sz,
    ]


def assign_skin_and_colors(positions):
    joints_out = []
    weights_out = []
    colors_out = []

    for x, y, z in positions:
        # Anatomical region weighting so leg bones never pull belly/other legs
        candidates = []

        if z < -0.84 and y < 1.15:
            # Tail region
            w6 = max(0.05, min(1.0, (y - 0.35) / 0.65))
            w7 = 1.0 - w6
            candidates = [(6, w6), (7, w7), (1, 0.1)]
        elif y < 0.78 and z > 0.12:
            # Front legs (separated strictly by x sign)
            if x >= 0:
                b_up, b_lo, b_hf = 8, 9, 10
            else:
                b_up, b_lo, b_hf = 11, 12, 13
            if y > 0.42:
                t = (y - 0.42) / 0.36
                candidates = [(b_up, 0.75 * t + 0.25), (b_lo, 0.75 * (1 - t)), (3, max(0.0, t - 0.5) * 0.5)]
            elif y > 0.12:
                t = (y - 0.12) / 0.30
                candidates = [(b_lo, 0.8 * t + 0.2), (b_hf, 0.8 * (1 - t))]
            else:
                candidates = [(b_hf, 0.88), (b_lo, 0.12)]
        elif y < 0.78 and z < -0.05:
            # Hind legs (separated strictly by x sign)
            if x >= 0:
                b_up, b_lo, b_hf = 14, 15, 16
            else:
                b_up, b_lo, b_hf = 17, 18, 19
            if y > 0.42:
                t = (y - 0.42) / 0.36
                candidates = [(b_up, 0.75 * t + 0.25), (b_lo, 0.75 * (1 - t)), (1, max(0.0, t - 0.5) * 0.5)]
            elif y > 0.12:
                t = (y - 0.12) / 0.30
                candidates = [(b_lo, 0.8 * t + 0.2), (b_hf, 0.8 * (1 - t))]
            else:
                candidates = [(b_hf, 0.88), (b_lo, 0.12)]
        else:
            # Upper body / spine / neck / head smooth distance weights
            upper_bones = [1, 2, 3, 4, 5]
            for bi in upper_bones:
                bx, by, bz = BONES[bi][2]
                d2 = (x - bx) ** 2 + (y - by) ** 2 + (z - bz) ** 2
                w = 1.0 / (d2 + 0.015) ** 2.2
                candidates.append((bi, w))

        candidates.sort(key=lambda c: -c[1])
        top = candidates[:4]
        while len(top) < 4:
            top.append((0, 0.0))
        total = sum(w for _, w in top) or 1.0
        joints_out.append([j for j, _ in top])
        weights_out.append([w / total for _, w in top])

        # Procedural PBR vertex color accents inspired by 2.png (White coat, Gold mane/tail/greaves/hooves, Sapphire barding)
        is_tail = z < -0.86 and y < 1.12
        is_mane = (0.35 < z < 1.05 and y > 1.08 and abs(x) < 0.13 and (y > 0.92 + 0.48 * (z - 0.3)))
        is_hoof = y < 0.09
        is_leg_greave = 0.09 <= y < 0.31 and (z > 0.14 or z < -0.10)
        is_saddle = (-0.36 < z < 0.18) and (0.72 < y < 1.16) and abs(x) > 0.10
        is_breastplate = (0.45 < z < 0.85) and (0.76 < y < 1.10) and abs(x) < 0.24
        is_brow_crest = z > 0.98 and y > 1.44 and abs(x) < 0.06

        if is_tail or is_mane or is_hoof:
            # Warm Luminous Gold
            colors_out.append((0.98, 0.80, 0.34))
        elif is_leg_greave or is_brow_crest:
            # Ornate Gilded Armor
            colors_out.append((0.90, 0.68, 0.26))
        elif is_saddle:
            # Royal Midnight Sapphire Barding
            colors_out.append((0.10, 0.24, 0.62))
        elif is_breastplate:
            # Gold-trimmed Sapphire Chest Plate
            colors_out.append((0.72, 0.58, 0.30))
        else:
            # Pearlescent White Coat
            colors_out.append((0.94, 0.96, 1.00))

    return joints_out, weights_out, colors_out


def build_animations():
    clips = []

    def add_clip(name, duration, steps, sampler_fn):
        times = [duration * i / steps for i in range(steps + 1)]
        channels = {}  # (bone_idx, path) -> list of values
        for t in times:
            phase = (t / duration) * 2.0 * math.pi
            frame = sampler_fn(phase, t / duration)
            for (bi, path), val in frame.items():
                channels.setdefault((bi, path), []).append(val)
        clips.append((name, times, channels))

    # 1. Idle (4.0s): Breathing chest/spine + subtle head scan + gentle tail sway
    def idle_fn(p, _u):
        return {
            (0, "translation"): [0.0, 0.92 + 0.008 * math.sin(p), 0.0],
            (2, "rotation"): euler_xyz_quat(1.2 * math.sin(p), 0.0, 0.0),
            (3, "rotation"): euler_xyz_quat(-1.5 * math.sin(p), 0.0, 0.0),
            (4, "rotation"): euler_xyz_quat(2.5 * math.sin(p * 0.5), 6.0 * math.sin(p * 0.5), 0.0),
            (5, "rotation"): euler_xyz_quat(3.0 * math.cos(p * 0.5), 8.0 * math.sin(p * 0.5), 0.0),
            (6, "rotation"): euler_xyz_quat(6.0 + 4.0 * math.sin(p), 0.0, 5.0 * math.sin(p * 0.5)),
            (7, "rotation"): euler_xyz_quat(8.0 * math.cos(p), 0.0, 9.0 * math.cos(p * 0.5)),
        }
    add_clip("Idle", 4.0, 24, idle_fn)

    # Helper for 4-leg articulated gait cycles
    def gait_legs(p, offsets, amp_up, amp_lo, amp_hf, lift_y):
        fl_p, fr_p, bl_p, br_p = [p + o for o in offsets]
        res = {}
        for up_i, lo_i, hf_i, lp, is_front in [
            (8, 9, 10, fl_p, True),
            (11, 12, 13, fr_p, True),
            (14, 15, 16, bl_p, False),
            (17, 18, 19, br_p, False),
        ]:
            swing = math.sin(lp)
            flex = max(0.0, math.cos(lp))
            # Positive X rotation swings leg forward/back cleanly along Z
            up_deg = swing * amp_up
            lo_deg = (-flex * amp_lo) if is_front else (flex * amp_lo * 0.85)
            hf_deg = flex * amp_hf * (0.6 if is_front else -0.6)
            res[(up_i, "rotation")] = euler_x_quat(up_deg)
            res[(lo_i, "rotation")] = euler_x_quat(lo_deg)
            res[(hf_i, "rotation")] = euler_x_quat(hf_deg)
        return res

    # 2. Walk (1.2s): 4-beat equine sequence (BL -> FL -> BR -> FR)
    def walk_fn(p, _u):
        d = gait_legs(p, [0.0, math.pi, math.pi * 0.5, math.pi * 1.5], 22.0, 28.0, 14.0, 0.025)
        d[(0, "translation")] = [0.0, 0.92 + 0.02 * abs(math.sin(p * 2.0)), 0.0]
        d[(1, "rotation")] = euler_xyz_quat(2.0 * math.sin(p * 2.0), 3.0 * math.sin(p), 0.0)
        d[(2, "rotation")] = euler_xyz_quat(-1.5 * math.sin(p * 2.0), -2.0 * math.sin(p), 0.0)
        d[(4, "rotation")] = euler_xyz_quat(4.0 * math.sin(p), 0.0, 0.0)
        d[(5, "rotation")] = euler_xyz_quat(-3.5 * math.sin(p), 0.0, 0.0)
        d[(6, "rotation")] = euler_xyz_quat(10.0 + 4.0 * math.sin(p), 0.0, 6.0 * math.cos(p))
        return d
    add_clip("Walk", 1.2, 24, walk_fn)

    # 3. Trot (0.76s): Diagonal pairs (FL+BR vs FR+BL)
    def trot_fn(p, _u):
        d = gait_legs(p, [0.0, math.pi, math.pi, 0.0], 30.0, 38.0, 18.0, 0.05)
        d[(0, "translation")] = [0.0, 0.92 + 0.055 * abs(math.sin(p)), 0.0]
        d[(1, "rotation")] = euler_xyz_quat(3.5 * math.cos(p), 0.0, 0.0)
        d[(3, "rotation")] = euler_xyz_quat(-3.0 * math.cos(p), 0.0, 0.0)
        d[(4, "rotation")] = euler_xyz_quat(5.0 * math.sin(p), 0.0, 0.0)
        d[(6, "rotation")] = euler_xyz_quat(18.0 + 6.0 * math.sin(p), 0.0, 4.0 * math.sin(p))
        return d
    add_clip("Trot", 0.76, 20, trot_fn)

    # 4. Gallop (0.56s): Full bounding stride + suspension + dynamic spine/neck/tail
    def gallop_fn(p, _u):
        d = gait_legs(p, [0.25, 0.75, math.pi + 0.15, math.pi + 0.65], 44.0, 52.0, 26.0, 0.09)
        d[(0, "translation")] = [0.0, 0.92 + 0.09 * math.sin(p), 0.0]
        d[(1, "rotation")] = euler_xyz_quat(9.0 * math.cos(p), 0.0, 0.0)
        d[(2, "rotation")] = euler_xyz_quat(-8.0 * math.cos(p), 0.0, 0.0)
        d[(3, "rotation")] = euler_xyz_quat(-6.0 * math.cos(p), 0.0, 0.0)
        d[(4, "rotation")] = euler_xyz_quat(10.0 * math.cos(p + 0.4), 0.0, 0.0)
        d[(5, "rotation")] = euler_xyz_quat(-6.0 * math.cos(p + 0.4), 0.0, 0.0)
        d[(6, "rotation")] = euler_xyz_quat(28.0 + 8.0 * math.sin(p), 0.0, 3.0 * math.sin(p))
        d[(7, "rotation")] = euler_xyz_quat(16.0 + 10.0 * math.cos(p), 0.0, 0.0)
        return d
    add_clip("Gallop", 0.56, 20, gallop_fn)

    # 5 & 6. TurnLeft / TurnRight
    for clip_name, sign in [("TurnLeft", 1.0), ("TurnRight", -1.0)]:
        def make_turn(s):
            def turn_fn(p, _u):
                d = gait_legs(p, [0.0, math.pi, math.pi * 0.5, math.pi * 1.5], 18.0, 24.0, 10.0, 0.02)
                d[(0, "translation")] = [0.0, 0.92 + 0.015 * abs(math.sin(p * 2.0)), 0.0]
                d[(2, "rotation")] = euler_xyz_quat(0.0, 8.0 * s, 3.0 * s)
                d[(3, "rotation")] = euler_xyz_quat(0.0, 10.0 * s, 2.0 * s)
                d[(4, "rotation")] = euler_xyz_quat(0.0, 14.0 * s, 0.0)
                d[(5, "rotation")] = euler_xyz_quat(0.0, 10.0 * s, 0.0)
                d[(6, "rotation")] = euler_xyz_quat(10.0, -10.0 * s, 0.0)
                return d
            return turn_fn
        add_clip(clip_name, 1.0, 20, make_turn(sign))

    # 7. Stop (0.8s): Decelerating brace & head lift
    def stop_fn(_p, u):
        ease = math.sin(u * math.pi)
        return {
            (0, "translation"): [0.0, 0.92 - 0.03 * ease, 0.0],
            (1, "rotation"): euler_x_quat(-7.0 * ease),
            (3, "rotation"): euler_x_quat(6.0 * ease),
            (4, "rotation"): euler_x_quat(-10.0 * ease),
            (8, "rotation"): euler_x_quat(16.0 * ease),
            (11, "rotation"): euler_x_quat(14.0 * ease),
            (14, "rotation"): euler_x_quat(-14.0 * ease),
            (17, "rotation"): euler_x_quat(-16.0 * ease),
        }
    add_clip("Stop", 0.8, 12, stop_fn)

    # 8. Jump (0.72s): Rear push-off -> foreleg tuck over apex -> outstretched descent
    def jump_fn(_p, u):
        # Smooth bell curves across takeoff (u<0.35), apex tuck (0.35..0.72), landing reach (u>0.72)
        lift = math.sin(u * math.pi)
        pitch = -22.0 * (1.0 - 2.0 * u)  # nose up -22 deg at takeoff -> +22 deg descending
        fore_tuck = math.sin(min(1.0, u / 0.72) * math.pi)
        hind_push = max(0.0, 1.0 - u * 2.4)
        hind_tuck = math.sin(max(0.0, (u - 0.25) / 0.75) * math.pi)
        reach_down = max(0.0, (u - 0.65) / 0.35)
        return {
            (0, "translation"): [0.0, 0.92 + 0.05 * lift, 0.0],
            (1, "rotation"): euler_x_quat(pitch * 0.65),
            (2, "rotation"): euler_x_quat(-8.0 * lift),
            (3, "rotation"): euler_x_quat(pitch * 0.45),
            (4, "rotation"): euler_x_quat(12.0 * lift + pitch * 0.35),
            (5, "rotation"): euler_x_quat(-8.0 * lift),
            (6, "rotation"): euler_x_quat(32.0 + 10.0 * lift),
            (7, "rotation"): euler_x_quat(18.0 + 12.0 * lift),
            (8, "rotation"): euler_x_quat(-38.0 * fore_tuck - 26.0 * reach_down),
            (9, "rotation"): euler_x_quat(68.0 * fore_tuck - 12.0 * reach_down),
            (10, "rotation"): euler_x_quat(18.0 * fore_tuck),
            (11, "rotation"): euler_x_quat(-34.0 * fore_tuck - 24.0 * reach_down),
            (12, "rotation"): euler_x_quat(64.0 * fore_tuck - 10.0 * reach_down),
            (13, "rotation"): euler_x_quat(16.0 * fore_tuck),
            (14, "rotation"): euler_x_quat(36.0 * hind_push - 30.0 * hind_tuck),
            (15, "rotation"): euler_x_quat(-16.0 * hind_push + 52.0 * hind_tuck),
            (16, "rotation"): euler_x_quat(-12.0 * hind_tuck),
            (17, "rotation"): euler_x_quat(34.0 * hind_push - 28.0 * hind_tuck),
            (18, "rotation"): euler_x_quat(-14.0 * hind_push + 48.0 * hind_tuck),
            (19, "rotation"): euler_x_quat(-12.0 * hind_tuck),
        }
    add_clip("Jump", 0.72, 18, jump_fn)

    # 9. Land (0.42s): Cushioned touchdown absorption & spring back to stance
    def land_fn(_p, u):
        impact = math.sin(u * math.pi)
        damp = impact * (1.0 - u * 0.35)
        return {
            (0, "translation"): [0.0, 0.92 - 0.085 * damp, 0.0],
            (1, "rotation"): euler_x_quat(8.0 * damp),
            (2, "rotation"): euler_x_quat(5.0 * damp),
            (3, "rotation"): euler_x_quat(-7.0 * damp),
            (4, "rotation"): euler_x_quat(14.0 * damp),
            (5, "rotation"): euler_x_quat(-8.0 * damp),
            (6, "rotation"): euler_x_quat(22.0 * (1.0 - u)),
            (8, "rotation"): euler_x_quat(-16.0 * damp),
            (9, "rotation"): euler_x_quat(24.0 * damp),
            (11, "rotation"): euler_x_quat(-14.0 * damp),
            (12, "rotation"): euler_x_quat(22.0 * damp),
            (14, "rotation"): euler_x_quat(-12.0 * damp),
            (15, "rotation"): euler_x_quat(22.0 * damp),
            (17, "rotation"): euler_x_quat(-12.0 * damp),
            (18, "rotation"): euler_x_quat(20.0 * damp),
        }
    add_clip("Land", 0.42, 12, land_fn)

    return clips


def pack_glb(positions, normals, colors, joints, weights, tris, clips):
    bin_chunks = []
    buffer_views = []
    accessors = []

    def append_data(raw_bytes, target=None):
        offset = sum(len(c) for c in bin_chunks)
        pad = (4 - (len(raw_bytes) % 4)) % 4
        bin_chunks.append(raw_bytes + b"\x00" * pad)
        bv = {"buffer": 0, "byteOffset": offset, "byteLength": len(raw_bytes)}
        if target is not None:
            bv["target"] = target
        idx = len(buffer_views)
        buffer_views.append(bv)
        return idx

    def add_accessor(bv_idx, comp_type, count, acc_type, mins=None, maxs=None):
        acc = {
            "bufferView": bv_idx,
            "componentType": comp_type,
            "count": count,
            "type": acc_type,
        }
        if mins is not None:
            acc["min"] = mins
        if maxs is not None:
            acc["max"] = maxs
        idx = len(accessors)
        accessors.append(acc)
        return idx

    # Positions
    pos_bytes = b"".join(struct.pack("<3f", *p) for p in positions)
    pos_bv = append_data(pos_bytes, 34962)
    xs, ys, zs = [p[0] for p in positions], [p[1] for p in positions], [p[2] for p in positions]
    pos_acc = add_accessor(pos_bv, 5126, len(positions), "VEC3", [min(xs), min(ys), min(zs)], [max(xs), max(ys), max(zs)])

    # Normals
    norm_bytes = b"".join(struct.pack("<3f", *n) for n in normals)
    norm_bv = append_data(norm_bytes, 34962)
    norm_acc = add_accessor(norm_bv, 5126, len(normals), "VEC3")

    # Vertex Colors
    col_bytes = b"".join(struct.pack("<3f", *c) for c in colors)
    col_bv = append_data(col_bytes, 34962)
    col_acc = add_accessor(col_bv, 5126, len(colors), "VEC3")

    # Joints (UNSIGNED_SHORT VEC4) & Weights (FLOAT VEC4)
    jnt_bytes = b"".join(struct.pack("<4H", *j) for j in joints)
    jnt_bv = append_data(jnt_bytes, 34962)
    jnt_acc = add_accessor(jnt_bv, 5123, len(joints), "VEC4")

    wgt_bytes = b"".join(struct.pack("<4f", *w) for w in weights)
    wgt_bv = append_data(wgt_bytes, 34962)
    wgt_acc = add_accessor(wgt_bv, 5126, len(weights), "VEC4")

    # Indices
    idx_bytes = struct.pack(f"<{len(tris)}H", *tris)
    idx_bv = append_data(idx_bytes, 34963)
    idx_acc = add_accessor(idx_bv, 5123, len(tris), "SCALAR")

    # Inverse Bind Matrices (column-major 4x4 translating -world_pos)
    ibm_bytes = b""
    for _name, _parent, (wx, wy, wz) in BONES:
        ibm_bytes += struct.pack(
            "<16f",
            1, 0, 0, 0,
            0, 1, 0, 0,
            0, 0, 1, 0,
            -wx, -wy, -wz, 1,
        )
    ibm_bv = append_data(ibm_bytes)
    ibm_acc = add_accessor(ibm_bv, 5126, len(BONES), "MAT4")

    # Build nodes: 0..19 are bones; 20 is the SkinnedMesh node; 21 is Armature root wrapper
    nodes = []
    children_map = {i: [] for i in range(len(BONES))}
    for i, (_name, parent, _wpos) in enumerate(BONES):
        if parent >= 0:
            children_map[parent].append(i)

    for i, (name, parent, (wx, wy, wz)) in enumerate(BONES):
        if parent >= 0:
            px, py, pz = BONES[parent][2]
            tx, ty, tz = wx - px, wy - py, wz - pz
        else:
            tx, ty, tz = wx, wy, wz
        node = {"name": name, "translation": [tx, ty, tz]}
        if children_map[i]:
            node["children"] = children_map[i]
        nodes.append(node)

    mesh_node_idx = len(nodes)
    nodes.append({"name": "NylarionHorseMesh", "mesh": 0, "skin": 0})
    armature_node_idx = len(nodes)
    nodes.append({"name": "NylarionHorseRig", "children": [0, mesh_node_idx]})

    # Animations
    gltf_anims = []
    for clip_name, times, channels in clips:
        time_bytes = struct.pack(f"<{len(times)}f", *times)
        time_bv = append_data(time_bytes)
        time_acc = add_accessor(time_bv, 5126, len(times), "SCALAR", [times[0]], [times[-1]])

        samplers = []
        anim_channels = []
        for (bone_idx, path), vals in channels.items():
            if path == "translation":
                val_bytes = b"".join(struct.pack("<3f", *v) for v in vals)
                vtype = "VEC3"
            else:
                val_bytes = b"".join(struct.pack("<4f", *v) for v in vals)
                vtype = "VEC4"
            val_bv = append_data(val_bytes)
            val_acc = add_accessor(val_bv, 5126, len(vals), vtype)
            s_idx = len(samplers)
            samplers.append({"input": time_acc, "interpolation": "LINEAR", "output": val_acc})
            anim_channels.append({"sampler": s_idx, "target": {"node": bone_idx, "path": path}})
        gltf_anims.append({"name": clip_name, "channels": anim_channels, "samplers": samplers})

    bin_blob = b"".join(bin_chunks)
    gltf = {
        "asset": {
            "version": "2.0",
            "generator": "Nylarion Studios FBX-to-Rigged-GLB Pipeline",
            "extras": {
                "sourceMesh": "legendry horse mesh.fbx (Tripo)",
                "previewRig": True,
                "note": "Auto-rigged preview awaiting final Blender artist rigged/textured GLB",
            },
        },
        "scene": 0,
        "scenes": [{"name": "NylarionSteedScene", "nodes": [armature_node_idx]}],
        "nodes": nodes,
        "meshes": [
            {
                "name": "LegendaryHorseMesh",
                "primitives": [
                    {
                        "attributes": {
                            "POSITION": pos_acc,
                            "NORMAL": norm_acc,
                            "COLOR_0": col_acc,
                            "JOINTS_0": jnt_acc,
                            "WEIGHTS_0": wgt_acc,
                        },
                        "indices": idx_acc,
                        "material": 0,
                    }
                ],
            }
        ],
        "materials": [
            {
                "name": "NylarionSteedPBR",
                "pbrMetallicRoughness": {
                    "baseColorFactor": [1.0, 1.0, 1.0, 1.0],
                    "metallicFactor": 0.25,
                    "roughnessFactor": 0.42,
                },
                "doubleSided": True,
            }
        ],
        "skins": [{"name": "EquineSkeleton", "inverseBindMatrices": ibm_acc, "joints": list(range(len(BONES))), "skeleton": 0}],
        "animations": gltf_anims,
        "buffers": [{"byteLength": len(bin_blob)}],
        "bufferViews": buffer_views,
        "accessors": accessors,
    }

    json_bytes = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    json_pad = (4 - (len(json_bytes) % 4)) % 4
    json_bytes += b" " * json_pad

    bin_pad = (4 - (len(bin_blob) % 4)) % 4
    bin_blob += b"\x00" * bin_pad

    total_len = 12 + 8 + len(json_bytes) + 8 + len(bin_blob)
    header = struct.pack("<3I", 0x46546C67, 2, total_len)
    json_chunk = struct.pack("<2I", len(json_bytes), 0x4E4F534A) + json_bytes
    bin_chunk = struct.pack("<2I", len(bin_blob), 0x004E4942) + bin_blob

    with open(OUT_GLB, "wb") as f:
        f.write(header + json_chunk + bin_chunk)

    print(f"Wrote {OUT_GLB} ({total_len} bytes)")
    print(f"Vertices: {len(positions)}, Triangles: {len(tris)//3}, Bones: {len(BONES)}, Animations: {[c[0] for c in clips]}")


def main():
    positions, normals, tris = read_fbx_geometry(SRC_FBX)
    joints, weights, colors = assign_skin_and_colors(positions)
    clips = build_animations()
    pack_glb(positions, normals, colors, joints, weights, tris, clips)


if __name__ == "__main__":
    main()

