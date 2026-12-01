import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import type { ChapterId, GraphicsQuality } from '../types/studio';
import { REALM_MARKERS, sampleTerrainY, type RealmMarker } from './chapters/chapterConfigs';
import { getTrailCenterX, type ForestLayout } from './forest/forestTerrain';
import { ForestTerrainMesh } from './forest/ForestTerrainMesh';
import { ForestAssets } from './forest/ForestAssets';
import { WaterSystem } from './forest/WaterSystem';
import { ForestAtmosphere } from './forest/ForestAtmosphere';

interface Props {
  quality: GraphicsQuality;
  layout: ForestLayout;
  activeChapter: ChapterId;
  skyTopColor: string;
  heroReady?: boolean;
  paused?: boolean;
  selectedMarkerId: string | null;
  onSelectMarker: (marker: RealmMarker) => void;
}

export const RealmEnvironment: React.FC<Props> = ({
  quality,
  layout,
  activeChapter,
  skyTopColor,
  heroReady = true,
  paused = false,
  selectedMarkerId,
  onSelectMarker,
}) => {
  const spireMeshRef = useRef<THREE.InstancedMesh>(null);
  const windowMeshRef = useRef<THREE.InstancedMesh>(null);
  const pulseRef = useRef<THREE.Mesh>(null);

  // Ancient Citadel Spires & Glowing Golden Windows framing distant Chapter 5 skyline beyond archway
  const cityBuildings = useMemo(() => {
    const items: Array<{ x: number; y: number; z: number; w: number; h: number }> = [];
    for (let i = 0; i < 8; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const tier = Math.floor(i / 2);
      const x = side * (11.5 + (tier % 3) * 4.2);
      const z = -78 - tier * 5.2;
      const y = sampleTerrainY(x, z);
      items.push({ x, y, z, w: 2.0 + (tier % 2) * 0.65, h: 12 + (tier % 4) * 4.5 });
    }
    const citadelCoords: Array<[number, number, number, number]> = [
      [0, -100, 5.8, 28],
      [-8.5, -96, 3.4, 19],
      [8.5, -96, 3.4, 19],
      [-14.5, -91, 2.6, 15],
      [14.5, -91, 2.6, 15],
    ];
    for (const [x, z, w, h] of citadelCoords) {
      items.push({ x, y: sampleTerrainY(x, z), z, w, h });
    }
    return items;
  }, []);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    if (spireMeshRef.current && windowMeshRef.current) {
      cityBuildings.forEach((b, i) => {
        dummy.position.set(b.x, b.y + b.h * 0.5 - 0.5, b.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(b.w, b.h, b.w);
        dummy.updateMatrix();
        spireMeshRef.current!.setMatrixAt(i, dummy.matrix);

        dummy.position.set(b.x, b.y + b.h * 0.62, b.z + b.w * 0.52);
        dummy.scale.set(b.w * 0.34, b.h * 0.22, 0.2);
        dummy.updateMatrix();
        windowMeshRef.current!.setMatrixAt(i, dummy.matrix);
      });
      spireMeshRef.current.instanceMatrix.needsUpdate = true;
      windowMeshRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [cityBuildings]);

  useFrame(({ clock }) => {
    if (pulseRef.current && !paused) {
      pulseRef.current.rotation.z = clock.elapsedTime * 0.15;
    }
  });

  const entranceX = getTrailCenterX(26);
  const entranceY = sampleTerrainY(entranceX, 26) + 0.04;

  return (
    <group name="NylarionEnchantedForestWorld">
      {/* Poly Haven PBR Multi-Splat Continuous Forest Terrain */}
      <ForestTerrainMesh quality={quality} />

      {/* Poly Haven HDR Environment Lighting, Sky Dome, Sunbeams & Motes */}
      <ForestAtmosphere quality={quality} paused={paused} skyTopColor={skyTopColor} />

      {/* Dedicated Waterfall Cascade, Plunge Pool, Flowing Brook & Wet Crossing Stones */}
      <WaterSystem quality={quality} paused={paused} />

      {/* 25 Instanced Poly Haven Trees, Ferns, Grasses, Flowers, Moss Rocks, Cliffs & Ruins */}
      <ForestAssets layout={layout} quality={quality} startLoading={heroReady} paused={paused} />

      {/* Area 1 Forest Entrance Celestial Monolith Ring */}
      <group position={[entranceX, entranceY, 26]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <ringGeometry args={[2.1, 2.5, 48]} />
          <meshStandardMaterial color="#e2b857" emissive="#e2b857" emissiveIntensity={0.65} roughness={0.25} metalness={0.8} />
        </mesh>
        <mesh ref={pulseRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
          <ringGeometry args={[3.1, 3.22, 48]} />
          <meshStandardMaterial color="#00e8ff" emissive="#00e8ff" emissiveIntensity={0.95} />
        </mesh>
      </group>

      {/* Area 5 Citadel Spires & Glowing Golden Windows */}
      <instancedMesh ref={spireMeshRef} args={[undefined, undefined, cityBuildings.length]} castShadow={quality !== 'low'}>
        <cylinderGeometry args={[0.38, 0.65, 1, 8]} />
        <meshStandardMaterial color="#182b56" roughness={0.42} metalness={0.55} />
      </instancedMesh>
      <instancedMesh ref={windowMeshRef} args={[undefined, undefined, cityBuildings.length]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#ffd580" emissive="#ffb938" emissiveIntensity={2.0} />
      </instancedMesh>

      {/* Area 5 Sanctuary Stone Archway */}
      <group position={[0, sampleTerrainY(0, -68), -68]}>
        <mesh position={[-4.5, 4.5, 0]} castShadow={quality !== 'low'}>
          <boxGeometry args={[1.4, 9, 1.6]} />
          <meshStandardMaterial color="#1b2c52" metalness={0.42} roughness={0.45} />
        </mesh>
        <mesh position={[4.5, 4.5, 0]} castShadow={quality !== 'low'}>
          <boxGeometry args={[1.4, 9, 1.6]} />
          <meshStandardMaterial color="#1b2c52" metalness={0.42} roughness={0.45} />
        </mesh>
        <mesh position={[0, 9.2, 0]}>
          <boxGeometry args={[11.2, 1.3, 1.8]} />
          <meshStandardMaterial color="#273c6d" metalness={0.55} roughness={0.38} />
        </mesh>
        <pointLight position={[0, 7.6, 1.2]} color="#00e8ff" intensity={4.8} distance={24} decay={2} />
      </group>

      {/* Interactive Studio Waystones & Kingdom Citadel Beacons */}
      {REALM_MARKERS.map((marker) => {
        const isSelected = selectedMarkerId === marker.id;
        const showLabel = isSelected || marker.chapter === activeChapter;
        return (
          <group key={marker.id} position={marker.position}>
            <mesh
              onClick={(e) => {
                e.stopPropagation();
                onSelectMarker(marker);
              }}
              onPointerOver={() => {
                document.body.style.cursor = 'pointer';
              }}
              onPointerOut={() => {
                document.body.style.cursor = 'auto';
              }}
            >
              <octahedronGeometry args={[isSelected ? 0.58 : 0.42, 0]} />
              <meshStandardMaterial
                color={isSelected ? '#f7d889' : '#00e8ff'}
                emissive={isSelected ? '#f7d889' : '#00e8ff'}
                emissiveIntensity={isSelected ? 2.2 : 1.35}
                roughness={0.18}
                metalness={0.7}
              />
            </mesh>
            {showLabel && (
              <Html position={[0, 0.85, 0]} center zIndexRange={[10, 0]}>
                <button
                  type="button"
                  onClick={() => onSelectMarker(marker)}
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-sub font-bold tracking-wider uppercase whitespace-nowrap border transition backdrop-blur-md ${
                    isSelected
                      ? 'bg-gold text-obsidian border-gold-bright shadow-gold'
                      : 'bg-midnight/90 text-cyan-mist border-cyan-electric/50 hover:border-gold hover:text-gold'
                  }`}
                >
                  {marker.label}
                </button>
              </Html>
            )}
          </group>
        );
      })}
    </group>
  );
};
