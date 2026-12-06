import type { ChapterId, GraphicsQuality } from '../../types/studio';
import {
  ANCIENT_BRIDGE_Z_MAX,
  ANCIENT_BRIDGE_Z_MIN,
  ANCIENT_CASTLE_CENTER,
  ROYAL_CASTLE_CENTER,
  ROYAL_CAUSEWAY_Z,
  generateCastleObstacles,
  isOnAncientBridge,
  sampleBridgeDeckY,
  sampleCastleTerrainMasks,
} from '../castles/castleLayout';

export type ForestAssetId =
  | 'pine_hero_01'
  | 'pine_hero_02'
  | 'fir_hero_01'
  | 'pine_sapling'
  | 'fir_sapling'
  | 'jacaranda_tree'
  | 'woodland_tree'
  | 'island_tree'
  | 'fern_cluster_01'
  | 'fern_cluster_02'
  | 'grass_tuft_forest'
  | 'grass_tuft_meadow'
  | 'shrub_flower'
  | 'shrub_woodland'
  | 'hanging_grass'
  | 'moss_rock_01'
  | 'moss_rock_02'
  | 'boulder_granite'
  | 'cliff_wall'
  | 'cliff_gorge'
  | 'fallen_log'
  | 'dead_log_pine'
  | 'tree_roots'
  | 'ancient_ruins_01'
  | 'ancient_ruins_02'
  | 'ancient_ruins_03';

export interface AssetPlacement {
  x: number;
  y: number;
  z: number;
  scale: number;
  rotY: number;
  rotX?: number;
  rotZ?: number;
}

export type ObstacleKind = 'tree' | 'rock' | 'log' | 'cliff' | 'ruin' | 'pillar';

export interface ObstacleCircle {
  x: number;
  z: number;
  radius: number;
  /** Airborne height (meters above local groundY) required to vault over this obstacle cleanly. */
  clearanceY?: number;
  /** Approximate vertical height of obstacle used for camera ray anti-clipping. */
  height?: number;
  kind?: ObstacleKind;
}

export const WORLD_BOUNDS = { minX: -72, maxX: 72, minZ: -144, maxZ: 46 };

export const WATER_POOL_CENTER = { x: -9.5, z: -26.5 };
export const WATER_SURFACE_Y = -0.64;
export const WATERFALL_SOURCE = { x: -13.2, y: 8.4, z: -26.5 };

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Deterministic PRNG so forest layout never pops between renders. */
export function createSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth winding natural trail spine spanning Z = +42 down to Z = -104. */
export function getTrailCenterX(z: number): number {
  // Straighten smoothly at Celestial Threshold (z > 20) and Citadel Plaza (z < -68)
  const midMask = smoothstep(-76, -56, z) * (1.0 - smoothstep(14, 34, z));
  const wave = Math.sin(z * 0.068 + 0.5) * 3.1 + Math.cos(z * 0.032 - 0.3) * 1.4;
  return wave * midMask;
}

/** Forward trail tangent yaw (facing along -Z trail travel). */
export function getTrailTangentYaw(z: number): number {
  const dz = -0.5;
  const dx = getTrailCenterX(z + dz) - getTrailCenterX(z);
  return Math.atan2(dx, dz);
}

/** Stream centerline Z as a function of X flowing east out of Waterfall Sanctuary. */
export function getStreamCenterZ(x: number): number {
  return -27.2 + Math.sin(x * 0.14) * 2.4 + (x + 10) * 0.08;
}

/** Signed depth below natural terrain inside the Area 3 plunge pool & winding stream. */
export function sampleWaterCarve(x: number, z: number): { inWater: boolean; carve: number; wetness: number } {
  // Plunge pool strictly under waterfall on west ridge (matches radius 5.2m poolGeo)
  const pdx = x - (WATER_POOL_CENTER.x - 0.65);
  const pdz = z - WATER_POOL_CENTER.z;
  const poolDist = Math.hypot(pdx / 1.05, pdz / 0.95);
  const poolCarve = (1.0 - smoothstep(3.2, 5.6, poolDist)) * 1.65;

  // Winding brook flowing from pool past trail crossing out to x = +38
  let streamCarve = 0;
  let streamWet = 0;
  if (x > -12.0 && x < 42.0) {
    const sz = getStreamCenterZ(x);
    const trailX = getTrailCenterX(z);
    const onBridgeApproach = 1.0 - smoothstep(1.1, 2.7, Math.abs(x - trailX));
    const sDist = Math.abs(z - sz);
    const width = 1.85 + Math.sin(x * 0.3) * 0.25;
    // Deep continuous carved stream channel past the ford so brook water never splits or peeks irregularly
    const depthScale = 1.48 - onBridgeApproach * 0.20;
    streamCarve = (1.0 - smoothstep(width * 0.62, width + 1.35, sDist)) * depthScale;
    streamWet = 1.0 - smoothstep(width * 0.55, width + 0.75, sDist);
  }

  const totalCarve = Math.max(poolCarve, streamCarve);
  const poolWet = 1.0 - smoothstep(3.2, 5.2, poolDist);
  const wetness = Math.max(poolWet, streamWet);
  return {
    inWater: totalCarve > 0.38,
    carve: totalCarve,
    wetness,
  };
}

/** Underlying ground mesh heightfield (carves the deep northern misty chasm below the stone arch bridge). */
export function sampleGroundTerrainY(x: number, z: number): number {
  const tx = getTrailCenterX(z);
  const distTrail = Math.abs(x - tx);
  const castle = sampleCastleTerrainMasks(x, z);

  // Trail corridor stays smoothly graded for believable hoof footing while flanking banks rise organically
  const trailFlatten = smoothstep(2.2, 8.2, distTrail);
  const roadsideBank = smoothstep(2.6, 7.0, distTrail) * (0.45 + 0.35 * Math.sin(z * 0.22 + x * 0.35));

  // Natural multi-octave woodland hills, knolls & sunken forest hollows
  const macroRoll =
    Math.sin(z * 0.052 + 0.3) * 0.55 +
    Math.cos(x * 0.085) * 0.42 +
    Math.sin(x * 0.16 + z * 0.11) * 0.28 +
    Math.cos(x * 0.27 - z * 0.19) * 0.12;

  // Enclosing forested valley flanks & back mountain amphitheater pushed behind Forgotten Citadel
  const clearFlatMask = clamp(Math.max(castle.royalPlateau, castle.royalRoad, castle.ancientPlateau), 0, 1);
  const valleyRise =
    trailFlatten * (1.0 - clearFlatMask) * (Math.pow(clamp((distTrail - 4.2) / 22.0, 0, 1.5), 1.38) * 6.8);
  const backAmphitheater = smoothstep(-134.0, -164.0, z) * (6.2 + Math.sin(x * 0.14) * 1.6);

  // Steep west cliff massif backing Waterfall Sanctuary ONLY behind dark stone gorge cliff (x < -12.0)
  const wfWest = 1.0 - smoothstep(-21.5, -12.0, x);
  const wfSpan = smoothstep(-38.0, -30.0, z) * (1.0 - smoothstep(-21.5, -13.5, z));
  const waterfallCliff = wfWest * wfSpan * 8.6;

  // Area 4 Flower Valley sunlit meadow bowl (z in [-66, -39])
  const meadowMask = smoothstep(-66.0, -56.0, z) * (1.0 - smoothstep(-46.0, -37.0, z));
  const meadowLeveling = 1.0 - meadowMask * 0.48;

  // Area 5 Legendary Ridge rising softly up to the Sanctuary Approach & Ruined Bridge (-88)
  const citadelPlateau = smoothstep(-62.0, -86.0, z) * 1.58;

  let h =
    macroRoll * (0.28 + 0.72 * trailFlatten) * meadowLeveling +
    roadsideBank * meadowLeveling +
    valleyRise * meadowLeveling +
    backAmphitheater +
    waterfallCliff +
    citadelPlateau;

  // Subtract carved waterfall plunge pool & stream bed
  const { carve } = sampleWaterCarve(x, z);
  h -= carve * 1.28;

  // Keep stone ford deck just above water surface (WATER_SURFACE_Y = -0.58)
  if (distTrail < 2.4 && z > -31.5 && z < -23.5) {
    h = Math.max(h, WATER_SURFACE_Y + 0.16);
  }

  // Smooth East Royal Causeway ramp (connects Flower Valley x~3, y~0.15 up to Royal Terrace y=2.65)
  const roadT = clamp((x - 3.0) / 23.2, 0.0, 1.0);
  const roadTargetY = 0.15 + roadT * roadT * (3.0 - 2.0 * roadT) * (ROYAL_CASTLE_CENTER.y - 0.15);
  h = h * (1.0 - castle.royalRoad) + roadTargetY * castle.royalRoad;

  // Level Royal Luxury Castle Promenade Terrace & Courtyard (X in [26..66], Z in [-61..-31])
  h = h * (1.0 - castle.royalPlateau) + ROYAL_CASTLE_CENTER.y * castle.royalPlateau;

  // Level Forgotten Citadel Courtyard Plateau (Z <= -99) & carve Misty Gorge Chasm (-98.5..-88.5)
  h = h * (1.0 - castle.ancientPlateau) + ANCIENT_CASTLE_CENTER.y * castle.ancientPlateau;
  h -= castle.ancientGorge * 4.35;

  return h;
}

/** Continuous multi-biome heightfield including walkable stone bridge deck over the Northern Gorge. */
export function sampleTerrainY(x: number, z: number): number {
  if (isOnAncientBridge(x, z)) {
    return sampleBridgeDeckY(z);
  }
  return sampleGroundTerrainY(x, z);
}

/** Finite-difference surface slope normal for terrain-conformed horse pitch & roll. */
export function sampleTerrainSlope(
  x: number,
  z: number,
  yaw: number
): { pitch: number; roll: number } {
  const eps = 0.6;
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  const rx = fz;
  const rz = -fx;

  const hFwd = sampleTerrainY(x + fx * eps, z + fz * eps);
  const hBack = sampleTerrainY(x - fx * eps, z - fz * eps);
  const hRight = sampleTerrainY(x + rx * eps, z + rz * eps);
  const hLeft = sampleTerrainY(x - rx * eps, z - rz * eps);

  const pitch = clamp(Math.atan2(hBack - hFwd, eps * 2), -0.32, 0.32);
  const roll = clamp(Math.atan2(hLeft - hRight, eps * 2), -0.22, 0.22);
  return { pitch, roll };
}

/** Biome blend factors driving both terrain shader splatting and scatter distribution. */
export function sampleBiomeWeights(x: number, z: number): {
  trail: number;
  meadow: number;
  wetness: number;
  ruinsMoss: number;
} {
  const tx = getTrailCenterX(z);
  const distTrail = Math.abs(x - tx);
  const castle = sampleCastleTerrainMasks(x, z);
  const inMainNS = z >= -89.5;
  const trail = clamp(
    Math.max(inMainNS ? 1.0 - smoothstep(1.6, 4.4, distTrail) : 0.0, castle.royalRoad * 0.92, castle.northRoad * 0.9),
    0.0,
    1.0
  );

  // Flower Valley open clearing (Area 4)
  const meadowZ = smoothstep(-66.0, -56.0, z) * (1.0 - smoothstep(-44.0, -35.0, z));
  const meadowR = 1.0 - smoothstep(6.0, 22.0, distTrail);
  const meadow = meadowZ * meadowR * (1.0 - castle.royalPlateau);

  const { wetness } = sampleWaterCarve(x, z);
  const ruinsMoss = clamp(
    Math.max(
      smoothstep(-24.0, -4.0, z) * (1.0 - smoothstep(6.0, 18.0, z)) * 0.65,
      castle.ancientPlateau * 0.85,
      castle.royalPlateau * 0.35
    ),
    0.0,
    1.0
  );

  return { trail, meadow, wetness, ruinsMoss };
}

export interface ForestLayout {
  placements: Record<ForestAssetId, AssetPlacement[]>;
  wildflowers: Array<{ x: number; y: number; z: number; scale: number; rotY: number; colorHex: string }>;
  obstacles: ObstacleCircle[];
}

/** Deterministic curated placement across all 5 Forest Areas scaled cleanly by GraphicsQuality. */
export function generateForestLayout(quality: GraphicsQuality): ForestLayout {
  const rng = createSeededRng(202611);
  const placements: Record<ForestAssetId, AssetPlacement[]> = {
    pine_hero_01: [],
    pine_hero_02: [],
    fir_hero_01: [],
    pine_sapling: [],
    fir_sapling: [],
    jacaranda_tree: [],
    woodland_tree: [],
    island_tree: [],
    fern_cluster_01: [],
    fern_cluster_02: [],
    grass_tuft_forest: [],
    grass_tuft_meadow: [],
    shrub_flower: [],
    shrub_woodland: [],
    hanging_grass: [],
    moss_rock_01: [],
    moss_rock_02: [],
    boulder_granite: [],
    cliff_wall: [],
    cliff_gorge: [],
    fallen_log: [],
    dead_log_pine: [],
    tree_roots: [],
    ancient_ruins_01: [],
    ancient_ruins_02: [],
    ancient_ruins_03: [],
  };
  const obstacles: ObstacleCircle[] = [...generateCastleObstacles()];
  const wildflowers: ForestLayout['wildflowers'] = [];

  const qScale = quality === 'low' ? 0.45 : quality === 'medium' ? 0.72 : quality === 'ultra' ? 1.2 : 1.05;

  const isProtectedOpenWorldZone = (x: number, z: number): boolean => {
    const castle = sampleCastleTerrainMasks(x, z);
    if (castle.royalRoad > 0.08 || castle.northRoad > 0.08 || castle.royalPlateau > 0.05 || castle.ancientPlateau > 0.05 || castle.ancientGorge > 0.05) {
      return true;
    }
    if (isOnAncientBridge(x, z)) return true;
    // East Royal Causeway corridor (Flower Valley -> Royal Gatehouse)
    if (x > 1.5 && x < 27.0 && Math.abs(z - ROYAL_CAUSEWAY_Z) < 7.0) return true;
    // Royal Luxury Castle Terrace & Courtyard footprint
    if (x >= 19.5 && x <= 74.0 && z >= -66.5 && z <= -25.5) return true;
    // Northern Bridge & Gorge Chasm corridor
    if (Math.abs(x) < 6.8 && z <= -64.0 && z >= ANCIENT_BRIDGE_Z_MIN - 2.0) return true;
    // Ancient Forgotten Citadel Courtyard & Keep Ramparts
    if (Math.abs(x) < 28.5 && z < ANCIENT_BRIDGE_Z_MIN && z >= ANCIENT_CASTLE_CENTER.z - 26.0) return true;
    return false;
  };

  const tooCloseObstacle = (x: number, z: number, minGap: number): boolean => {
    for (let i = 0; i < obstacles.length; i++) {
      const o = obstacles[i];
      const d = Math.hypot(x - o.x, z - o.z);
      if (d < o.radius + minGap) return true;
    }
    return false;
  };

  const isSteepSlope = (x: number, z: number): boolean =>
    Math.abs(sampleTerrainY(x + 0.9, z) - sampleTerrainY(x - 0.9, z)) > 0.52 ||
    Math.abs(sampleTerrainY(x, z + 0.9) - sampleTerrainY(x, z - 0.9)) > 0.52;

  // Prevent foliage/saplings from spawning inside or immediately blocking Chapter 1..7 camera lenses
  const camKeepoutZones: Array<[number, number, number]> = [
    [3.9, 31.4, 3.8], // Ch.1 camera
    [getTrailCenterX(4) - 4.2, 9.8, 2.8], // Ch.2 camera
    [getTrailCenterX(-26) + 5.95, -20.2, 2.8], // Ch.3 camera
    [getTrailCenterX(-51) + 4.2, -44.8, 2.8], // Ch.4 camera
    [getTrailCenterX(-64) + 1.5, -56.4, 2.8], // Ch.5 camera
    [16.5, -43.6, 6.2], // Ch.6 Royal Citadel camera corridor
    [3.2, -79.7, 4.8], // Ch.7 Forgotten Keep camera corridor
  ];
  const nearChapterCamera = (x: number, z: number): boolean => {
    if (x > -1.0 && x < 5.5 && z > 27.6 && z < 33.8) return true;
    for (let i = 0; i < camKeepoutZones.length; i++) {
      const [cx, cz, r] = camKeepoutZones[i];
      if (Math.hypot(x - cx, z - cz) < r) return true;
    }
    return false;
  };

  const pushGroundAsset = (
    id: ForestAssetId,
    x: number,
    z: number,
    scale: number,
    rotY: number,
    sinkBias = 0.14,
    collisionRadius = 0,
    clearanceY?: number,
    height = 6.0,
    kind: ObstacleKind = 'tree'
  ) => {
    const y = sampleTerrainY(x, z) - sinkBias;
    placements[id].push({ x, y, z, scale, rotY });
    if (collisionRadius > 0) {
      obstacles.push({ x, z, radius: collisionRadius, clearanceY, height, kind });
    }
  };

  // Solid cliff amphitheater bounds for Area 3 Waterfall Sanctuary
  obstacles.push(
    { x: -16.4, z: -26.5, radius: 5.0, height: 10.5, kind: 'cliff' },
    { x: -18.2, z: -18.5, radius: 4.8, height: 9.5, kind: 'cliff' },
    { x: -16.5, z: -34.2, radius: 4.4, height: 7.5, kind: 'cliff' }
  );

  // 1. WATERFALL SANCTUARY CLIFF AMPHITHEATER + HANGING CLIFF GRASS DRAPERY (dark basalt rock wrapping cascade cleanly)
  placements.cliff_gorge.push(
    { x: -14.2, y: sampleTerrainY(-14.2, -26.5) - 4.4, z: -26.5, scale: 1.24, rotY: Math.PI * 0.48, rotX: 0.08 },
    { x: -15.6, y: sampleTerrainY(-15.0, -19.2) - 4.4, z: -19.2, scale: 1.18, rotY: Math.PI * 0.56, rotX: 0.06 }
  );
  placements.cliff_wall.push(
    { x: -14.2, y: sampleTerrainY(-13.8, -32.2) - 2.6, z: -32.2, scale: 1.28, rotY: Math.PI * 0.42 },
    { x: -14.0, y: sampleTerrainY(-13.6, -21.8) - 2.6, z: -21.8, scale: 1.15, rotY: Math.PI * 0.52 },
    { x: -23.0, y: sampleTerrainY(-22.0, -25.0) - 2.2, z: -25.0, scale: 1.35, rotY: Math.PI * 0.52 },
    // Flanking forested valley cliff outcroppings for scenic depth
    { x: 31.0, y: sampleTerrainY(30.0, 4.0) - 1.4, z: 4.0, scale: 1.35, rotY: -1.4 },
    { x: -30.5, y: sampleTerrainY(-29.5, -48.0) - 1.6, z: -48.0, scale: 1.4, rotY: 1.2 }
  );
  // Draped hanging cliff grass hanging down waterfall ledge edges
  const hangingSpots: Array<[number, number, number, number]> = [
    [-12.6, 5.4, -24.4, 0.9],
    [-12.8, 6.2, -26.2, 1.35],
    [-12.6, 5.2, -28.0, 1.8],
    [-13.4, 4.1, -22.8, 0.6],
    [-13.5, 4.4, -30.0, 2.2],
  ];
  for (const [hx, hy, hz, hrot] of hangingSpots) {
    placements.hanging_grass.push({ x: hx, y: hy, z: hz, scale: 1.25, rotY: hrot });
  }

  // 2. ANCIENT FOREST & SANCTUARY COURTYARD RUINS (replaces primitive grey boxes with Poly Haven Montaigle stonework)
  pushGroundAsset('ancient_ruins_02', -14.5, -5.5, 0.92, 0.42, 0.72, 2.8, undefined, 5.0, 'ruin');
  pushGroundAsset('ancient_ruins_02', 15.5, -13.5, 0.95, -0.82, 0.72, 2.8, undefined, 5.0, 'ruin');
  pushGroundAsset('ancient_ruins_01', -9.2, -68.5, 0.92, 0.35, 0.75, 3.2, undefined, 6.5, 'ruin');
  pushGroundAsset('ancient_ruins_03', 9.4, -69.5, 0.94, -0.55, 0.75, 3.2, undefined, 6.8, 'ruin');
  pushGroundAsset('ancient_ruins_02', -10.5, -79.5, 0.98, 1.05, 0.75, 3.0, undefined, 5.2, 'ruin');
  pushGroundAsset('ancient_ruins_01', 10.5, -80.5, 0.95, -1.15, 0.75, 3.2, undefined, 6.5, 'ruin');
  pushGroundAsset('ancient_ruins_03', -11.2, -87.5, 1.02, 0.42, 0.78, 3.4, undefined, 7.6, 'ruin');

  // 3. FLOWER VALLEY JACARANDA & BLOOMING TREES (Area 4 sunlit meadow border)
  const jacarandaSpots: Array<[number, number, number]> = [
    [-8.5, -42.5, 0.82],
    [8.2, -44.8, 0.86],
    [-11.0, -51.5, 0.88],
    [9.4, -54.0, 0.80],
    [-7.8, -59.8, 0.78],
    [8.8, -61.5, 0.76],
    [14.5, -49.0, 0.88],
    [-14.5, -48.0, 0.84],
  ];
  for (const [x, z, s] of jacarandaSpots) {
    pushGroundAsset('jacaranda_tree', x, z, s, rng() * Math.PI * 2, 0.24, 1.25);
  }

  // 4. WOODLAND & ISLAND BROADLEAF TREES framing trail bends & Waterfall glade closely
  const broadleafCount = Math.round(48 * qScale);
  for (let i = 0; i < broadleafCount; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const z = 34 - rng() * 116;
    const tx = getTrailCenterX(z);
    const inFlowerClearing = z < -39 && z > -64;
    const minDist = inFlowerClearing ? 8.2 : 3.8;
    const x = tx + side * (minDist + Math.pow(rng(), 0.78) * 16.0);
    if (sampleWaterCarve(x, z).inWater || nearChapterCamera(x, z) || isProtectedOpenWorldZone(x, z) || tooCloseObstacle(x, z, 2.2)) continue;
    const id: ForestAssetId = i % 2 === 0 ? 'woodland_tree' : 'island_tree';
    const scale = 1.35 + rng() * 0.68;
    pushGroundAsset(id, x, z, scale, rng() * Math.PI * 2, 0.22, 0.9 * scale);
  }

  // 5. TOWERING ANCIENT PINES & SILVER FIRS (Overlapping 10m canopy corridor + dense forest background depth)
  const heroConiferCount = Math.round(145 * qScale);
  const coniferSpots: Array<[number, number, number]> = [];
  let placed = 0;
  let attempts = 0;
  while (placed < heroConiferCount && attempts < heroConiferCount * 5) {
    attempts++;
    const z = 38 - rng() * 142;
    const tx = getTrailCenterX(z);
    const inFlowerClearing = z < -41 && z > -62;
    const minClearance = inFlowerClearing ? 11.2 : 3.25;
    const maxSpread = 36.0;
    const side = rng() > 0.5 ? 1 : -1;
    const x = tx + side * (minClearance + Math.pow(rng(), 0.72) * (maxSpread - minClearance));

    if (x > -16 && x < -2.5 && z > -33 && z < -19) continue;
    // Keep Legendary Trail sanctuary ruins approach open down the center avenue
    if (z < -62 && z > -93 && Math.abs(x - tx) < 7.2) continue;
    if (sampleWaterCarve(x, z).inWater || nearChapterCamera(x, z) || isProtectedOpenWorldZone(x, z)) continue;
    if (tooCloseObstacle(x, z, 2.15)) continue;

    const pick = placed % 3;
    const id: ForestAssetId = pick === 0 ? 'pine_hero_01' : pick === 1 ? 'fir_hero_01' : 'pine_hero_02';
    const scale = 0.78 + rng() * 0.42;
    pushGroundAsset(id, x, z, scale, rng() * Math.PI * 2, 0.36, 0.95 * scale);
    coniferSpots.push([x, z, scale]);
    placed++;
  }

  // Closing horizon ring of towering conifers behind Forgotten Citadel & framing Royal Castle perimeter
  const horizonTrees = Math.round(38 * qScale);
  for (let i = 0; i < horizonTrees; i++) {
    const z = -139 - rng() * 18;
    const x = -54 + (i / Math.max(1, horizonTrees - 1)) * 108 + (rng() - 0.5) * 3.0;
    if (tooCloseObstacle(x, z, 2.0)) continue;
    const id: ForestAssetId = i % 2 === 0 ? 'pine_hero_01' : 'fir_hero_01';
    pushGroundAsset(id, x, z, 0.95 + rng() * 0.35, rng() * Math.PI * 2, 0.4, 1.0);
  }
  const citadelFlankCount = Math.round(34 * qScale);
  for (let i = 0; i < citadelFlankCount; i++) {
    const isRoyalFlank = i % 2 === 0;
    const rx = isRoyalFlank ? 72.5 + rng() * 11.0 : (rng() > 0.5 ? 1 : -1) * (31.0 + rng() * 16.0);
    const rz = isRoyalFlank ? -68.0 + rng() * 44.0 : -140.0 + rng() * 44.0;
    if (isProtectedOpenWorldZone(rx, rz) || tooCloseObstacle(rx, rz, 2.1)) continue;
    const id: ForestAssetId = i % 3 === 0 ? 'fir_hero_01' : 'pine_hero_01';
    pushGroundAsset(id, rx, rz, 0.88 + rng() * 0.36, rng() * Math.PI * 2, 0.36, 0.95);
  }

  // 6. FULL POLY HAVEN YOUNG PINES & FIRS (3.5-4.8m mid-story tree depth along trail flanks)
  const saplingCount = Math.round(74 * qScale);
  for (let i = 0; i < saplingCount; i++) {
    const z = 36 - rng() * 126;
    const tx = getTrailCenterX(z);
    // Keep Chapter 5 Sanctuary approach trail corridor completely open & dramatic up to ruins courtyard (-92)
    const minClear = z < -41 && z > -90 ? 7.2 : 3.2;
    const side = i % 2 === 0 ? 1 : -1;
    const x = tx + side * (minClear + Math.pow(rng(), 0.7) * 16.5);
    if (sampleWaterCarve(x, z).inWater || nearChapterCamera(x, z) || isProtectedOpenWorldZone(x, z) || tooCloseObstacle(x, z, 1.1)) continue;
    const id: ForestAssetId = i % 2 === 0 ? 'pine_sapling' : 'fir_sapling';
    const scale = 0.82 + rng() * 0.48;
    pushGroundAsset(id, x, z, scale, rng() * Math.PI * 2, 0.14, 0.5 * scale);
  }

  // 7. EMBEDDED RIVERBANK BOULDERS, MOSSY ROCKS, EXPOSED ROOTS & JUMPABLE FALLEN LOGS
  const riverBoulderSpots: Array<[number, number, ForestAssetId, number]> = [
    [-6.6, -22.2, 'boulder_granite', 1.05],
    [-11.2, -21.8, 'boulder_granite', 1.15],
    [-11.4, -30.8, 'moss_rock_01', 1.18],
    [-6.2, -30.6, 'moss_rock_02', 0.98],
    [4.6, -26.2, 'moss_rock_01', 1.02],
    [7.4, -29.0, 'boulder_granite', 0.95],
    [-6.8, 22.0, 'moss_rock_01', 1.15],
    [6.6, 22.8, 'boulder_granite', 1.1],
  ];
  for (const [x, z, id, s] of riverBoulderSpots) {
    const isSmallRock = id !== 'boulder_granite';
    // Clamp waterfall cove rocks securely down near basin floor so none perch overhanging cliff ledges
    const baseRawY = sampleTerrainY(x, z);
    const groundedY = x < -9.0 && z > -33 && z < -20 ? Math.min(baseRawY, 0.25) : baseRawY;
    placements[id].push({ x, y: groundedY - 0.36, z, scale: s, rotY: rng() * Math.PI * 2 });
    obstacles.push({
      x,
      z,
      radius: 0.92 * s,
      clearanceY: isSmallRock ? 0.78 : undefined,
      height: isSmallRock ? 1.1 : 2.1,
      kind: 'rock',
    });
  }

  const propRocks = Math.round(58 * qScale);
  for (let i = 0; i < propRocks; i++) {
    const z = 34 - rng() * 120;
    const tx = getTrailCenterX(z);
    const side = i % 2 === 0 ? -1 : 1;
    const x = tx + side * (2.7 + rng() * 16.0);
    if (sampleWaterCarve(x, z).inWater || isSteepSlope(x, z) || isProtectedOpenWorldZone(x, z) || (x < -8.0 && z > -37 && z < -16) || tooCloseObstacle(x, z, 0.95)) continue;
    const rRoll = rng();
    const id: ForestAssetId =
      rRoll < 0.45 ? 'moss_rock_01' : rRoll < 0.75 ? 'moss_rock_02' : 'boulder_granite';
    const s = 0.78 + rng() * 0.92;
    const jumpable = id !== 'boulder_granite' || s < 0.95;
    pushGroundAsset(
      id,
      x,
      z,
      s,
      rng() * Math.PI * 2,
      0.28,
      0.72 * s,
      jumpable ? 0.75 : undefined,
      1.3 * s,
      'rock'
    );
  }

  // Curated trailside fallen logs & small obstacles ready for horse jumping
  pushGroundAsset('dead_log_pine', getTrailCenterX(18) + 2.8, 18, 1.05, 0.4, 0.14, 0.85, 0.55, 0.6, 'log');
  pushGroundAsset('dead_log_pine', getTrailCenterX(-45) - 2.9, -45, 1.05, 1.1, 0.14, 0.85, 0.55, 0.6, 'log');

  const logCount = Math.round(28 * qScale);
  for (let i = 0; i < logCount; i++) {
    const z = 28 - rng() * 102;
    const tx = getTrailCenterX(z);
    const side = i % 2 === 0 ? 1 : -1;
    const x = tx + side * (3.6 + rng() * 13.0);
    if (sampleWaterCarve(x, z).inWater || isSteepSlope(x, z) || isProtectedOpenWorldZone(x, z) || tooCloseObstacle(x, z, 1.4)) continue;
    const r = rng();
    const id: ForestAssetId = r < 0.36 ? 'fallen_log' : r < 0.72 ? 'dead_log_pine' : 'tree_roots';
    pushGroundAsset(id, x, z, 0.95 + rng() * 0.45, rng() * Math.PI * 2, 0.18, 0.95, 0.68, 0.9, 'log');
  }

  // Anchor exposed roots directly around tree trunks so trunks root organically
  const rootAnchorStep = Math.max(1, Math.floor(coniferSpots.length / Math.max(1, Math.round(24 * qScale))));
  for (let i = 0; i < coniferSpots.length; i += rootAnchorStep) {
    const [cx, cz] = coniferSpots[i];
    const ang = rng() * Math.PI * 2;
    const rx = cx + Math.cos(ang) * 0.65;
    const rz = cz + Math.sin(ang) * 0.65;
    pushGroundAsset('tree_roots', rx, rz, 0.85 + rng() * 0.35, ang, 0.14);
  }

  // 8. DENSE MULTI-LAYER SHRUBS, FERNS & GRASS MATS
  // Real 1.7m Poly Haven woodland bushes (shrub_02_a + k) framing the forest corridor
  const bushCount = Math.round(92 * qScale);
  for (let i = 0; i < bushCount; i++) {
    const z = 35 - rng() * 120;
    const tx = getTrailCenterX(z);
    const inFlowerZone = z < -39 && z > -63;
    const minOff = inFlowerZone ? 5.2 : 2.65;
    const side = rng() > 0.5 ? 1 : -1;
    const x = tx + side * (minOff + Math.pow(rng(), 0.75) * 15.0);
    if (sampleWaterCarve(x, z).inWater || nearChapterCamera(x, z) || isProtectedOpenWorldZone(x, z) || tooCloseObstacle(x, z, 1.2)) continue;
    pushGroundAsset('shrub_woodland', x, z, 0.75 + rng() * 0.52, rng() * Math.PI * 2, 0.12);
  }

  const isGroundCoverExcluded = (x: number, z: number): boolean => {
    const wc = sampleWaterCarve(x, z);
    if (wc.inWater || wc.wetness > 0.25) return true;
    if (nearChapterCamera(x, z) || isProtectedOpenWorldZone(x, z)) return true;
    const bw = sampleBiomeWeights(x, z);
    if (bw.trail > 0.06) return true;
    return false;
  };

  // Flowering wildflower meadows & blossom clumps (heavily bursting across Area 4 Flower Valley + sunlit pockets)
  const flowerBushCount = Math.round(165 * qScale);
  for (let i = 0; i < flowerBushCount; i++) {
    const inValleyBias = i % 4 !== 0;
    const z = inValleyBias ? -37.5 - rng() * 27.5 : 33 - rng() * 114;
    const tx = getTrailCenterX(z);
    const minOff = z < -37 && z > -65 ? 2.4 : 2.85;
    const side = rng() > 0.5 ? 1 : -1;
    const x = tx + side * (minOff + Math.pow(rng(), 0.86) * 14.5);
    if (isGroundCoverExcluded(x, z)) continue;
    pushGroundAsset('shrub_flower', x, z, 0.92 + rng() * 0.45, rng() * Math.PI * 2, 0.08);
  }

  // Dense multi-frond fern mounds bordering trail shadows, stream banks & boulders
  const fernCount = Math.round(185 * qScale);
  for (let i = 0; i < fernCount; i++) {
    const z = 35 - rng() * 118;
    const tx = getTrailCenterX(z);
    const side = rng() > 0.5 ? 1 : -1;
    const x = tx + side * (2.3 + Math.pow(rng(), 0.85) * 13.0);
    if (isGroundCoverExcluded(x, z)) continue;
    const id: ForestAssetId = i % 2 === 0 ? 'fern_cluster_01' : 'fern_cluster_02';
    pushGroundAsset(id, x, z, 0.94 + rng() * 0.52, rng() * Math.PI * 2, 0.08);
  }

  // Dense trailside grass mats concentrated along visible 2.2m-14m woodland banks & Area 4 meadow
  const grassCount = Math.round(380 * qScale);
  for (let i = 0; i < grassCount; i++) {
    const z = 37 - rng() * 124;
    const tx = getTrailCenterX(z);
    const inFlowerZone = z < -37 && z > -66;
    const side = rng() > 0.5 ? 1 : -1;
    const minOff = inFlowerZone ? 2.25 : 2.35;
    const x = tx + side * (minOff + Math.pow(rng(), 0.92) * 12.5);
    if (isGroundCoverExcluded(x, z)) continue;
    const id: ForestAssetId = inFlowerZone || rng() < 0.44 ? 'grass_tuft_meadow' : 'grass_tuft_forest';
    pushGroundAsset(id, x, z, 0.92 + rng() * 0.52, rng() * Math.PI * 2, 0.08);
  }

  return { placements, wildflowers, obstacles };
}

/** Adjust a straight target step to follow the curved trail spline and steer smoothly around tree/rock trunks. */
export function steerForestHorseTarget(
  curX: number,
  curZ: number,
  goalX: number,
  goalZ: number,
  obstacles: ObstacleCircle[]
): [number, number] {
  const totalDist = Math.hypot(goalX - curX, goalZ - curZ);
  let targetX = goalX;
  let targetZ = goalZ;

  // For long transitions along Z in main central forest, pull intermediate waypoint toward winding trail centerline
  if (totalDist > 7.5 && Math.abs(goalX) < 12.0 && Math.abs(curX) < 16.0) {
    const dirSign = goalZ < curZ ? -1 : 1;
    const stepZ = curZ + dirSign * Math.min(totalDist * 0.55, 6.5);
    const trailX = getTrailCenterX(stepZ);
    const trailBlend = Math.min(0.85, totalDist / 20.0);
    targetX = goalX * (1 - trailBlend) + trailX * trailBlend;
    targetZ = stepZ;
  }

  // Gentle repulsive steering away from nearby solid obstacles (trees, boulders, ruins)
  for (let i = 0; i < obstacles.length; i++) {
    const o = obstacles[i];
    const safeR = o.radius + 1.05;
    const dx = curX - o.x;
    const dz = curZ - o.z;
    const d = Math.hypot(dx, dz);
    if (d < safeR && d > 1e-4) {
      const push = (safeR - d) * 1.4;
      targetX += (dx / d) * push;
      targetZ += (dz / d) * push;
    }
  }

  return [targetX, targetZ];
}

export interface CollisionResolution {
  x: number;
  z: number;
  collided: boolean;
  jumpedOver: boolean;
  jumpableNearby: boolean;
}

/** Resolve player horse XZ position against solid trees, cliffs, boulders & jumpable logs. */
export function resolveHorseCollision(
  rawX: number,
  rawZ: number,
  horseRadius: number,
  airHeight: number,
  obstacles: ObstacleCircle[]
): CollisionResolution {
  let x = clamp(rawX, WORLD_BOUNDS.minX, WORLD_BOUNDS.maxX);
  let z = clamp(rawZ, WORLD_BOUNDS.minZ, WORLD_BOUNDS.maxZ);
  let collided = x !== rawX || z !== rawZ;
  let jumpedOver = false;
  let jumpableNearby = false;

  // Prevent walking up the vertical waterfall gorge cliff face on west cove
  if (z > -34 && z < -18 && x < -11.4) {
    x = -11.4;
    collided = true;
  }

  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < obstacles.length; i++) {
      const o = obstacles[i];
      const dx = x - o.x;
      const dz = z - o.z;
      const d = Math.hypot(dx, dz);
      const minD = o.radius + horseRadius;

      if (o.clearanceY !== undefined && d < minD + 2.4) {
        jumpableNearby = true;
      }

      if (d < minD) {
        if (o.clearanceY !== undefined && airHeight >= o.clearanceY) {
          jumpedOver = true;
          continue;
        }
        collided = true;
        if (d > 1e-4) {
          const push = minD - d;
          x += (dx / d) * push;
          z += (dz / d) * push;
        } else {
          x += minD;
        }
      }
    }
  }

  x = clamp(x, WORLD_BOUNDS.minX, WORLD_BOUNDS.maxX);
  z = clamp(z, WORLD_BOUNDS.minZ, WORLD_BOUNDS.maxZ);
  return { x, z, collided, jumpedOver, jumpableNearby };
}

/** Pull third-person camera inward cleanly whenever trees, cliffs, or ground obstruct the view ray. */
export function clampCameraAntiClip(
  targetX: number,
  targetY: number,
  targetZ: number,
  desiredX: number,
  desiredY: number,
  desiredZ: number,
  obstacles: ObstacleCircle[]
): [number, number, number] {
  const dx = desiredX - targetX;
  const dy = desiredY - targetY;
  const dz = desiredZ - targetZ;
  let maxFrac = 1.0;

  const steps = 8;
  for (let s = 1; s <= steps; s++) {
    const t = s / steps;
    const px = targetX + dx * t;
    const py = targetY + dy * t;
    const pz = targetZ + dz * t;

    const surfY = sampleTerrainY(px, pz) + 0.65;
    if (py < surfY && s > 1) {
      maxFrac = Math.min(maxFrac, Math.max(0.32, (s - 0.5) / steps));
    }

    for (let i = 0; i < obstacles.length; i++) {
      const o = obstacles[i];
      const obsTopY = sampleTerrainY(o.x, o.z) + (o.height ?? 6.0);
      if (py < obsTopY && Math.hypot(px - o.x, pz - o.z) < o.radius + 0.45) {
        maxFrac = Math.min(maxFrac, Math.max(0.35, (s - 0.8) / steps));
      }
    }
  }

  const outX = targetX + dx * maxFrac;
  const outZ = targetZ + dz * maxFrac;
  const outY = Math.max(targetY + dy * maxFrac, sampleTerrainY(outX, outZ) + 0.72);
  return [outX, outY, outZ];
}

/** Resolve active realm zone label smoothly from player XZ position across forest & castles. */
export function getAreaInfoAtPosition(x: number, z: number): { chapterId: ChapterId; name: string } {
  if (x >= 20 && z >= -68 && z <= -24) return { chapterId: 6, name: 'Sunspire Palace' };
  if (x >= 4 && z >= -52 && z <= -40) return { chapterId: 6, name: 'Royal Causeway' };
  if (z < ANCIENT_BRIDGE_Z_MIN) return { chapterId: 7, name: 'Forgotten Citadel' };
  if (z <= ANCIENT_BRIDGE_Z_MAX) return { chapterId: 7, name: 'Ruined Chasm Bridge' };
  if (z >= 14) return { chapterId: 1, name: 'Forest Entrance' };
  if (z >= -12) return { chapterId: 2, name: 'Ancient Forest' };
  if (z >= -37) return { chapterId: 3, name: 'Waterfall Sanctuary' };
  if (z >= -61) return { chapterId: 4, name: 'Flower Valley' };
  return { chapterId: 5, name: 'Legendary Trail' };
}

/** Backwards-compatible Z-only lookup wrapper. */
export function getAreaInfoAtZ(z: number): { chapterId: ChapterId; name: string } {
  return getAreaInfoAtPosition(0, z);
}

