import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  mergeStaticPieces,
  type CastlePbrMaterialSet,
  type StaticPieceSpec,
} from '../castles/CastlePbrMaterials';
import { OPEN_WORLD_ASSET_PATHS } from '../castles/castleLayout';
import type { GraphicsQuality } from '../../types/studio';
import { LANDMARKS_GEO } from './planetMath';
import {
  createCompoundBasis,
  sampleCompoundLocalGroundY,
  type GateOpenStateMap,
} from './planetCastlePhysics';

export interface RoyalCitadelComplexProps {
  quality: GraphicsQuality;
  startLoading: boolean;
  orbitGlobe: boolean;
  castleMats: CastlePbrMaterialSet;
  renderOriginRef: React.MutableRefObject<THREE.Vector3>;
  camWorld64Ref: React.MutableRefObject<THREE.Vector3>;
  gateStatesRef: React.MutableRefObject<GateOpenStateMap>;
}

const CITADEL_VISIBILITY_RADIUS_M = 580;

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
  z: number,
  rx = 0,
  ry = 0,
  rz = 0
) {
  list.push({
    geometry: new THREE.CylinderGeometry(rt, rb, h, segs),
    pos: [x, y, z],
    rot: [rx, ry, rz],
  });
}

function addCone(
  list: StaticPieceSpec[],
  r: number,
  h: number,
  segs: number,
  x: number,
  y: number,
  z: number,
  ry = 0
) {
  list.push({
    geometry: new THREE.ConeGeometry(r, h, segs),
    pos: [x, y, z],
    rot: [0, ry, 0],
  });
}

function addSphere(
  list: StaticPieceSpec[],
  r: number,
  wSeg: number,
  hSeg: number,
  x: number,
  y: number,
  z: number,
  sy = 1
) {
  list.push({
    geometry: new THREE.SphereGeometry(r, wSeg, hSeg),
    pos: [x, y, z],
    scale: [1, sy, 1],
  });
}

interface CitadelGlbPrim {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
}

/** Staggered reusable verified CC0 GLB furnishings loaded via pure GLTFLoader (CSP-safe) & GPU-instanced! */
function RoyalCitadelGlbProps({
  quality,
  startLoading,
  basis,
}: {
  quality: GraphicsQuality;
  startLoading: boolean;
  basis: ReturnType<typeof createCompoundBasis>;
}) {
  const [loadedMap, setLoadedMap] = useState<Record<string, CitadelGlbPrim[]>>({});

  useEffect(() => {
    if (!startLoading) return;
    let alive = true;
    const loader = new GLTFLoader();
    const keys = [
      'royal_horse_statue',
      'royal_gothic_statue',
      'royal_chandelier',
      'lantern_chandelier',
      'council_table',
      'brass_candelabra',
      'brass_goblets',
      'courtyard_lantern',
      'meadow_flower_gold',
    ] as const;

    Promise.all(
      keys.map(async (key) => {
        try {
          const gltf = await loader.loadAsync(OPEN_WORLD_ASSET_PATHS[key]);
          if (!alive) return null;
          const prims: CitadelGlbPrim[] = [];
          gltf.scene.updateMatrixWorld(true);
          const idMat = new THREE.Matrix4();
          gltf.scene.traverse((obj) => {
            const m = obj as THREE.Mesh;
            if (!m.isMesh || !m.geometry) return;
            const g = m.geometry.clone();
            if (!m.matrixWorld.equals(idMat)) g.applyMatrix4(m.matrixWorld);
            const mat = Array.isArray(m.material) ? m.material[0] : m.material;
            if (mat) prims.push({ geometry: g, material: mat });
          });
          return prims.length > 0 ? { key, prims } : null;
        } catch {
          return null;
        }
      })
    ).then((res) => {
      if (!alive) return;
      const next: Record<string, CitadelGlbPrim[]> = {};
      for (const r of res) {
        if (r) next[r.key] = r.prims;
      }
      setLoadedMap(next);
    });

    return () => {
      alive = false;
    };
  }, [startLoading]);

  const instancedEntries = useMemo(() => {
    const groups: Record<
      string,
      Array<{ pos: [number, number, number]; rotY: number; scale: number }>
    > = {
      royal_horse_statue: [
        { pos: [-9.5, 1.05, -7.8], rotY: 0.45, scale: 1.25 },
        { pos: [-9.5, 1.05, 7.8], rotY: Math.PI - 0.45, scale: 1.25 },
      ],
      royal_gothic_statue: [
        { pos: [5.0, 0.95, -5.6], rotY: -Math.PI * 0.5, scale: 1.15 },
        { pos: [5.0, 0.95, 5.6], rotY: -Math.PI * 0.5, scale: 1.15 },
      ],
      royal_chandelier: [
        { pos: [16.5, 9.75, 0], rotY: 0, scale: 1.6 },
        { pos: [24.0, 9.75, 0], rotY: 0.4, scale: 1.6 },
      ],
      lantern_chandelier: [
        { pos: [35.4, 9.5, 0], rotY: 0, scale: 1.25 },
        { pos: [16.8, 4.15, 14.0], rotY: 0, scale: 1.1 },
        ...(quality !== 'low' ? [{ pos: [24.0, 9.1, -14.0] as [number, number, number], rotY: 0.2, scale: 1.15 }] : []),
      ],
      council_table: [
        { pos: [16.8, 0.55, -14.2], rotY: 0, scale: 1.35 },
        { pos: [24.2, 4.85, -14.2], rotY: 0, scale: 1.25 },
      ],
      brass_candelabra: [
        { pos: [16.8, 1.48, 14.0], rotY: 0, scale: 0.95 },
        ...(quality !== 'low' ? [{ pos: [29.0, 5.78, 16.5] as [number, number, number], rotY: 0.6, scale: 0.9 }] : []),
      ],
      brass_goblets: [
        { pos: [14.6, 1.48, 13.7], rotY: 0.4, scale: 0.95 },
        ...(quality !== 'low' ? [{ pos: [19.0, 1.48, 14.3] as [number, number, number], rotY: -0.5, scale: 0.95 }] : []),
      ],
      courtyard_lantern: (
        [
          [-34, -4.6], [-34, 4.6], [-52, -4.6], [-52, 4.6],
          [-15, -4.4], [-15, 4.4], [2, -6.2], [2, 6.2],
          [48, -6.0], [48, 18.0], [64, -14.0], [74, 4.0],
        ] as Array<[number, number]>
      ).map(([lx, lz]) => {
        const gy = lx > -21 && lx < 40 && Math.abs(lz) < 21 ? 0 : sampleCompoundLocalGroundY(lx, lz, basis);
        return { pos: [lx, gy, lz] as [number, number, number], rotY: 0, scale: 1.05 };
      }),
      meadow_flower_gold:
        quality === 'low'
          ? []
          : (
              [
                [49, -15, 0.2], [53, -15, 1.1], [49, -9, 2.0], [53, -9, 0.6],
                [49, 2, 1.5], [53, 2, 0.4], [75, -14, 1.9], [77, -6, 0.8],
                [75, 18, 2.3], [60, -18, 0.5],
              ] as Array<[number, number, number]>
            ).map(([fx, fz, rot]) => ({
              pos: [fx, sampleCompoundLocalGroundY(fx, fz, basis), fz] as [number, number, number],
              rotY: rot,
              scale: 1.3,
            })),
    };

    const result: Array<{ mesh: THREE.InstancedMesh }> = [];
    const m4 = new THREE.Matrix4();
    const quat = new THREE.Quaternion();
    const euler = new THREE.Euler();
    const posV = new THREE.Vector3();
    const sclV = new THREE.Vector3();

    for (const [key, list] of Object.entries(groups)) {
      const prims = loadedMap[key];
      if (!prims || list.length === 0) continue;
      for (const p of prims) {
        const im = new THREE.InstancedMesh(p.geometry, p.material, list.length);
        im.castShadow = (quality === 'high' || quality === 'ultra') && key !== 'meadow_flower_gold';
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
        result.push({ mesh: im });
      }
    }
    return result;
  }, [loadedMap, quality, basis]);

  useEffect(() => {
    return () => {
      instancedEntries.forEach((e) => e.mesh.dispose());
    };
  }, [instancedEntries]);

  if (!startLoading) return null;

  return (
    <group>
      {instancedEntries.map((entry, idx) => (
        <primitive key={idx} object={entry.mesh} />
      ))}
    </group>
  );
}

export const RoyalCitadelComplex: React.FC<RoyalCitadelComplexProps> = ({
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
  const outerGateLeftRef = useRef<THREE.Group>(null);
  const outerGateRightRef = useRef<THREE.Group>(null);
  const palaceDoorLeftRef = useRef<THREE.Group>(null);
  const palaceDoorRightRef = useRef<THREE.Group>(null);
  const treasuryGrilleRef = useRef<THREE.Group>(null);
  const gateBlendRef = useRef({ outer: 0, palace: 1, treasury: 0 });

  const basis = useMemo(
    () => createCompoundBasis('royal', LANDMARKS_GEO.royalCitadel, 44.0),
    []
  );

  // Additional lightweight shared PBR materials for Royal woodwork, plaster, water & warm emissives
  const extraMats = useMemo(() => {
    const timber = new THREE.MeshStandardMaterial({
      color: '#5a3b22',
      roughness: 0.78,
      metalness: 0.04,
      envMapIntensity: 0.55,
    });
    const darkOak = new THREE.MeshStandardMaterial({
      color: '#6e4526',
      roughness: 0.66,
      metalness: 0.08,
      envMapIntensity: 0.72,
    });
    const plaster = new THREE.MeshStandardMaterial({
      color: '#ebe1cf',
      roughness: 0.85,
      metalness: 0.02,
      envMapIntensity: 0.5,
    });
    const crimsonVelvet = new THREE.MeshStandardMaterial({
      color: '#7a1929',
      roughness: 0.76,
      metalness: 0.08,
      envMapIntensity: 0.65,
    });
    const iron = new THREE.MeshStandardMaterial({
      color: '#252930',
      roughness: 0.36,
      metalness: 0.86,
      envMapIntensity: 0.95,
    });
    const bookWarm = new THREE.MeshStandardMaterial({
      color: '#8f4c2a',
      roughness: 0.72,
      metalness: 0.06,
      envMapIntensity: 0.5,
    });
    const hayStraw = new THREE.MeshStandardMaterial({
      color: '#cfb05a',
      roughness: 0.92,
      metalness: 0.0,
    });
    const water = new THREE.MeshStandardMaterial({
      color: '#2d93b8',
      roughness: 0.12,
      metalness: 0.32,
      transparent: true,
      opacity: 0.84,
      envMapIntensity: 1.5,
    });
    const foliage = new THREE.MeshStandardMaterial({
      color: '#2d6b38',
      roughness: 0.86,
      metalness: 0.02,
      envMapIntensity: 0.45,
    });
    const stainedGlass = new THREE.MeshStandardMaterial({
      color: '#56a6ff',
      emissive: '#3884e8',
      emissiveIntensity: 0.78,
      roughness: 0.18,
      metalness: 0.25,
      transparent: true,
      opacity: 0.9,
    });
    const warmEmissive = new THREE.MeshStandardMaterial({
      color: '#ffdb8a',
      emissive: '#ff9c3b',
      emissiveIntensity: 1.85,
      roughness: 0.28,
      metalness: 0.1,
    });
    return {
      timber,
      darkOak,
      plaster,
      crimsonVelvet,
      iron,
      bookWarm,
      hayStraw,
      water,
      foliage,
      stainedGlass,
      warmEmissive,
    };
  }, []);

  useEffect(() => {
    return () => {
      Object.values(extraMats).forEach((m) => m.dispose());
    };
  }, [extraMats]);

  // Build ALL static batched geometry per material once -> ~16 draw calls total for the ENTIRE Royal Palace + Stables + Gardens + Village!
  const batchedMeshes = useMemo(() => {
    const marbleW: StaticPieceSpec[] = [];
    const marbleF: StaticPieceSpec[] = [];
    const ashlar: StaticPieceSpec[] = [];
    const slate: StaticPieceSpec[] = [];
    const hallTile: StaticPieceSpec[] = [];
    const gold: StaticPieceSpec[] = [];
    const sapphire: StaticPieceSpec[] = [];
    const timber: StaticPieceSpec[] = [];
    const oak: StaticPieceSpec[] = [];
    const plaster: StaticPieceSpec[] = [];
    const crimson: StaticPieceSpec[] = [];
    const iron: StaticPieceSpec[] = [];
    const books: StaticPieceSpec[] = [];
    const hay: StaticPieceSpec[] = [];
    const water: StaticPieceSpec[] = [];
    const foliage: StaticPieceSpec[] = [];
    const glass: StaticPieceSpec[] = [];
    const warm: StaticPieceSpec[] = [];

    const gY = (lx: number, lz: number) => sampleCompoundLocalGroundY(lx, lz, basis);

    // =========================================================================
    // 1. GRAND ROYAL APPROACH CAUSEWAY, ROADS & BRIDGE
    // =========================================================================
    for (let segX = -86; segX <= -24; segX += 6) {
      const roadY = gY(segX, 0);
      addBox(ashlar, 6.2, 0.7, 7.2, segX, roadY - 0.25, 0);
      // Low gilded boundary curbs & ceremonial banner poles
      addBox(marbleW, 6.2, 0.45, 0.55, segX, roadY + 0.18, -3.5);
      addBox(marbleW, 6.2, 0.45, 0.55, segX, roadY + 0.18, 3.5);
      if (segX % 18 === -38 || segX % 18 === -56) {
        addBox(gold, 0.2, 4.2, 0.2, segX, roadY + 2.1, -3.55);
        addBox(sapphire, 0.08, 1.9, 0.9, segX, roadY + 3.0, -3.15);
        addBox(gold, 0.2, 4.2, 0.2, segX, roadY + 2.1, 3.55);
        addBox(sapphire, 0.08, 1.9, 0.9, segX, roadY + 3.0, 3.15);
      }
    }
    // Southwest Village Spur Road & Northwest Farmstead Road (smooth continuous flush gravel/ashlar bands)
    for (let i = 0; i < 6; i++) {
      const vx = -26.5 - i * 4.8;
      const vz = 8.2 + i * 3.5;
      const vy = gY(vx, vz);
      addBox(ashlar, 6.2, 0.24, 3.8, vx, vy - 0.05, vz, -0.631);
      const fx = -29.5 - i * 5.2;
      const fz = -10.5 - i * 2.55;
      const fy = gY(fx, fz);
      addBox(ashlar, 6.4, 0.24, 3.8, fx, fy - 0.05, fz, 0.456);
    }

    // =========================================================================
    // 2. CITADEL PERIMETER WALLS, GATEHOUSE, TOWERS & GUARD ROOMS
    // =========================================================================
    // West Perimeter Curtain Wall (-22.0, leaving gate portal Z=[-3.5..3.5])
    addBox(ashlar, 1.6, 11.4, 18.4, -22.0, 5.2, -12.8);
    addBox(ashlar, 1.6, 11.4, 18.4, -22.0, 5.2, 12.8);
    addBox(ashlar, 2.0, 5.4, 7.6, -22.0, 8.7, 0); // Gatehouse lintel above 6m tall gate portal!
    addBox(gold, 2.15, 0.45, 7.4, -22.0, 6.2, 0);
    // Warm Gatehouse Brazier Lanterns flanking Royal Gate Portal
    addBox(gold, 0.55, 1.4, 0.55, -23.3, 1.8, -4.1);
    addSphere(warm, 0.34, 10, 8, -23.3, 2.7, -4.1);
    addBox(gold, 0.55, 1.4, 0.55, -23.3, 1.8, 4.1);
    addSphere(warm, 0.34, 10, 8, -23.3, 2.7, 4.1);
    // Carved Marble Statue Plinth Pedestals (zero floating statues!)
    addBox(marbleW, 2.2, 1.08, 2.2, -9.5, 0.54, -7.8);
    addBox(gold, 2.32, 0.14, 2.32, -9.5, 1.06, -7.8);
    addBox(marbleW, 2.2, 1.08, 2.2, -9.5, 0.54, 7.8);
    addBox(gold, 2.32, 0.14, 2.32, -9.5, 1.06, 7.8);
    addBox(marbleW, 1.9, 0.96, 1.9, 5.0, 0.48, -5.6);
    addBox(gold, 2.02, 0.12, 2.02, 5.0, 0.94, -5.6);
    addBox(marbleW, 1.9, 0.96, 1.9, 5.0, 0.48, 5.6);
    addBox(gold, 2.02, 0.12, 2.02, 5.0, 0.94, 5.6);
    // Battlement merlons along West Wall
    for (let bz = -20.5; bz <= 20.5; bz += 3.2) {
      addBox(marbleW, 0.9, 1.15, 1.35, -22.0, 11.45, bz);
    }
    // North Perimeter Wall (leaving wide Stables Archway X=[-4.4..0.4])
    addBox(ashlar, 17.8, 11.2, 1.6, -13.2, 5.1, -21.8);
    addBox(ashlar, 39.8, 11.2, 1.6, 20.3, 5.1, -21.8);
    addBox(ashlar, 5.4, 5.2, 1.8, -2.0, 8.2, -21.8); // Archway header over stable entrance
    // South Perimeter Wall (leaving wide Postern Gate X=[-6..-1])
    addBox(ashlar, 16.4, 11.2, 1.6, -14.2, 5.1, 21.8);
    addBox(ashlar, 41.2, 11.2, 1.6, 19.6, 5.1, 21.8);
    addBox(ashlar, 5.6, 5.4, 1.8, -3.5, 8.2, 21.8);
    // East Curtain Wall (Ground open Z=[11.4..16.2] -> Garden Steps; Upper open Z=[-2.8..2.8] -> Overlook Balcony)
    addBox(ashlar, 1.6, 4.9, 33.4, 40.0, 2.45, -5.1);
    addBox(ashlar, 1.6, 4.9, 6.0, 40.0, 2.45, 19.0);
    addBox(ashlar, 1.6, 7.4, 19.2, 40.0, 8.4, -12.4);
    addBox(ashlar, 1.6, 7.4, 19.2, 40.0, 8.4, 12.4);
    addBox(ashlar, 1.8, 2.6, 6.2, 40.0, 10.6, 0); // Balcony arch lintel

    // 4 Corner Bastion Towers + 2 Monumental Gatehouse Twin Spires
    const cornerTowers: Array<[number, number, number, number]> = [
      [-22.2, -21.8, 4.0, 18.5],
      [-22.2, 21.8, 4.0, 18.5],
      [40.2, -21.8, 4.2, 21.0],
      [40.2, 21.8, 4.2, 21.0],
      [-22.4, -6.2, 3.2, 20.5], // Gatehouse North Spire
      [-22.4, 6.2, 3.2, 20.5],  // Gatehouse South Spire
    ];
    for (const [tx, tz, rad, h] of cornerTowers) {
      addCyl(ashlar, rad, rad * 1.07, h, 14, tx, h * 0.5 - 0.6, tz);
      addCyl(marbleW, rad + 0.35, rad + 0.35, 0.85, 14, tx, h - 0.3, tz);
      addCone(slate, rad + 0.9, 7.4, 14, tx, h + 3.6, tz);
      addCone(gold, 0.25, 2.4, 8, tx, h + 8.0, tz);
      // Warm arrow-slit windows
      addBox(warm, rad * 2.08, 1.6, 0.45, tx, h * 0.62, tz);
      addBox(warm, 0.45, 1.6, rad * 2.08, tx, h * 0.62, tz);
    }

    // Courtyard Marble Checker Floor & Sunspire Charter Obelisk Monument
    addBox(marbleF, 30.6, 0.6, 43.2, -6.5, -0.3, 0);
    addBox(sapphire, 25.5, 0.08, 4.6, -7.2, 0.02, 0); // Royal processional runner strip
    // Charter Obelisk beside West Courtyard (`lx=-6, lz=0` Wait: Fountain sits at `-9.5`? Put Fountain at `lx=-9.0, lz=0`? Let's place Fountain at `lx=-10.2, lz=0` and Obelisk Plaque at `lx=-5.5, lz=0` so both shine!)
    // Actually `royal_monument_plaque` is at `lx=-6.0, lz=0`: let's put the Charter Obelisk at `lx=-5.8, lz=0` and the 3-Tier Gilded Courtyard Fountain at `lx=-12.8, lz=0`! That fits cleanly with wide carriage/horse space!
    addBox(marbleW, 2.0, 0.9, 2.0, -5.8, 0.45, 0);
    addBox(gold, 1.15, 2.4, 1.15, -5.8, 2.0, 0);
    addCone(gold, 0.82, 1.1, 4, -5.8, 3.7, 0);
    // 3-Tier Courtyard Fountain (`lx=-13.0, lz=0`)
    addCyl(marbleW, 3.6, 3.9, 0.72, 18, -13.0, 0.36, 0);
    addCyl(water, 3.3, 3.3, 0.14, 18, -13.0, 0.68, 0);
    addCyl(marbleW, 0.65, 0.95, 2.4, 12, -13.0, 1.5, 0);
    addCyl(marbleW, 1.75, 1.2, 0.36, 16, -13.0, 2.6, 0);
    addCyl(water, 1.5, 1.5, 0.08, 16, -13.0, 2.78, 0);
    addCyl(marbleW, 0.35, 0.5, 1.4, 12, -13.0, 3.3, 0);
    addSphere(gold, 0.42, 10, 8, -13.0, 4.15, 0, 1.2);
    // Falling water veil cylinders
    addCyl(water, 1.55, 1.7, 1.9, 16, -13.0, 1.75, 0);

    // North & South Gatehouse Guard Rooms (`X=[-21..-13.2], Z=[±10.8..±21.2]`)
    for (const side of [-1, 1]) {
      const zMid = side * 16.0;
      addBox(hallTile, 7.8, 0.3, 9.8, -17.2, 0.0, zMid);
      addBox(ashlar, 0.65, 4.4, 10.2, -13.2, 2.2, zMid); // Courtyard inner wall
      // Leave doorway Z = ±10.8 open from [-18.2..-15.6]
      addBox(ashlar, 3.0, 4.4, 0.65, -19.8, 2.2, side * 10.8);
      addBox(ashlar, 2.6, 4.4, 0.65, -14.4, 2.2, side * 10.8);
      addBox(ashlar, 2.8, 1.4, 0.7, -16.9, 3.7, side * 10.8); // Door lintel
      addBox(slate, 8.2, 0.4, 10.4, -17.2, 4.45, zMid); // Roof ceiling
      // Guard bunk, table, racks
      addBox(oak, 2.4, 0.85, 1.2, -19.2, 0.5, zMid + side * 2.2);
      addBox(timber, 2.2, 0.8, 1.1, -15.5, 0.5, zMid);
      addBox(iron, 0.3, 2.2, 2.4, -13.8, 1.2, zMid - side * 1.5);
    }

    // =========================================================================
    // 3. GRAND PALACE ARCHITECTURE + 10 INTERIORS (X = 8.8 .. 40.0, Z = -20.8 .. 20.8)
    // =========================================================================
    // Marble Steps up from Courtyard to Throne Hall (`X=5.5..9.0`)
    for (let s = 0; s < 5; s++) {
      addBox(marbleF, 0.72, 0.11 * (s + 1), 9.0, 5.86 + s * 0.7, 0.055 * (s + 1), 0);
    }
    // Palace Elevated Ground Floor Sub-Slab
    addBox(marbleF, 24.5, 0.6, 15.6, 20.6, 0.25, 0); // Throne Hall + Atrium
    addBox(hallTile, 31.0, 0.6, 13.0, 24.2, 0.25, -14.2); // Audience + Treasury
    addBox(hallTile, 31.0, 0.6, 13.0, 24.2, 0.25, 14.2);  // Dining + Guard Cloister
    // Monumental West Palace Facade at X=8.8 (portal Z=[-3.0..3.0] is 5.8m tall!)
    addBox(marbleW, 1.0, 11.4, 17.8, 8.8, 5.7, -12.0);
    addBox(marbleW, 1.0, 11.4, 17.8, 8.8, 5.7, 12.0);
    addBox(marbleW, 1.2, 5.8, 6.8, 8.8, 8.6, 0);
    addCyl(marbleW, 0.55, 0.65, 9.6, 10, 7.6, 4.8, -4.4); // Twin Portico Pillars
    addCyl(marbleW, 0.55, 0.65, 9.6, 10, 7.6, 4.8, 4.4);
    addBox(marbleW, 3.2, 0.9, 10.6, 7.6, 9.8, 0);
    addCone(slate, 4.2, 5.2, 4, 7.6, 12.6, 0);
    // Grand Stained-Glass Rose Window above Palace Entry
    addCyl(glass, 2.2, 2.2, 0.45, 16, 8.8, 8.2, 0, 0, 0, Math.PI * 0.5);
    addCyl(gold, 2.3, 2.3, 0.5, 16, 8.8, 8.2, 0, 0, 0, Math.PI * 0.5);

    // Palace Upper Sanctuary Towers & Grand Roof Spire
    const palaceSpires: Array<[number, number, number, number]> = [
      [10.0, -20.2, 2.6, 18.0],
      [10.0, 20.2, 2.6, 18.0],
      [25.5, -14.0, 2.4, 21.0],
      [25.5, 14.0, 2.4, 21.0],
      [35.8, 0.0, 4.6, 26.0], // Central Golden Sunspire Keep Pinnacle!
    ];
    for (const [sx, sz, r, h] of palaceSpires) {
      addCyl(marbleW, r * 0.95, r, h - 10.5, 12, sx, 10.5 + (h - 10.5) * 0.5, sz);
      addCone(slate, r + 0.75, 7.2, 12, sx, h + 3.4, sz);
      addCone(gold, 0.3, 2.8, 8, sx, h + 7.8, sz);
    }
    // Pitched Main Palace Slate Roof over North/South Wings & Central Nave (Y=10.6..15.2)
    addBox(marbleW, 31.4, 0.65, 42.2, 24.4, 10.9, 0);
    addBox(slate, 30.8, 1.4, 14.0, 24.4, 11.7, -14.0);
    addBox(slate, 30.8, 1.4, 14.0, 24.4, 11.7, 14.0);
    addBox(slate, 30.2, 2.2, 13.6, 24.4, 12.2, 0);
    addBox(gold, 29.8, 0.45, 0.45, 24.4, 13.45, 0);

    // Ground Floor Partition Walls (`Z = ±7.6`, `X = 24.6`)
    addBox(marbleW, 5.8, 4.2, 0.65, 11.6, 2.6, -7.6);
    addBox(marbleW, 2.8, 1.3, 0.7, 16.0, 4.05, -7.6); // Audience doorway header
    addBox(marbleW, 22.2, 4.2, 0.65, 28.5, 2.6, -7.6); // Solid behind North stairs up to Treasury
    // South Ground Partition (`Z = +7.6`, doorways [14.5..17.5] & [33.5..36.5])
    addBox(marbleW, 5.8, 4.2, 0.65, 11.6, 2.6, 7.6);
    addBox(marbleW, 2.8, 1.3, 0.7, 16.0, 4.05, 7.6);
    addBox(marbleW, 16.2, 4.2, 0.65, 25.5, 2.6, 7.6);
    addBox(marbleW, 2.8, 1.3, 0.7, 35.0, 4.05, 7.6); // Stair Atrium -> Cloister door header
    addBox(marbleW, 3.2, 4.2, 0.65, 38.0, 2.6, 7.6);
    // North Treasury Divider (`X = 24.6, Z = -20.8..-7.6`, gate portal Z=[-15.5..-12.5])
    addBox(marbleW, 0.65, 4.2, 5.4, 24.6, 2.6, -18.2);
    addBox(marbleW, 0.65, 1.3, 3.2, 24.6, 4.05, -14.0);
    addBox(marbleW, 0.65, 4.2, 5.0, 24.6, 2.6, -10.1);
    // South Dining / Armory Divider (`X = 24.6, Z = 7.6..20.8`, doorway [12.2..15.2])
    addBox(marbleW, 0.65, 4.2, 4.6, 24.6, 2.6, 9.9);
    addBox(marbleW, 0.65, 1.3, 3.2, 24.6, 4.05, 13.7);
    addBox(marbleW, 0.65, 4.2, 5.6, 24.6, 2.6, 18.0);
    // Ground wing ceilings (at Y = 4.65 for N/S wings only, leaving Center Throne Hall double-height 10.6 m!)
    addBox(marbleW, 30.8, 0.42, 13.2, 24.2, 4.65, -14.2);
    addBox(marbleW, 30.8, 0.42, 13.2, 24.2, 4.65, 14.2);

    // Interior 1: GRAND THRONE HALL (`X=9..31.8, Z=-7.5..7.5, floor 0.55..10.8`)
    addBox(sapphire, 17.5, 0.06, 4.2, 18.2, 0.58, 0); // Royal velvet runner
    addBox(gold, 17.5, 0.05, 0.18, 18.2, 0.59, -2.15);
    addBox(gold, 17.5, 0.05, 0.18, 18.2, 0.59, 2.15);
    // Marble Colonnade Pillars + Corinthian Gold Capitals & Sunspire Sanctuary Emblem
    for (const px of [12.8, 18.6, 24.4]) {
      addCyl(marbleW, 0.42, 0.48, 10.2, 10, px, 5.6, -5.2);
      addCyl(gold, 0.52, 0.48, 0.35, 10, px, 1.0, -5.2);
      addCyl(gold, 0.54, 0.42, 0.36, 10, px, 10.4, -5.2);
      addCyl(marbleW, 0.42, 0.48, 10.2, 10, px, 5.6, 5.2);
      addCyl(gold, 0.52, 0.48, 0.35, 10, px, 1.0, 5.2);
      addCyl(gold, 0.54, 0.42, 0.36, 10, px, 10.4, 5.2);
      // Warm glowing crystal sconces (zero PointLights!)
      addBox(gold, 0.25, 0.45, 0.25, px, 3.2, -4.65);
      addSphere(warm, 0.16, 8, 6, px, 3.55, -4.65);
      addBox(gold, 0.25, 0.45, 0.25, px, 3.2, 4.65);
      addSphere(warm, 0.16, 8, 6, px, 3.55, 4.65);
    }
    addCyl(gold, 1.5, 1.5, 0.24, 16, 39.0, 7.8, 0, 0, 0, Math.PI * 0.5); // Atrium Solar Emblem
    // Sovereign Dais & Gilded Royal Throne (`X=25..30, Z=-2.8..2.8`)
    addBox(marbleW, 4.6, 0.28, 5.6, 27.5, 0.69, 0);
    addBox(marbleW, 3.4, 0.26, 4.4, 28.1, 0.96, 0);
    addBox(gold, 1.5, 0.65, 1.6, 28.8, 1.38, 0);
    addBox(gold, 0.28, 2.75, 1.65, 29.45, 2.75, 0); // Throne high carved back
    addBox(sapphire, 1.15, 0.18, 1.25, 28.75, 1.74, 0);
    addBox(crimson, 0.22, 2.15, 1.15, 29.28, 2.72, 0);
    addSphere(gold, 0.4, 10, 8, 29.45, 4.25, 0, 1.3);
    // Banners hanging inside Throne Hall
    for (const bx of [15.5, 21.5]) {
      addBox(crimson, 0.08, 3.8, 1.5, bx, 6.2, -7.2);
      addBox(crimson, 0.08, 3.8, 1.5, bx, 6.2, 7.2);
      addBox(gold, 0.1, 0.22, 1.65, bx, 8.15, -7.2);
      addBox(gold, 0.1, 0.22, 1.65, bx, 8.15, 7.2);
    }

    // Interior 2: ROYAL AUDIENCE CHAMBER (`X=9..24.5, Z=-20.5..-7.8`)
    for (const cz of [-16.6, -11.8]) {
      for (const cx of [14.2, 16.8, 19.4]) {
        addBox(oak, 0.68, 0.95, 0.68, cx, 1.02, cz);
      }
    }
    addBox(crimson, 8.0, 0.06, 5.2, 16.8, 0.58, -14.2);
    addBox(gold, 1.6, 2.4, 0.3, 12.2, 2.0, -20.1); // North Heraldic Fireplace Surround
    addSphere(warm, 0.55, 8, 6, 12.2, 1.25, -19.8, 0.6);

    // Interior 3: ROYAL DINING HALL (`X=9..24.5, Z=7.8..20.5`)
    addBox(crimson, 10.6, 0.06, 5.4, 16.8, 0.58, 14.0);
    addBox(oak, 8.8, 0.16, 2.2, 16.8, 1.42, 14.0); // Grand Banquet Table Top
    addBox(oak, 0.55, 0.85, 1.8, 13.4, 0.98, 14.0);
    addBox(oak, 0.55, 0.85, 1.8, 20.2, 0.98, 14.0);
    addBox(timber, 8.4, 0.45, 0.55, 16.8, 0.78, 12.2); // Long Banquet Benches
    addBox(timber, 8.4, 0.45, 0.55, 16.8, 0.78, 15.8);
    // Warm Banquet Hearth on South Wall
    addBox(ashlar, 3.2, 3.0, 1.1, 16.8, 2.0, 20.0);
    addBox(warm, 1.5, 0.8, 0.45, 16.8, 1.05, 19.65);

    // Interior 4: TREASURY & CROWN VAULT (`X=24.8..39.5, Z=-20.5..-7.8`)
    addBox(sapphire, 5.2, 0.06, 4.4, 32.5, 0.58, -14.2);
    addBox(marbleW, 2.2, 1.0, 2.2, 32.5, 1.05, -14.2); // Central Regalia Pedestal
    addBox(gold, 0.95, 0.62, 0.95, 32.5, 1.85, -14.2); // Royal Vault Reliquary Box
    addCyl(gold, 0.34, 0.28, 0.32, 10, 32.5, 2.34, -14.2); // Sovereign Star-Sapphire Crown!
    addBox(glass, 0.18, 0.22, 0.18, 32.5, 2.54, -14.2);
    // Treasure Chests & Gold Ingot Stacks lining North & East Treasury Walls
    for (const tz of [-18.2, -14.2, -10.2]) {
      addBox(oak, 1.35, 0.82, 0.88, 37.2, 0.96, tz);
      addBox(gold, 1.4, 0.18, 0.92, 37.2, 1.38, tz);
    }
    addBox(gold, 0.9, 0.45, 0.55, 28.0, 0.8, -18.5);
    addBox(gold, 0.7, 0.35, 0.45, 29.4, 0.75, -18.5);

    // Interior 5: PALACE GUARD CLOISTER & ARMORY (`X=24.8..39.5, Z=7.8..20.5`)
    for (const ax of [27.5, 31.0, 35.5]) {
      addBox(oak, 1.8, 2.3, 0.5, ax, 1.7, 19.8); // Weapon Racks
      addBox(iron, 0.12, 1.85, 0.2, ax - 0.4, 1.65, 19.55);
      addBox(iron, 0.12, 1.85, 0.2, ax + 0.4, 1.65, 19.55);
      addCyl(gold, 0.48, 0.48, 0.12, 12, ax, 2.0, 19.48, Math.PI * 0.5);
    }
    addBox(timber, 2.8, 0.92, 1.4, 30.2, 1.0, 13.5); // Duty Sergeant Table

    // Interior 6 & 7: GRAND STAIR ATRIUM + UPPER MEZZANINE + ART GALLERY BALCONIES (`Floor 1 = Y 4.85`)
    // Twin Staircases rising from X=31.8 (Y=0.55) to X=38.0 (Y=4.85) along North [-7.2..-4.0] and South [4.0..7.2]!
    const stairSteps = 16;
    for (const sz of [-5.6, 5.6]) {
      for (let st = 0; st < stairSteps; st++) {
        const sx = 32.0 + (st + 0.5) * (6.0 / stairSteps);
        const sy = 0.55 + (st + 0.5) * (4.3 / stairSteps);
        addBox(marbleF, 6.4 / stairSteps + 0.08, sy, 3.1, sx, sy * 0.5 + 0.25, sz);
        addBox(sapphire, 6.4 / stairSteps + 0.08, 0.06, 1.6, sx, sy + 0.04, sz);
      }
      // Inner marble balustrade beside stair flight
      addBox(marbleW, 6.4, 1.0, 0.28, 35.0, 3.25, sz + (sz < 0 ? 1.55 : -1.55), 0, 0, 0.6);
    }
    // Upper Mezzanine Platform Floor (`X=25..39.5, Z=-7.5..7.5`, slab centered around X=28.4, plus landing bridges around staircases)
    addBox(marbleF, 7.2, 0.44, 15.2, 28.4, 4.65, 0); // Main Upper Mezzanine & Gallery Hub
    addBox(marbleF, 7.8, 0.44, 8.0, 35.7, 4.65, 0);  // Center landing between stairs -> East Balcony!
    // Open-Center Art Gallery Loggias overlooking the Throne Hall (`X=10..25, Z=[-7.5..-4.2]` and `[4.2..7.5]`)
    addBox(marbleF, 15.6, 0.44, 3.4, 17.6, 4.65, -5.9);
    addBox(marbleF, 15.6, 0.44, 3.4, 17.6, 4.65, 5.9);
    // Gallery Balustrade Railings & Framed Royal Masterpiece Paintings!
    addBox(marbleW, 15.2, 1.05, 0.3, 17.6, 5.35, -4.15);
    addBox(marbleW, 15.2, 1.05, 0.3, 17.6, 5.35, 4.15);
    addBox(marbleW, 0.3, 1.05, 8.4, 25.0, 5.35, 0);
    for (let px = 12; px <= 22; px += 3.4) {
      addBox(gold, 0.16, 1.9, 1.45, 25.0, 6.9, -2.5 + (px % 5), 0, 0, 0);
    }
    // Upper Mezzanine Art Portraits on gallery walls
    for (const gx of [12.5, 16.5, 20.5]) {
      addBox(gold, 2.2, 1.65, 0.16, gx, 6.75, -7.45);
      addBox(crimson, 1.85, 1.32, 0.18, gx, 6.75, -7.42);
      addBox(gold, 2.2, 1.65, 0.16, gx, 6.75, 7.45);
      addBox(sapphire, 1.85, 1.32, 0.18, gx, 6.75, 7.42);
    }

    // Upper Interior Partitions (`minY: 4.85..9.6`, leaving arched entrances X=[26.5..29.5] into Library & Bedchamber!)
    addBox(marbleW, 17.6, 4.8, 0.6, 17.8, 7.25, -7.6);
    addBox(marbleW, 10.2, 4.8, 0.6, 34.6, 7.25, -7.6);
    addBox(marbleW, 3.2, 1.4, 0.65, 28.0, 8.95, -7.6);
    addBox(marbleW, 17.6, 4.8, 0.6, 17.8, 7.25, 7.6);
    addBox(marbleW, 10.2, 4.8, 0.6, 34.6, 7.25, 7.6);
    addBox(marbleW, 3.2, 1.4, 0.65, 28.0, 8.95, 7.6);

    // Interior 8: GRAND ROYAL LIBRARY (`Floor 1: X=9..38.5, Z=-20.5..-7.8, y=4.85`)
    addBox(sapphire, 19.0, 0.06, 5.2, 23.0, 4.88, -14.2);
    for (let bx = 11.2; bx <= 36.2; bx += 3.8) {
      // Floor-to-ceiling Oak Bookshelves along North wall & alternating alcoves
      addBox(oak, 2.9, 4.1, 0.85, bx, 6.9, -19.8);
      addBox(books, 2.6, 0.72, 0.7, bx, 5.8, -19.72);
      addBox(books, 2.6, 0.72, 0.7, bx, 6.9, -19.72);
      addBox(crimson, 2.6, 0.72, 0.7, bx, 8.0, -19.72);
    }
    // Celestial Bronze Astrolabe Sphere beside Scholar's Desk
    addSphere(gold, 0.85, 14, 10, 14.5, 6.45, -14.2);
    addCyl(marbleW, 0.45, 0.65, 1.15, 10, 14.5, 5.4, -14.2);

    // Interior 9: SOVEREIGN BEDCHAMBER & STUDY (`Floor 1: X=9..38.5, Z=7.8..20.5, y=4.85`)
    addBox(crimson, 14.5, 0.06, 6.2, 22.0, 4.88, 14.2);
    // Grand Four-Poster Royal Canopy Bed (`X=14.8, Z=15.5`)
    addBox(oak, 3.4, 0.65, 4.0, 14.8, 5.2, 15.5);
    addBox(sapphire, 3.1, 0.35, 3.6, 14.8, 5.65, 15.5);
    for (const [px, pz] of [[-1.5, -1.8], [1.5, -1.8], [-1.5, 1.8], [1.5, 1.8]]) {
      addCyl(oak, 0.12, 0.14, 3.4, 8, 14.8 + px, 6.55, 15.5 + pz);
    }
    addBox(crimson, 3.5, 0.25, 4.1, 14.8, 8.2, 15.5);
    // Private Royal Study Desk & Wardrobe (`X=28..35`)
    addBox(oak, 2.8, 0.88, 1.35, 32.5, 5.3, 15.8);
    addBox(oak, 2.2, 3.2, 0.9, 36.8, 6.45, 12.2);
    addBox(warm, 1.2, 0.75, 0.45, 22.0, 5.35, 19.7); // Bedchamber Fireplace glow

    // Interior 10: EASTERN GARDEN OVERLOOK BALCONY (`Floor 1: X=39.5..44.5, Z=-9.5..9.5, y=4.85`)
    addBox(marbleF, 5.2, 0.48, 19.2, 42.1, 4.65, 0);
    addBox(marbleW, 0.38, 1.1, 19.2, 44.5, 5.4, 0);
    addBox(marbleW, 5.0, 1.1, 0.38, 42.1, 5.4, -9.5);
    addBox(marbleW, 5.0, 1.1, 0.38, 42.1, 5.4, 9.5);
    addCyl(marbleW, 0.45, 0.45, 4.2, 10, 44.3, 2.4, -8.5);
    addCyl(marbleW, 0.45, 0.45, 4.2, 10, 44.3, 2.4, 8.5);
    // East Garden Steps down (`X=39.5..43.2, Z=11.2..16.5`)
    for (let s = 0; s < 5; s++) {
      addBox(marbleF, 0.76, 0.11 * (5 - s), 5.6, 39.88 + s * 0.75, 0.055 * (5 - s), 13.8);
    }

    // =========================================================================
    // 4. ROYAL STABLES WING (`X=-12..12, Z=-38.8..-22.0`)
    // =========================================================================
    addBox(ashlar, 24.4, 0.5, 17.0, 0, -0.25, -30.5);
    addBox(timber, 0.75, 4.8, 16.8, -12.0, 2.4, -30.5);
    addBox(timber, 0.75, 4.8, 16.8, 12.0, 2.4, -30.5);
    addBox(ashlar, 24.6, 5.2, 0.9, 0, 2.6, -38.8);
    // Pitched Stables Slate Roof + Timber Collar Beams
    addBox(slate, 25.8, 0.5, 10.6, 0, 5.9, -35.0, 0, 0.28, 0);
    addBox(slate, 25.8, 0.5, 10.6, 0, 5.9, -26.2, 0, -0.28, 0);
    // 4 Individual Timber Horse Stalls along North Stables Wall (`Z=-38..-31`)
    for (const sx of [-9.5, -4.8, 0.0, 4.8, 9.5]) {
      addBox(timber, 0.28, 2.6, 6.2, sx, 1.3, -35.4);
    }
    // Hay Bales, Water Trough (`stable_care_trough` at lx=-2, lz=-29!), Hitching Rail
    for (const bx of [-7.2, -2.4, 2.4, 7.2]) {
      addBox(hay, 1.8, 0.95, 1.25, bx, 0.48, -37.2);
      addBox(timber, 1.8, 0.75, 0.65, bx, 0.38, -33.2);
    }
    addBox(marbleW, 3.2, 0.88, 1.4, -2.0, 0.44, -29.0); // Fresh Water Trough
    addBox(water, 2.8, 0.14, 1.0, -2.0, 0.84, -29.0);
    // Warm Stable Truss Beams & Hanging Stall Lanterns
    for (const tz of [-35.5, -26.5]) {
      addBox(timber, 23.6, 0.32, 0.36, 0, 4.6, tz);
      addSphere(warm, 0.2, 8, 6, 0, 4.25, tz);
    }
    addBox(timber, 4.2, 0.15, 0.18, 6.5, 1.15, -28.0); // Grooming Hitching Rail
    addCyl(timber, 0.12, 0.14, 1.25, 8, 4.5, 0.62, -28.0);
    addCyl(timber, 0.12, 0.14, 1.25, 8, 8.5, 0.62, -28.0);

    // =========================================================================
    // 5. FORMAL ROYAL GARDENS, REFLECTION POND, GAZEBO & GARDEN BRIDGE (`X=43..84, Z=-24..34`)
    // =========================================================================
    // Geometric Stone Walks around Gardens
    const gyPond = gY(62, 16);
    addBox(marbleF, 36.0, 0.32, 3.2, 62.0, gY(62, -2) + 0.05, -2.0);
    addBox(marbleF, 3.2, 0.32, 46.0, 52.0, gY(52, 2) + 0.05, 2.0);
    // Clipped Royal Topiary Hedges & Garden Parterres
    const hedgeCoords: Array<[number, number, number, number]> = [
      [48, -14, 6.2, 1.4], [58, -14, 6.2, 1.4], [48, -8, 6.2, 1.4],
      [74, -12, 1.4, 9.0], [74, 2, 1.4, 9.0], [47, 16, 1.4, 11.0],
    ];
    for (const [hx, hz, hw, hd] of hedgeCoords) {
      const hy = gY(hx, hz);
      addBox(foliage, hw, 1.35, hd, hx, hy + 0.68, hz);
    }
    // Marble Garden Gazebo Pavilion (`X=66, Z=-12`)
    const gzY = gY(66, -12);
    addCyl(marbleF, 4.4, 4.7, 0.45, 8, 66, gzY + 0.18, -12);
    for (let a = 0; a < 6; a++) {
      const th = (a / 6) * Math.PI * 2;
      addCyl(marbleW, 0.24, 0.28, 3.8, 10, 66 + Math.cos(th) * 3.6, gzY + 2.1, -12 + Math.sin(th) * 3.6);
    }
    addCone(slate, 4.8, 2.8, 8, 66, gzY + 5.2, -12);
    addSphere(gold, 0.36, 10, 8, 66, gzY + 6.7, -12);
    // Reflection Pond & Arched Marble Garden Footbridge (`X=54..74, Z=9..23`)
    addCyl(marbleW, 9.4, 9.6, 0.55, 20, 64, gyPond + 0.15, 16);
    addCyl(water, 8.9, 8.9, 0.22, 20, 64, gyPond + 0.36, 16);
    addBox(marbleF, 11.4, 0.5, 2.8, 64, gyPond + 0.95, 16); // Footbridge crossing pond
    addBox(marbleF, 2.4, 0.55, 2.8, 57.5, gyPond + 0.55, 16, 0, 0, 0.28); // West Bridge Ramp
    addBox(marbleF, 2.4, 0.55, 2.8, 70.5, gyPond + 0.55, 16, 0, 0, -0.28); // East Bridge Ramp
    addBox(marbleW, 11.4, 0.85, 0.25, 64, gyPond + 1.5, 14.7);
    addBox(marbleW, 11.4, 0.85, 0.25, 64, gyPond + 1.5, 17.3);

    // =========================================================================
    // 6. SURROUNDING ROYAL ARTISAN VILLAGE, MARKET STALLS, FARMSTEAD GRANARY & WATCHTOWER
    // =========================================================================
    const buildCottage = (cx: number, cz: number, w: number, h: number, d: number, rotY: number) => {
      const cy = gY(cx, cz);
      addBox(ashlar, w + 0.5, 1.4, d + 0.5, cx, cy + 0.1, cz, rotY); // Deep Stone Plinth (no float!)
      addBox(plaster, w, h, d, cx, cy + 0.8 + h * 0.5, cz, rotY);
      // Half-timber Tudor framing beams & chimney + multi-side warm mullion windows
      addBox(timber, w + 0.18, 0.35, d + 0.18, cx, cy + 0.85 + h, cz, rotY);
      addBox(timber, w + 0.14, 0.24, d + 0.14, cx, cy + 0.8 + h * 0.5, cz, rotY);
      addBox(ashlar, 0.95, 3.8, 0.95, cx - w * 0.28, cy + 0.8 + h + 1.2, cz);
      addCone(slate, Math.max(w, d) * 0.78, 3.2, 4, cx, cy + 0.8 + h + 1.6, cz, Math.PI * 0.25 + rotY);
      addBox(oak, 1.2, 2.2, 0.35, cx, cy + 1.9, cz + (Math.cos(rotY) * d) * 0.5, rotY);
      addBox(warm, 0.9, 0.95, d + 0.16, cx + w * 0.22, cy + 2.35, cz, rotY);
      addBox(warm, w + 0.16, 0.95, 0.9, cx, cy + 2.35, cz, rotY);
    };
    buildCottage(-44, 24, 6.4, 3.4, 5.4, 0.25);  // Blacksmith Workshop
    buildCottage(-56, 31, 6.0, 3.2, 5.2, -0.35); // Village Bakery
    buildCottage(-33, 33, 5.8, 3.1, 4.8, 0.15);  // Weaver's House
    buildCottage(-50, 14, 5.4, 3.0, 4.8, -0.2);  // Gate Ward Cottage
    // Blacksmith Open Forge Hearth & Anvil outside Blacksmith (`lx=-38.5, lz=21.5`)
    const fyForge = gY(-38.5, 21.5);
    addBox(ashlar, 2.2, 1.35, 1.8, -38.5, fyForge + 0.5, 21.5);
    addBox(warm, 1.2, 0.45, 0.9, -38.5, fyForge + 1.22, 21.5);
    addBox(iron, 1.1, 0.65, 0.55, -36.4, fyForge + 0.35, 21.5);
    // Market Square Stalls (`lx=-36, lz=14`) & Village Stone Well (`lx=-42, lz=16`)
    for (const [mx, mz, matList] of [[-35.5, 12.5, crimson], [-40.5, 12.5, sapphire]] as Array<[number, number, StaticPieceSpec[]]>) {
      const my = gY(mx, mz);
      addBox(timber, 3.4, 1.1, 1.8, mx, my + 0.45, mz);
      addCyl(timber, 0.1, 0.1, 2.6, 6, mx - 1.5, my + 1.3, mz - 0.8);
      addCyl(timber, 0.1, 0.1, 2.6, 6, mx + 1.5, my + 1.3, mz - 0.8);
      addBox(matList, 3.8, 0.22, 2.4, mx, my + 2.55, mz);
    }
    const wy = gY(-42.5, 17.5);
    addCyl(ashlar, 1.45, 1.55, 1.25, 12, -42.5, wy + 0.45, 17.5);
    addBox(water, 2.2, 0.12, 2.2, -42.5, wy + 0.85, 17.5);
    addCone(slate, 1.75, 1.25, 4, -42.5, wy + 3.0, 17.5);
    addCyl(timber, 0.1, 0.1, 2.2, 6, -42.5, wy + 1.8, 16.4);
    addCyl(timber, 0.1, 0.1, 2.2, 6, -42.5, wy + 1.8, 18.6);

    // Northwest Farmstead Granary, Barn & Haystacks (`lx=-65.5, lz=-28`)
    const grY = gY(-65.5, -28);
    addBox(ashlar, 8.2, 1.4, 6.8, -65.5, grY + 0.15, -28);
    addBox(plaster, 7.6, 4.2, 6.2, -65.5, grY + 2.6, -28);
    addBox(slate, 8.4, 2.2, 7.0, -65.5, grY + 5.7, -28);
    addCyl(hay, 1.5, 1.7, 2.0, 10, -58.5, gY(-58.5, -25) + 0.85, -25);
    addCyl(hay, 1.3, 1.5, 1.8, 10, -56.0, gY(-56.0, -28.5) + 0.75, -28.5);
    // Roadside Guard Watchtower greeting arrivals (`lx=-88, lz=-11`)
    const wtY = gY(-88, -11);
    addCyl(ashlar, 3.2, 3.6, 12.0, 12, -88, wtY + 5.2, -11);
    addCone(slate, 4.0, 4.8, 12, -88, wtY + 13.4, -11);
    addBox(gold, 0.18, 2.6, 0.18, -88, wtY + 16.2, -11);

    return [
      { mat: pbr.marbleWall, geo: mergeStaticPieces(marbleW) },
      { mat: pbr.marbleFloor, geo: mergeStaticPieces(marbleF) },
      { mat: pbr.ashlarWall, geo: mergeStaticPieces(ashlar) },
      { mat: pbr.slateRoof, geo: mergeStaticPieces(slate) },
      { mat: pbr.hallTileFloor, geo: mergeStaticPieces(hallTile) },
      { mat: pbr.goldTrim, geo: mergeStaticPieces(gold) },
      { mat: pbr.sapphireVelvet, geo: mergeStaticPieces(sapphire) },
      { mat: extraMats.timber, geo: mergeStaticPieces(timber) },
      { mat: extraMats.darkOak, geo: mergeStaticPieces(oak) },
      { mat: extraMats.plaster, geo: mergeStaticPieces(plaster) },
      { mat: extraMats.crimsonVelvet, geo: mergeStaticPieces(crimson) },
      { mat: extraMats.iron, geo: mergeStaticPieces(iron) },
      { mat: extraMats.bookWarm, geo: mergeStaticPieces(books) },
      { mat: extraMats.hayStraw, geo: mergeStaticPieces(hay) },
      { mat: extraMats.water, geo: mergeStaticPieces(water) },
      { mat: extraMats.foliage, geo: mergeStaticPieces(foliage) },
      { mat: extraMats.stainedGlass, geo: mergeStaticPieces(glass) },
      { mat: extraMats.warmEmissive, geo: mergeStaticPieces(warm) },
    ];
  }, [basis, pbr, extraMats]);

  useEffect(() => {
    return () => {
      batchedMeshes.forEach((b) => b.geo.dispose());
    };
  }, [batchedMeshes]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const root = rootRef.current;
    if (!root) return;

    const camDist = camWorld64Ref.current.distanceTo(basis.originWorld64);
    const show = !orbitGlobe && camDist <= CITADEL_VISIBILITY_RADIUS_M;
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

    // Smoothly animate Outer Gate, Palace Doors & Treasury Grille
    const gs = gateStatesRef.current;
    const blend = gateBlendRef.current;
    const stepRate = 1 - Math.exp(-5.2 * dt);
    blend.outer = THREE.MathUtils.lerp(blend.outer, gs.gate_royal_outer ? 1 : 0, stepRate);
    blend.palace = THREE.MathUtils.lerp(blend.palace, gs.door_royal_palace ? 1 : 0, stepRate);
    blend.treasury = THREE.MathUtils.lerp(blend.treasury, gs.gate_royal_treasury ? 1 : 0, stepRate);

    const outerAng = blend.outer * 1.56;
    if (outerGateLeftRef.current) outerGateLeftRef.current.rotation.y = outerAng;
    if (outerGateRightRef.current) outerGateRightRef.current.rotation.y = -outerAng;

    const palaceAng = blend.palace * 1.52;
    if (palaceDoorLeftRef.current) palaceDoorLeftRef.current.rotation.y = palaceAng;
    if (palaceDoorRightRef.current) palaceDoorRightRef.current.rotation.y = -palaceAng;

    if (treasuryGrilleRef.current) {
      treasuryGrilleRef.current.position.z = -14.0 + blend.treasury * 3.1;
    }
  });

  const castShadow = quality === 'high' || quality === 'ultra';

  return (
    <group ref={rootRef} name="royal-citadel-complex" visible={false}>
      {batchedMeshes.map((b, i) => (
        <mesh
          key={i}
          geometry={b.geo}
          material={b.mat}
          castShadow={castShadow && i < 8}
          receiveShadow
        />
      ))}

      {/* Interactive Double Outer Royal Gate (`gate_royal_outer` at X=-22.0, Z=[-3.5..3.5]) */}
      <group ref={outerGateLeftRef} position={[-22.0, 0, -3.45]}>
        <mesh position={[0, 3.0, 1.72]} material={extraMats.darkOak} castShadow={castShadow}>
          <boxGeometry args={[0.38, 6.0, 3.4]} />
        </mesh>
        <mesh position={[0, 3.0, 1.72]} material={pbr.goldTrim}>
          <boxGeometry args={[0.48, 0.38, 3.2]} />
        </mesh>
        <mesh position={[0, 1.4, 1.72]} material={pbr.goldTrim}>
          <boxGeometry args={[0.48, 0.38, 3.2]} />
        </mesh>
        <mesh position={[0, 4.6, 1.72]} material={pbr.goldTrim}>
          <boxGeometry args={[0.48, 0.32, 3.2]} />
        </mesh>
      </group>
      <group ref={outerGateRightRef} position={[-22.0, 0, 3.45]}>
        <mesh position={[0, 3.0, -1.72]} material={extraMats.darkOak} castShadow={castShadow}>
          <boxGeometry args={[0.38, 6.0, 3.4]} />
        </mesh>
        <mesh position={[0, 3.0, -1.72]} material={pbr.goldTrim}>
          <boxGeometry args={[0.48, 0.38, 3.2]} />
        </mesh>
        <mesh position={[0, 1.4, -1.72]} material={pbr.goldTrim}>
          <boxGeometry args={[0.48, 0.38, 3.2]} />
        </mesh>
        <mesh position={[0, 4.6, -1.72]} material={pbr.goldTrim}>
          <boxGeometry args={[0.48, 0.32, 3.2]} />
        </mesh>
      </group>

      {/* Interactive Palace Grand Oak Doors (`door_royal_palace` at X=8.8, Z=[-3.0..3.0]) */}
      <group ref={palaceDoorLeftRef} position={[8.8, 0.55, -2.95]}>
        <mesh position={[0, 2.65, 1.45]} material={extraMats.darkOak}>
          <boxGeometry args={[0.32, 5.3, 2.9]} />
        </mesh>
        <mesh position={[0.18, 2.7, 1.45]} material={pbr.goldTrim}>
          <boxGeometry args={[0.08, 2.2, 0.35]} />
        </mesh>
      </group>
      <group ref={palaceDoorRightRef} position={[8.8, 0.55, 2.95]}>
        <mesh position={[0, 2.65, -1.45]} material={extraMats.darkOak}>
          <boxGeometry args={[0.32, 5.3, 2.9]} />
        </mesh>
        <mesh position={[0.18, 2.7, -1.45]} material={pbr.goldTrim}>
          <boxGeometry args={[0.08, 2.2, 0.35]} />
        </mesh>
      </group>

      {/* Interactive Treasury Vault Grille (`gate_royal_treasury` at X=24.6, Z=-14.0) */}
      <group ref={treasuryGrilleRef} position={[24.6, 0.55, -14.0]}>
        <mesh position={[0, 1.85, 0]} material={extraMats.iron}>
          <boxGeometry args={[0.24, 3.5, 3.0]} />
        </mesh>
        <mesh position={[0, 1.85, -0.8]} material={pbr.goldTrim}>
          <boxGeometry args={[0.32, 3.3, 0.14]} />
        </mesh>
        <mesh position={[0, 1.85, 0.8]} material={pbr.goldTrim}>
          <boxGeometry args={[0.32, 3.3, 0.14]} />
        </mesh>
      </group>

      {/* Reused CC0 Royal Statues, Chandeliers, Council Tables & Garden Flowers */}
      <RoyalCitadelGlbProps quality={quality} startLoading={startLoading && glbArmed} basis={basis} />
    </group>
  );
};
