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
  /** Procedural Sky PMREM environment reflection settings */
  pmremEqWidth: number;
  pmremEqHeight: number;
  pmremMinIntervalSec: number;
  environmentIntensity: number;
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
    terrainMaxLeaves: 46,
    terrainOrbitMaxLeaves: 58,
    terrainSplitMultiplier: 2.2,
    terrainBuildsPerFrame: 8,
    terrainCacheMax: 64,
    terrainCacheKeep: 48,
    oceanSeg: 10,
    oceanMaxLevel: 6,
    oceanMaxLeaves: 36,
    oceanOrbitMaxLeaves: 52,
    oceanBuildsPerFrame: 6,
    oceanSimpleShading: true,
    oceanCacheMax: 56,
    oceanCacheKeep: 40,
    streamRadius: 170,
    detailRadius: 80,
    propDensityFactor: 0.55,
    streamCastShadow: false,
    macroCastShadow: false,
    propCacheMax: 52,
    propCacheKeep: 38,
    particleCount: 44,
    particleSize: 2.2,
    pmremEqWidth: 128,
    pmremEqHeight: 64,
    pmremMinIntervalSec: 4.5,
    environmentIntensity: 0.65,
  },
  medium: {
    dpr: [1, 1],
    antialias: false,
    shadows: 'percentage',
    shadowMapSize: 768,
    anisotropy: 2,
    fastTriplanar: false,
    terrainSeg: 14,
    terrainMaxLevel: 8,
    terrainMaxLeaves: 62,
    terrainOrbitMaxLeaves: 78,
    terrainSplitMultiplier: 2.45,
    terrainBuildsPerFrame: 8,
    terrainCacheMax: 92,
    terrainCacheKeep: 70,
    oceanSeg: 12,
    oceanMaxLevel: 7,
    oceanMaxLeaves: 48,
    oceanOrbitMaxLeaves: 72,
    oceanBuildsPerFrame: 6,
    oceanSimpleShading: false,
    oceanCacheMax: 76,
    oceanCacheKeep: 56,
    streamRadius: 220,
    detailRadius: 115,
    propDensityFactor: 0.85,
    streamCastShadow: false,
    macroCastShadow: true,
    propCacheMax: 76,
    propCacheKeep: 56,
    particleCount: 84,
    particleSize: 2.5,
    pmremEqWidth: 128,
    pmremEqHeight: 64,
    pmremMinIntervalSec: 3.5,
    environmentIntensity: 0.82,
  },
  high: {
    dpr: [1, 1.25],
    antialias: true,
    shadows: 'soft',
    shadowMapSize: 1024,
    anisotropy: 4,
    fastTriplanar: false,
    terrainSeg: 16,
    terrainMaxLevel: 9,
    terrainMaxLeaves: 80,
    terrainOrbitMaxLeaves: 88,
    terrainSplitMultiplier: 2.8,
    terrainBuildsPerFrame: 10,
    terrainCacheMax: 120,
    terrainCacheKeep: 92,
    oceanSeg: 14,
    oceanMaxLevel: 8,
    oceanMaxLeaves: 60,
    oceanOrbitMaxLeaves: 80,
    oceanBuildsPerFrame: 8,
    oceanSimpleShading: false,
    oceanCacheMax: 100,
    oceanCacheKeep: 76,
    streamRadius: 270,
    detailRadius: 145,
    propDensityFactor: 1.05,
    streamCastShadow: false,
    macroCastShadow: true,
    propCacheMax: 108,
    propCacheKeep: 82,
    particleCount: 140,
    particleSize: 3.0,
    pmremEqWidth: 128,
    pmremEqHeight: 64,
    pmremMinIntervalSec: 2.5,
    environmentIntensity: 0.96,
  },
  ultra: {
    dpr: [1, 1.5],
    antialias: true,
    shadows: 'soft',
    shadowMapSize: 1280,
    anisotropy: 6,
    fastTriplanar: false,
    terrainSeg: 18,
    terrainMaxLevel: 9,
    terrainMaxLeaves: 92,
    terrainOrbitMaxLeaves: 96,
    terrainSplitMultiplier: 3.0,
    terrainBuildsPerFrame: 12,
    terrainCacheMax: 145,
    terrainCacheKeep: 110,
    oceanSeg: 16,
    oceanMaxLevel: 8,
    oceanMaxLeaves: 70,
    oceanOrbitMaxLeaves: 88,
    oceanBuildsPerFrame: 10,
    oceanSimpleShading: false,
    oceanCacheMax: 124,
    oceanCacheKeep: 92,
    streamRadius: 295,
    detailRadius: 155,
    propDensityFactor: 1.12,
    streamCastShadow: true,
    macroCastShadow: true,
    propCacheMax: 130,
    propCacheKeep: 96,
    particleCount: 200,
    particleSize: 3.3,
    pmremEqWidth: 256,
    pmremEqHeight: 128,
    pmremMinIntervalSec: 1.8,
    environmentIntensity: 1.05,
  },
};

export function isHighOrUltra(q: GraphicsQuality): boolean {
  return q === 'high' || q === 'ultra';
}

