import type { GraphicsQuality } from '../../types/studio';

export interface PlanetQualityProfile {
  /** R3F Canvas device pixel ratio bounds */
  dpr: [number, number];
  antialias: boolean;
  /** False on LOW, standard PCF ('percentage') on MEDIUM, smooth PCFSoft ('soft') on HIGH/ULTRA */
  shadows: false | 'percentage' | 'soft';
  shadowMapSize: number;
  anisotropy: number;
  /** Single-axis dominant planar lookup (3x fewer texture fetches) when on LOW or Orbit Globe */
  fastTriplanar: boolean;
  /** Terrain quadtree grid & budget */
  terrainSeg: number;
  terrainMaxLevel: number;
  terrainMaxLeaves: number;
  terrainOrbitMaxLeaves: number;
  terrainSplitMultiplier: number;
  terrainBuildsPerFrame: number;
  terrainCacheMax: number;
  terrainCacheKeep: number;
  /** Ocean quadtree grid & budget */
  oceanSeg: number;
  oceanMaxLevel: number;
  oceanMaxLeaves: number;
  oceanOrbitMaxLeaves: number;
  oceanBuildsPerFrame: number;
  oceanSimpleShading: boolean;
  oceanCacheMax: number;
  oceanCacheKeep: number;
  /** Batched vegetation & prop streaming */
  streamRadius: number;
  detailRadius: number;
  propDensityFactor: number;
  streamCastShadow: boolean;
  macroCastShadow: boolean;
  propCacheMax: number;
  propCacheKeep: number;
  /** Ambient weather particles */
  particleCount: number;
  particleSize: number;
}

/**
 * Unified 4-tier adaptive quality table preserving the 10 km world scale, biome richness,
 * castles, and steed fidelity across integrated GPUs/mobile (LOW) through high-end desktops (ULTRA).
 */
export const PLANET_QUALITY_PROFILES: Record<GraphicsQuality, PlanetQualityProfile> = {
  low: {
    dpr: [0.85, 1],
    antialias: false,
    shadows: false,
    shadowMapSize: 0,
    anisotropy: 1,
    fastTriplanar: true,
    terrainSeg: 12,
    terrainMaxLevel: 7,
    terrainMaxLeaves: 54,
    terrainOrbitMaxLeaves: 64,
    terrainSplitMultiplier: 2.2,
    terrainBuildsPerFrame: 8,
    terrainCacheMax: 72,
    terrainCacheKeep: 56,
    oceanSeg: 10,
    oceanMaxLevel: 6,
    oceanMaxLeaves: 42,
    oceanOrbitMaxLeaves: 56,
    oceanBuildsPerFrame: 6,
    oceanSimpleShading: true,
    oceanCacheMax: 64,
    oceanCacheKeep: 48,
    streamRadius: 175,
    detailRadius: 85,
    propDensityFactor: 0.55,
    streamCastShadow: false,
    macroCastShadow: false,
    propCacheMax: 56,
    propCacheKeep: 40,
    particleCount: 48,
    particleSize: 2.2,
  },
  medium: {
    dpr: [1, 1.15],
    antialias: false,
    shadows: 'percentage',
    shadowMapSize: 768,
    anisotropy: 2,
    fastTriplanar: false,
    terrainSeg: 16,
    terrainMaxLevel: 8,
    terrainMaxLeaves: 84,
    terrainOrbitMaxLeaves: 88,
    terrainSplitMultiplier: 2.6,
    terrainBuildsPerFrame: 10,
    terrainCacheMax: 110,
    terrainCacheKeep: 84,
    oceanSeg: 14,
    oceanMaxLevel: 8,
    oceanMaxLeaves: 68,
    oceanOrbitMaxLeaves: 80,
    oceanBuildsPerFrame: 8,
    oceanSimpleShading: false,
    oceanCacheMax: 96,
    oceanCacheKeep: 72,
    streamRadius: 235,
    detailRadius: 125,
    propDensityFactor: 0.85,
    streamCastShadow: false,
    macroCastShadow: true,
    propCacheMax: 84,
    propCacheKeep: 64,
    particleCount: 105,
    particleSize: 2.5,
  },
  high: {
    dpr: [1, 1.5],
    antialias: true,
    shadows: 'soft',
    shadowMapSize: 1536,
    anisotropy: 4,
    fastTriplanar: false,
    terrainSeg: 16,
    terrainMaxLevel: 9,
    terrainMaxLeaves: 110,
    terrainOrbitMaxLeaves: 96,
    terrainSplitMultiplier: 3.05,
    terrainBuildsPerFrame: 12,
    terrainCacheMax: 150,
    terrainCacheKeep: 118,
    oceanSeg: 16,
    oceanMaxLevel: 8,
    oceanMaxLeaves: 86,
    oceanOrbitMaxLeaves: 88,
    oceanBuildsPerFrame: 10,
    oceanSimpleShading: false,
    oceanCacheMax: 130,
    oceanCacheKeep: 100,
    streamRadius: 300,
    detailRadius: 165,
    propDensityFactor: 1.12,
    streamCastShadow: true,
    macroCastShadow: true,
    propCacheMax: 130,
    propCacheKeep: 100,
    particleCount: 180,
    particleSize: 3.1,
  },
  ultra: {
    dpr: [1, 2],
    antialias: true,
    shadows: 'soft',
    shadowMapSize: 2048,
    anisotropy: 8,
    fastTriplanar: false,
    terrainSeg: 20,
    terrainMaxLevel: 9,
    terrainMaxLeaves: 132,
    terrainOrbitMaxLeaves: 108,
    terrainSplitMultiplier: 3.4,
    terrainBuildsPerFrame: 14,
    terrainCacheMax: 185,
    terrainCacheKeep: 140,
    oceanSeg: 18,
    oceanMaxLevel: 9,
    oceanMaxLeaves: 104,
    oceanOrbitMaxLeaves: 96,
    oceanBuildsPerFrame: 12,
    oceanSimpleShading: false,
    oceanCacheMax: 160,
    oceanCacheKeep: 120,
    streamRadius: 375,
    detailRadius: 215,
    propDensityFactor: 1.35,
    streamCastShadow: true,
    macroCastShadow: true,
    propCacheMax: 160,
    propCacheKeep: 125,
    particleCount: 260,
    particleSize: 3.4,
  },
};

export function isHighOrUltra(q: GraphicsQuality): boolean {
  return q === 'high' || q === 'ultra';
}

