import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { GraphicsQuality } from '../../types/studio';
import {
  OPEN_WORLD_ASSET_PATHS,
  type CastleAssetPlacement,
  type OpenWorldAssetKey,
  type OpenWorldLayout,
} from './castleLayout';

interface LoadedPrim {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
}

type LoadedOpenWorldMap = Partial<Record<OpenWorldAssetKey, LoadedPrim[]>>;

const PRIORITY_BATCHES: OpenWorldAssetKey[][] = [
  [
    'fort_tower_round',
    'fort_gate_wall',
    'fort_wall_thick',
    'fort_wall_ruined',
    'fort_wall_short',
    'fort_stairs',
    'castle_door_oak',
    'castle_iron_gate',
  ],
  [
    'royal_horse_statue',
    'royal_gothic_statue',
    'royal_chandelier',
    'lantern_chandelier',
    'gothic_cabinet',
    'council_table',
    'courtyard_lantern',
    'ancient_brazier',
    'brass_candelabra',
    'brass_goblets',
  ],
  [
    'meadow_flower_gold',
    'meadow_flower_sun',
    'woodland_shrub_03',
    'woodland_shrub_04',
    'ancient_root_arch',
    'ancient_giant_root',
    'moss_boulder_03',
    'cavern_cliff_rock',
    'coastal_shelf_rock',
    'dark_boulder_01',
    'mountain_cliff_massif',
    'alpine_mountainside',
  ],
];

const SHADOW_CASTERS = new Set<OpenWorldAssetKey>([
  'fort_tower_round',
  'fort_gate_wall',
  'fort_wall_thick',
  'fort_wall_ruined',
  'fort_stairs',
  'castle_door_oak',
  'castle_iron_gate',
  'royal_horse_statue',
  'royal_gothic_statue',
  'gothic_cabinet',
  'council_table',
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
    for (let i = 0; i < matrices.length; i++) {
      mesh.setMatrixAt(i, matrices[i]);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [matrices]);

  if (matrices.length === 0) return null;

  return (
    <instancedMesh
      ref={ref}
      args={[geometry, material, matrices.length]}
      castShadow={castShadow}
      receiveShadow={receiveShadow}
      frustumCulled={false}
    />
  );
};

interface Props {
  layout: OpenWorldLayout;
  quality: GraphicsQuality;
  startLoading?: boolean;
}

export const CastleModelInstances: React.FC<Props> = ({ layout, quality, startLoading = true }) => {
  const [assets, setAssets] = useState<LoadedOpenWorldMap>({});
  const loadedRef = useRef<LoadedOpenWorldMap>({});

  useEffect(() => {
    if (!startLoading) return;
    let cancelled = false;
    const loader = new GLTFLoader();

    const loadBatch = async (keys: OpenWorldAssetKey[]) => {
      const results = await Promise.all(
        keys.map(async (key) => {
          if (layout.placements[key].length === 0) return null;
          try {
            const gltf = await loader.loadAsync(OPEN_WORLD_ASSET_PATHS[key]);
            if (cancelled) return null;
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
      if (cancelled) return;
      const updates: LoadedOpenWorldMap = {};
      for (const r of results) {
        if (r) updates[r.key] = r.prims;
      }
      if (Object.keys(updates).length > 0) {
        loadedRef.current = { ...loadedRef.current, ...updates };
        setAssets({ ...loadedRef.current });
      }
    };

    (async () => {
      for (let bi = 0; bi < PRIORITY_BATCHES.length; bi++) {
        if (cancelled) break;
        await loadBatch(PRIORITY_BATCHES[bi]);
        if (bi < PRIORITY_BATCHES.length - 1) {
          await new Promise((r) => setTimeout(r, 90));
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [layout, startLoading]);

  useEffect(() => {
    return () => {
      Object.values(loadedRef.current).forEach((prims) => {
        prims?.forEach((p) => {
          p.geometry.dispose();
          p.material.dispose();
        });
      });
    };
  }, []);

  const keys = Object.keys(assets) as OpenWorldAssetKey[];

  return (
    <group name="OpenWorldCastleInstances">
      {keys.map((key) => {
        const prims = assets[key];
        const placements = layout.placements[key];
        if (!prims || placements.length === 0) return null;
        const allowShadows = quality !== 'low' && SHADOW_CASTERS.has(key);
        return (
          <InstancedOpenWorldGroup
            key={key}
            assetKey={key}
            prims={prims}
            placements={placements}
            castShadow={allowShadows}
            receiveShadow={quality !== 'low'}
          />
        );
      })}
    </group>
  );
};