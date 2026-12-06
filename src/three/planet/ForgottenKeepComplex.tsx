import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { createConfiguredGltfLoader, runStaggeredQueue } from '../gltfLoader';
import { createSharedWaterBasinMaterial, SHARED_BASIN_WATER_TIME } from './waterBasinMaterial';
import type { GraphicsQuality } from '../../types/studio';
import {
  mergeStaticPieces,
  type CastlePbrMaterialSet,
  type StaticPieceSpec,
} from '../castles/CastlePbrMaterials';
import { OPEN_WORLD_ASSET_PATHS } from '../castles/castleLayout';
import { LANDMARKS_GEO } from './planetMath';
import {
  createCompoundBasis,
  sampleCompoundLocalGroundY,
  type GateOpenStateMap,
} from './planetCastlePhysics';

export interface ForgottenKeepComplexProps {
  quality: GraphicsQuality;
  startLoading: boolean;
  orbitGlobe: boolean;
  castleMats: CastlePbrMaterialSet;
  renderOriginRef: React.MutableRefObject<THREE.Vector3>;
  camWorld64Ref: React.MutableRefObject<THREE.Vector3>;
  gateStatesRef: React.MutableRefObject<GateOpenStateMap>;
}

const KEEP_VISIBILITY_RADIUS_M = 580;

function addBox(
  list: StaticPieceSpec[],
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  ry = 0,
  rx = 0,
  rz = 0
) {
  list.push({
    geometry: new THREE.BoxGeometry(w, h, d),
    pos: [x, y, z],
    rot: [rx, ry, rz],
  });
}

function addCyl(
  list: StaticPieceSpec[],
  rt: number,
  rb: number,
  h: number,
  segs: number,
  x: number,
  y: number,
  z: number
) {
  list.push({
    geometry: new THREE.CylinderGeometry(rt, rb, h, segs),
    pos: [x, y, z],
  });
}

interface KeepGlbPrim {
  geometry: THREE.BufferGeometry;
  material: THREE.Material | THREE.Material[];
}

const KEEP_EXTRA_GLB_PATHS: Record<string, string> = {
  ancient_brazier: OPEN_WORLD_ASSET_PATHS.ancient_brazier,
  gothic_cabinet: OPEN_WORLD_ASSET_PATHS.gothic_cabinet,
  royal_gothic_statue: OPEN_WORLD_ASSET_PATHS.royal_gothic_statue,
  bridge_ruined_arch: '/models/castles/bridge_ruined_arch.glb',
  keep_sarcophagus: '/models/castles/keep_sarcophagus.glb',
  keep_obsidian_throne: '/models/castles/keep_obsidian_throne.glb',
  keep_rune_stele: '/models/castles/keep_rune_stele.glb',
};

const KeepInstancedKeyGroup = React.memo(function KeepInstancedKeyGroup({
  prims,
  list,
  castShadow,
}: {
  prims: KeepGlbPrim[];
  list: Array<{ pos: [number, number, number]; rotY: number; scale: number }>;
  castShadow: boolean;
}) {
  const meshes = useMemo(() => {
    const out: THREE.InstancedMesh[] = [];
    const m4 = new THREE.Matrix4();
    const quat = new THREE.Quaternion();
    const euler = new THREE.Euler();
    const posV = new THREE.Vector3();
    const sclV = new THREE.Vector3();
    for (const p of prims) {
      const im = new THREE.InstancedMesh(p.geometry, p.material, list.length);
      im.castShadow = castShadow;
      im.receiveShadow = true;
      list.forEach((tr, idx) => {
        posV.set(tr.pos[0], tr.pos[1], tr.pos[2]);
        euler.set(0, tr.rotY, 0);
        quat.setFromEuler(euler);
        sclV.set(tr.scale, tr.scale, tr.scale);
        m4.compose(posV, quat, sclV);
        im.setMatrixAt(idx, m4);
      });
      im.instanceMatrix.needsUpdate = true;
      im.computeBoundingSphere();
      out.push(im);
    }
    return out;
  }, [prims, list, castShadow]);

  useEffect(() => {
    return () => {
      meshes.forEach((im) => im.dispose());
    };
  }, [meshes]);

  return (
    <>
      {meshes.map((im, idx) => (
        <primitive key={idx} object={im} />
      ))}
    </>
  );
});

function ForgottenKeepGlbProps({
  quality,
  startLoading,
  basis,
}: {
  quality: GraphicsQuality;
  startLoading: boolean;
  basis: ReturnType<typeof createCompoundBasis>;
}) {
  const [loadedMap, setLoadedMap] = useState<Record<string, KeepGlbPrim[]>>({});

  useEffect(() => {
    if (!startLoading) return;
    let alive = true;
    const loader = createConfiguredGltfLoader();
    const keys = [
      'bridge_ruined_arch',
      'royal_gothic_statue',
      'ancient_brazier',
      'keep_rune_stele',
      'gothic_cabinet',
      'keep_obsidian_throne',
      'keep_sarcophagus',
    ].filter((k) => k in KEEP_EXTRA_GLB_PATHS);

    void runStaggeredQueue<string, { key: string; prims: KeepGlbPrim[] }>({
      items: keys,
      concurrency: quality === 'low' ? 1 : 2,
      yieldMs: 16,
      isAlive: () => alive,
      loadItem: async (key) => {
        const gltf = await loader.loadAsync(KEEP_EXTRA_GLB_PATHS[key]);
        if (!alive) return null;
        const prims: KeepGlbPrim[] = [];
        gltf.scene.updateMatrixWorld(true);
        const idMat = new THREE.Matrix4();
        gltf.scene.traverse((obj) => {
          const m = obj as THREE.Mesh;
          if (!m.isMesh || !m.geometry) return;
          const g = m.geometry.clone();
          if (!m.matrixWorld.equals(idMat)) g.applyMatrix4(m.matrixWorld);
          const mat = m.material;
          if (mat && (!Array.isArray(mat) || mat.length > 0)) {
            prims.push({ geometry: g, material: mat });
          }
        });
        return prims.length > 0 ? { key, prims } : null;
      },
      onResult: (res) => {
        if (!alive) return;
        setLoadedMap((prev) => ({ ...prev, [res.key]: res.prims }));
      },
    });

    return () => {
      alive = false;
    };
  }, [startLoading, quality]);

  const groups = useMemo(() => {
    const result: Record<
      string,
      Array<{ pos: [number, number, number]; rotY: number; scale: number }>
    > = {
      ancient_brazier: [
        { pos: [14.0, 0.45, -3.5], rotY: 0, scale: 1.15 },
        { pos: [29.0, 0.45, -3.5], rotY: 0, scale: 1.15 },
        { pos: [20.5, -5.2, -5.0], rotY: 0.4, scale: 1.05 },
        { pos: [29.5, -5.2, -5.0], rotY: -0.4, scale: 1.05 },
        { pos: [38.5, -5.2, 6.5], rotY: 0.2, scale: 1.05 },
      ],
      gothic_cabinet: [
        { pos: [12.5, 0.45, -19.2], rotY: 0, scale: 1.1 },
        { pos: [21.5, 0.45, -19.2], rotY: 0, scale: 1.1 },
        { pos: [37.5, 0.45, 17.5], rotY: -Math.PI * 0.5, scale: 1.05 },
      ],
      royal_gothic_statue: [
        { pos: [-10.0, 0.85, -7.0], rotY: 0.65, scale: 1.1 },
        { pos: [-10.0, 0.85, 7.0], rotY: Math.PI - 0.65, scale: 1.1 },
      ],
      bridge_ruined_arch: [{ pos: [-37.5, 0.0, 0.0], rotY: 0, scale: 1.0 }],
      keep_obsidian_throne: [{ pos: [37.4, 0.9, -1.8], rotY: -Math.PI * 0.5, scale: 0.96 }],
      keep_sarcophagus: (
        [
          [18.8, -10.0], [18.8, -4.0], [18.8, 2.0],
          [29.5, -10.0], [29.5, -4.0],
        ] as Array<[number, number]>
      ).map(([sx, sz]) => ({ pos: [sx, -5.2, sz] as [number, number, number], rotY: 0, scale: 0.96 })),
      keep_rune_stele: [
        ...(
          [
            [-35, -24, 0.14], [-31, -24, -0.18], [-27, -23, 0.1],
            [-36, -18, -0.12], [-30, -17, 0.22], [-26, -15, -0.09],
            [-34, -13, 0.08],
          ] as Array<[number, number, number]>
        ).map(([gx, gz, tilt]) => ({
          pos: [gx, sampleCompoundLocalGroundY(gx, gz, basis), gz] as [number, number, number],
          rotY: tilt,
          scale: 0.72,
        })),
        { pos: [23.5, -5.2, -8.5] as [number, number, number], rotY: 0, scale: 1.0 },
      ],
    };
    return result;
  }, [basis]);

  if (!startLoading) return null;

  const castShadow = quality === 'high' || quality === 'ultra';
  return (
    <group>
      {Object.entries(groups).map(([key, list]) => {
        const prims = loadedMap[key];
        if (!prims || list.length === 0) return null;
        return (
          <KeepInstancedKeyGroup
            key={key}
            prims={prims}
            list={list}
            castShadow={castShadow}
          />
        );
      })}
    </group>
  );
}

export const ForgottenKeepComplex: React.FC<ForgottenKeepComplexProps> = ({
  quality,
  startLoading,
  orbitGlobe,
  castleMats,
  renderOriginRef,
  camWorld64Ref,
  gateStatesRef,
}) => {
  const pbr = castleMats;
  const rootRef = useRef<THREE.Group>(null);
  const [glbArmed, setGlbArmed] = useState(false);
  const portcullisRef = useRef<THREE.Group>(null);
  const secretDoorRef = useRef<THREE.Group>(null);
  const relicCrystalRef = useRef<THREE.Mesh>(null);
  const throneCrystalRef = useRef<THREE.Mesh>(null);
  const blendRef = useRef({ gate: 0, secret: 0 });

  const basis = useMemo(
    () => createCompoundBasis('keep', LANDMARKS_GEO.ancientKeep, 68.0),
    []
  );

  const extraMats = useMemo(() => {
    const obsidian = pbr.obsidianBasalt.clone();
    obsidian.color.set('#1f2530');
    const weatheredWood = pbr.oakWood.clone();
    weatheredWood.color.set('#45352a');
    weatheredWood.roughness = 0.88;
    const cryptSlate = pbr.slateRoof.clone();
    cryptSlate.color.set('#303846');
    cryptSlate.roughness = 0.78;
    const rustedIron = pbr.wroughtIron.clone();
    rustedIron.color.set('#3c2d26');
    rustedIron.roughness = 0.62;
    const spectralPool = createSharedWaterBasinMaterial({
      color: '#185e7a',
      emissive: '#0c3b54',
      emissiveIntensity: 0.65,
      opacity: 0.86,
      causticTint: '#5ee2ff',
    });
    const arcaneFlame = new THREE.MeshStandardMaterial({
      color: '#88f4ff',
      emissive: '#22c6ff',
      emissiveIntensity: 2.1,
      roughness: 0.18,
      metalness: 0.2,
    });
    const tatteredCrimson = pbr.crimsonCloth.clone();
    tatteredCrimson.color.set('#581f2a');
    return {
      obsidian,
      weatheredWood,
      cryptSlate,
      rustedIron,
      spectralPool,
      arcaneFlame,
      tatteredCrimson,
    };
  }, [pbr]);

  useEffect(() => {
    return () => {
      Object.values(extraMats).forEach((m) => m.dispose());
    };
  }, [extraMats]);

  const batchedMeshes = useMemo(() => {
    const moss: StaticPieceSpec[] = [];
    const redBrick: StaticPieceSpec[] = [];
    const ivy: StaticPieceSpec[] = [];
    const ashlar: StaticPieceSpec[] = [];
    const obsidian: StaticPieceSpec[] = [];
    const wood: StaticPieceSpec[] = [];
    const cryptSlate: StaticPieceSpec[] = [];
    const rusted: StaticPieceSpec[] = [];
    const pool: StaticPieceSpec[] = [];
    const arcane: StaticPieceSpec[] = [];
    const banner: StaticPieceSpec[] = [];

    const gY = (lx: number, lz: number) => sampleCompoundLocalGroundY(lx, lz, basis);

    // =========================================================================
    // 1. RUINED APPROACH BRIDGE (sculpted bridge_ruined_arch.glb -37.5, 0, 0), GRAVEYARD & GUARD OUTPOSTS
    // =========================================================================
    // (Legacy boxed ramp & curb slabs removed; walkable collision aligns cleanly with sculpted vaulted arches)
    // South Bastion Breach Steps climbing cleanly from terrain into Bailey
    for (let i = 0; i < 6; i++) {
      const t = (i + 0.5) / 6;
      const rz = 26.2 - t * 4.8;
      const ry = -1.98 * (1 - t);
      addBox(moss, 5.8, 0.85, 1.0, -5.25, ry - 0.42, rz);
    }
    // Weathered Graveyard Moss Grave Borders (`LX=-38..-24`, headstones rendered via keep_rune_stele.glb)
    for (const [gx, gz, tilt] of [
      [-35, -24, 0.14], [-31, -24, -0.18], [-27, -23, 0.1],
      [-36, -18, -0.12], [-30, -17, 0.22], [-26, -15, -0.09],
      [-34, -13, 0.08],
    ]) {
      const gy = gY(gx, gz);
      addBox(moss, 1.15, 0.35, 2.0, gx, gy + 0.12, gz + 0.9, tilt);
    }
    // Crumbled Northwest Guard Outpost Tower (`LX=-52, LZ=14`)
    const opY = gY(-52, 14);
    addCyl(moss, 2.8, 3.2, 7.4, 10, -52, opY + 3.4, 14);
    addCyl(redBrick, 3.0, 3.0, 1.2, 10, -52, opY + 7.2, 14);

    // =========================================================================
    // 2. SHATTERED GATEHOUSE, JAGGED WALLS & COURTYARD BAILEY
    // =========================================================================
    // Weathered gatehouse walls & twin cracked bastions (extended to -2.5m footing to meet terrain cleanly)
    addBox(moss, 1.65, 11.8, 18.4, -22.0, 3.3, -12.8);
    addBox(redBrick, 1.65, 11.0, 18.4, -22.0, 2.9, 12.8);
    addBox(moss, 2.1, 4.2, 7.6, -22.0, 8.1, 0); // Shattered Gatehouse Lintel
    // Twin jagged broken towers framing portcullis
    addCyl(redBrick, 3.2, 3.55, 16.6, 12, -22.2, 5.75, -6.2);
    addCyl(moss, 3.2, 3.55, 12.8, 12, -22.2, 3.9, 6.2); // Cracked short south gate tower!
    // Corner bastions (partially collapsed peaks)
    addCyl(moss, 3.8, 4.1, 15.0, 12, -22.2, 5.0, -21.8);
    addCyl(redBrick, 3.8, 4.1, 13.2, 12, -22.2, 4.2, 21.8);
    addCyl(moss, 4.0, 4.4, 19.8, 12, 40.2, 7.05, -21.8);
    addCyl(redBrick, 4.0, 4.4, 16.4, 12, 40.2, 5.7, 21.8);
    // North, South (open postern gap [-8..-2.5]) & East curtain walls
    addBox(moss, 62.0, 10.6, 1.6, 9.0, 2.9, -21.8);
    addBox(redBrick, 14.0, 10.0, 1.6, -15.0, 2.7, 21.8);
    addBox(moss, 42.5, 10.4, 1.6, 18.8, 2.8, 21.8);
    addBox(redBrick, 1.6, 11.4, 43.6, 40.0, 3.2, 0);

    // Ivy drapes cascading over shattered Keep masonry & courtyard arches
    for (const [ix, iy, iz, ry] of [
      [-23.0, 4.5, -10.5, -Math.PI * 0.5],
      [-23.0, 5.0, 11.5, -Math.PI * 0.5],
      [7.8, 5.2, -12.0, -Math.PI * 0.5],
      [7.8, 4.8, 10.0, -Math.PI * 0.5],
      [18.0, 5.5, -7.2, 0],
      [28.0, 5.5, 3.6, Math.PI],
    ]) {
      addBox(ivy, 5.6, 4.2, 0.14, ix, iy, iz, ry);
    }

    // Courtyard Ruined Paving + Weathered Statue Plinths (`LX=-10, LZ=±7`)
    addBox(moss, 31.4, 0.45, 43.2, -7.1, -0.22, 0);
    addBox(redBrick, 25.0, 0.08, 4.6, -6.8, 0.03, 0);
    addBox(cryptSlate, 1.9, 0.85, 1.9, -10.0, 0.42, -7.0);
    addBox(cryptSlate, 1.9, 0.85, 1.9, -10.0, 0.42, 7.0);

    // =========================================================================
    // 3. GROUND FLOOR KEEP RUINS (SLABS LEAVE CRYPT PIT [21..26, 4..12] OPEN!)
    // =========================================================================
    // Entry steps LX=[6..9]
    for (let s = 0; s < 4; s++) {
      addBox(moss, 0.78, 0.11 * (s + 1), 8.2, 6.4 + s * 0.75, 0.05 * (s + 1), 0);
    }
    // Thick floor slabs completely roofing subterranean crypt cleanly (`relY: 0..0.45 m`)
    // Leave ONLY Crypt Stairwell Pit `LX=[21..26], LZ=[4..12]` open!
    addBox(cryptSlate, 31.2, 0.55, 24.8, 24.4, 0.18, -8.4); // Covers Z=[-20.8 .. +4.0] completely!
    addBox(cryptSlate, 12.0, 0.55, 16.8, 15.0, 0.18, 12.4); // Covers South-West Dining X=[9..21], Z=[4..20.8]
    addBox(cryptSlate, 13.8, 0.55, 16.8, 33.1, 0.18, 12.4); // Covers South-East Chambers X=[26.2..40], Z=[4..20.8]
    addBox(cryptSlate, 5.2, 0.55, 8.8, 23.6, 0.18, 16.4);  // Covers South of pit X=[21..26.2], Z=[12..20.8]

    // West Keep Facade + Open Archways
    addBox(redBrick, 1.1, 9.6, 17.4, 8.8, 4.8, -12.1);
    addBox(redBrick, 1.1, 9.6, 17.4, 8.8, 4.8, 12.1);
    addBox(moss, 1.3, 3.6, 7.2, 8.8, 7.8, 0);
    // Keep High Jagged Nave Walls & Shattered Rafter Beams (letting dramatic daylight slants inside!)
    for (const bx of [12.5, 18.5, 25.0, 31.5]) {
      addBox(wood, 0.55, 0.45, 15.2, bx, 9.1, -1.6, 0, bx === 18.5 ? 0.12 : 0, 0);
      addCyl(redBrick, 0.48, 0.55, 8.6, 8, bx, 4.6, -5.8);
      addCyl(moss, 0.48, 0.55, bx === 25.0 ? 5.2 : 8.6, 8, bx, 2.8, 2.6);
    }
    // Partial Collapsed Nave Roof (West section intact, East over Throne shattered open to sky!)
    addBox(cryptSlate, 14.5, 0.55, 12.0, 16.2, 9.5, -1.8);
    // Ground Wing Ceilings (`Y = 4.6`, protecting Library / Armory / Dining / Chambers)
    addBox(moss, 31.0, 0.45, 13.0, 24.4, 4.65, -14.2);
    addBox(moss, 11.8, 0.45, 13.0, 14.8, 4.65, 14.2);
    addBox(moss, 13.6, 0.45, 16.8, 33.0, 4.65, 12.4);

    // Interior Partitions matching `walls[]`
    // North Grand Hall -> Library [17..20], Armory [28..31]
    addBox(redBrick, 8.2, 4.2, 0.75, 12.9, 2.5, -7.6);
    addBox(redBrick, 8.0, 4.2, 0.75, 24.0, 2.5, -7.6);
    addBox(redBrick, 8.6, 4.2, 0.75, 35.3, 2.5, -7.6);
    addBox(redBrick, 0.7, 4.2, 13.2, 24.6, 2.5, -14.2);
    // South Partitions & Crypt Pit Surround Parapet
    addBox(moss, 4.2, 4.2, 0.75, 10.9, 2.5, 7.6);
    addBox(moss, 4.8, 4.2, 0.75, 18.4, 2.5, 7.6);
    addBox(redBrick, 0.75, 4.2, 16.8, 20.8, 2.5, 12.4); // West Crypt Pit Wall
    addBox(redBrick, 0.75, 4.2, 16.8, 26.2, 2.5, 12.4); // East Crypt Pit Wall
    addBox(moss, 3.8, 4.2, 0.75, 28.1, 2.5, 4.0);
    addBox(moss, 6.6, 4.2, 0.75, 36.3, 2.5, 4.0);
    // Pit South Back Wall framing stairwell
    addBox(moss, 5.4, 1.35, 0.7, 23.5, 1.1, 12.2);

    // Ancient Throne Dais (`LX=33..38, LZ=-4..0`; Obsidian Throne sculpted via keep_obsidian_throne.glb)
    addBox(obsidian, 4.4, 0.45, 4.8, 36.2, 0.68, -1.8);
    addBox(banner, 0.14, 3.6, 1.35, 37.0, 5.4, -5.8);
    addBox(banner, 0.14, 3.6, 1.35, 18.5, 5.4, -7.2);

    // Forgotten Library Toppled Shelves & Chronicon Lore Tablet (`LX=16.5, LZ=-14.2`)
    addBox(wood, 2.8, 3.4, 0.85, 11.2, 2.15, -12.5);
    addBox(wood, 2.8, 1.0, 1.8, 19.8, 0.9, -11.5, 0.35, 0, 0.85); // Toppled Shelf!
    addBox(obsidian, 1.8, 2.2, 0.55, 16.5, 1.55, -14.2);
    addBox(arcane, 0.95, 0.35, 0.62, 16.5, 2.0, -14.2);

    // Collapsed Dining Chamber, Ruined Armory & Sovereign Ruined Bedchamber
    addBox(wood, 7.0, 0.25, 1.9, 14.5, 1.15, 14.5, 0.12, 0, -0.09); // Splintered Tilted Table
    addBox(rusted, 1.9, 2.0, 0.5, 31.0, 1.45, -19.2);
    addBox(obsidian, 1.2, 0.85, 0.7, 34.5, 0.88, -15.5); // Broken Forge Anvil
    addBox(wood, 3.0, 0.65, 3.6, 33.0, 0.8, 16.2); // Old Royal Canopy Frame
    addBox(banner, 2.7, 0.2, 3.2, 33.0, 1.15, 16.2);

    // =========================================================================
    // 4. UPPER RAMPART ARCHIVE STAIRS & LOOKOUT (`Floor 1: relY=4.75`)
    // =========================================================================
    for (let st = 0; st < 12; st++) {
      const sx = 16.25 - st * 0.5;
      const sy = 0.45 + (st + 0.5) * (4.3 / 12);
      addBox(moss, 0.56, sy - 0.35, 3.0, sx, sy * 0.5 + 0.22, -18.6);
    }
    addBox(moss, 14.0, 0.4, 13.0, 16.0, 4.7, -14.2);
    // Shattered jagged merlons framing Upper Rampart Lookout
    for (const bx of [10.0, 14.0, 18.0, 21.5]) {
      addBox(redBrick, 1.5, 1.35, 0.55, bx, 5.4, -20.5);
    }

    // =========================================================================
    // 5. SUBTERRANEAN CRYPT, STAIRWELL, SECRET CHAMBER & POOL CAVERN (`relY: -5.2`)
    // =========================================================================
    // Descending Crypt Flight (`LX=21..26, LZ=4..12`, relY +0.45 -> -5.2 m)
    const cryptSteps = 18;
    for (let st = 0; st < cryptSteps; st++) {
      const sz = 4.2 + (st + 0.5) * (7.6 / cryptSteps);
      const sy = 0.45 + (st + 0.5) * ((-5.2 - 0.45) / cryptSteps);
      addBox(cryptSlate, 4.9, 0.55, 8.2 / cryptSteps + 0.14, 23.5, sy - 0.22, sz);
    }
    // Underground Crypt Floor (`LX=15.8..42.6, LZ=-14.2..24.6, relY=-5.2`)
    addBox(cryptSlate, 18.4, 0.65, 26.8, 24.9, -5.52, -1.0); // Ancestral Crypt
    addBox(cryptSlate, 8.8, 0.65, 19.6, 38.4, -5.52, 2.5);  // Secret Vault Chamber
    addBox(cryptSlate, 22.4, 0.65, 12.6, 31.6, -5.52, 18.4); // Subterranean Pool Cavern
    // Crypt Vaulted Ceiling Enclosure (`relY: -0.65`) framing crypt + cavern below Courtyard!
    addBox(obsidian, 18.4, 0.65, 26.8, 24.9, -0.35, -1.0);
    addBox(obsidian, 9.2, 0.65, 32.0, 38.4, -0.35, 8.5);
    addBox(obsidian, 22.4, 0.65, 12.6, 31.6, -0.35, 18.4);
    // Crypt Outer & Partition Walls (`relY: -5.5 .. -0.35`, open stairwell portal LX=[21..26.2] at LZ=12.2!)
    addBox(moss, 0.9, 5.2, 26.8, 15.8, -2.9, -1.0);
    addBox(moss, 18.4, 5.2, 0.9, 24.9, -2.9, -14.2);
    addBox(moss, 5.2, 5.2, 0.9, 18.4, -2.9, 12.2);
    addBox(redBrick, 0.85, 5.2, 14.0, 34.0, -2.9, -7.2);
    addBox(redBrick, 0.85, 5.2, 8.8, 34.0, -2.9, 7.8);
    addBox(obsidian, 0.85, 1.6, 3.8, 34.0, -1.2, 1.6); // Secret Vault Doorway Header!
    addBox(moss, 0.9, 5.2, 23.4, 42.6, -2.9, 4.4);
    addBox(moss, 0.9, 5.2, 4.4, 42.6, -2.9, 22.6);
    addBox(moss, 0.9, 5.2, 12.6, 20.4, -2.9, 18.4);
    addBox(moss, 22.4, 5.2, 0.9, 31.6, -2.9, 24.6);
    // Glowing brazier orbs seated inside Keep & Crypt braziers (Sarcophagi & Stele sculpted via GLB)
    for (const [bx, by, bz] of [
      [14.0, 1.15, -3.5], [29.0, 1.15, -3.5], [20.5, -4.55, -5.0], [29.5, -4.55, -5.0],
    ]) {
      addBox(arcane, 0.36, 0.28, 0.36, bx, by, bz);
    }

    // Glowing Arcane Runic Torch Spheres across Crypt & Cavern (zero PointLights!)
    for (const [rx, rz] of [
      [21.2, 11.2], [17.2, -7.0], [32.8, -7.0], [32.8, 5.0],
      [38.5, -4.0], [38.5, 7.0], [33.5, 16.0], [41.5, 15.0],
    ]) {
      addBox(rusted, 0.35, 1.4, 0.35, rx, -4.5, rz);
      addBox(arcane, 0.28, 0.28, 0.28, rx, -3.65, rz);
    }

    // Secret Chamber Pedestal (`keep_relic_secret` at `LX=38.5, LZ=2.0`)
    addBox(obsidian, 2.2, 1.1, 2.2, 38.5, -4.65, 2.0);

    // Subterranean Glowing Azure Spring Pool (`LX=30.5, LZ=19.2`) + Escape Tunnel Stairs (`LX=42.5..51, LZ=16..20.5`)
    addCyl(moss, 5.4, 5.8, 0.45, 16, 30.5, -5.05, 19.2);
    addCyl(pool, 4.9, 4.9, 0.22, 16, 30.5, -4.88, 19.2);
    for (let st = 0; st < 14; st++) {
      const ex = 42.6 + (st + 0.5) * (8.4 / 14);
      const ey = -5.2 + (st + 0.5) * (5.2 / 14);
      addBox(moss, 0.72, 0.55, 4.4, ex, ey - 0.22, 18.2);
    }
    // Overgrown Ravine Exit Archway + Solid Stone Terrace bridging Escape Tunnel out to 68m woodland earth!
    addBox(moss, 22.0, 2.2, 9.0, 61.5, -1.1, 18.2);
    addBox(moss, 2.2, 4.4, 1.4, 51, 1.8, 15.6);
    addBox(moss, 2.2, 4.4, 1.4, 51, 1.8, 20.8);
    addBox(redBrick, 2.4, 1.4, 6.6, 51, 4.3, 18.2);

    const pairs: Array<{ mat: THREE.Material; specs: StaticPieceSpec[] }> = [
      { mat: pbr.ancientBrickMoss, specs: moss },
      { mat: pbr.ancientBrickRed, specs: redBrick },
      { mat: pbr.ivyDrape, specs: ivy },
      { mat: pbr.ashlarWall, specs: ashlar },
      { mat: extraMats.obsidian, specs: obsidian },
      { mat: extraMats.weatheredWood, specs: wood },
      { mat: extraMats.cryptSlate, specs: cryptSlate },
      { mat: extraMats.rustedIron, specs: rusted },
      { mat: extraMats.spectralPool, specs: pool },
      { mat: extraMats.arcaneFlame, specs: arcane },
      { mat: extraMats.tatteredCrimson, specs: banner },
    ];
    return pairs
      .filter((item) => item.specs.length > 0)
      .map((item) => ({ mat: item.mat, geo: mergeStaticPieces(item.specs) }));
  }, [basis, pbr, extraMats]);

  useEffect(() => {
    return () => {
      batchedMeshes.forEach((b) => b.geo.dispose());
    };
  }, [batchedMeshes]);

  useFrame((state, delta) => {
    SHARED_BASIN_WATER_TIME.value = state.clock.elapsedTime;
    const dt = Math.min(delta, 0.05);
    const root = rootRef.current;
    if (!root) return;

    const camDist = camWorld64Ref.current.distanceTo(basis.originWorld64);
    const show = !orbitGlobe && camDist <= KEEP_VISIBILITY_RADIUS_M;
    root.visible = show;
    if (show && !glbArmed && camDist <= 380) {
      setGlbArmed(true);
    }
    if (!show) return;

    const ro = renderOriginRef.current;
    root.position.set(
      basis.originWorld64.x - ro.x,
      basis.originWorld64.y - ro.y,
      basis.originWorld64.z - ro.z
    );
    root.quaternion.copy(basis.quaternion);

    const gs = gateStatesRef.current;
    const bl = blendRef.current;
    const rate = 1 - Math.exp(-4.6 * dt);
    bl.gate = THREE.MathUtils.lerp(bl.gate, gs.gate_keep_outer ? 1 : 0, rate);
    bl.secret = THREE.MathUtils.lerp(bl.secret, gs.door_keep_secret ? 1 : 0, rate);

    if (portcullisRef.current) {
      portcullisRef.current.position.y = bl.gate * 4.4;
    }
    if (secretDoorRef.current) {
      secretDoorRef.current.position.z = 1.6 - bl.secret * 3.6;
    }
    const t = state.clock.elapsedTime;
    if (throneCrystalRef.current) {
      throneCrystalRef.current.rotation.y = t * 0.7;
      throneCrystalRef.current.position.y = 3.9 + Math.sin(t * 2.1) * 0.16;
    }
    if (relicCrystalRef.current) {
      relicCrystalRef.current.rotation.y = -t * 0.9;
      relicCrystalRef.current.position.y = -3.45 + Math.sin(t * 2.4) * 0.14;
    }
  });

  const castShadow = quality === 'high' || quality === 'ultra';

  return (
    <group ref={rootRef} name="forgotten-keep-complex" visible={false}>
      {batchedMeshes.map((b, i) => (
        <mesh
          key={i}
          geometry={b.geo}
          material={b.mat}
          castShadow={castShadow && i < 6}
          receiveShadow
        />
      ))}

      {/* Interactive Rusted Iron Portcullis (`gate_keep_outer` at X=-22.0, Z=0) */}
      <group ref={portcullisRef} position={[-22.0, 0, 0]}>
        {[-2.4, -1.2, 0, 1.2, 2.4].map((vz) => (
          <mesh key={vz} position={[0, 2.9, vz]} material={extraMats.rustedIron}>
            <boxGeometry args={[0.24, 5.8, 0.24]} />
          </mesh>
        ))}
        <mesh position={[0, 1.8, 0]} material={extraMats.rustedIron}>
          <boxGeometry args={[0.3, 0.28, 6.8]} />
        </mesh>
        <mesh position={[0, 3.8, 0]} material={extraMats.rustedIron}>
          <boxGeometry args={[0.3, 0.28, 6.8]} />
        </mesh>
      </group>

      {/* Interactive Carved Crypt Runic Monolith Door (`door_keep_secret` at X=34.0, Y=-5.2, Z=1.6) */}
      <group ref={secretDoorRef} position={[34.0, -3.4, 1.6]}>
        <mesh material={extraMats.obsidian}>
          <boxGeometry args={[0.42, 3.6, 3.6]} />
        </mesh>
        <mesh position={[-0.24, 0.2, 0]} material={extraMats.arcaneFlame}>
          <boxGeometry args={[0.08, 1.35, 0.35]} />
        </mesh>
      </group>

      {/* Levitating Runic Crystals: Ancient Throne Focus & Underground Secret Relic */}
      <mesh ref={throneCrystalRef} position={[37.6, 3.9, -1.8]} material={extraMats.arcaneFlame}>
        <octahedronGeometry args={[0.46, 0]} />
      </mesh>
      <mesh ref={relicCrystalRef} position={[38.5, -3.45, 2.0]} material={extraMats.arcaneFlame}>
        <octahedronGeometry args={[0.52, 0]} />
      </mesh>

      <ForgottenKeepGlbProps quality={quality} startLoading={startLoading && glbArmed} basis={basis} />
    </group>
  );
};
