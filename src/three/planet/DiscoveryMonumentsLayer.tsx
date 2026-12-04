import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import type { GraphicsQuality } from '../../types/studio';
import { mergeStaticPieces, type StaticPieceSpec } from '../castles/CastlePbrMaterials';
import { WORLD_DISCOVERY_LANDMARKS, type WorldDiscoveryLandmark } from './planetDiscovery';
import { samplePlanetSurface } from './planetMath';

interface Props {
  quality: GraphicsQuality;
  orbitGlobe: boolean;
  discoveredIds: string[];
  renderOriginRef: React.MutableRefObject<THREE.Vector3>;
  camWorld64Ref: React.MutableRefObject<THREE.Vector3>;
}

const MONUMENT_VISIBLE_RADIUS_M = 340;

function MonumentGroup({
  landmark,
  discovered,
  quality,
  orbitGlobe,
  renderOriginRef,
  camWorld64Ref,
  mats,
}: {
  landmark: WorldDiscoveryLandmark;
  discovered: boolean;
  quality: GraphicsQuality;
  orbitGlobe: boolean;
  renderOriginRef: React.MutableRefObject<THREE.Vector3>;
  camWorld64Ref: React.MutableRefObject<THREE.Vector3>;
  mats: {
    stone: THREE.MeshStandardMaterial;
    gold: THREE.MeshStandardMaterial;
    fabric: THREE.MeshStandardMaterial;
    cyanGlow: THREE.MeshStandardMaterial;
    amberGlow: THREE.MeshStandardMaterial;
  };
}) {
  const groupRef = useRef<THREE.Group>(null);
  const auraRef = useRef<THREE.Mesh>(null);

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

  const geos = useMemo(() => {
    const st: StaticPieceSpec[] = [];
    const gd: StaticPieceSpec[] = [];
    const fb: StaticPieceSpec[] = [];
    const cy: StaticPieceSpec[] = [];
    const am: StaticPieceSpec[] = [];

    const addB = (
      arr: StaticPieceSpec[],
      w: number,
      h: number,
      d: number,
      x: number,
      y: number,
      z: number,
      ry = 0
    ) => arr.push({ geometry: new THREE.BoxGeometry(w, h, d), pos: [x, y, z], rot: [0, ry, 0] });
    const addC = (
      arr: StaticPieceSpec[],
      rt: number,
      rb: number,
      h: number,
      x: number,
      y: number,
      z: number
    ) => arr.push({ geometry: new THREE.CylinderGeometry(rt, rb, h, 10), pos: [x, y, z] });

    const style = landmark.monumentStyle;
    if (style === 'shrine' || style === 'monastery') {
      addC(st, 2.8, 3.1, 0.5, 0, 0.15, 0);
      for (const sx of [-1.4, 1.4]) {
        addB(st, 0.55, 3.6, 0.55, sx, 2.0, -1.2);
        addB(st, 0.55, 3.6, 0.55, sx, 2.0, 1.2);
      }
      addB(st, 3.8, 0.7, 3.2, 0, 4.1, 0);
      addB(gd, 1.2, 1.8, 0.7, 0, 1.2, 0);
      addB(cy, 0.45, 0.75, 0.45, 0, 2.55, 0);
      if (style === 'monastery') {
        addB(fb, 0.15, 2.6, 0.9, -1.8, 2.2, 0);
        addB(fb, 0.15, 2.6, 0.9, 1.8, 2.2, 0);
      }
    } else if (style === 'caravan') {
      addC(st, 2.2, 2.4, 0.35, -3.5, 0.1, 2.5);
      addC(st, 1.4, 1.5, 0.85, 3.6, 0.35, -1.8);
      for (const [tx, tz] of [[-2.6, -2.0], [2.4, 1.8]]) {
        addB(st, 0.2, 2.6, 0.2, tx - 1.5, 1.3, tz);
        addB(st, 0.2, 2.6, 0.2, tx + 1.5, 1.3, tz);
        addB(fb, 3.4, 0.22, 2.8, tx, 2.65, tz, 0.2);
      }
      addB(am, 0.7, 0.4, 0.7, 0, 0.35, 0);
    } else if (style === 'observatory') {
      addC(st, 3.2, 3.6, 3.4, 0, 1.6, 0);
      gd.push({ geometry: new THREE.SphereGeometry(2.6, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), pos: [0, 3.3, 0] });
      addB(gd, 0.32, 0.32, 3.2, 0, 4.5, 1.6);
      addB(cy, 0.5, 0.5, 0.5, 0, 6.2, 0);
    } else if (style === 'beacon') {
      addC(st, 1.8, 2.4, 6.2, 0, 3.0, 0);
      addB(gd, 2.4, 0.45, 2.4, 0, 6.2, 0);
      addC(am, 0.9, 0.9, 1.2, 0, 7.0, 0);
      addC(st, 1.5, 0.2, 1.2, 0, 8.2, 0);
    } else if (style === 'grotto') {
      for (const a of [0, 1.1, 2.2, 3.3, 4.4, 5.5]) {
        addB(st, 1.2, 2.4 + (a % 1.5), 1.0, Math.cos(a) * 2.5, 1.1, Math.sin(a) * 2.5, a);
      }
      addC(cy, 0.42, 0.75, 2.8, 0, 1.4, 0);
      addB(gd, 1.5, 0.45, 1.5, 0, 0.22, 0);
    } else {
      // 'cairn'
      addC(st, 1.9, 2.3, 1.2, 0, 0.5, 0);
      addC(st, 1.2, 1.6, 1.6, 0, 1.8, 0);
      addB(gd, 0.7, 1.4, 0.7, 0, 3.2, 0);
      addB(cy, 0.35, 0.5, 0.35, 0, 4.2, 0);
    }

    return {
      stoneGeo: st.length > 0 ? mergeStaticPieces(st) : null,
      goldGeo: gd.length > 0 ? mergeStaticPieces(gd) : null,
      fabricGeo: fb.length > 0 ? mergeStaticPieces(fb) : null,
      cyanGeo: cy.length > 0 ? mergeStaticPieces(cy) : null,
      amberGeo: am.length > 0 ? mergeStaticPieces(am) : null,
    };
  }, [landmark.monumentStyle]);

  useEffect(() => {
    return () => {
      geos.stoneGeo?.dispose();
      geos.goldGeo?.dispose();
      geos.fabricGeo?.dispose();
      geos.cyanGeo?.dispose();
      geos.amberGeo?.dispose();
    };
  }, [geos]);

  useFrame((state) => {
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

    if (auraRef.current) {
      auraRef.current.rotation.z = state.clock.elapsedTime * 0.9;
      auraRef.current.position.y = 5.4 + Math.sin(state.clock.elapsedTime * 1.9) * 0.22;
    }
  });

  const castShadow = quality === 'high' || quality === 'ultra';

  return (
    <group ref={groupRef} visible={false}>
      {geos.stoneGeo && (
        <mesh geometry={geos.stoneGeo} material={mats.stone} castShadow={castShadow} receiveShadow />
      )}
      {geos.goldGeo && <mesh geometry={geos.goldGeo} material={mats.gold} />}
      {geos.fabricGeo && <mesh geometry={geos.fabricGeo} material={mats.fabric} />}
      {geos.cyanGeo && <mesh geometry={geos.cyanGeo} material={mats.cyanGlow} />}
      {geos.amberGeo && <mesh geometry={geos.amberGeo} material={mats.amberGlow} />}
      <mesh ref={auraRef} position={[0, 5.4, 0]} rotation={[Math.PI * 0.5, 0, 0]}>
        <torusGeometry args={[1.15, 0.08, 8, 20]} />
        <meshStandardMaterial
          color={discovered ? '#f2c15a' : '#4ce6ff'}
          emissive={discovered ? '#e6a832' : '#26c2ff'}
          emissiveIntensity={discovered ? 0.95 : 1.8}
        />
      </mesh>
    </group>
  );
}

export const DiscoveryMonumentsLayer: React.FC<Props> = ({
  quality,
  orbitGlobe,
  discoveredIds,
  renderOriginRef,
  camWorld64Ref,
}) => {
  const mats = useMemo(() => {
    const stone = new THREE.MeshStandardMaterial({
      color: '#8f897e',
      roughness: 0.84,
      metalness: 0.05,
    });
    const gold = new THREE.MeshStandardMaterial({
      color: '#e5b953',
      roughness: 0.25,
      metalness: 0.88,
    });
    const fabric = new THREE.MeshStandardMaterial({
      color: '#8f2436',
      roughness: 0.82,
      side: THREE.DoubleSide,
    });
    const cyanGlow = new THREE.MeshStandardMaterial({
      color: '#7ef2ff',
      emissive: '#1cc8ff',
      emissiveIntensity: 1.9,
      roughness: 0.16,
    });
    const amberGlow = new THREE.MeshStandardMaterial({
      color: '#ffdf8c',
      emissive: '#ffa036',
      emissiveIntensity: 2.0,
      roughness: 0.2,
    });
    return { stone, gold, fabric, cyanGlow, amberGlow };
  }, []);

  useEffect(() => {
    return () => {
      Object.values(mats).forEach((m) => m.dispose());
    };
  }, [mats]);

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
          mats={mats}
        />
      ))}
    </group>
  );
};

