import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { createConfiguredGltfLoader, runStaggeredQueue } from '../gltfLoader';
import type { GraphicsQuality } from '../../types/studio';
import type { AssetPlacement, ForestAssetId, ForestLayout } from './forestTerrain';

interface LoadedPrimitive {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
}

type LoadedAssetMap = Partial<Record<ForestAssetId, LoadedPrimitive[]>>;

const ALL_ASSET_IDS: ForestAssetId[] = [
  'pine_hero_01',
  'pine_hero_02',
  'fir_hero_01',
  'pine_sapling',
  'fir_sapling',
  'jacaranda_tree',
  'woodland_tree',
  'island_tree',
  'fern_cluster_01',
  'fern_cluster_02',
  'grass_tuft_forest',
  'grass_tuft_meadow',
  'shrub_flower',
  'shrub_woodland',
  'hanging_grass',
  'moss_rock_01',
  'moss_rock_02',
  'boulder_granite',
  'cliff_wall',
  'cliff_gorge',
  'fallen_log',
  'dead_log_pine',
  'tree_roots',
  'ancient_ruins_01',
  'ancient_ruins_02',
  'ancient_ruins_03',
];

const WIND_MATERIAL_KEYWORDS = [
  'bough',
  'twig',
  'leaves',
  'fern',
  'grass',
  'shrub',
  'wildflower',
];

const SHADOW_CASTER_ASSETS = new Set<ForestAssetId>([
  'pine_hero_01',
  'pine_hero_02',
  'fir_hero_01',
  'pine_sapling',
  'fir_sapling',
  'jacaranda_tree',
  'woodland_tree',
  'island_tree',
  'boulder_granite',
  'cliff_wall',
  'cliff_gorge',
  'ancient_ruins_01',
  'ancient_ruins_02',
  'ancient_ruins_03',
]);

const LOD1_FOREST_IDS = new Set<ForestAssetId>([
  'pine_hero_01',
  'pine_hero_02',
  'fir_hero_01',
  'jacaranda_tree',
  'woodland_tree',
  'island_tree',
]);

const ROCK_RUIN_ASSETS = new Set<ForestAssetId>([
  'moss_rock_01',
  'moss_rock_02',
  'boulder_granite',
  'cliff_wall',
  'cliff_gorge',
  'fallen_log',
  'dead_log_pine',
  'tree_roots',
  'ancient_ruins_01',
  'ancient_ruins_02',
  'ancient_ruins_03',
]);

function applyWindMaterialPatch(
  mat: THREE.Material,
  windUniform: { value: number },
  swayAmp: number,
  isRockOrRuin = false
): void {
  const std = mat as THREE.MeshStandardMaterial;
  if (!std.isMeshStandardMaterial) return;
  const nm = (std.name || '').toLowerCase();
  const isFoliage = WIND_MATERIAL_KEYWORDS.some((kw) => nm.includes(kw));
  const isConiferNeedle = nm.includes('bough') || nm.includes('twig');
  const isGrass = nm.includes('grass');

  if (
    std.alphaMap ||
    std.alphaTest > 0 ||
    isConiferNeedle ||
    isGrass ||
    nm.includes('leaves') ||
    nm.includes('fern') ||
    nm.includes('shrub') ||
    nm.includes('wildflower')
  ) {
    std.alphaTest = isConiferNeedle ? 0.34 : 0.28;
    std.transparent = false;
    std.side = THREE.DoubleSide;
  }

  std.envMapIntensity = isFoliage ? 0.56 : (isRockOrRuin ? 0.14 : 0.38);

  if (!isFoliage && isRockOrRuin && std.userData?.forestRockHooked !== true) {
    std.userData = { ...(std.userData || {}), forestRockHooked: true };
    std.roughness = Math.max(std.roughness ?? 0.88, 0.86);
    std.metalness = 0.0;
    std.customProgramCacheKey = () => 'nylarion-forest-rock-moss-noenv-v2';
    std.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
           varying float vFUpness;
           varying float vFLocalH;
           varying vec3 vFRockPos;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           vFLocalH = position.y;
           vec3 wNorm = objectNormal;
           vec4 wP = vec4(transformed, 1.0);
           #ifdef USE_INSTANCING
             wNorm = normalize(mat3(instanceMatrix) * objectNormal);
             wP = instanceMatrix * wP;
           #endif
           vFUpness = clamp(wNorm.y, 0.0, 1.0);
           vFRockPos = wP.xyz;`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
           varying float vFUpness;
           varying float vFLocalH;
           varying vec3 vFRockPos;
           float forestHash3(vec3 p) {
             return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453123);
           }
           float forestSmooth3(vec3 p) {
             vec3 i = floor(p);
             vec3 f = fract(p);
             vec3 u = f * f * (3.0 - 2.0 * f);
             return mix(
               mix(
                 mix(forestHash3(i + vec3(0.0, 0.0, 0.0)), forestHash3(i + vec3(1.0, 0.0, 0.0)), u.x),
                 mix(forestHash3(i + vec3(0.0, 1.0, 0.0)), forestHash3(i + vec3(1.0, 1.0, 0.0)), u.x),
                 u.y
               ),
               mix(
                 mix(forestHash3(i + vec3(0.0, 0.0, 1.0)), forestHash3(i + vec3(1.0, 0.0, 1.0)), u.x),
                 mix(forestHash3(i + vec3(0.0, 1.0, 1.0)), forestHash3(i + vec3(1.0, 1.0, 1.0)), u.x),
                 u.y
               ),
               u.z
             );
           }
           float forestFbm3(vec3 p) {
             return forestSmooth3(p * 0.72) * 0.60 + forestSmooth3(p * 1.9) * 0.28 + forestSmooth3(p * 4.5) * 0.12;
           }`
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
           float fHash = forestFbm3(vFRockPos);
           float fFine = forestSmooth3(vFRockPos * 5.8);
           diffuseColor.rgb *= mix(0.86, 1.12, fFine);
           float topMoss = smoothstep(0.45, 0.88, vFUpness + (fHash - 0.5) * 0.16) * smoothstep(0.30, 0.72, fHash);
           vec3 mossTint = mix(vec3(0.15, 0.23, 0.10), vec3(0.22, 0.29, 0.13), fFine);
           diffuseColor.rgb = mix(diffuseColor.rgb, mossTint, topMoss * 0.58);`
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
           float fGrainR = forestFbm3(vFRockPos);
           roughnessFactor = clamp(max(roughnessFactor, 0.78) + (fGrainR - 0.5) * 0.10, 0.76, 0.96);`
        )
        .replace(
          '#include <lights_fragment_maps>',
          '// Phase F perf: instanced forest cliffs/ruins skip HalfFloat PMREM cubeUV fetches'
        )
        .replace(
          '#include <lights_fragment_end>',
          `#include <lights_fragment_end>
           float fBaseAo = mix(0.60, 1.0, smoothstep(-0.3, 1.35, vFLocalH));
           reflectedLight.directDiffuse *= fBaseAo;
           reflectedLight.indirectDiffuse *= fBaseAo;`
        );
    };
    std.needsUpdate = true;
    return;
  }

  if (!isFoliage) return;

  std.customProgramCacheKey = () => `nylarion-foliage-wind-noenv-${swayAmp.toFixed(2)}`;
  std.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windUniform;
    shader.uniforms.uWindAmp = { value: swayAmp };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform float uWindTime;
         uniform float uWindAmp;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vec4 instOrigin = vec4(0.0, 0.0, 0.0, 1.0);
         #ifdef USE_INSTANCING
           instOrigin = instanceMatrix * instOrigin;
         #endif
         float hWeight = smoothstep(0.06, 1.6, position.y);
         float phase = instOrigin.x * 0.37 + instOrigin.z * 0.29 + position.x * 0.8;
         float gust = sin(uWindTime * 1.45 + phase) + 0.45 * cos(uWindTime * 2.6 + phase * 1.7);
         transformed.x += gust * uWindAmp * hWeight;
         transformed.z += cos(uWindTime * 1.2 + phase * 0.9) * (uWindAmp * 0.65) * hWeight;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <lights_fragment_maps>',
        '// Phase I1.1 perf: dense DoubleSide foliage needles/cards skip HalfFloat PMREM cubeUV fetches'
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
       // Gentle foliage subsurface transmittance prevents needle interiors from crushing black
       reflectedLight.indirectDiffuse += diffuseColor.rgb * 0.075;`
      );
  };
  std.needsUpdate = true;
}

const _camForward = new THREE.Vector3();

const Z_BANDS = [
  { centerZ: 26, minZ: 14, maxZ: 999 },
  { centerZ: 2, minZ: -10, maxZ: 14 },
  { centerZ: -23, minZ: -36, maxZ: -10 },
  { centerZ: -49, minZ: -62, maxZ: -36 },
  { centerZ: -75, minZ: -88, maxZ: -62 },
  { centerZ: -102, minZ: -999, maxZ: -88 },
] as const;

const DETAIL_ASSETS = new Set<ForestAssetId>([
  'fern_cluster_01',
  'fern_cluster_02',
  'grass_tuft_forest',
  'grass_tuft_meadow',
  'shrub_flower',
  'shrub_woodland',
  'hanging_grass',
  'moss_rock_01',
  'moss_rock_02',
  'boulder_granite',
  'fallen_log',
  'dead_log_pine',
  'tree_roots',
]);

function isBandVisible(
  camera: THREE.Camera,
  bandCenterZ: number,
  maxDist: number
): boolean {
  const dz = bandCenterZ - camera.position.z;
  const edgeDist = Math.max(0, Math.abs(dz) - 14);
  if (edgeDist > maxDist) return false;
  camera.getWorldDirection(_camForward);
  if (_camForward.z * dz < -22) return false;
  return true;
}

const BandGroup: React.FC<{
  bandCenterZ: number;
  maxDist: number;
  children: React.ReactNode;
}> = ({ bandCenterZ, maxDist, children }) => {
  const groupRef = useRef<THREE.Group>(null);
  useFrame(({ camera }) => {
    if (!groupRef.current) return;
    groupRef.current.visible = isBandVisible(camera, bandCenterZ, maxDist);
  });
  return <group ref={groupRef}>{children}</group>;
};

const InstancedPrimitiveBatch: React.FC<{
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  placements: AssetPlacement[];
  castShadow: boolean;
  receiveShadow: boolean;
}> = ({ geometry, material, placements, castShadow, receiveShadow }) => {
  const ref = useRef<THREE.InstancedMesh>(null);

  useEffect(() => {
    const mesh = ref.current;
    if (!mesh || placements.length === 0) return;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < placements.length; i++) {
      const p = placements[i];
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(p.rotX ?? 0, p.rotY, p.rotZ ?? 0);
      dummy.scale.set(p.scale, p.scale, p.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    if (mesh.boundingSphere) {
      mesh.boundingSphere.radius += 2.5;
    }
  }, [placements]);

  if (placements.length === 0) return null;

  return (
    <instancedMesh
      ref={ref}
      args={[geometry, material, placements.length]}
      castShadow={castShadow}
      receiveShadow={receiveShadow}
      frustumCulled={true}
    />
  );
};

interface Props {
  layout: ForestLayout;
  quality: GraphicsQuality;
  startLoading?: boolean;
  paused?: boolean;
}

export const ForestAssets: React.FC<Props> = ({
  layout,
  quality,
  startLoading = true,
  paused = false,
}) => {
  const [assets, setAssets] = useState<LoadedAssetMap>({});
  const windTime = useMemo(() => ({ value: 0 }), []);

  useFrame((_, rawDelta) => {
    if (paused) return;
    windTime.value += Math.min(rawDelta, 0.05);
  });

  const useLod1Trees = quality === 'low' || quality === 'medium';

  useEffect(() => {
    if (!startLoading) return;
    setAssets({});
    let active = true;
    const loader = createConfiguredGltfLoader();
    const loadedPrimitivesToDispose: LoadedPrimitive[] = [];

const HERO_FOREST_PRIORITY_ORDER: ForestAssetId[] = [
  'grass_tuft_forest',
  'fern_cluster_01',
  'grass_tuft_meadow',
  'shrub_flower',
  'shrub_woodland',
  'woodland_tree',
  'pine_hero_01',
  'fir_hero_01',
  'moss_rock_01',
  'pine_hero_02',
  'jacaranda_tree',
  'island_tree',
  'pine_sapling',
  'fir_sapling',
  'fern_cluster_02',
  'hanging_grass',
  'moss_rock_02',
  'boulder_granite',
  'fallen_log',
  'dead_log_pine',
  'tree_roots',
  'cliff_wall',
  'cliff_gorge',
  'ancient_ruins_01',
  'ancient_ruins_02',
  'ancient_ruins_03',
];

    const neededSet = new Set(ALL_ASSET_IDS.filter((id) => layout.placements[id].length > 0));
    const needed = HERO_FOREST_PRIORITY_ORDER.filter((id) => neededSet.has(id));

    // Progressive priority-staggered loader so hero horse, camera drags & viewport rotation never stall
    void runStaggeredQueue<ForestAssetId, { id: ForestAssetId; prims: LoadedPrimitive[] }>({
      items: needed,
      concurrency: useLod1Trees ? 1 : 2,
      yieldMs: 20,
      isAlive: () => active,
      loadItem: async (id) => {
        const suffix = useLod1Trees && LOD1_FOREST_IDS.has(id) ? `${id}_lod1` : id;
        const gltf = await loader.loadAsync(`/models/forest/${suffix}.glb`);
        if (!active) return null;
        const prims: LoadedPrimitive[] = [];
        const isSmallUnderstory =
          id.startsWith('fern') || id.startsWith('grass') || id.startsWith('shrub');
        const swayAmp = isSmallUnderstory ? 0.038 : 0.042;
        const isRockOrRuin = ROCK_RUIN_ASSETS.has(id);

        gltf.scene.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (!mesh.isMesh || !mesh.geometry) return;
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          const mat = mats[0] ?? new THREE.MeshStandardMaterial({ color: '#2b3b24' });
          applyWindMaterialPatch(mat, windTime, swayAmp, isRockOrRuin);
          prims.push({ geometry: mesh.geometry, material: mat });
          loadedPrimitivesToDispose.push({ geometry: mesh.geometry, material: mat });
        });

        return prims.length > 0 ? { id, prims } : null;
      },
      onResult: (res) => {
        if (!active) return;
        setAssets((prev) => ({ ...prev, [res.id]: res.prims }));
      },
    });

    return () => {
      active = false;
      for (const p of loadedPrimitivesToDispose) {
        p.geometry.dispose();
        p.material.dispose();
      }
    };
  }, [windTime, startLoading, useLod1Trees]);

  const castEnabled = quality !== 'low';
  const receiveEnabled = quality !== 'low';
  const highOrUltra = quality === 'high' || quality === 'ultra';
  const detailMaxDist = quality === 'ultra' ? 92 : quality === 'high' ? 76 : quality === 'medium' ? 56 : 42;
  const canopyMaxDist = quality === 'ultra' ? 140 : quality === 'high' ? 120 : quality === 'medium' ? 105 : 82;

  const bandedPlacements = useMemo(() => {
    return Z_BANDS.map((band) => {
      const canopyItems: Array<{ id: ForestAssetId; list: AssetPlacement[] }> = [];
      const detailItems: Array<{ id: ForestAssetId; list: AssetPlacement[] }> = [];
      for (const id of ALL_ASSET_IDS) {
        const list = layout.placements[id].filter((p) => p.z >= band.minZ && p.z < band.maxZ);
        if (list.length === 0) continue;
        if (DETAIL_ASSETS.has(id)) detailItems.push({ id, list });
        else canopyItems.push({ id, list });
      }
      return { band, canopyItems, detailItems };
    });
  }, [layout]);

  return (
    <group name="PolyHavenForestCollection">
      {bandedPlacements.map(({ band, canopyItems, detailItems }, bIdx) => (
        <React.Fragment key={bIdx}>
          <BandGroup bandCenterZ={band.centerZ} maxDist={canopyMaxDist}>
            {canopyItems.map(({ id, list }) => {
              const prims = assets[id];
              if (!prims) return null;
              const isHeroShadowAsset = SHADOW_CASTER_ASSETS.has(id);
              return prims.map((prim, idx) => (
                <InstancedPrimitiveBatch
                  key={`${id}_${idx}_c${bIdx}`}
                  geometry={prim.geometry}
                  material={prim.material}
                  placements={list}
                  castShadow={
                    castEnabled && isHeroShadowAsset && (highOrUltra || idx === 0)
                  }
                  receiveShadow={receiveEnabled}
                />
              ));
            })}
          </BandGroup>

          <BandGroup bandCenterZ={band.centerZ} maxDist={detailMaxDist}>
            {detailItems.map(({ id, list }) => {
              const prims = assets[id];
              if (!prims) return null;
              const isHeroShadowAsset = SHADOW_CASTER_ASSETS.has(id);
              return prims.map((prim, idx) => (
                <InstancedPrimitiveBatch
                  key={`${id}_${idx}_d${bIdx}`}
                  geometry={prim.geometry}
                  material={prim.material}
                  placements={list}
                  castShadow={
                    castEnabled && isHeroShadowAsset && (highOrUltra || idx === 0)
                  }
                  receiveShadow={receiveEnabled}
                />
              ));
            })}
          </BandGroup>
        </React.Fragment>
      ))}
    </group>
  );
};
