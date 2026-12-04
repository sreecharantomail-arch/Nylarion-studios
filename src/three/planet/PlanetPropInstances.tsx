import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { GraphicsQuality } from '../../types/studio';
import { computeSphericalBasis, type PlanetEnvironmentSnapshot } from './planetEnvironment';
import {
  getActivePropCells,
  PLANET_ASSET_PATHS,
  PLANET_SEA_RADIUS,
  type PlanetAssetKey,
  type PlanetMacroLayout,
  type PlanetPropPlacement,
  type PlanetRegionId,
  samplePlanetNormal,
  samplePlanetSurface,
  samplePropCellPlacements,
  type StreamingCellDescriptor,
} from './planetMath';
import { PLANET_QUALITY_PROFILES } from './planetQuality';

interface LoadedPrim {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
}

type LoadedAssetMap = Partial<Record<PlanetAssetKey, LoadedPrim[]>>;

const PRIORITY_GROUPS: Record<PlanetRegionId, PlanetAssetKey[]> = {
  'forest-royal': [
    'royal_tower',
    'royal_gate_wall',
    'royal_wall_thick',
    'royal_horse_statue',
    'royal_gothic_statue',
    'forest_pine',
    'forest_fir',
    'forest_jacaranda',
    'forest_fern',
    'forest_shrub',
    'ancient_fort_gate',
    'ancient_fort_wall',
    'ancient_ruin_01',
    'ancient_ruin_02',
    'harbor_pier',
    'harbor_ship',
  ],
  'desert-dunes': [
    'desert_ruin_gate',
    'desert_cliff',
    'desert_quiver_tree',
    'desert_boulder',
    'desert_scrub_bush',
    'desert_dry_bush',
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
    'harbor_pier',
    'harbor_ship',
    'coastal_island_tree',
    'coastal_reef_shelf',
    'coastal_reef_rock',
    'coastal_coral_cluster',
    'coastal_shell',
    'coastal_cliff',
    'coastal_cliff_arch',
    'oasis_fern',
  ],
  'mountain-caverns': [
    'mountain_massif',
    'mountain_cavern_cliff',
    'mountain_root_arch',
    'mountain_crag',
    'mountain_boulder',
    'forest_pine',
  ],
};

const ALL_PLANET_KEYS = Object.keys(PLANET_ASSET_PATHS) as PlanetAssetKey[];

const DETAIL_KEYS = new Set<PlanetAssetKey>([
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

const ORBIT_MACRO_KEYS = new Set<PlanetAssetKey>([
  'royal_tower',
  'royal_gate_wall',
  'royal_wall_thick',
  'ancient_fort_gate',
  'ancient_fort_wall',
  'desert_ruin_gate',
  'mountain_massif',
  'frozen_glacier_spire',
  'harbor_ship',
]);

const MAX_STREAM_INSTANCES_PER_KEY = 360;
const _camFwdVec = new THREE.Vector3();
const _toPropVec = new THREE.Vector3();
const _windEast = new THREE.Vector3();
const _windNorth = new THREE.Vector3();
const _windUp = new THREE.Vector3();

const SHARED_PROP_WIND = {
  uWindTime: { value: 0 },
  uWindStrength: { value: 0.25 },
  uWindDir: { value: new THREE.Vector3(0.85, 0.0, 0.52) },
  uRiderUp: { value: new THREE.Vector3(0, 1, 0) },
  uRiderSpeed: { value: 0 },
};

const FOLIAGE_ASSET_KEYS = new Set<PlanetAssetKey>([
  'forest_pine',
  'forest_fir',
  'forest_jacaranda',
  'forest_fern',
  'forest_shrub',
  'desert_quiver_tree',
  'desert_scrub_bush',
  'desert_dry_bush',
  'oasis_palm',
  'oasis_fern',
  'frozen_snow_pine',
  'coastal_island_tree',
]);

function tunePlanetPropMaterial(mat: THREE.Material, assetKey: PlanetAssetKey): void {
  const std = mat as THREE.MeshStandardMaterial;
  if (!std.isMeshStandardMaterial) return;
  const nm = (std.name || '').toLowerCase();
  std.envMapIntensity = assetKey === 'frozen_glacier_spire' ? 0.35 : 0.08;
  const isFoliageMat =
    nm.includes('leaf') ||
    nm.includes('leaves') ||
    nm.includes('bough') ||
    nm.includes('twig') ||
    nm.includes('fern') ||
    nm.includes('shrub') ||
    nm.includes('needle') ||
    nm.includes('grass') ||
    nm.includes('frond') ||
    std.alphaTest > 0 ||
    Boolean(std.alphaMap);

  if (isFoliageMat) {
    std.alphaTest = Math.max(std.alphaTest || 0, 0.28);
    std.transparent = false;
    std.side = THREE.DoubleSide;
    std.roughness = Math.max(std.roughness ?? 0.85, 0.84);
    std.metalness = 0.0;
  } else if (assetKey === 'frozen_glacier_spire') {
    std.roughness = 0.24;
    std.metalness = 0.08;
  } else if (assetKey === 'desert_quiver_tree' || assetKey === 'desert_dry_bush') {
    std.roughness = 0.94;
    std.metalness = 0.0;
    std.roughnessMap = null;
  } else {
    std.roughness = Math.max(std.roughness ?? 0.82, 0.72);
  }

  if ((isFoliageMat || FOLIAGE_ASSET_KEYS.has(assetKey)) && std.userData?.windHooked !== true) {
    std.userData = { ...(std.userData || {}), windHooked: true };
    std.customProgramCacheKey = () => 'nylarion-planet-foliage-wind-v2';
    std.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = SHARED_PROP_WIND.uWindTime;
      shader.uniforms.uWindStrength = SHARED_PROP_WIND.uWindStrength;
      shader.uniforms.uWindDir = SHARED_PROP_WIND.uWindDir;
      shader.uniforms.uRiderUp = SHARED_PROP_WIND.uRiderUp;
      shader.uniforms.uRiderSpeed = SHARED_PROP_WIND.uRiderSpeed;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
           uniform float uWindTime;
           uniform float uWindStrength;
           uniform vec3 uWindDir;
           uniform vec3 uRiderUp;
           uniform float uRiderSpeed;
           varying float vWindH;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           vWindH = max(0.0, position.y);`
        )
        .replace(
          '#include <project_vertex>',
          `vec4 mvPosition = vec4( transformed, 1.0 );
           #ifdef USE_BATCHING
             mvPosition = batchingMatrix * mvPosition;
           #endif
           #ifdef USE_INSTANCING
             mvPosition = instanceMatrix * mvPosition;
           #endif
           float windBend = smoothstep(0.12, 2.4, vWindH);
           float windPhase = uWindTime * (1.7 + uWindStrength * 2.5) + dot(mvPosition.xyz, uWindDir) * 0.36;
           float swayWave = sin(windPhase) * 0.68 + sin(windPhase * 2.17 + 1.1) * 0.32;
           mvPosition.xyz += uWindDir * (swayWave * uWindStrength * windBend * 0.16);

           // Foliage & shrub touch bending away from the passing horse in spherical tangent plane
           float dRider = length(mvPosition.xyz);
           float touchMask = (1.0 - smoothstep(0.45, 3.6, dRider)) * smoothstep(0.05, 1.4, vWindH);
           if (touchMask > 0.002) {
             vec3 tangentOut = mvPosition.xyz - uRiderUp * dot(mvPosition.xyz, uRiderUp);
             float tLen = length(tangentOut);
             if (tLen > 0.02) {
               mvPosition.xyz += (tangentOut / tLen) * (touchMask * (0.48 + clamp(uRiderSpeed / 12.0, 0.0, 1.0) * 0.55));
             }
           }

           mvPosition = modelViewMatrix * mvPosition;
           gl_Position = projectionMatrix * mvPosition;`
        );
    };
  }

  std.needsUpdate = true;
}

const UP = new THREE.Vector3(0, 1, 0);

interface PreparedWorldItem {
  worldPos64: THREE.Vector3;
  quat: THREE.Quaternion;
  scaleVec: THREE.Vector3;
  isShadowCaster: boolean;
}

function computePlacementTransform(assetKey: PlanetAssetKey, p: PlanetPropPlacement): PreparedWorldItem {
  const vAxis = new THREE.Vector3(p.dir[0], p.dir[1], p.dir[2]).normalize();
  const radius =
    assetKey === 'harbor_ship'
      ? PLANET_SEA_RADIUS - 0.15 + p.heightOffset
      : samplePlanetSurface(vAxis.x, vAxis.y, vAxis.z).radius + p.heightOffset;
  const worldPos64 = vAxis.clone().multiplyScalar(radius);

  const qUp = new THREE.Quaternion();
  if (p.alignToSlope) {
    const nSlope = samplePlanetNormal(vAxis.x, vAxis.y, vAxis.z);
    nSlope.lerp(vAxis, 0.35).normalize();
    qUp.setFromUnitVectors(UP, nSlope);
  } else {
    qUp.setFromUnitVectors(UP, vAxis);
  }
  const qYaw = new THREE.Quaternion().setFromAxisAngle(UP, p.yaw);
  qUp.multiply(qYaw);

  return {
    worldPos64,
    quat: qUp,
    scaleVec: new THREE.Vector3(p.scale, p.scale, p.scale),
    isShadowCaster: !DETAIL_KEYS.has(assetKey),
  };
}

/**
 * Tier 1 Macro Landmarks (~95 signature world structures rendered out to 4,200 m / orbit mode).
 * Updates visible instance positions directly in Float64 -> Float32 relative to renderOrigin per frame.
 */
const MacroInstancedGroup: React.FC<{
  assetKey: PlanetAssetKey;
  prims: LoadedPrim[];
  placements: PlanetPropPlacement[];
  orbitGlobe: boolean;
  quality: GraphicsQuality;
  renderOriginRef: React.MutableRefObject<THREE.Vector3>;
  camWorld64Ref: React.MutableRefObject<THREE.Vector3>;
}> = ({ assetKey, prims, placements, orbitGlobe, quality, renderOriginRef, camWorld64Ref }) => {
  const prepared = useMemo(
    () => placements.map((p) => computePlacementTransform(assetKey, p)),
    [assetKey, placements]
  );

  const meshRefs = useRef<Array<THREE.InstancedMesh | null>>([]);
  const tmpMat = useMemo(() => new THREE.Matrix4(), []);
  const tmpPos = useMemo(() => new THREE.Vector3(), []);
  const lastOriginRef = useRef(new THREE.Vector3(Infinity, Infinity, Infinity));
  const lastOrbitRef = useRef<boolean | null>(null);
  const lastPreparedRef = useRef(prepared);

  useFrame(() => {
    if (prepared.length === 0) return;
    if (orbitGlobe && !ORBIT_MACRO_KEYS.has(assetKey)) {
      if (lastOrbitRef.current !== true) {
        lastOrbitRef.current = true;
        for (let pi = 0; pi < prims.length; pi++) {
          const m = meshRefs.current[pi];
          if (m && m.count !== 0) m.count = 0;
        }
      }
      return;
    }

    const origin = renderOriginRef.current;
    const cam64 = camWorld64Ref.current;
    if (
      lastOrbitRef.current === orbitGlobe &&
      lastPreparedRef.current === prepared &&
      origin.distanceToSquared(lastOriginRef.current) < 0.06
    ) {
      return;
    }
    lastOrbitRef.current = orbitGlobe;
    lastPreparedRef.current = prepared;
    lastOriginRef.current.copy(origin);

    const maxDist = orbitGlobe ? 32000 : 1200;
    let visibleCount = 0;

    for (let i = 0; i < prepared.length; i++) {
      const it = prepared[i];
      if (it.worldPos64.distanceTo(cam64) > maxDist) continue;
      tmpPos.set(
        it.worldPos64.x - origin.x,
        it.worldPos64.y - origin.y,
        it.worldPos64.z - origin.z
      );
      tmpMat.compose(tmpPos, it.quat, it.scaleVec);
      for (let pi = 0; pi < prims.length; pi++) {
        const m = meshRefs.current[pi];
        if (m) m.setMatrixAt(visibleCount, tmpMat);
      }
      visibleCount++;
    }

    for (let pi = 0; pi < prims.length; pi++) {
      const m = meshRefs.current[pi];
      if (m) {
        m.count = visibleCount;
        m.instanceMatrix.needsUpdate = true;
      }
    }
  });

  if (prepared.length === 0) return null;
  const prof = PLANET_QUALITY_PROFILES[quality];

  return (
    <group name={`Macro_${assetKey}`}>
      {prims.map((prim, idx) => (
        <instancedMesh
          key={idx}
          ref={(el) => {
            meshRefs.current[idx] = el;
          }}
          args={[prim.geometry, prim.material, prepared.length]}
          castShadow={prof.macroCastShadow && !orbitGlobe && !DETAIL_KEYS.has(assetKey)}
          receiveShadow={quality !== 'low' && !orbitGlobe}
          frustumCulled={false}
        />
      ))}
    </group>
  );
};

interface BuiltPropCell {
  id: string;
  byKey: Partial<Record<PlanetAssetKey, PreparedWorldItem[]>>;
}

function buildCellWorldItems(
  cell: StreamingCellDescriptor,
  densityFactor: number
): BuiltPropCell {
  const { placements } = samplePropCellPlacements(cell, densityFactor);
  const byKey: Partial<Record<PlanetAssetKey, PreparedWorldItem[]>> = {};

  for (const [k, list] of Object.entries(placements)) {
    const key = k as PlanetAssetKey;
    if (!list || list.length === 0) continue;
    byKey[key] = list.map((p) => computePlacementTransform(key, p));
  }

  return { id: cell.id, byKey };
}

/**
 * Single batched per-asset InstancedMesh pool across all active streaming cells.
 * Cuts ~340 cell-split draw calls down to 1 draw call per primitive and frustum/distance culls cleanly.
 */
const BatchedStreamingAssetGroup: React.FC<{
  assetKey: PlanetAssetKey;
  prims: LoadedPrim[];
  activeCells: BuiltPropCell[];
  quality: GraphicsQuality;
  renderOriginRef: React.MutableRefObject<THREE.Vector3>;
  camWorld64Ref: React.MutableRefObject<THREE.Vector3>;
}> = ({ assetKey, prims, activeCells, quality, renderOriginRef, camWorld64Ref }) => {
  const meshRefs = useRef<Array<THREE.InstancedMesh | null>>([]);
  const tmpMat = useMemo(() => new THREE.Matrix4(), []);
  const tmpPos = useMemo(() => new THREE.Vector3(), []);
  const lastOriginRef = useRef(new THREE.Vector3(Infinity, Infinity, Infinity));
  const lastCamDirRef = useRef(new THREE.Vector3(0, 0, 0));
  const lastCellsRef = useRef<BuiltPropCell[] | null>(null);
  const lastQualityRef = useRef<GraphicsQuality>(quality);
  const prof = PLANET_QUALITY_PROFILES[quality];

  useFrame(({ camera }) => {
    if (activeCells.length === 0) {
      if (lastCellsRef.current !== activeCells) {
        lastCellsRef.current = activeCells;
        for (let pi = 0; pi < prims.length; pi++) {
          const m = meshRefs.current[pi];
          if (m && m.count !== 0) m.count = 0;
        }
      }
      return;
    }

    const origin = renderOriginRef.current;
    const cam64 = camWorld64Ref.current;
    camera.getWorldDirection(_camFwdVec);

    // Dirty-check: skip redundant matrix rebuilds & PCIe buffer uploads when camera & cells haven't moved meaningfully
    if (
      lastCellsRef.current === activeCells &&
      lastQualityRef.current === quality &&
      origin.distanceToSquared(lastOriginRef.current) < 0.06 &&
      _camFwdVec.distanceToSquared(lastCamDirRef.current) < 0.0004
    ) {
      return;
    }
    lastCellsRef.current = activeCells;
    lastQualityRef.current = quality;
    lastOriginRef.current.copy(origin);
    lastCamDirRef.current.copy(_camFwdVec);

    const isDetail = DETAIL_KEYS.has(assetKey);
    const maxDist = isDetail ? prof.detailRadius : prof.streamRadius;
    const maxDistSq = maxDist * maxDist;

    let visibleCount = 0;

    for (let ci = 0; ci < activeCells.length && visibleCount < MAX_STREAM_INSTANCES_PER_KEY; ci++) {
      const items = activeCells[ci].byKey[assetKey];
      if (!items) continue;
      for (let i = 0; i < items.length && visibleCount < MAX_STREAM_INSTANCES_PER_KEY; i++) {
        const it = items[i];
        _toPropVec.set(
          it.worldPos64.x - cam64.x,
          it.worldPos64.y - cam64.y,
          it.worldPos64.z - cam64.z
        );
        const dSq = _toPropVec.lengthSq();
        if (dSq > maxDistSq) continue;
        // Back-face camera frustum discard beyond 24 m radial safety buffer around horse
        if (dSq > 24 * 24 && _toPropVec.dot(_camFwdVec) < -0.18 * Math.sqrt(dSq)) continue;

        tmpPos.set(
          it.worldPos64.x - origin.x,
          it.worldPos64.y - origin.y,
          it.worldPos64.z - origin.z
        );
        tmpMat.compose(tmpPos, it.quat, it.scaleVec);
        for (let pi = 0; pi < prims.length; pi++) {
          const m = meshRefs.current[pi];
          if (m) m.setMatrixAt(visibleCount, tmpMat);
        }
        visibleCount++;
      }
    }

    for (let pi = 0; pi < prims.length; pi++) {
      const m = meshRefs.current[pi];
      if (m) {
        m.count = visibleCount;
        m.instanceMatrix.needsUpdate = true;
      }
    }
  });

  const castShadow = prof.streamCastShadow && !DETAIL_KEYS.has(assetKey);
  const receiveShadow = quality !== 'low';

  return (
    <group name={`BatchedStream_${assetKey}`}>
      {prims.map((prim, pi) => (
        <instancedMesh
          key={`${assetKey}_${pi}`}
          ref={(el) => {
            meshRefs.current[pi] = el;
          }}
          args={[prim.geometry, prim.material, MAX_STREAM_INSTANCES_PER_KEY]}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
          frustumCulled={false}
        />
      ))}
    </group>
  );
};

interface Props {
  macroLayout: PlanetMacroLayout;
  quality: GraphicsQuality;
  activeRegion: PlanetRegionId;
  orbitGlobe: boolean;
  startLoading?: boolean;
  paused?: boolean;
  renderOriginRef: React.MutableRefObject<THREE.Vector3>;
  camWorld64Ref: React.MutableRefObject<THREE.Vector3>;
  horseDirRef: React.MutableRefObject<THREE.Vector3>;
  horseSpeedRef?: React.MutableRefObject<number>;
  envSnapshotRef: React.MutableRefObject<PlanetEnvironmentSnapshot>;
}

export const PlanetPropInstances: React.FC<Props> = ({
  macroLayout,
  quality,
  activeRegion,
  orbitGlobe,
  startLoading = true,
  paused = false,
  renderOriginRef,
  camWorld64Ref,
  horseDirRef,
  horseSpeedRef,
  envSnapshotRef,
}) => {
  const [assets, setAssets] = useState<LoadedAssetMap>({});
  const loadedRef = useRef<LoadedAssetMap>({});
  const loadingRef = useRef<Set<PlanetAssetKey>>(new Set());

  const cellCacheRef = useRef<Map<string, BuiltPropCell>>(new Map());
  const [activeCells, setActiveCells] = useState<BuiltPropCell[]>([]);
  const lastSampleDirRef = useRef<THREE.Vector3>(new THREE.Vector3(0, 0, 0));
  const lastCellSigRef = useRef<string>('');
  const prof = PLANET_QUALITY_PROFILES[quality];
  const densityFactor = prof.propDensityFactor;

  const loadOrder = useMemo(() => {
    const pri = PRIORITY_GROUPS[activeRegion] || [];
    const rest = ALL_PLANET_KEYS.filter((k) => !pri.includes(k));
    return { pri, rest };
  }, [activeRegion]);

  // Smooth zero-hitch asset loader: burst active biome immediately, then trickle 1 background GLB per idle slice
  useEffect(() => {
    if (!startLoading) return;
    let cancelled = false;
    const loader = new GLTFLoader();

    const loadBatch = async (keys: PlanetAssetKey[]) => {
      const results = await Promise.all(
        keys.map(async (key) => {
          if (loadedRef.current[key] || loadingRef.current.has(key)) return null;
          loadingRef.current.add(key);
          try {
            const gltf = await loader.loadAsync(PLANET_ASSET_PATHS[key]);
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
                tunePlanetPropMaterial(m, key);
                prims.push({ geometry: geo, material: m });
              }
            });
            return prims.length > 0 ? { key, prims } : null;
          } catch (err) {
            console.warn(`[Nylarion Planet] Failed loading ${key}:`, err);
            return null;
          } finally {
            loadingRef.current.delete(key);
          }
        })
      );
      if (cancelled) return;
      const updates: LoadedAssetMap = {};
      for (const r of results) {
        if (r) updates[r.key] = r.prims;
      }
      if (Object.keys(updates).length > 0) {
        loadedRef.current = { ...loadedRef.current, ...updates };
        setAssets({ ...loadedRef.current });
      }
    };

    const waitIdle = (ms: number) =>
      new Promise<void>((resolve) => {
        if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
          (window as unknown as { requestIdleCallback: (cb: () => void, opts: { timeout: number }) => void }).requestIdleCallback(
            () => resolve(),
            { timeout: ms }
          );
        } else {
          setTimeout(resolve, ms);
        }
      });

    (async () => {
      const pendingPri = loadOrder.pri.filter((k) => !loadedRef.current[k]);
      for (let i = 0; i < pendingPri.length; i += 2) {
        if (cancelled) break;
        await loadBatch(pendingPri.slice(i, i + 2));
        await new Promise((r) => setTimeout(r, 35));
      }
      const pendingRest = loadOrder.rest.filter((k) => !loadedRef.current[k]);
      await new Promise((r) => setTimeout(r, 1400));
      for (let i = 0; i < pendingRest.length; i++) {
        if (cancelled) break;
        await waitIdle(420);
        if (cancelled) break;
        await loadBatch([pendingRest[i]]);
        await new Promise((r) => setTimeout(r, 180));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [loadOrder, startLoading]);

  useEffect(() => {
    cellCacheRef.current.clear();
    lastCellSigRef.current = '';
    lastSampleDirRef.current.set(0, 0, 0);
  }, [densityFactor]);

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

  // Poll spatial streaming cell ring cleanly every ~75 m movement or region teleport & update foliage wind
  useFrame((_, rawDelta) => {
    const env = envSnapshotRef.current;
    if (!paused) {
      SHARED_PROP_WIND.uWindTime.value += Math.min(rawDelta, 0.06);
    }
    SHARED_PROP_WIND.uWindStrength.value = orbitGlobe ? 0 : env.windStrength01;
    if (!orbitGlobe) {
      computeSphericalBasis(horseDirRef.current, _windEast, _windNorth, _windUp);
      SHARED_PROP_WIND.uWindDir.value
        .copy(_windEast)
        .multiplyScalar(env.windTangentEast)
        .addScaledVector(_windNorth, env.windTangentNorth)
        .normalize();
      SHARED_PROP_WIND.uRiderUp.value.copy(_windUp);
      SHARED_PROP_WIND.uRiderSpeed.value = horseSpeedRef ? horseSpeedRef.current : 0;
    }

    if (orbitGlobe) {
      if (activeCells.length > 0) {
        lastCellSigRef.current = '';
        setActiveCells([]);
      }
      return;
    }

    const hDir = horseDirRef.current;
    if (
      lastCellSigRef.current !== '' &&
      lastSampleDirRef.current.distanceTo(hDir) < 75 / PLANET_SEA_RADIUS
    ) {
      return;
    }

    lastSampleDirRef.current.copy(hDir);
    const descriptors = getActivePropCells(hDir, prof.streamRadius);
    const neededIds = new Set<string>();
    const builtList: BuiltPropCell[] = [];

    for (const desc of descriptors) {
      neededIds.add(desc.id);
      let built = cellCacheRef.current.get(desc.id);
      if (!built) {
        built = buildCellWorldItems(desc, densityFactor);
        cellCacheRef.current.set(desc.id, built);
      }
      builtList.push(built);
    }

    if (cellCacheRef.current.size > prof.propCacheMax) {
      for (const k of cellCacheRef.current.keys()) {
        if (!neededIds.has(k)) {
          cellCacheRef.current.delete(k);
          if (cellCacheRef.current.size <= prof.propCacheKeep) break;
        }
      }
    }

    const sig = Array.from(neededIds).sort().join('|');
    if (sig !== lastCellSigRef.current) {
      lastCellSigRef.current = sig;
      setActiveCells(builtList);
    }
  });

  const loadedMacroKeys = (Object.keys(assets) as PlanetAssetKey[]).filter(
    (k) => macroLayout.placements[k]?.length > 0
  );
  const loadedStreamKeys = useMemo(() => {
    if (orbitGlobe || activeCells.length === 0) return [];
    const present = new Set<PlanetAssetKey>();
    for (const c of activeCells) {
      for (const k of Object.keys(c.byKey) as PlanetAssetKey[]) {
        if (assets[k] && (c.byKey[k]?.length || 0) > 0) present.add(k);
      }
    }
    return Array.from(present);
  }, [orbitGlobe, activeCells, assets]);

  return (
    <group name="SphericalPlanetPropsRoot">
      {/* Tier 1: Persistent Global 1:1 Macro Compounds, Ruins, Massifs, Piers & Tall Ships */}
      {loadedMacroKeys.map((key) => (
        <MacroInstancedGroup
          key={`macro_${key}`}
          assetKey={key}
          prims={assets[key]!}
          placements={macroLayout.placements[key]}
          orbitGlobe={orbitGlobe}
          quality={quality}
          renderOriginRef={renderOriginRef}
          camWorld64Ref={camWorld64Ref}
        />
      ))}

      {/* Tier 2: Single-Pool Batched Surface Streaming Instances with Distance & Frustum Culling */}
      {!orbitGlobe &&
        loadedStreamKeys.map((key) => (
          <BatchedStreamingAssetGroup
            key={`stream_${key}`}
            assetKey={key}
            prims={assets[key]!}
            activeCells={activeCells}
            quality={quality}
            renderOriginRef={renderOriginRef}
            camWorld64Ref={camWorld64Ref}
          />
        ))}
    </group>
  );
};
