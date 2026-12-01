import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html, Sparkles } from '@react-three/drei';
import * as THREE from 'three';
import type { GraphicsQuality } from '../types/studio';
import { REALM_MARKERS, sampleTerrainY, type RealmMarker } from './chapters/chapterConfigs';

interface Props {
  quality: GraphicsQuality;
  selectedMarkerId: string | null;
  onSelectMarker: (marker: RealmMarker) => void;
}

export const RealmEnvironment: React.FC<Props> = ({
  quality,
  selectedMarkerId,
  onSelectMarker,
}) => {
  const trunkMeshRef = useRef<THREE.InstancedMesh>(null);
  const canopyMeshRef = useRef<THREE.InstancedMesh>(null);
  const spireMeshRef = useRef<THREE.InstancedMesh>(null);
  const windowMeshRef = useRef<THREE.InstancedMesh>(null);

  // Sculpted continuous realm terrain mesh spanning Chapters 1 -> 5
  const terrainGeo = useMemo(() => {
    const segX = quality === 'low' ? 32 : 56;
    const segZ = quality === 'low' ? 72 : 120;
    const geo = new THREE.PlaneGeometry(68, 156, segX, segZ);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i) - 34; // Center span from +44 to -112
      pos.setZ(i, z);
      const y = sampleTerrainY(x, z);
      pos.setY(i, y);

      // Subtle path shading: sapphire-obsidian path center, darker moss-slate hills
      const pathFactor = Math.exp(-(x * x) / 16);
      colors[i * 3] = 0.03 + pathFactor * 0.05;
      colors[i * 3 + 1] = 0.06 + pathFactor * 0.11;
      colors[i * 3 + 2] = 0.14 + pathFactor * 0.24;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
  }, [quality]);

  // Instanced Forest Trees across Chapters 2 & 3 (low draw call budget!)
  const treeTransforms = useMemo(() => {
    const count = quality === 'low' ? 36 : quality === 'medium' ? 68 : 104;
    const items: Array<{ x: number; y: number; z: number; scale: number; rot: number }> = [];
    let seed = 42;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const x = side * (5.2 + rand() * 20);
      const z = 14 - rand() * 52; // Chapters 2 & 3
      const y = sampleTerrainY(x, z);
      const scale = 0.8 + rand() * 0.95;
      items.push({ x, y, z, scale, rot: rand() * Math.PI * 2 });
    }
    return items;
  }, [quality]);

  // Instanced Ancient Fantasy City Spires & Glowing Windows across Chapters 4 & 5
  const cityBuildings = useMemo(() => {
    const items: Array<{ x: number; y: number; z: number; w: number; h: number }> = [];
    // Chapter 4 flanking gatehouse towers & colonnade
    for (let i = 0; i < 14; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const tier = Math.floor(i / 2);
      const x = side * (8.5 + (tier % 3) * 4.2);
      const z = -42 - tier * 5.8;
      const y = sampleTerrainY(x, z);
      items.push({ x, y, z, w: 2.2 + (tier % 2) * 0.8, h: 10 + (tier % 4) * 4.5 });
    }
    // Chapter 5 Central Nylarion Kingdom Citadel ring
    const citadelCoords: Array<[number, number, number, number]> = [
      [0, -96, 6.2, 26],
      [-7.5, -93, 3.6, 18],
      [7.5, -93, 3.6, 18],
      [-13, -88, 2.8, 14],
      [13, -88, 2.8, 14],
    ];
    for (const [x, z, w, h] of citadelCoords) {
      items.push({ x, y: sampleTerrainY(x, z), z, w, h });
    }
    return items;
  }, []);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    if (trunkMeshRef.current && canopyMeshRef.current) {
      treeTransforms.forEach((t, i) => {
        dummy.position.set(t.x, t.y + 1.8 * t.scale, t.z);
        dummy.rotation.set(0, t.rot, 0);
        dummy.scale.set(t.scale, t.scale, t.scale);
        dummy.updateMatrix();
        trunkMeshRef.current!.setMatrixAt(i, dummy.matrix);

        dummy.position.set(t.x, t.y + 4.3 * t.scale, t.z);
        dummy.scale.set(t.scale * 1.15, t.scale * 1.25, t.scale * 1.15);
        dummy.updateMatrix();
        canopyMeshRef.current!.setMatrixAt(i, dummy.matrix);
      });
      trunkMeshRef.current.instanceMatrix.needsUpdate = true;
      canopyMeshRef.current.instanceMatrix.needsUpdate = true;
    }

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
  }, [treeTransforms, cityBuildings]);

  const pulseRef = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (pulseRef.current) {
      pulseRef.current.rotation.z = clock.elapsedTime * 0.15;
    }
  });

  const particleCount = quality === 'low' ? 90 : quality === 'medium' ? 220 : 420;

  return (
    <group>
      {/* Continuous Terrain */}
      <mesh geometry={terrainGeo} receiveShadow={quality !== 'low'}>
        <meshStandardMaterial
          vertexColors
          roughness={0.86}
          metalness={0.12}
        />
      </mesh>

      {/* Chapter 1 Celestial Arrival Sacred Monolith Ring */}
      <group position={[0, sampleTerrainY(0, 26) + 0.04, 26]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <ringGeometry args={[2.1, 2.55, 48]} />
          <meshStandardMaterial color="#e2b857" emissive="#e2b857" emissiveIntensity={0.8} roughness={0.2} metalness={0.8} />
        </mesh>
        <mesh ref={pulseRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
          <ringGeometry args={[3.2, 3.32, 48]} />
          <meshStandardMaterial color="#00e8ff" emissive="#00e8ff" emissiveIntensity={1.1} />
        </mesh>
      </group>

      {/* Instanced Enchanted Forest Trunks & Sapphire Canopies */}
      <instancedMesh ref={trunkMeshRef} args={[undefined, undefined, treeTransforms.length]} castShadow={quality === 'high'}>
        <cylinderGeometry args={[0.16, 0.34, 3.8, 7]} />
        <meshStandardMaterial color="#181c2c" roughness={0.92} />
      </instancedMesh>
      <instancedMesh ref={canopyMeshRef} args={[undefined, undefined, treeTransforms.length]}>
        <dodecahedronGeometry args={[1.65, 1]} />
        <meshStandardMaterial color="#0b2447" emissive="#07183a" emissiveIntensity={0.35} roughness={0.78} />
      </instancedMesh>

      {/* Instanced Ancient Fantasy City Spires & Glowing Golden Windows */}
      <instancedMesh ref={spireMeshRef} args={[undefined, undefined, cityBuildings.length]} castShadow={quality !== 'low'}>
        <cylinderGeometry args={[0.38, 0.65, 1, 6]} />
        <meshStandardMaterial color="#0c152e" roughness={0.55} metalness={0.45} />
      </instancedMesh>
      <instancedMesh ref={windowMeshRef} args={[undefined, undefined, cityBuildings.length]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#ffcf70" emissive="#ffb938" emissiveIntensity={1.9} />
      </instancedMesh>

      {/* Chapter 4-5 Grand Sanctuary Archway */}
      <group position={[0, sampleTerrainY(0, -68), -68]}>
        <mesh position={[-4.5, 4.5, 0]} castShadow={quality !== 'low'}>
          <boxGeometry args={[1.4, 9, 1.6]} />
          <meshStandardMaterial color="#121e3f" metalness={0.5} roughness={0.4} />
        </mesh>
        <mesh position={[4.5, 4.5, 0]} castShadow={quality !== 'low'}>
          <boxGeometry args={[1.4, 9, 1.6]} />
          <meshStandardMaterial color="#121e3f" metalness={0.5} roughness={0.4} />
        </mesh>
        <mesh position={[0, 9.2, 0]}>
          <boxGeometry args={[11.2, 1.3, 1.8]} />
          <meshStandardMaterial color="#1c2c57" metalness={0.65} roughness={0.35} />
        </mesh>
        <pointLight position={[0, 7.6, 1.2]} color="#00e8ff" intensity={5} distance={22} decay={2} />
      </group>

      {/* Atmospheric Magical Particles (Gold & Electric Sapphire Motes) */}
      <Sparkles
        count={particleCount}
        scale={[34, 14, 130]}
        position={[0, 4.5, -30]}
        size={quality === 'high' ? 3.2 : 2.5}
        speed={0.35}
        color="#7df4ff"
        opacity={0.75}
      />
      <Sparkles
        count={Math.floor(particleCount * 0.55)}
        scale={[26, 10, 120]}
        position={[0, 3.2, -30]}
        size={2.8}
        speed={0.28}
        color="#f7d889"
        opacity={0.7}
      />

      {/* Interactive Waystones & Kingdom Citadel Beacons */}
      {REALM_MARKERS.map((marker) => {
        const isSelected = selectedMarkerId === marker.id;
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
              <octahedronGeometry args={[isSelected ? 0.62 : 0.44, 0]} />
              <meshStandardMaterial
                color={isSelected ? '#f7d889' : '#00e8ff'}
                emissive={isSelected ? '#f7d889' : '#00e8ff'}
                emissiveIntensity={isSelected ? 2.2 : 1.35}
                roughness={0.18}
                metalness={0.7}
              />
            </mesh>
            <Html position={[0, 0.95, 0]} center distanceFactor={14}>
              <button
                type="button"
                onClick={() => onSelectMarker(marker)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-sub font-bold tracking-wider uppercase whitespace-nowrap border transition backdrop-blur-md ${
                  isSelected
                    ? 'bg-gold text-obsidian border-gold-bright shadow-gold'
                    : 'bg-midnight/85 text-cyan-mist border-cyan-electric/45 hover:border-gold hover:text-gold'
                }`}
              >
                {marker.label}
              </button>
            </Html>
          </group>
        );
      })}
    </group>
  );
};

