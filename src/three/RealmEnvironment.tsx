import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import type { ChapterId, GraphicsQuality } from '../types/studio';
import { REALM_MARKERS, type RealmMarker } from './chapters/chapterConfigs';
import type { ForestLayout } from './forest/forestTerrain';
import { ForestTerrainMesh } from './forest/ForestTerrainMesh';
import { ForestAssets } from './forest/ForestAssets';
import { WaterSystem } from './forest/WaterSystem';
import { ForestAtmosphere } from './forest/ForestAtmosphere';
import { ANCIENT_CASTLE_CENTER, ROYAL_CASTLE_CENTER, generateOpenWorldLayout } from './castles/castleLayout';
import { useCastlePbrMaterials } from './castles/CastlePbrMaterials';
import { CastleModelInstances } from './castles/CastleModelInstances';
import { RoyalLuxuryCastle } from './castles/RoyalLuxuryCastle';
import { AncientForgottenCastle } from './castles/AncientForgottenCastle';

const CitadelVisibilitySector: React.FC<{
  center: [number, number];
  maxDist: number;
  children: React.ReactNode;
}> = ({ center, maxDist, children }) => {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ camera }) => {
    const g = ref.current;
    if (!g) return;
    g.visible = Math.hypot(camera.position.x - center[0], camera.position.z - center[1]) <= maxDist;
  });
  return <group ref={ref}>{children}</group>;
};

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
  const castleMats = useCastlePbrMaterials();
  const openWorldLayout = useMemo(() => generateOpenWorldLayout(quality), [quality]);

  return (
    <group name="NylarionEnchantedForestWorld">
      {/* Poly Haven PBR Multi-Splat Continuous Forest Terrain */}
      <ForestTerrainMesh quality={quality} />

      {/* Atmospheric Sky Dome, Volumetric Sunbeams & Motes */}
      <ForestAtmosphere quality={quality} paused={paused} skyTopColor={skyTopColor} />

      {/* Dedicated Waterfall Cascade, Plunge Pool, Flowing Brook, Royal Fountain & Chasm River */}
      <WaterSystem quality={quality} paused={paused} />

      {/* 26 Instanced Poly Haven Forest Trees, Bushes, Grass Mats, Ferns, Cliff Faces, Logs, Roots & Stone Ruins */}
      <ForestAssets layout={layout} quality={quality} startLoading={heroReady} paused={paused} />

      {/* Sunspire Royal Luxury Palace & Forgotten Mist Citadel */}
      <CitadelVisibilitySector center={[ROYAL_CASTLE_CENTER.x, ROYAL_CASTLE_CENTER.z]} maxDist={68}>
        <RoyalLuxuryCastle quality={quality} startLoading={heroReady} mats={castleMats} />
      </CitadelVisibilitySector>
      <CitadelVisibilitySector center={[ANCIENT_CASTLE_CENTER.x, ANCIENT_CASTLE_CENTER.z + 6]} maxDist={78}>
        <AncientForgottenCastle quality={quality} startLoading={heroReady} paused={paused} mats={castleMats} />
      </CitadelVisibilitySector>

      {/* Staggered Instanced Castle & Open-World GLBs */}
      <CastleModelInstances
        layout={openWorldLayout}
        quality={quality}
        startLoading={heroReady}
      />

      {/* Interactive Studio Waystones & Sanctuary Portals (shown cleanly in their host chapters) */}
      {REALM_MARKERS.map((marker) => {
        const isSelected = selectedMarkerId === marker.id;
        const isActive = isSelected || marker.chapter === activeChapter;
        if (!isActive) return null;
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
              <octahedronGeometry args={[isSelected ? 0.34 : 0.21, 0]} />
              <meshStandardMaterial
                color={isSelected ? '#f7d889' : '#38d9f5'}
                emissive={isSelected ? '#f7d889' : '#00b4d8'}
                emissiveIntensity={isSelected ? 1.45 : 0.78}
                roughness={0.22}
                metalness={0.65}
              />
            </mesh>
            <Html position={[0, 0.58, 0]} center zIndexRange={[10, 0]}>
              <button
                type="button"
                onClick={() => onSelectMarker(marker)}
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-sub font-bold tracking-wider uppercase whitespace-nowrap border transition backdrop-blur-md ${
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
