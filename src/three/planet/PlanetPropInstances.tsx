import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { GraphicsQuality } from '../../types/studio';
import {
  PLANET_ASSET_PATHS,
  PLANET_SEA_RADIUS,
  type PlanetAssetKey,
  type PlanetPropPlacement,
  type PlanetRegionId,
  type PlanetWorldLayout,
  samplePlanetNormal,
  samplePlanetSurface,
} from './planetMath';

interface LoadedPrim {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
}

type LoadedAssetMap = Partial<Record<PlanetAssetKey, LoadedPrim[]>>;

const PRIORITY_GROUPS: Record<PlanetRegionId, PlanetAssetKey[]> = {
  'forest-royal': [
    'forest_pine',
    'forest_fir',
    'forest_jacaranda',
    'forest_fern',
    'forest_shrub',
    'royal_tower',
    'royal_horse_statue',
    'royal_gothic_statue',
    'ancient_fort_gate',
    'ancient_fort_wall',
    'ancient_ruin_01',
    'ancient_ruin_02',
    'harbor_pier',
    'harbor_ship',
  ],
  'desert-dunes': [
    'desert_quiver_tree',
    'desert_cliff',
    'desert_boulder',
    'desert_scrub_bush',
    'desert_dry_bush',
    'desert_ruin_gate',
    'oasis_palm',
    'oasis_fern',
  ],
  'frozen-glacier': [
    'frozen_snow_pine',
    'frozen_glacier_spire',
    'mountain_crag',
    'mountain_boulder',
  ],
  'sapphire-ocean': [
    'coastal_cliff',
    'coastal_cliff_arch',
    'coastal_reef_shelf',
    'coastal_island_tree',
    'coastal_reef_rock',
    'coastal_coral_cluster',
    'coastal_shell',
    'harbor_pier',
    'harbor_ship',
    'oasis_fern',
  ],
  'mountain-caverns': [
    'mountain_massif',
    'mountain_cavern_cliff',
    'mountain_root_arch',
    'mountain_crag',
    'mountain_boulder',
  ],
};

const ALL_PLANET_KEYS = Object.keys(PLANET_ASSET_PATHS) as PlanetAssetKey[];

const DETAIL_LOD_KEYS = new Set<PlanetAssetKey>([
  'forest_fern',
  'forest_shrub',
  'desert_scrub_bush',
  'desert_dry_bush',
  'oasis_fern',
  'coastal_shell',
  'coastal_coral_cluster',
  'coastal_reef_rock',
  'desert_boulder',
  'mountain_boulder',
]);

function tunePlanetPropMaterial(mat: THREE.Material, assetKey: PlanetAssetKey): void {
  const std = mat as THREE.MeshStandardMaterial;
  if (!std.isMeshStandardMaterial) return;
  const nm = (std.name || '').toLowerCase();
  std.envMapIntensity = assetKey === 'frozen_glacier_spire' ? 0.35 : 0.10;
  if (
    nm.includes('leaf') ||
    nm.includes('leaves') ||
    nm.includes('bough') ||
    nm.includes('twig') ||
    nm.includes('fern') ||
    nm.includes('shrub') ||
    nm.includes('needle') ||
    nm.includes('grass') ||
    std.alphaTest > 0 ||
    Boolean(std.alphaMap)
  ) {
    std.alphaTest = Math.max(std.alphaTest || 0, 0.28);
    std.transparent = false;
    std.side = THREE.DoubleSide;
    std.roughness = Math.max(std.roughness ?? 0.85, 0.84);
    std.metalness = 0.0;
  } else if (assetKey === 'frozen_glacier_spire') {
    std.roughness = 0.24;
    std.metalness = 0.08;
  } else if (assetKey === 'desert_quiver_tree') {
    std.roughness = 0.96;
    std.metalness = 0.0;
    std.envMapIntensity = 0.03;
    std.roughnessMap = null;
  } else {
    std.roughness = Math.max(std.roughness ?? 0.82, 0.72);
  }
  std.needsUpdate = true;
}

const UP = new THREE.Vector3(0, 1, 0);

function buildPlacementMatrices(assetKey: PlanetAssetKey, list: PlanetPropPlacement[]): THREE.Matrix4[] {
  const qUp = new THREE.Quaternion();
  const qYaw = new THREE.Quaternion();
  const vPos = new THREE.Vector3();
  const vScale = new THREE.Vector3();
  const vAxis = new THREE.Vector3();
  const nSlope = new THREE.Vector3();

  return list.map((p) => {
    vAxis.set(p.dir[0], p.dir[1], p.dir[2]).normalize();
    const radius =
      assetKey === 'harbor_ship'
        ? PLANET_SEA_RADIUS - 0.1 + p.heightOffset
        : samplePlanetSurface(vAxis.x, vAxis.y, vAxis.z).radius + p.heightOffset;
    vPos.copy(vAxis).multiplyScalar(radius);

    if (p.alignToSlope) {
      samplePlanetNormal(vAxis.x, vAxis.y, vAxis.z, nSlope);
      nSlope.lerp(vAxis, 0.35).normalize();
      qUp.setFromUnitVectors(UP, nSlope);
    } else {
      qUp.setFromUnitVectors(UP, vAxis);
    }
    qYaw.setFromAxisAngle(UP, p.yaw);
    qUp.multiply(qYaw);

    vScale.setScalar(p.scale);
    return new THREE.Matrix4().compose(vPos, qUp, vScale);
  });
}

const SphereInstancedPrim: React.FC<{
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  matrices: THREE.Matrix4[];
  castShadow: boolean;
  receiveShadow: boolean;
}> = ({ geometry, material, matrices, castShadow, receiveShadow }) => {
  const ref = useRef<THREE.InstancedMesh>(null);

  useEffect(() => {
    const mesh = ref.current;
    if (!mesh || matrices.length === 0) return;
    const baseSphere = geometry.boundingSphere ?? (geometry.computeBoundingSphere(), geometry.boundingSphere!);
    const box = new THREE.Box3();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scl = new THREE.Vector3();
    for (let i = 0; i < matrices.length; i++) {
      mesh.setMatrixAt(i, matrices[i]);
      matrices[i].decompose(pos, quat, scl);
      const r = baseSphere.radius * Math.max(scl.x, scl.y, scl.z, 1);
      const c = baseSphere.center.clone().applyQuaternion(quat).multiply(scl).add(pos);
      box.expandByPoint(new THREE.Vector3(c.x - r, c.y - r, c.z - r));
      box.expandByPoint(new THREE.Vector3(c.x + r, c.y + r, c.z + r));
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.boundingSphere = new THREE.Sphere();
    box.getBoundingSphere(mesh.boundingSphere);
  }, [geometry, matrices]);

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

const SectorGroup: React.FC<{
  sectorCenter: THREE.Vector3;
  children: React.ReactNode;
}> = ({ sectorCenter, children }) => {
  const ref = useRef<THREE.Group>(null);
  const camDir = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ camera }) => {
    const g = ref.current;
    if (!g) return;
    const camDist = camera.position.length();
    camDir.copy(camera.position).normalize();
    const dot = camDir.dot(sectorCenter);
    // Aggressive horizon + back-hemisphere culling when near surface; full front hemisphere from orbit
    g.visible = camDist > 112 ? dot > -0.25 : dot > 0.14;
  });

  return <group ref={ref}>{children}</group>;
};

const DetailLodWrapper: React.FC<{
  sectorCenter: THREE.Vector3;
  children: React.ReactNode;
}> = ({ sectorCenter, children }) => {
  const ref = useRef<THREE.Group>(null);
  const worldAnchor = useMemo(() => sectorCenter.clone().multiplyScalar(PLANET_SEA_RADIUS), [sectorCenter]);

  useFrame(({ camera }) => {
    const g = ref.current;
    if (!g) return;
    // Stream out small surface shrubs/shells beyond 68m surface distance or orbital view
    g.visible = camera.position.length() < 105 && camera.position.distanceToSquared(worldAnchor) < 62 * 62;
  });

  return <group ref={ref}>{children}</group>;
};

interface Props {
  layout: PlanetWorldLayout;
  quality: GraphicsQuality;
  activeRegion: PlanetRegionId;
  startLoading?: boolean;
}

export const PlanetPropInstances: React.FC<Props> = ({
  layout,
  quality,
  activeRegion,
  startLoading = true,
}) => {
  const [assets, setAssets] = useState<LoadedAssetMap>({});
  const loadedRef = useRef<LoadedAssetMap>({});
  const mountedRef = useRef(true);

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

  // Order asset loading prioritizing visible region first, in gentle 2-model batches
  useEffect(() => {
    if (!startLoading) return;
    const loader = new GLTFLoader();
    let cancelled = false;

    const prio = PRIORITY_GROUPS[activeRegion] || [];
    const orderedKeys = [...prio, ...ALL_PLANET_KEYS.filter((k) => !prio.includes(k))];

    const streamAssets = async () => {
      await new Promise((r) => setTimeout(r, 350));
      for (let i = 0; i < orderedKeys.length; i += 2) {
        if (cancelled || !mountedRef.current) break;
        const batch = orderedKeys.slice(i, i + 2).filter((k) => !loadedRef.current[k] && layout.placements[k].length > 0);
        if (batch.length === 0) continue;

        const loaded = await Promise.all(
          batch.map(async (key) => {
            try {
              const gltf = await loader.loadAsync(PLANET_ASSET_PATHS[key]);
              if (cancelled || !mountedRef.current) return null;
              const prims: LoadedPrim[] = [];
              gltf.scene.updateMatrixWorld(true);
              gltf.scene.traverse((obj) => {
                const mesh = obj as THREE.Mesh;
                if (!mesh.isMesh || !mesh.geometry) return;
                const geo = mesh.geometry.clone();
                if (!mesh.matrixWorld.equals(new THREE.Matrix4())) {
                  geo.applyMatrix4(mesh.matrixWorld);
                }
                const mList = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
                const m = mList[0];
                if (m) {
                  tunePlanetPropMaterial(m, key);
                  prims.push({ geometry: geo, material: m });
                }
              });
              return prims.length > 0 ? { key, prims } : null;
            } catch (err) {
              console.warn(`[Nylarion Planet] Failed loading ${key}:`, err);
              return null;
            }
          })
        );

        if (cancelled || !mountedRef.current) break;
        const updates: LoadedAssetMap = {};
        for (const row of loaded) {
          if (row) updates[row.key] = row.prims;
        }
        if (Object.keys(updates).length > 0) {
          loadedRef.current = { ...loadedRef.current, ...updates };
          setAssets({ ...loadedRef.current });
        }
        await new Promise((r) => setTimeout(r, 110));
      }
    };

    void streamAssets();
    return () => {
      cancelled = true;
    };
  }, [activeRegion, layout, startLoading]);

  // Bucket placements by sectorId -> key -> Matrix4[] so off-hemisphere chunks cull cleanly
  const sectorBuckets = useMemo(() => {
    const bySector: Array<Partial<Record<PlanetAssetKey, THREE.Matrix4[]>>> = layout.sectorCenters.map(() => ({}));
    for (const key of ALL_PLANET_KEYS) {
      const list = layout.placements[key];
      if (list.length === 0) continue;
      const mats = buildPlacementMatrices(key, list);
      for (let i = 0; i < list.length; i++) {
        const sid = list[i].sectorId;
        if (!bySector[sid][key]) bySector[sid][key] = [];
        bySector[sid][key]!.push(mats[i]);
      }
    }
    return bySector;
  }, [layout]);

  return (
    <group name="SphericalPlanetInstancedProps">
      {layout.sectorCenters.map((center, sid) => {
        const bucket = sectorBuckets[sid];
        const keysInSector = Object.keys(bucket) as PlanetAssetKey[];
        if (keysInSector.length === 0) return null;

        return (
          <SectorGroup key={sid} sectorCenter={center}>
            {keysInSector.map((key) => {
              const prims = assets[key];
              const mats = bucket[key];
              if (!prims || !mats || mats.length === 0) return null;
              const isDetail = DETAIL_LOD_KEYS.has(key);
              const node = prims.map((prim, pi) => (
                <SphereInstancedPrim
                  key={`${sid}-${key}-${pi}`}
                  geometry={prim.geometry}
                  material={prim.material}
                  matrices={mats}
                  castShadow={quality === 'high' && !isDetail}
                  receiveShadow={quality !== 'low'}
                />
              ));
              return isDetail ? (
                <DetailLodWrapper key={`${sid}-${key}`} sectorCenter={center}>
                  {node}
                </DetailLodWrapper>
              ) : (
                <React.Fragment key={`${sid}-${key}`}>{node}</React.Fragment>
              );
            })}
          </SectorGroup>
        );
      })}
    </group>
  );
};

