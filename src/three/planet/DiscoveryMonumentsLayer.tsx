import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import type { GraphicsQuality } from '../../types/studio';
import { createConfiguredGltfLoader, runStaggeredQueue } from '../gltfLoader';
import { WORLD_DISCOVERY_LANDMARKS, type WorldDiscoveryLandmark } from './planetDiscovery';
import { samplePlanetSurface } from './planetMath';

interface Props {
  quality: GraphicsQuality;
  orbitGlobe: boolean;
  startLoading?: boolean;
  discoveredIds: string[];
  renderOriginRef: React.MutableRefObject<THREE.Vector3>;
  camWorld64Ref: React.MutableRefObject<THREE.Vector3>;
}

const MONUMENT_VISIBLE_RADIUS_M = 340;

type MonumentStyleKey = Exclude<WorldDiscoveryLandmark['monumentStyle'], 'none'>;
const MONUMENT_STYLES: MonumentStyleKey[] = [
  'shrine',
  'monastery',
  'caravan',
  'observatory',
  'beacon',
  'cairn',
  'grotto',
];

function MonumentGroup({
  landmark,
  discovered,
  quality,
  orbitGlobe,
  renderOriginRef,
  camWorld64Ref,
  templateScene,
}: {
  landmark: WorldDiscoveryLandmark;
  discovered: boolean;
  quality: GraphicsQuality;
  orbitGlobe: boolean;
  renderOriginRef: React.MutableRefObject<THREE.Vector3>;
  camWorld64Ref: React.MutableRefObject<THREE.Vector3>;
  templateScene?: THREE.Group;
}) {
  const groupRef = useRef<THREE.Group>(null);

  const placement = useMemo(() => {
    const dir = landmark.dir.clone().normalize();
    const surf = samplePlanetSurface(dir.x, dir.y, dir.z);
    // Keep shrine/beacon bases firmly planted at dry elevation if near shore
    const r = Math.max(surf.radius, 10000.2);
    const pos64 = dir.clone().multiplyScalar(r);
    const ref = Math.abs(dir.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    const east = new THREE.Vector3().crossVectors(ref, dir).normalize();
    const south = new THREE.Vector3().crossVectors(east, dir).normalize();
    const mat = new THREE.Matrix4().makeBasis(east, dir, south);
    const quat = new THREE.Quaternion().setFromRotationMatrix(mat);
    return { pos64, quat };
  }, [landmark]);

  const castShadow = quality === 'high' || quality === 'ultra';

  const monumentObject = useMemo(() => {
    if (!templateScene) return null;
    const cloned = templateScene.clone(true);
    cloned.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = castShadow;
      m.receiveShadow = true;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      const nextMats = mats.map((mat) => {
        const std = mat as THREE.MeshStandardMaterial;
        if (!std?.isMeshStandardMaterial) return mat;
        const nm = (std.name || '').toLowerCase();
        if (nm.includes('glow')) {
          const glowClone = std.clone();
          glowClone.emissive = new THREE.Color(discovered ? '#f2b84b' : nm.includes('amber') ? '#ff962e' : '#26c8ff');
          glowClone.color = new THREE.Color(discovered ? '#ffdf88' : '#7ef2ff');
          glowClone.emissiveIntensity = discovered ? 1.35 : 2.15;
          return glowClone;
        }
        return mat;
      });
      m.material = Array.isArray(m.material) ? nextMats : nextMats[0];
    });
    return cloned;
  }, [templateScene, castShadow, discovered]);

  useEffect(() => {
    return () => {
      monumentObject?.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (!m.isMesh) return;
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        mats.forEach((mt) => {
          if ((mt?.name || '').toLowerCase().includes('glow')) mt.dispose();
        });
      });
    };
  }, [monumentObject]);

  useFrame(() => {
    const root = groupRef.current;
    if (!root) return;
    const dist = camWorld64Ref.current.distanceTo(placement.pos64);
    const vis = !orbitGlobe && dist <= MONUMENT_VISIBLE_RADIUS_M;
    root.visible = vis;
    if (!vis) return;

    const ro = renderOriginRef.current;
    root.position.set(
      placement.pos64.x - ro.x,
      placement.pos64.y - ro.y,
      placement.pos64.z - ro.z
    );
    root.quaternion.copy(placement.quat);
  });

  return (
    <group ref={groupRef} visible={false}>
      {monumentObject && <primitive object={monumentObject} />}
    </group>
  );
}

export const DiscoveryMonumentsLayer: React.FC<Props> = ({
  quality,
  orbitGlobe,
  startLoading = true,
  discoveredIds,
  renderOriginRef,
  camWorld64Ref,
}) => {
  const [templates, setTemplates] = useState<Partial<Record<MonumentStyleKey, THREE.Group>>>({});

  useEffect(() => {
    if (!startLoading) return;
    let alive = true;
    const loader = createConfiguredGltfLoader();
    const loadedGroups: THREE.Group[] = [];

    void runStaggeredQueue<MonumentStyleKey, { style: MonumentStyleKey; scene: THREE.Group }>({
      items: MONUMENT_STYLES,
      concurrency: 1,
      yieldMs: 20,
      isAlive: () => alive,
      loadItem: async (style) => {
        const gltf = await loader.loadAsync(`/models/planet/monuments/monument_${style}.glb`);
        if (!alive) return null;
        loadedGroups.push(gltf.scene);
        return { style, scene: gltf.scene };
      },
      onResult: (res) => {
        if (!alive) return;
        setTemplates((prev) => ({ ...prev, [res.style]: res.scene }));
      },
    });

    return () => {
      alive = false;
      loadedGroups.forEach((g) => {
        g.traverse((obj) => {
          const m = obj as THREE.Mesh;
          if (!m.isMesh) return;
          m.geometry?.dispose();
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          mats.forEach((mt) => mt?.dispose?.());
        });
      });
    };
  }, [startLoading]);

  const discoveredSet = useMemo(() => new Set(discoveredIds), [discoveredIds]);
  const monumentLandmarks = useMemo(
    () => WORLD_DISCOVERY_LANDMARKS.filter((lm) => lm.monumentStyle !== 'none'),
    []
  );

  return (
    <group name="world-discovery-monuments">
      {monumentLandmarks.map((lm) => (
        <MonumentGroup
          key={lm.id}
          landmark={lm}
          discovered={discoveredSet.has(lm.id)}
          quality={quality}
          orbitGlobe={orbitGlobe}
          renderOriginRef={renderOriginRef}
          camWorld64Ref={camWorld64Ref}
          templateScene={lm.monumentStyle !== 'none' ? templates[lm.monumentStyle] : undefined}
        />
      ))}
    </group>
  );
};

