import React, { useEffect, useMemo, useState } from 'react';
import { Sparkles } from '@react-three/drei';
import * as THREE from 'three';
import type { GraphicsQuality } from '../../types/studio';
import { createConfiguredGltfLoader, runStaggeredQueue } from '../gltfLoader';
import { ROYAL_CASTLE_CENTER, ROYAL_HALL_FLOOR_Y } from './castleLayout';
import { mergeStaticPieces, type CastlePbrMaterialSet, type StaticPieceSpec } from './CastlePbrMaterials';

interface Props {
  quality: GraphicsQuality;
  startLoading?: boolean;
  mats: CastlePbrMaterialSet;
}

export const RoyalLuxuryCastle: React.FC<Props> = ({ quality, startLoading = true, mats }) => {
  const rc = ROYAL_CASTLE_CENTER;
  const ry = rc.y;
  const hallFloorRelY = ROYAL_HALL_FLOOR_Y - ry;
  const shadow = quality !== 'low';

  const geos = useMemo(() => {
    const marblePieces: StaticPieceSpec[] = [];
    const marbleFloorPieces: StaticPieceSpec[] = [];
    const ashlarPieces: StaticPieceSpec[] = [];
    const slatePieces: StaticPieceSpec[] = [];
    const goldPieces: StaticPieceSpec[] = [];
    const velvetPieces: StaticPieceSpec[] = [];
    const stainedPieces: StaticPieceSpec[] = [];
    const hedgePieces: StaticPieceSpec[] = [];
    const waterVeilPieces: StaticPieceSpec[] = [];

    const addTower = (px: number, pz: number, radius: number, height: number, spireH: number) => {
      ashlarPieces.push({ geometry: new THREE.CylinderGeometry(radius * 0.96, radius * 1.06, height, 8), pos: [px, height * 0.5, pz] });
      marblePieces.push(
        { geometry: new THREE.CylinderGeometry(radius * 1.04, radius * 1.04, 0.42, 8), pos: [px, height * 0.55, pz] },
        { geometry: new THREE.CylinderGeometry(radius * 1.18, radius * 1.02, 0.95, 8), pos: [px, height + 0.35, pz] }
      );
      goldPieces.push(
        { geometry: new THREE.CylinderGeometry(radius * 1.12, radius * 1.16, 0.16, 12), pos: [px, height + 0.88, pz] },
        { geometry: new THREE.ConeGeometry(0.14, 1.9, 6), pos: [px, height + 0.9 + spireH + 0.85, pz] }
      );
      slatePieces.push({
        geometry: new THREE.ConeGeometry(radius * 1.24, spireH, 8),
        pos: [px, height + 0.9 + spireH * 0.5, pz],
      });
      stainedPieces.push({
        geometry: new THREE.PlaneGeometry(0.42, 1.55),
        pos: [px - radius * 0.96, height * 0.72, pz],
        rot: [0, -Math.PI / 2, 0],
      });
    };

    // 1. Courtyard Marble Promenade & Entry Steps
    marbleFloorPieces.push({ geometry: new THREE.BoxGeometry(40.5, 0.14, 29.0), pos: [2.0, -0.04, 0] });
    marblePieces.push(
      { geometry: new THREE.BoxGeometry(1.6, 0.12, 10.6), pos: [-18.8, -0.09, 0] },
      { geometry: new THREE.BoxGeometry(1.6, 0.12, 10.6), pos: [-18.15, -0.04, 0] }
    );

    // Gatehouse Towers & Span
    addTower(-16.0, -5.1, 2.15, 11.8, 6.6);
    addTower(-16.0, 5.1, 2.15, 11.8, 6.6);
    ashlarPieces.push({ geometry: new THREE.BoxGeometry(2.9, 2.8, 7.6), pos: [-16.0, 7.6, 0] });
    marblePieces.push({ geometry: new THREE.BoxGeometry(3.35, 0.55, 8.2), pos: [-16.0, 9.15, 0] });
    goldPieces.push({ geometry: new THREE.CylinderGeometry(0.92, 0.92, 0.18, 12), pos: [-17.52, 7.65, 0], rot: [0, 0, Math.PI / 2] });
    velvetPieces.push({ geometry: new THREE.CircleGeometry(0.64, 12), pos: [-17.64, 7.65, 0], rot: [0, -Math.PI / 2, 0] });

    // 2. Corner Towers & Perimeter Curtain Walls
    for (const [tx, tz, th, sp] of [
      [-14.5, -13.8, 13.5, 7.2],
      [-14.5, 13.8, 13.5, 7.2],
      [19.0, -13.8, 15.2, 7.8],
      [19.0, 13.8, 15.2, 7.8],
    ]) {
      addTower(tx, tz, 2.45, th, sp);
    }

    for (const wz of [-14.2, 14.2]) {
      ashlarPieces.push({ geometry: new THREE.BoxGeometry(32.5, 7.6, 1.35), pos: [2.0, 3.8, wz] });
      marblePieces.push({ geometry: new THREE.BoxGeometry(33.0, 0.35, 1.65), pos: [2.0, 7.75, wz] });
      for (const mx of [-12, -8, -4, 0, 4, 8, 12]) {
        ashlarPieces.push({ geometry: new THREE.BoxGeometry(1.65, 0.95, 1.4), pos: [2.0 + mx, 8.35, wz] });
      }
    }
    for (const fz of [-9.6, 9.6]) {
      ashlarPieces.push({ geometry: new THREE.BoxGeometry(1.45, 7.2, 6.4), pos: [-15.5, 3.6, fz] });
    }

    // 3. 3-Tier Royal Marble Fountain Water Veils (hero stone fountain loaded from royal_fountain_hero.glb)
    waterVeilPieces.push(
      { geometry: new THREE.CylinderGeometry(0.88, 1.35, 1.0, 14, 1, true), pos: [-5.2, 1.85, 0] },
      { geometry: new THREE.CylinderGeometry(1.38, 1.95, 0.75, 14, 1, true), pos: [-5.2, 0.98, 0] }
    );

    // Plaza Statue Plinths + Floral Parterres
    for (const [px, pz, ph] of [
      [-10.8, -6.8, 1.1],
      [-10.8, 6.8, 1.1],
      [1.2, -7.8, 0.8],
      [1.2, 7.8, 0.8],
    ]) {
      marblePieces.push({ geometry: new THREE.BoxGeometry(1.75, ph, 1.75), pos: [px, ph * 0.5, pz] });
      goldPieces.push({ geometry: new THREE.BoxGeometry(1.86, 0.1, 1.86), pos: [px, ph * 0.98, pz] });
    }
    for (const [bx, bz] of [
      [-9.5, -10.6],
      [-9.5, 10.6],
      [-0.5, -10.6],
      [-0.5, 10.6],
    ]) {
      marblePieces.push({ geometry: new THREE.BoxGeometry(4.4, 0.28, 3.2), pos: [bx, 0.14, bz] });
      hedgePieces.push({ geometry: new THREE.BoxGeometry(3.9, 0.1, 2.7), pos: [bx, 0.29, bz] });
    }

    // 4. Enterable Vaulted Royal Throne Gallery (origin offset +13.6)
    const hx = 13.6;
    const hf = hallFloorRelY;
    marblePieces.push(
      { geometry: new THREE.BoxGeometry(14.2, hf, 21.6), pos: [hx, hf * 0.5, 0] },
      { geometry: new THREE.BoxGeometry(1.1, hf * 0.7, 7.6), pos: [hx - 7.35, hf * 0.35, 0] },
      { geometry: new THREE.BoxGeometry(1.55, 3.6, 7.2), pos: [hx - 6.8, hf + 8.6, 0] },
      // Throne Dais
      { geometry: new THREE.BoxGeometry(3.4, 0.32, 5.2), pos: [hx + 4.4, hf + 0.16, 0] },
      { geometry: new THREE.BoxGeometry(2.1, 0.24, 3.4), pos: [hx + 4.85, hf + 0.4, 0] }
    );
    const hallFloorGeo = mergeStaticPieces([
      { geometry: new THREE.PlaneGeometry(13.4, 20.6), pos: [hx, hf + 0.015, 0], rot: [-Math.PI / 2, 0, 0] },
    ]);
    goldPieces.push(
      { geometry: new THREE.PlaneGeometry(12.4, 3.45), pos: [hx - 0.4, hf + 0.025, 0], rot: [-Math.PI / 2, 0, 0] },
      { geometry: new THREE.RingGeometry(2.38, 2.65, 24), pos: [hx + 6.12, hf + 6.4, 0], rot: [0, -Math.PI / 2, 0] }
    );
    velvetPieces.push(
      { geometry: new THREE.PlaneGeometry(12.2, 3.2), pos: [hx - 0.4, hf + 0.03, 0], rot: [-Math.PI / 2, 0, 0] }
    );
    for (const rx of [-4.2, 0.0, 4.2]) {
      goldPieces.push({ geometry: new THREE.BoxGeometry(0.45, 0.65, 20.6), pos: [hx + rx, hf + 10.1, 0] });
    }
    ashlarPieces.push(
      { geometry: new THREE.BoxGeometry(1.4, 10.4, 6.8), pos: [hx - 6.8, hf + 5.2, -6.8] },
      { geometry: new THREE.BoxGeometry(1.4, 10.4, 6.8), pos: [hx - 6.8, hf + 5.2, 6.8] },
      { geometry: new THREE.CylinderGeometry(0.1, 10.8, 4.6, 4), pos: [hx - 6.8, hf + 12.2, 0] },
      { geometry: new THREE.BoxGeometry(13.8, 10.4, 1.1), pos: [hx, hf + 5.2, -10.4] },
      { geometry: new THREE.BoxGeometry(13.8, 10.4, 1.1), pos: [hx, hf + 5.2, 10.4] },
      { geometry: new THREE.BoxGeometry(1.35, 10.4, 21.0), pos: [hx + 6.8, hf + 5.2, 0] }
    );
    for (const sz of [-10.4, 10.4]) {
      for (const wx of [-4.0, 0.0, 4.0]) {
        stainedPieces.push({
          geometry: new THREE.PlaneGeometry(1.6, 4.6),
          pos: [hx + wx, hf + 5.8, sz > 0 ? sz - 0.58 : sz + 0.58],
          rot: [0, sz > 0 ? Math.PI : 0, 0],
        });
      }
    }
    stainedPieces.push({
      geometry: new THREE.CircleGeometry(2.45, 24),
      pos: [hx + 6.08, hf + 6.4, 0],
      rot: [0, -Math.PI / 2, 0],
    });
    slatePieces.push({ geometry: new THREE.BoxGeometry(15.0, 1.2, 22.4), pos: [hx, hf + 11.4, 0] });

    // 5. Royal Stables North Wing (local x=-6..+6, z=-22..-14.8, open courtyard overhang)
    marbleFloorPieces.push({ geometry: new THREE.BoxGeometry(12.6, 0.14, 7.6), pos: [-1.0, -0.02, -18.4] });
    ashlarPieces.push(
      { geometry: new THREE.BoxGeometry(12.8, 3.8, 0.8), pos: [-1.0, 1.9, -22.2] },
      { geometry: new THREE.BoxGeometry(0.8, 3.8, 7.6), pos: [-7.2, 1.9, -18.4] },
      { geometry: new THREE.BoxGeometry(0.8, 3.8, 7.6), pos: [5.2, 1.9, -18.4] }
    );
    slatePieces.push({ geometry: new THREE.BoxGeometry(13.6, 0.55, 8.6), pos: [-1.0, 4.15, -18.4] });
    marblePieces.push({ geometry: new THREE.BoxGeometry(2.6, 0.65, 1.1), pos: [-1.0, 0.32, -16.8] }); // Water trough

    // 6. East Royal Gardens Gazebo Pavilion & Reflection Basin (local x=23..33, z=-9..+9)
    marbleFloorPieces.push({ geometry: new THREE.BoxGeometry(11.0, 0.14, 18.0), pos: [27.5, -0.02, 0] });
    marblePieces.push(
      { geometry: new THREE.CylinderGeometry(3.2, 3.4, 0.35, 8), pos: [28.0, 0.18, -4.5] },
      { geometry: new THREE.CylinderGeometry(3.8, 4.0, 0.42, 16), pos: [27.5, 0.2, 4.6] }
    );
    for (let ga = 0; ga < 6; ga++) {
      const th = (ga / 6) * Math.PI * 2;
      marblePieces.push({
        geometry: new THREE.CylinderGeometry(0.18, 0.2, 3.2, 8),
        pos: [28.0 + Math.cos(th) * 2.7, 1.75, -4.5 + Math.sin(th) * 2.7],
      });
    }
    slatePieces.push({ geometry: new THREE.ConeGeometry(3.5, 2.2, 8), pos: [28.0, 4.4, -4.5] });
    goldPieces.push({ geometry: new THREE.SphereGeometry(0.26, 8, 8), pos: [28.0, 5.65, -4.5] });
    hedgePieces.push(
      { geometry: new THREE.BoxGeometry(1.1, 0.9, 6.2), pos: [23.2, 0.45, -5.2] },
      { geometry: new THREE.BoxGeometry(1.1, 0.9, 6.2), pos: [23.2, 0.45, 5.2] }
    );
    waterVeilPieces.push({ geometry: new THREE.CircleGeometry(3.55, 16), pos: [27.5, 0.38, 4.6], rot: [-Math.PI / 2, 0, 0] });

    return {
      marble: mergeStaticPieces(marblePieces),
      marbleFloor: mergeStaticPieces(marbleFloorPieces),
      ashlar: mergeStaticPieces(ashlarPieces),
      slate: mergeStaticPieces(slatePieces),
      hallFloor: hallFloorGeo,
      gold: mergeStaticPieces(goldPieces),
      velvet: mergeStaticPieces(velvetPieces),
      stained: mergeStaticPieces(stainedPieces),
      hedge: mergeStaticPieces(hedgePieces),
      waterVeil: mergeStaticPieces(waterVeilPieces),
    };
  }, [hallFloorRelY]);

  const [royalGlbs, setRoyalGlbs] = useState<{
    fountain?: THREE.Group;
    throne?: THREE.Group;
    hedge?: THREE.Group;
  }>({});

  useEffect(() => {
    if (!startLoading) return;
    let alive = true;
    const loader = createConfiguredGltfLoader();
    const loaded: THREE.Group[] = [];
    const items: Array<{ key: 'fountain' | 'throne' | 'hedge'; url: string }> = [
      { key: 'fountain', url: '/models/castles/royal_fountain_hero.glb' },
      { key: 'throne', url: '/models/castles/sovereign_throne.glb' },
      { key: 'hedge', url: '/models/castles/royal_topiary_hedge.glb' },
    ];
    void runStaggeredQueue<
      { key: 'fountain' | 'throne' | 'hedge'; url: string },
      { key: 'fountain' | 'throne' | 'hedge'; scene: THREE.Group }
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
        setRoyalGlbs((prev) => ({ ...prev, [res.key]: res.scene }));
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

  useEffect(() => {
    return () => {
      Object.values(geos).forEach((g) => g.dispose());
    };
  }, [geos]);

  return (
    <group name="RoyalLuxuryCastle_Sunspire" position={[rc.x, ry, rc.z]}>
      <mesh geometry={geos.marbleFloor} material={mats.marbleFloor} receiveShadow />
      <mesh geometry={geos.marble} material={mats.marbleWall} castShadow={shadow} receiveShadow />
      <mesh geometry={geos.ashlar} material={mats.ashlarWall} castShadow={shadow} receiveShadow />
      <mesh geometry={geos.slate} material={mats.slateRoof} castShadow={shadow} />
      <mesh geometry={geos.hallFloor} material={mats.hallTileFloor} receiveShadow />
      <mesh geometry={geos.gold} material={mats.goldTrim} />
      <mesh geometry={geos.velvet} material={mats.sapphireVelvet} />
      <mesh geometry={geos.stained}>
        <meshStandardMaterial color="#6cd8ff" emissive="#4298ff" emissiveIntensity={1.25} />
      </mesh>
      <mesh geometry={geos.hedge} material={mats.gardenFoliage} receiveShadow />
      <mesh geometry={geos.waterVeil}>
        <meshStandardMaterial color="#8be4ff" transparent opacity={0.34} roughness={0.08} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      {royalGlbs.fountain && (
        <primitive object={royalGlbs.fountain} position={[-5.2, 0.0, 0.0]} scale={[0.78, 0.78, 0.78]} />
      )}
      {royalGlbs.throne && (
        <primitive
          object={royalGlbs.throne}
          position={[13.6 + 5.05, hallFloorRelY + 0.52, 0.0]}
          rotation={[0, -Math.PI * 0.5, 0]}
          scale={[0.88, 0.88, 0.88]}
        />
      )}
      {royalGlbs.hedge && (
        <>
          <primitive object={royalGlbs.hedge.clone(true)} position={[23.2, 0.0, -5.2]} rotation={[0, Math.PI * 0.5, 0]} scale={[2.2, 0.82, 0.85]} />
          <primitive object={royalGlbs.hedge.clone(true)} position={[23.2, 0.0, 5.2]} rotation={[0, Math.PI * 0.5, 0]} scale={[2.2, 0.82, 0.85]} />
        </>
      )}
      <Sparkles count={quality === 'low' ? 14 : 36} position={[-5.2, 2.2, 0]} scale={[3.4, 2.2, 3.4]} size={3.0} speed={0.9} color="#e2f7ff" />
    </group>
  );
};
