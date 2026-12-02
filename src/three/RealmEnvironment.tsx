import React from 'react';
import { Html } from '@react-three/drei';
import type { ChapterId, GraphicsQuality } from '../types/studio';
import { REALM_MARKERS, type RealmMarker } from './chapters/chapterConfigs';
import type { ForestLayout } from './forest/forestTerrain';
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
  return (
    <group name="NylarionEnchantedForestWorld">
      {/* Poly Haven PBR Multi-Splat Continuous Forest Terrain */}
      <ForestTerrainMesh quality={quality} />

      {/* Atmospheric Sky Dome, Volumetric Sunbeams & Motes */}
      <ForestAtmosphere quality={quality} paused={paused} skyTopColor={skyTopColor} />

      {/* Dedicated Waterfall Cascade, Plunge Pool, Flowing Brook & Wet Crossing Stones */}
      <WaterSystem quality={quality} paused={paused} />

      {/* 28 Instanced Poly Haven Trees, Bushes, Grass Mats, Ferns, Cliff Faces, Logs, Roots & Stone Ruins */}
      <ForestAssets layout={layout} quality={quality} startLoading={heroReady} paused={paused} />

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
