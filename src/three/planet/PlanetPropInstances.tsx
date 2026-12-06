import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { createConfiguredGltfLoader, runStaggeredQueue, yieldToNextFrame } from '../gltfLoader';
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
    'grass_emerald',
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
    'grass_desert_steppe',
    'grass_oasis_reed',
    'oasis_palm',
    'oasis_fern',
  ],
  'frozen-glacier': [
    'frozen_snow_pine',
    'frozen_glacier_spire',
    'grass_frost_tundra',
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
    'grass_coastal_marram',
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
    'grass_alpine',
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
  'grass_emerald',
  'grass_desert_steppe',
  'grass_oasis_reed',
  'grass_frost_tundra',
  'grass_coastal_marram',
  'grass_alpine',
]);

const GRASS_KEYS = new Set<PlanetAssetKey>([
  'grass_emerald',
  'grass_desert_steppe',
  'grass_oasis_reed',
  'grass_frost_tundra',
  'grass_coastal_marram',
  'grass_alpine',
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
const MAX_DETAIL_GRASS_INSTANCES = 860;
const MAX_SHADOW_STREAM_INSTANCES = 160;
const STREAM_SHADOW_RADIUS_SQ = 58 * 58;
const _camFwdVec = new THREE.Vector3();
const _toPropVec = new THREE.Vector3();
const _windEast = new THREE.Vector3();
const _windNorth = new THREE.Vector3();
const _windUp = new THREE.Vector3();

const LOD1_TREE_URLS: Partial<Record<PlanetAssetKey, string>> = {
  forest_pine: '/models/forest/pine_hero_01_lod1.glb',
  forest_fir: '/models/forest/fir_hero_01_lod1.glb',
  forest_jacaranda: '/models/forest/jacaranda_tree_lod1.glb',
  frozen_snow_pine: '/models/planet/snow_pine_tree_lod1.glb',
  coastal_island_tree: '/models/planet/coastal_island_tree_lod1.glb',
};

const ROCK_WEATHERING_KEYS = new Set<PlanetAssetKey>([
  'mountain_massif',
  'mountain_cavern_cliff',
  'mountain_crag',
  'mountain_boulder',
  'mountain_root_arch',
  'desert_cliff',
  'desert_boulder',
  'coastal_cliff',
  'coastal_cliff_arch',
  'coastal_reef_shelf',
  'coastal_reef_rock',
]);

const SHARED_PROP_WIND = {
  uWindTime: { value: 0 },
  uWindStrength: { value: 0.25 },
  uWindDir: { value: new THREE.Vector3(0.85, 0.0, 0.52) },
  uRiderUp: { value: new THREE.Vector3(0, 1, 0) },
  uRiderSpeed: { value: 0 },
  uDetailFadeStart: { value: 78.0 },
  uDetailFadeEnd: { value: 115.0 },
  uRenderOrigin: { value: new THREE.Vector3(0, 0, 0) },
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
  'grass_emerald',
  'grass_desert_steppe',
  'grass_oasis_reed',
  'grass_frost_tundra',
  'grass_coastal_marram',
  'grass_alpine',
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
    const isGrass = GRASS_KEYS.has(assetKey);
    const isPalmFrond = nm.includes('frond') || assetKey === 'oasis_palm';
    std.alphaTest = isPalmFrond ? 0.14 : isGrass ? 0.30 : Math.max(std.alphaTest || 0, 0.28);
    std.transparent = false;
    std.side = THREE.DoubleSide;
    std.roughness = Math.max(std.roughness ?? 0.85, 0.84);
    std.metalness = 0.0;
    if (isGrass && std.map) {
      // Prevent vertical UV seam wrap (v=1 sampling y=0 opaque base row) on grass cards
      std.map.wrapS = THREE.ClampToEdgeWrapping;
      std.map.wrapT = THREE.ClampToEdgeWrapping;
      std.map.needsUpdate = true;
    }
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

  const isRockProp = ROCK_WEATHERING_KEYS.has(assetKey);
  const isMossBiomeRock = isRockProp && assetKey !== 'desert_cliff' && assetKey !== 'desert_boulder';

  if (isRockProp && !isFoliageMat && std.userData?.rockHooked !== true) {
    std.userData = { ...(std.userData || {}), rockHooked: true };
    std.roughness = Math.max(std.roughness ?? 0.90, 0.88);
    std.metalness = 0.0;
    std.envMapIntensity = 0.06;
    std.customProgramCacheKey = () =>
      isMossBiomeRock ? 'nylarion-planet-rock-moss-snow-v2' : 'nylarion-planet-rock-arid-v2';
    std.onBeforeCompile = (shader) => {
      shader.uniforms.uRenderOrigin = SHARED_PROP_WIND.uRenderOrigin;
      shader.uniforms.uMossEnabled = { value: isMossBiomeRock ? 1.0 : 0.0 };
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
           uniform vec3 uRenderOrigin;
           varying float vRockLocalH;
           varying float vRockUpness;
           varying float vRockElevM;
           varying vec3 vRockPos;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           vRockLocalH = position.y;
           vec4 rockW = vec4(transformed, 1.0);
           vec3 rockUpAxis = vec3(0.0, 1.0, 0.0);
           vec3 rockN = objectNormal;
           #ifdef USE_INSTANCING
             rockW = instanceMatrix * rockW;
             rockUpAxis = normalize(vec3(instanceMatrix[1].xyz));
             rockN = normalize(mat3(instanceMatrix) * objectNormal);
           #endif
           vRockUpness = clamp(dot(rockN, rockUpAxis), 0.0, 1.0);
           vRockElevM = length(uRenderOrigin + rockW.xyz) - 10000.0;
           vRockPos = rockW.xyz;`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
           uniform float uMossEnabled;
           varying float vRockLocalH;
           varying float vRockUpness;
           varying float vRockElevM;
           varying vec3 vRockPos;
           float rockHash3(vec3 p) {
             return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453123);
           }
           float rockSmooth3(vec3 p) {
             vec3 i = floor(p);
             vec3 f = fract(p);
             vec3 u = f * f * (3.0 - 2.0 * f);
             return mix(
               mix(
                 mix(rockHash3(i + vec3(0.0, 0.0, 0.0)), rockHash3(i + vec3(1.0, 0.0, 0.0)), u.x),
                 mix(rockHash3(i + vec3(0.0, 1.0, 0.0)), rockHash3(i + vec3(1.0, 1.0, 0.0)), u.x),
                 u.y
               ),
               mix(
                 mix(rockHash3(i + vec3(0.0, 0.0, 1.0)), rockHash3(i + vec3(1.0, 0.0, 1.0)), u.x),
                 mix(rockHash3(i + vec3(0.0, 1.0, 1.0)), rockHash3(i + vec3(1.0, 1.0, 1.0)), u.x),
                 u.y
               ),
               u.z
             );
           }
           float rockFbm3(vec3 p) {
             return rockSmooth3(p * 0.65) * 0.58 + rockSmooth3(p * 1.75) * 0.28 + rockSmooth3(p * 4.2) * 0.14;
           }`
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
           float rGrain = rockFbm3(vRockPos);
           float rFineDetail = rockSmooth3(vRockPos * 6.5);
           // Natural mineral grain & crevice patina prevents texture stretch at terrain intersections
           diffuseColor.rgb *= mix(0.84, 1.12, rFineDetail);
           float mossMask = uMossEnabled * smoothstep(0.46, 0.86, vRockUpness + (rGrain - 0.5) * 0.18) * (1.0 - smoothstep(125.0, 170.0, vRockElevM)) * smoothstep(2.5, 7.0, vRockElevM) * smoothstep(0.32, 0.72, rGrain);
           float snowMask = smoothstep(168.0, 236.0, vRockElevM) * smoothstep(0.38, 0.80, vRockUpness + (rGrain - 0.5) * 0.15) * smoothstep(0.28, 0.70, rGrain + 0.10);
           vec3 mossCol = mix(vec3(0.15, 0.22, 0.10), vec3(0.24, 0.30, 0.13), rFineDetail);
           diffuseColor.rgb = mix(diffuseColor.rgb, mossCol, mossMask * 0.58);
           diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.89, 0.93, 0.97), snowMask * 0.78);`
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
           float rGrainR = rockFbm3(vRockPos);
           float mossRoughM = uMossEnabled * smoothstep(0.46, 0.86, vRockUpness + (rGrainR - 0.5) * 0.18) * (1.0 - smoothstep(125.0, 170.0, vRockElevM)) * smoothstep(2.5, 7.0, vRockElevM) * smoothstep(0.32, 0.72, rGrainR);
           float snowRoughM = smoothstep(168.0, 236.0, vRockElevM) * smoothstep(0.38, 0.80, vRockUpness + (rGrainR - 0.5) * 0.15) * smoothstep(0.28, 0.70, rGrainR + 0.10);
           // Clamp dry stone & moss above matte dielectric threshold so weathered boulders never show plastic glare
           roughnessFactor = clamp(max(roughnessFactor, 0.79) + (rGrainR - 0.5) * 0.10 + mossRoughM * 0.08, 0.76, 0.96);
           roughnessFactor = mix(roughnessFactor, 0.54, snowRoughM * 0.70);`
        )
        .replace(
          '#include <lights_fragment_maps>',
          '// Phase F perf: instanced cliffs/boulders skip HalfFloat PMREM cubeUV fetches'
        )
        .replace(
          '#include <lights_fragment_end>',
          `#include <lights_fragment_end>
           float rockBaseAo = mix(0.60, 1.0, smoothstep(-0.35, 1.9, vRockLocalH));
           reflectedLight.directDiffuse *= rockBaseAo;
           reflectedLight.indirectDiffuse *= rockBaseAo;`
        );
    };
  }

  if ((isFoliageMat || FOLIAGE_ASSET_KEYS.has(assetKey)) && std.userData?.windHooked !== true) {
    const isGrass = GRASS_KEYS.has(assetKey);
    const isBark = !isFoliageMat && FOLIAGE_ASSET_KEYS.has(assetKey);
    std.userData = { ...(std.userData || {}), windHooked: true };
    std.customProgramCacheKey = () =>
      isGrass
        ? 'nylarion-planet-grass-wind-noenv-v4'
        : isBark
          ? 'nylarion-planet-bark-moss-noenv-v4'
          : 'nylarion-planet-foliage-wind-noenv-v4';
    std.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = SHARED_PROP_WIND.uWindTime;
      shader.uniforms.uWindStrength = SHARED_PROP_WIND.uWindStrength;
      shader.uniforms.uWindDir = SHARED_PROP_WIND.uWindDir;
      shader.uniforms.uRiderUp = SHARED_PROP_WIND.uRiderUp;
      shader.uniforms.uRiderSpeed = SHARED_PROP_WIND.uRiderSpeed;
      shader.uniforms.uDetailFadeStart = SHARED_PROP_WIND.uDetailFadeStart;
      shader.uniforms.uDetailFadeEnd = SHARED_PROP_WIND.uDetailFadeEnd;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
           uniform float uWindTime;
           uniform float uWindStrength;
           uniform vec3 uWindDir;
           uniform vec3 uRiderUp;
           uniform float uRiderSpeed;
           uniform float uDetailFadeStart;
           uniform float uDetailFadeEnd;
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
           ${
             isGrass
               ? `float camDistG = length(cameraPosition - mvPosition.xyz);
                  float fadeScale = 1.0 - smoothstep(uDetailFadeStart, uDetailFadeEnd, camDistG);
                  mvPosition.xyz = mix(vec3(instanceMatrix[3].xyz), mvPosition.xyz, clamp(fadeScale, 0.0, 1.0));
                  float windBend = smoothstep(0.04, 0.72, vWindH);`
               : isBark
                 ? `float windBend = smoothstep(1.8, 12.0, vWindH) * 0.22;`
                 : `float windBend = smoothstep(0.12, 2.4, vWindH);`
           }
           float windPhase = uWindTime * (1.7 + uWindStrength * 2.5) + dot(mvPosition.xyz, uWindDir) * 0.36;
           float swayWave = sin(windPhase) * 0.68 + sin(windPhase * 2.17 + 1.1) * 0.32;
           mvPosition.xyz += uWindDir * (swayWave * uWindStrength * windBend * ${isGrass ? '0.18' : '0.16'});

           // Foliage & shrub touch bending away from the passing horse in spherical tangent plane
           float dRider = length(mvPosition.xyz);
           float touchMask = (1.0 - smoothstep(0.45, 3.6, dRider)) * smoothstep(0.05, 1.4, vWindH) * ${isBark ? '0.0' : '1.0'};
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
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
           varying float vWindH;`
        )
        .replace(
          '#include <lights_fragment_maps>',
          '// Phase I1.1/B perf: dense DoubleSide foliage & bark skip HalfFloat PMREM cubeUV fetches'
        )
        .replace(
          '#include <lights_fragment_end>',
          isBark
            ? `#include <lights_fragment_end>
               // Forest bark root-collar moss & soil-contact AO
               float barkAo = mix(0.56, 1.0, smoothstep(0.0, 1.45, vWindH));
               float barkMoss = (1.0 - smoothstep(0.15, 1.7, vWindH)) * 0.24;
               reflectedLight.directDiffuse = mix(reflectedLight.directDiffuse, vec3(0.06, 0.11, 0.04) * reflectedLight.directDiffuse, barkMoss) * barkAo;
               reflectedLight.indirectDiffuse *= barkAo;`
            : `#include <lights_fragment_end>
               // Subtle ground-contact AO darkening at root base + sunlit leaf transmittance
               float rootAo = ${isGrass ? 'mix(0.54, 1.04, smoothstep(0.0, 0.42, vWindH))' : '1.0'};
               reflectedLight.directDiffuse *= rootAo;
               reflectedLight.indirectDiffuse = reflectedLight.indirectDiffuse * rootAo + diffuseColor.rgb * ${isGrass ? '0.06' : '0.07'};`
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
          if (m) {
            if (m.count !== 0) m.count = 0;
            m.visible = false;
          }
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
        m.visible = visibleCount > 0;
        if (visibleCount > 0) m.instanceMatrix.needsUpdate = true;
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
          visible={false}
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
  const shadowMeshRefs = useRef<Array<THREE.InstancedMesh | null>>([]);
  const tmpMat = useMemo(() => new THREE.Matrix4(), []);
  const tmpPos = useMemo(() => new THREE.Vector3(), []);
  const lastOriginRef = useRef(new THREE.Vector3(Infinity, Infinity, Infinity));
  const lastCamDirRef = useRef(new THREE.Vector3(0, 0, 0));
  const lastCellsRef = useRef<BuiltPropCell[] | null>(null);
  const lastQualityRef = useRef<GraphicsQuality>(quality);
  const prof = PLANET_QUALITY_PROFILES[quality];
  const castShadow = prof.streamCastShadow && !DETAIL_KEYS.has(assetKey);
  const receiveShadow = quality !== 'low';

  useFrame(({ camera }) => {
    if (activeCells.length === 0) {
      if (lastCellsRef.current !== activeCells) {
        lastCellsRef.current = activeCells;
        for (let pi = 0; pi < prims.length; pi++) {
          const m = meshRefs.current[pi];
          if (m) {
            if (m.count !== 0) m.count = 0;
            m.visible = false;
          }
          const sm = shadowMeshRefs.current[pi];
          if (sm) {
            if (sm.count !== 0) sm.count = 0;
            sm.visible = false;
          }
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
    const isGrass = GRASS_KEYS.has(assetKey);
    const maxCap = isGrass ? MAX_DETAIL_GRASS_INSTANCES : MAX_STREAM_INSTANCES_PER_KEY;
    const maxDist = isGrass ? Math.min(prof.detailRadius, 86) : (isDetail ? prof.detailRadius : prof.streamRadius);
    const maxDistSq = maxDist * maxDist;

    let visibleCount = 0;
    let shadowCount = 0;

    for (let ci = 0; ci < activeCells.length; ci++) {
      const items = activeCells[ci].byKey[assetKey];
      if (!items) continue;
      for (let i = 0; i < items.length; i++) {
        if (visibleCount >= maxCap && (!castShadow || shadowCount >= MAX_SHADOW_STREAM_INSTANCES)) {
          break;
        }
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

        // Route instances within the +-48 m shadow frustum to the shadow-casting batch on ULTRA
        if (castShadow && dSq <= STREAM_SHADOW_RADIUS_SQ && shadowCount < MAX_SHADOW_STREAM_INSTANCES) {
          for (let pi = 0; pi < prims.length; pi++) {
            const sm = shadowMeshRefs.current[pi];
            if (sm) sm.setMatrixAt(shadowCount, tmpMat);
          }
          shadowCount++;
        } else if (visibleCount < maxCap) {
          for (let pi = 0; pi < prims.length; pi++) {
            const m = meshRefs.current[pi];
            if (m) m.setMatrixAt(visibleCount, tmpMat);
          }
          visibleCount++;
        }
      }
    }

    for (let pi = 0; pi < prims.length; pi++) {
      const m = meshRefs.current[pi];
      if (m) {
        m.count = visibleCount;
        m.visible = visibleCount > 0;
        if (visibleCount > 0) m.instanceMatrix.needsUpdate = true;
      }
      const sm = shadowMeshRefs.current[pi];
      if (sm) {
        const sCount = castShadow ? shadowCount : 0;
        sm.count = sCount;
        sm.visible = sCount > 0;
        if (sCount > 0) sm.instanceMatrix.needsUpdate = true;
      }
    }
  });

  return (
    <group name={`BatchedStream_${assetKey}`}>
      {prims.map((prim, pi) => (
        <React.Fragment key={`${assetKey}_${pi}`}>
          <instancedMesh
            ref={(el) => {
              meshRefs.current[pi] = el;
            }}
            args={[prim.geometry, prim.material, GRASS_KEYS.has(assetKey) ? MAX_DETAIL_GRASS_INSTANCES : MAX_STREAM_INSTANCES_PER_KEY]}
            visible={false}
            castShadow={false}
            receiveShadow={receiveShadow}
            frustumCulled={false}
          />
          {castShadow && (
            <instancedMesh
              ref={(el) => {
                shadowMeshRefs.current[pi] = el;
              }}
              args={[prim.geometry, prim.material, MAX_SHADOW_STREAM_INSTANCES]}
              visible={false}
              castShadow
              receiveShadow={receiveShadow}
              frustumCulled={false}
            />
          )}
        </React.Fragment>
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

  const useLod1Trees = quality === 'low' || quality === 'medium';
  const loadedLodModeRef = useRef<boolean | null>(null);

  // Smooth zero-hitch asset loader: burst active biome immediately, then trickle 1 background GLB per idle slice
  useEffect(() => {
    if (!startLoading) return;
    if (loadedLodModeRef.current !== null && loadedLodModeRef.current !== useLod1Trees) {
      // Clear cached hero trees when quality tier switches between LOD1 (low/med) and LOD0 (high/ultra)
      for (const k of Object.keys(LOD1_TREE_URLS) as PlanetAssetKey[]) {
        delete loadedRef.current[k];
      }
    }
    loadedLodModeRef.current = useLod1Trees;
    let cancelled = false;
    const loader = createConfiguredGltfLoader();

    const loadOne = async (key: PlanetAssetKey, syncState = true): Promise<boolean> => {
      if (loadedRef.current[key] || loadingRef.current.has(key)) return false;
      loadingRef.current.add(key);
      try {
        const url = (useLod1Trees && LOD1_TREE_URLS[key]) || PLANET_ASSET_PATHS[key];
        const gltf = await loader.loadAsync(url);
        if (cancelled) return false;
        const prims: LoadedPrim[] = [];
        gltf.scene.updateMatrixWorld(true);
        const idMat = new THREE.Matrix4();
        gltf.scene.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (!mesh.isMesh || !mesh.geometry) return;
          const geo = mesh.geometry.clone();
          if (!mesh.matrixWorld.equals(idMat)) {
            geo.applyMatrix4(mesh.matrixWorld);
          }
          const matList = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          const m = matList[0];
          if (m) {
            tunePlanetPropMaterial(m, key);
            prims.push({ geometry: geo, material: m });
          }
        });
        if (prims.length === 0) return false;
        loadedRef.current = { ...loadedRef.current, [key]: prims };
        if (syncState && !cancelled) setAssets({ ...loadedRef.current });
        return true;
      } catch (err) {
        console.warn(`[Nylarion Planet] Failed loading ${key}:`, err);
        return false;
      } finally {
        loadingRef.current.delete(key);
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
      // Flush any assets already preloaded into loadedRef when region switches
      const alreadyLoadedPri = loadOrder.pri.some((k) => Boolean(loadedRef.current[k]));
      if (alreadyLoadedPri) {
        setAssets({ ...loadedRef.current });
      }
      const pendingPri = loadOrder.pri.filter((k) => !loadedRef.current[k]);
      await runStaggeredQueue<PlanetAssetKey, PlanetAssetKey>({
        items: pendingPri,
        concurrency: quality === 'low' ? 1 : 2,
        yieldMs: 18,
        isAlive: () => !cancelled,
        loadItem: async (key) => ((await loadOne(key, true)) ? key : null),
        onResult: () => {},
      });
      const pendingRest = loadOrder.rest.filter((k) => !loadedRef.current[k]);
      if (pendingRest.length === 0 || cancelled) return;
      await new Promise((r) => setTimeout(r, 2400));
      let loadedAnyRest = false;
      for (let i = 0; i < pendingRest.length; i++) {
        if (cancelled) break;
        await waitIdle(320);
        if (cancelled) break;
        await yieldToNextFrame(18);
        if (cancelled) break;
        const added = await loadOne(pendingRest[i], false);
        if (added) loadedAnyRest = true;
      }
      if (!cancelled && loadedAnyRest) {
        setAssets({ ...loadedRef.current });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [loadOrder, startLoading, useLod1Trees, quality]);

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
    const effectiveDetailFadeEnd = Math.min(prof.detailRadius, 86);
    SHARED_PROP_WIND.uDetailFadeStart.value = effectiveDetailFadeEnd * 0.68;
    SHARED_PROP_WIND.uDetailFadeEnd.value = effectiveDetailFadeEnd;
    SHARED_PROP_WIND.uRenderOrigin.value.copy(renderOriginRef.current);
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
