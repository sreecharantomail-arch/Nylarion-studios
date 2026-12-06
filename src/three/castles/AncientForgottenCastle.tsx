import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Sparkles } from '@react-three/drei';
import * as THREE from 'three';
import type { GraphicsQuality } from '../../types/studio';
import { createConfiguredGltfLoader, runStaggeredQueue } from '../gltfLoader';
import {
  ANCIENT_BRIDGE_Z_MAX,
  ANCIENT_BRIDGE_Z_MIN,
  ANCIENT_CASTLE_CENTER,
  sampleBridgeDeckY,
} from './castleLayout';
import { mergeStaticPieces, type CastlePbrMaterialSet, type StaticPieceSpec } from './CastlePbrMaterials';

interface Props {
  quality: GraphicsQuality;
  startLoading?: boolean;
  paused?: boolean;
  mats: CastlePbrMaterialSet;
}

const BRIDGE_SEGMENTS = 10;

export const AncientForgottenCastle: React.FC<Props> = ({ quality, startLoading = true, paused = false, mats }) => {
  const ac = ANCIENT_CASTLE_CENTER;
  const relicRef = useRef<THREE.Mesh>(null);
  const shadow = quality !== 'low';

  const geos = useMemo(() => {
    const mossPieces: StaticPieceSpec[] = [];
    const ashlarPieces: StaticPieceSpec[] = [];
    const redBrickPieces: StaticPieceSpec[] = [];
    const ivyPieces: StaticPieceSpec[] = [];

    // 1. Ruined Stone Arch Bridge spanning Z in [-98.5 .. -88.5]
    const stepZ = (ANCIENT_BRIDGE_Z_MAX - ANCIENT_BRIDGE_Z_MIN) / BRIDGE_SEGMENTS;
    for (let i = 0; i < BRIDGE_SEGMENTS; i++) {
      const z0 = ANCIENT_BRIDGE_Z_MIN + (i + 0.5) * stepZ;
      const yDeck = sampleBridgeDeckY(z0);
      const brokenLeft = i === 3 || i === 7;
      const brokenRight = i === 5 || i === 8;
      mossPieces.push({
        geometry: new THREE.BoxGeometry(5.5, 0.48, stepZ + 0.16),
        pos: [0, yDeck - 0.24, z0],
      });
      ashlarPieces.push(
        {
          geometry: new THREE.BoxGeometry(0.42, brokenLeft ? 0.48 : 1.12, stepZ * 0.92),
          pos: [-2.62, yDeck + (brokenLeft ? 0.24 : 0.56), z0],
        },
        {
          geometry: new THREE.BoxGeometry(0.42, brokenRight ? 0.52 : 1.12, stepZ * 0.92),
          pos: [2.62, yDeck + (brokenRight ? 0.28 : 0.56), z0],
        }
      );
    }

    for (const pzOff of [-4.2, 0.0, 4.2]) {
      redBrickPieces.push({ geometry: new THREE.BoxGeometry(5.1, 4.6, 1.35), pos: [0, -0.85, -93.5 + pzOff] });
    }
    for (const sideX of [-2.82, 2.82]) {
      ivyPieces.push({
        geometry: new THREE.PlaneGeometry(7.6, 1.4),
        pos: [sideX, 0.85, -93.5],
        rot: [0, sideX > 0 ? Math.PI * 0.5 : -Math.PI * 0.5, 0],
      });
    }

    // 2. Overgrown Citadel Courtyard Slabs (world space offset ac)
    mossPieces.push({ geometry: new THREE.PlaneGeometry(42.0, 34.0), pos: [ac.x, ac.y - 0.02, ac.z], rot: [-Math.PI / 2, 0, 0] });
    redBrickPieces.push({ geometry: new THREE.PlaneGeometry(6.2, 29.0), pos: [ac.x, ac.y + 0.01, ac.z - 1.5], rot: [-Math.PI / 2, 0, 0] });

    // 3. Mysterious Crypt Vault Ribs (set back into northern sanctum alcove)
    for (const rz of [-4.5, 0.0, 4.5]) {
      const zW = ac.z - 15.0 + rz;
      redBrickPieces.push(
        { geometry: new THREE.BoxGeometry(1.35, 7.2, 1.35), pos: [ac.x - 5.2, ac.y + 3.6, zW] },
        { geometry: new THREE.BoxGeometry(1.35, 7.2, 1.35), pos: [ac.x + 5.2, ac.y + 3.6, zW] }
      );
      if (rz !== 0) {
        mossPieces.push({ geometry: new THREE.BoxGeometry(11.6, 1.15, 1.25), pos: [ac.x, ac.y + 7.45, zW] });
      }
    }

    // 4. Stage 5 Harmony: Crypt Descend Threshold Monument & Stele Plinths
    mossPieces.push(
      { geometry: new THREE.BoxGeometry(4.4, 0.35, 4.4), pos: [ac.x + 11.2, ac.y + 0.16, ac.z - 8.5] },
      { geometry: new THREE.BoxGeometry(0.65, 2.8, 3.8), pos: [ac.x + 13.0, ac.y + 1.4, ac.z - 8.5] }
    );
    redBrickPieces.push(
      { geometry: new THREE.BoxGeometry(0.65, 2.8, 3.8), pos: [ac.x + 9.4, ac.y + 1.4, ac.z - 8.5] },
      { geometry: new THREE.BoxGeometry(4.3, 0.85, 3.8), pos: [ac.x + 11.2, ac.y + 3.0, ac.z - 8.5] }
    );

    return {
      moss: mergeStaticPieces(mossPieces),
      ashlar: mergeStaticPieces(ashlarPieces),
      redBrick: mergeStaticPieces(redBrickPieces),
      ivy: mergeStaticPieces(ivyPieces),
    };
  }, [ac.x, ac.y, ac.z]);

  const [ancientGlbs, setAncientGlbs] = useState<{
    stele?: THREE.Group;
    sarcophagus?: THREE.Group;
    throne?: THREE.Group;
  }>({});

  useEffect(() => {
    if (!startLoading) return;
    let alive = true;
    const loader = createConfiguredGltfLoader();
    const loaded: THREE.Group[] = [];
    const items: Array<{ key: 'stele' | 'sarcophagus' | 'throne'; url: string }> = [
      { key: 'stele', url: '/models/castles/keep_rune_stele.glb' },
      { key: 'sarcophagus', url: '/models/castles/keep_sarcophagus.glb' },
      { key: 'throne', url: '/models/castles/keep_obsidian_throne.glb' },
    ];
    void runStaggeredQueue<
      { key: 'stele' | 'sarcophagus' | 'throne'; url: string },
      { key: 'stele' | 'sarcophagus' | 'throne'; scene: THREE.Group }
    >({
      items,
      concurrency: 1,
      yieldMs: 18,
      isAlive: () => alive,
      loadItem: async (item) => {
        const gltf = await loader.loadAsync(item.url);
        if (!alive) return null;
        loaded.push(gltf.scene);
        return { key: item.key, scene: gltf.scene };
      },
      onResult: (res) => {
        if (!alive) return;
        setAncientGlbs((prev) => ({ ...prev, [res.key]: res.scene }));
      },
    });
    return () => {
      alive = false;
      loaded.forEach((g) => {
        g.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh) return;
          m.geometry?.dispose();
          const ms = Array.isArray(m.material) ? m.material : [m.material];
          ms.forEach((mt) => mt?.dispose?.());
        });
      });
    };
  }, [startLoading]);

  const graves = useMemo(
    () => [
      [-16.5, -13.0, 0.14, 0.72],
      [-13.2, -14.2, -0.16, 0.68],
      [-15.8, 12.6, 0.11, 0.7],
      [11.2, -8.5, 0.0, 0.85],
    ] as Array<[number, number, number, number]>,
    []
  );

  useEffect(() => {
    return () => {
      Object.values(geos).forEach((g) => g.dispose());
    };
  }, [geos]);

  useFrame((state) => {
    if (paused || !relicRef.current) return;
    const t = state.clock.elapsedTime;
    relicRef.current.rotation.y = t * 0.65;
    relicRef.current.position.y = ac.y + 2.15 + Math.sin(t * 1.8) * 0.14;
  });

  return (
    <group name="AncientForgottenCastle_MistKeep">
      <mesh geometry={geos.moss} material={mats.ancientBrickMoss} castShadow={shadow} receiveShadow />
      <mesh geometry={geos.ashlar} material={mats.ashlarWall} castShadow={shadow} />
      <mesh geometry={geos.redBrick} material={mats.ancientBrickRed} castShadow={shadow} receiveShadow />
      <mesh geometry={geos.ivy} material={mats.ivyDrape} />

      {ancientGlbs.stele &&
        graves.map(([gx, gz, tilt, sc], i) => (
          <primitive
            key={`stele_${i}`}
            object={ancientGlbs.stele!.clone(true)}
            position={[ac.x + gx, ac.y, ac.z + gz]}
            rotation={[0, tilt, tilt * 0.3]}
            scale={[sc, sc, sc]}
          />
        ))}
      {ancientGlbs.sarcophagus && (
        <>
          <primitive object={ancientGlbs.sarcophagus.clone(true)} position={[ac.x - 10.5, ac.y, ac.z - 8.5]} scale={[0.92, 0.92, 0.92]} />
          <primitive object={ancientGlbs.sarcophagus.clone(true)} position={[ac.x - 10.5, ac.y, ac.z + 8.5]} scale={[0.92, 0.92, 0.92]} />
        </>
      )}
      {ancientGlbs.throne && (
        <primitive object={ancientGlbs.throne} position={[ac.x, ac.y + 0.02, ac.z - 15.8]} scale={[0.95, 0.95, 0.95]} />
      )}

      <Sparkles count={quality === 'low' ? 18 : 42} position={[0, -0.35, -93.5]} scale={[18, 2.4, 8]} size={4.0} speed={0.42} color="#a8e2ff" opacity={0.55} />
      <Sparkles count={quality === 'low' ? 16 : 40} position={[ac.x, ac.y + 2.0, ac.z - 11.0]} scale={[10, 4.2, 9]} size={3.4} speed={0.55} color="#5ee7ff" opacity={0.78} />

      <mesh ref={relicRef} position={[ac.x, ac.y + 2.15, ac.z - 11.8]}>
        <octahedronGeometry args={[0.42, 0]} />
        <meshStandardMaterial color="#7af0ff" emissive="#22b8f5" emissiveIntensity={1.65} roughness={0.14} metalness={0.5} />
      </mesh>
    </group>
  );
};
