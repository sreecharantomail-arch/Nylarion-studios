import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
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
  'moss_patch',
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
];

const WIND_MATERIAL_KEYWORDS = [
  'twig',
  'leaves',
  'fern',
  'grass',
  'shrub',
  'moss',
];

const SHADOW_CASTER_ASSETS = new Set<ForestAssetId>([
  'pine_hero_01',
  'pine_hero_02',
  'fir_hero_01',
  'jacaranda_tree',
  'woodland_tree',
  'island_tree',
  'boulder_granite',
  'cliff_wall',
  'cliff_gorge',
  'ancient_ruins_01',
  'ancient_ruins_02',
]);

function applyWindMaterialPatch(
  mat: THREE.Material,
  windUniform: { value: number },
  swayAmp: number
): void {
  const std = mat as THREE.MeshStandardMaterial;
  if (!std.isMeshStandardMaterial) return;
  const nm = (std.name || '').toLowerCase();
  const isFoliage = WIND_MATERIAL_KEYWORDS.some((kw) => nm.includes(kw));

  if (std.alphaMap || std.alphaTest > 0 || nm.includes('twig') || nm.includes('leaves') || nm.includes('fern') || nm.includes('grass') || nm.includes('shrub')) {
    std.alphaTest = 0.38;
    std.transparent = false;
    std.side = THREE.DoubleSide;
  }

  std.envMapIntensity = isFoliage ? 0.85 : 0.72;
  if (!isFoliage) return;

  std.customProgramCacheKey = () => `nylarion-foliage-wind-${swayAmp.toFixed(2)}`;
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
  'moss_patch',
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

/** Low natural alpine wildflower rosette clusters across Area 4 Flower Valley meadow. */
const FlowerMeadowLayer: React.FC<{
  wildflowers: ForestLayout['wildflowers'];
  windUniform: { value: number };
}> = ({ wildflowers, windUniform }) => {
  const stemRef = useRef<THREE.InstancedMesh>(null);
  const headRef = useRef<THREE.InstancedMesh>(null);

  const { stemGeo, headGeo, stemMat, headMat } = useMemo(() => {
    const sg = new THREE.CylinderGeometry(0.008, 0.012, 0.14, 4);
    sg.translate(0, 0.07, 0);

    // Compact low multi-petal wildflower bloom nestled gently inside meadow grass
    const hg = new THREE.CircleGeometry(0.075, 5);
    hg.rotateX(-Math.PI * 0.44);
    hg.translate(0, 0.14, 0);

    const sm = new THREE.MeshStandardMaterial({
      color: '#3f682f',
      roughness: 0.8,
    });
    const hm = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.52,
      emissive: '#382500',
      emissiveIntensity: 0.25,
      side: THREE.DoubleSide,
    });

    hm.customProgramCacheKey = () => 'nylarion-blossom-wind-v1';
    hm.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = windUniform;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
           uniform float uWindTime;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           vec4 io = vec4(0.0, 0.0, 0.0, 1.0);
           #ifdef USE_INSTANCING
             io = instanceMatrix * io;
           #endif
           float s = smoothstep(0.04, 0.32, position.y);
           transformed.x += sin(uWindTime * 2.1 + io.x * 0.7 + io.z * 0.5) * 0.055 * s;`
        );
    };

    return { stemGeo: sg, headGeo: hg, stemMat: sm, headMat: hm };
  }, [windUniform]);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    if (!stemRef.current || !headRef.current) return;
    for (let i = 0; i < wildflowers.length; i++) {
      const f = wildflowers[i];
      dummy.position.set(f.x, f.y, f.z);
      dummy.rotation.set(0, f.rotY, 0);
      dummy.scale.set(f.scale, f.scale, f.scale);
      dummy.updateMatrix();
      stemRef.current.setMatrixAt(i, dummy.matrix);
      headRef.current.setMatrixAt(i, dummy.matrix);
      col.set(f.colorHex);
      headRef.current.setColorAt(i, col);
    }
    stemRef.current.instanceMatrix.needsUpdate = true;
    headRef.current.instanceMatrix.needsUpdate = true;
    stemRef.current.computeBoundingSphere();
    headRef.current.computeBoundingSphere();
    if (stemRef.current.boundingSphere) stemRef.current.boundingSphere.radius += 1.0;
    if (headRef.current.boundingSphere) headRef.current.boundingSphere.radius += 1.0;
    if (headRef.current.instanceColor) {
      headRef.current.instanceColor.needsUpdate = true;
      (headRef.current.material as THREE.Material).needsUpdate = true;
    }
  }, [wildflowers]);

  useEffect(() => {
    return () => {
      stemGeo.dispose();
      headGeo.dispose();
      stemMat.dispose();
      headMat.dispose();
    };
  }, [stemGeo, headGeo, stemMat, headMat]);

  if (wildflowers.length === 0) return null;

  return (
    <group name="FlowerValleyWildflowers">
      <instancedMesh ref={stemRef} args={[stemGeo, stemMat, wildflowers.length]} frustumCulled={true} />
      <instancedMesh ref={headRef} args={[headGeo, headMat, wildflowers.length]} frustumCulled={true} />
    </group>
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

  useEffect(() => {
    if (!startLoading) return;
    let active = true;
    const loader = new GLTFLoader();
    const loadedPrimitivesToDispose: LoadedPrimitive[] = [];

    const needed = ALL_ASSET_IDS.filter((id) => layout.placements[id].length > 0);

    // Progressive staggered loader so hero white horse & initial frame stay responsive
    const loadOne = async (id: ForestAssetId) => {
      try {
        const gltf = await loader.loadAsync(`/models/forest/${id}.glb`);
        if (!active) return;
        const prims: LoadedPrimitive[] = [];
        const isSmallUnderstory =
          id.startsWith('fern') || id.startsWith('grass') || id.startsWith('shrub');
        const swayAmp = isSmallUnderstory ? 0.055 : 0.085;

        gltf.scene.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (!mesh.isMesh || !mesh.geometry) return;
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          const mat = mats[0] ?? new THREE.MeshStandardMaterial({ color: '#2b3b24' });
          applyWindMaterialPatch(mat, windTime, swayAmp);
          prims.push({ geometry: mesh.geometry, material: mat });
          loadedPrimitivesToDispose.push({ geometry: mesh.geometry, material: mat });
        });

        if (prims.length > 0) {
          setAssets((prev) => ({ ...prev, [id]: prims }));
        }
      } catch (err) {
        console.warn(`Unable to load forest GLB ${id}:`, err);
      }
    };

    (async () => {
      const batchSize = 3;
      for (let i = 0; i < needed.length; i += batchSize) {
        if (!active) break;
        await Promise.all(needed.slice(i, i + batchSize).map(loadOne));
        await new Promise((r) => setTimeout(r, 35));
      }
    })();

    return () => {
      active = false;
      for (const p of loadedPrimitivesToDispose) {
        p.geometry.dispose();
        p.material.dispose();
      }
    };
  }, [windTime, startLoading]);

  const castEnabled = quality !== 'low';
  const receiveEnabled = quality !== 'low';
  const detailMaxDist = quality === 'high' ? 68 : quality === 'medium' ? 48 : 36;
  const canopyMaxDist = quality === 'high' ? 115 : quality === 'medium' ? 96 : 72;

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
                    castEnabled && isHeroShadowAsset && (quality === 'high' || idx === 0)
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
                    castEnabled && isHeroShadowAsset && (quality === 'high' || idx === 0)
                  }
                  receiveShadow={receiveEnabled}
                />
              ));
            })}
          </BandGroup>
        </React.Fragment>
      ))}

      <BandGroup bandCenterZ={-51} maxDist={detailMaxDist}>
        <FlowerMeadowLayer wildflowers={layout.wildflowers} windUniform={windTime} />
      </BandGroup>
    </group>
  );
};
