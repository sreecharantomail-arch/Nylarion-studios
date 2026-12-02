import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { ChapterId, GraphicsQuality } from '../../types/studio';
import {
  ANCIENT_CASTLE_CENTER,
  OPEN_WORLD_ASSET_PATHS,
  ROYAL_CASTLE_CENTER,
  type CastleAssetPlacement,
  type OpenWorldAssetKey,
  type OpenWorldLayout,
} from './castleLayout';

interface LoadedPrim {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
}

type LoadedOpenWorldMap = Partial<Record<OpenWorldAssetKey, LoadedPrim[]>>;

const FOREST_OPEN_WORLD_KEYS: OpenWorldAssetKey[] = [
  'cavern_cliff_rock',
  'coastal_shelf_rock',
  'dark_boulder_01',
  'moss_boulder_03',
  'ancient_root_arch',
  'ancient_giant_root',
  'mountain_cliff_massif',
];

const ANCIENT_CITADEL_KEYS: OpenWorldAssetKey[] = [
  'fort_tower_round',
  'fort_gate_wall',
  'fort_wall_thick',
  'fort_wall_ruined',
  'fort_wall_short',
  'fort_stairs',
  'castle_iron_gate',
  'ancient_brazier',
  'woodland_shrub_03',
  'woodland_shrub_04',
  'alpine_mountainside',
];

const ROYAL_CITADEL_KEYS: OpenWorldAssetKey[] = [
  'castle_door_oak',
  'royal_horse_statue',
  'royal_gothic_statue',
  'royal_chandelier',
  'lantern_chandelier',
  'gothic_cabinet',
  'council_table',
  'courtyard_lantern',
  'brass_candelabra',
  'brass_goblets',
  'meadow_flower_gold',
  'meadow_flower_sun',
];

const SHADOW_CASTERS = new Set<OpenWorldAssetKey>([
  'fort_tower_round',
  'fort_gate_wall',
  'fort_wall_thick',
  'fort_wall_ruined',
]);

const DETAIL_ONLY_KEYS = new Set<OpenWorldAssetKey>([
  'royal_chandelier',
  'lantern_chandelier',
  'gothic_cabinet',
  'council_table',
  'courtyard_lantern',
  'brass_candelabra',
  'brass_goblets',
  'meadow_flower_gold',
  'meadow_flower_sun',
  'woodland_shrub_03',
  'woodland_shrub_04',
  'ancient_brazier',
  'castle_door_oak',
  'castle_iron_gate',
  'royal_gothic_statue',
  'royal_horse_statue',
]);

function tuneOpenWorldMaterial(mat: THREE.Material): void {
  const std = mat as THREE.MeshStandardMaterial;
  if (!std.isMeshStandardMaterial) return;
  const nm = (std.name || '').toLowerCase();
  if (nm.includes('shrub') || nm.includes('flower') || std.alphaTest > 0 || Boolean(std.alphaMap)) {
    std.alphaTest = Math.max(std.alphaTest || 0, 0.28);
    std.transparent = false;
    std.side = THREE.DoubleSide;
  } else if (nm.includes('glass')) {
    std.transparent = true;
    std.opacity = 0.72;
    std.roughness = 0.14;
  }
  if (!std.emissive || std.emissive.getHex() === 0) {
    std.envMapIntensity = 0.65;
  }
  std.needsUpdate = true;
}

const ZoneSectorGroup: React.FC<{
  center: [number, number];
  maxDist: number;
  children: React.ReactNode;
}> = ({ center, maxDist, children }) => {
  const groupRef = useRef<THREE.Group>(null);
  useFrame(({ camera }) => {
    const g = groupRef.current;
    if (!g) return;
    const dist = Math.hypot(camera.position.x - center[0], camera.position.z - center[1]);
    g.visible = dist <= maxDist;
  });
  return <group ref={groupRef}>{children}</group>;
};

const InstancedOpenWorldGroup: React.FC<{
  assetKey: OpenWorldAssetKey;
  prims: LoadedPrim[];
  placements: CastleAssetPlacement[];
  castShadow: boolean;
  receiveShadow: boolean;
}> = ({ assetKey, prims, placements, castShadow, receiveShadow }) => {
  const matrices = useMemo(() => {
    const dummy = new THREE.Object3D();
    return placements.map((p) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(p.rotX ?? 0, p.rotY, p.rotZ ?? 0);
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix();
      return dummy.matrix.clone();
    });
  }, [placements]);

  return (
    <group name={`ow-asset-${assetKey}`}>
      {prims.map((prim, pi) => (
        <InstancedOpenWorldPrim
          key={`${assetKey}-${pi}`}
          geometry={prim.geometry}
          material={prim.material}
          matrices={matrices}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
        />
      ))}
    </group>
  );
};

const InstancedOpenWorldPrim: React.FC<{
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  matrices: THREE.Matrix4[];
  castShadow: boolean;
  receiveShadow: boolean;
}> = ({ geometry, material, matrices, castShadow, receiveShadow }) => {
  const ref = useRef<THREE.InstancedMesh>(null);

  useEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const baseSphere = geometry.boundingSphere ?? (geometry.computeBoundingSphere(), geometry.boundingSphere!);
    const unionBox = new THREE.Box3();
    const tmpPos = new THREE.Vector3();
    const tmpQuat = new THREE.Quaternion();
    const tmpScale = new THREE.Vector3();
    for (let i = 0; i < matrices.length; i++) {
      mesh.setMatrixAt(i, matrices[i]);
      matrices[i].decompose(tmpPos, tmpQuat, tmpScale);
      const r = baseSphere.radius * Math.max(tmpScale.x, tmpScale.y, tmpScale.z, 1);
      const c = baseSphere.center.clone().applyQuaternion(tmpQuat).multiply(tmpScale).add(tmpPos);
      unionBox.expandByPoint(new THREE.Vector3(c.x - r, c.y - r, c.z - r));
      unionBox.expandByPoint(new THREE.Vector3(c.x + r, c.y + r, c.z + r));
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.boundingSphere = new THREE.Sphere();
    unionBox.getBoundingSphere(mesh.boundingSphere);
  }, [matrices, geometry]);

  if (matrices.length === 0) return null;

  return (
    <instancedMesh
      ref={ref}
      args={[geometry, material, matrices.length]}
      castShadow={castShadow}
      receiveShadow={receiveShadow}
      frustumCulled={true}
    />
  );
};

interface Props {
  layout: OpenWorldLayout;
  quality: GraphicsQuality;
  activeChapter?: ChapterId;
  startLoading?: boolean;
}

export const CastleModelInstances: React.FC<Props> = ({
  layout,
  quality,
  activeChapter = 1,
  startLoading = true,
}) => {
  const [assets, setAssets] = useState<LoadedOpenWorldMap>({});
  const loadedRef = useRef<LoadedOpenWorldMap>({});
  const startedZonesRef = useRef({ forest: false, ancient: false, royal: false });
  const mountedRef = useRef(true);
  const [zonesReady, setZonesReady] = useState({ forest: true, ancient: false, royal: false });

  useEffect(() => {
    if (!startLoading) return;
    if (activeChapter === 6) {
      setZonesReady((prev) => (prev.royal ? prev : { ...prev, royal: true }));
    }
    if (activeChapter === 7) {
      setZonesReady((prev) => (prev.ancient ? prev : { ...prev, ancient: true }));
    }
  }, [activeChapter, startLoading]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      Object.values(loadedRef.current).forEach((prims) => {
        prims?.forEach((p) => {
          p.geometry.dispose();
          p.material.dispose();
        });
      });
    };
  }, []);

  // Stream citadel GLBs automatically whenever the camera enters or rides near Royal / Ancient sectors
  useFrame(({ camera }) => {
    if (!startLoading) return;
    const cx = camera.position.x;
    const cz = camera.position.z;
    const wantRoyal =
      cx > 14.0 || (cz < -36.0 && Math.hypot(cx - ROYAL_CASTLE_CENTER.x, cz - ROYAL_CASTLE_CENTER.z) < 50);
    const wantAncient = cz < -68;
    if ((wantRoyal && !zonesReady.royal) || (wantAncient && !zonesReady.ancient)) {
      setZonesReady((prev) => ({
        forest: true,
        royal: prev.royal || wantRoyal,
        ancient: prev.ancient || wantAncient,
      }));
    }
  });

  useEffect(() => {
    if (!startLoading) return;
    const loader = new GLTFLoader();

    const loadKeys = async (keys: OpenWorldAssetKey[], startDelayMs: number) => {
      if (startDelayMs > 0) await new Promise((r) => setTimeout(r, startDelayMs));
      for (let i = 0; i < keys.length; i += 2) {
        if (!mountedRef.current) break;
        const slice = keys.slice(i, i + 2);
        const results = await Promise.all(
          slice.map(async (key) => {
            if (loadedRef.current[key] || layout.placements[key].length === 0) return null;
            try {
              const gltf = await loader.loadAsync(OPEN_WORLD_ASSET_PATHS[key]);
              if (!mountedRef.current) return null;
              const prims: LoadedPrim[] = [];
              gltf.scene.updateMatrixWorld(true);
              gltf.scene.traverse((obj) => {
                const mesh = obj as THREE.Mesh;
                if (!mesh.isMesh || !mesh.geometry) return;
                const geo = mesh.geometry.clone();
                if (!mesh.matrixWorld.equals(new THREE.Matrix4())) {
                  geo.applyMatrix4(mesh.matrixWorld);
                }
                const matList = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
                const m = matList[0];
                if (m) {
                  tuneOpenWorldMaterial(m);
                  prims.push({ geometry: geo, material: m });
                }
              });
              return prims.length > 0 ? { key, prims } : null;
            } catch (err) {
              console.warn(`[Nylarion OpenWorld] Failed loading ${key}:`, err);
              return null;
            }
          })
        );
        if (!mountedRef.current) break;
        const updates: LoadedOpenWorldMap = {};
        for (const r of results) {
          if (r) updates[r.key] = r.prims;
        }
        if (Object.keys(updates).length > 0) {
          loadedRef.current = { ...loadedRef.current, ...updates };
          setAssets({ ...loadedRef.current });
        }
        if (i + 2 < keys.length) {
          await new Promise((r) => setTimeout(r, 130));
        }
      }
    };

    if (zonesReady.forest && !startedZonesRef.current.forest) {
      startedZonesRef.current.forest = true;
      void loadKeys(FOREST_OPEN_WORLD_KEYS, 4200);
    }
    if (zonesReady.ancient && !startedZonesRef.current.ancient) {
      startedZonesRef.current.ancient = true;
      void loadKeys(ANCIENT_CITADEL_KEYS, 0);
    }
    if (zonesReady.royal && !startedZonesRef.current.royal) {
      startedZonesRef.current.royal = true;
      void loadKeys(ROYAL_CITADEL_KEYS, 0);
    }
  }, [layout, startLoading, zonesReady]);

  const renderKeys = (
    keys: OpenWorldAssetKey[],
    sectorCenter: [number, number],
    sectorDist: number,
    allowReceiveShadow = true
  ) => (
    <ZoneSectorGroup center={sectorCenter} maxDist={sectorDist}>
      {keys.map((key) => {
        const prims = assets[key];
        const placements = layout.placements[key];
        if (!prims || placements.length === 0) return null;
        const allowShadows = quality !== 'low' && SHADOW_CASTERS.has(key);
        const maxD = DETAIL_ONLY_KEYS.has(key) ? 58 : sectorDist;
        return (
          <ZoneSectorGroup key={key} center={sectorCenter} maxDist={maxD}>
            <InstancedOpenWorldGroup
              assetKey={key}
              prims={prims}
              placements={placements}
              castShadow={allowShadows}
              receiveShadow={allowReceiveShadow && quality !== 'low'}
            />
          </ZoneSectorGroup>
        );
      })}
    </ZoneSectorGroup>
  );

  return (
    <group name="OpenWorldCastleInstances">
      {renderKeys(FOREST_OPEN_WORLD_KEYS, [0, -35], 96, false)}
      {renderKeys(ANCIENT_CITADEL_KEYS, [ANCIENT_CASTLE_CENTER.x, ANCIENT_CASTLE_CENTER.z + 4], 78, true)}
      {renderKeys(ROYAL_CITADEL_KEYS, [ROYAL_CASTLE_CENTER.x, ROYAL_CASTLE_CENTER.z], 68, true)}
    </group>
  );
};
