import type { ChapterId, GraphicsQuality } from '../../types/studio';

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
  | 'moss_patch'
  | 'moss_rock_01'
  | 'moss_rock_02'
  | 'boulder_granite'
  | 'cliff_wall'
  | 'cliff_gorge'
  | 'fallen_log'
  | 'dead_log_pine'
  | 'tree_roots'
  | 'ancient_ruins_01'
  | 'ancient_ruins_02';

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

export const WORLD_BOUNDS = { minX: -40, maxX: 40, minZ: -93, maxZ: 38 };

export const WATER_POOL_CENTER = { x: -9.5, z: -26.5 };
export const WATER_SURFACE_Y = -0.58;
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
  // Plunge pool under waterfall on west ridge (x ~ -11.5, z ~ -26.0)
  const pdx = x - WATER_POOL_CENTER.x;
  const pdz = z - WATER_POOL_CENTER.z;
  const poolDist = Math.hypot(pdx / 1.15, pdz / 0.95);
  const poolCarve = (1.0 - smoothstep(3.8, 7.6, poolDist)) * 1.55;

  // Winding brook flowing from pool past trail crossing out to x = +38
  let streamCarve = 0;
  let streamWet = 0;
  if (x > -12.0 && x < 42.0) {
    const sz = getStreamCenterZ(x);
    const trailX = getTrailCenterX(z);
    const onBridgeApproach = 1.0 - smoothstep(1.2, 2.9, Math.abs(x - trailX));
    const sDist = Math.abs(z - sz);
    const width = 1.9 + Math.sin(x * 0.3) * 0.35;
    // Deep enough for water, slightly shallower stone ford where trail crosses
    const depthScale = 1.05 - onBridgeApproach * 0.52;
    streamCarve = (1.0 - smoothstep(width * 0.45, width + 1.4, sDist)) * depthScale;
    streamWet = 1.0 - smoothstep(width * 0.6, width + 3.2, sDist);
  }

  const totalCarve = Math.max(poolCarve, streamCarve);
  const poolWet = 1.0 - smoothstep(4.8, 9.6, poolDist);
  const wetness = Math.max(poolWet, streamWet);
  return {
    inWater: totalCarve > 0.38,
    carve: totalCarve,
    wetness,
  };
}

/** Continuous multi-biome forest heightfield across all 5 connected areas. */
export function sampleTerrainY(x: number, z: number): number {
  const tx = getTrailCenterX(z);
  const distTrail = Math.abs(x - tx);

  // Trail corridor stays flat/banked smoothly for natural hoof footing
  const trailFlatten = smoothstep(2.4, 9.2, distTrail);

  // Natural rolling woodland hills & ridges
  const macroRoll =
    Math.sin(z * 0.045 + 0.3) * 0.35 +
    Math.cos(x * 0.075) * 0.25 +
    Math.sin(x * 0.14 + z * 0.09) * 0.18;

  // Framing woodland slopes on left & right flanks (gentle rolling topography)
  const valleyRise = trailFlatten * (Math.pow(clamp((distTrail - 5.5) / 28.0, 0, 1.4), 1.45) * 4.2);

  // Steep west cliff massif backing Waterfall Sanctuary ONLY on x < -10.5 (never blocking the center trail!)
  const wfWest = 1.0 - smoothstep(-21.0, -10.5, x);
  const wfSpan = smoothstep(-38.0, -30.0, z) * (1.0 - smoothstep(-22.0, -14.0, z));
  const waterfallCliff = wfWest * wfSpan * 8.2;

  // Area 4 Flower Valley warm sunlit meadow bowl (z in [-66, -40])
  const meadowMask = smoothstep(-66.0, -56.0, z) * (1.0 - smoothstep(-46.0, -37.0, z));
  const meadowLeveling = 1.0 - meadowMask * 0.55;

  // Area 5 Legendary Ridge leading up to Kingdom Citadel (z < -68)
  const citadelPlateau = smoothstep(-62.0, -82.0, z) * 1.45;

  let h =
    macroRoll * (0.35 + 0.65 * trailFlatten) * meadowLeveling +
    valleyRise * meadowLeveling +
    waterfallCliff +
    citadelPlateau;

  // Subtract carved waterfall plunge pool & stream bed (skip raised stone ford crest slightly)
  const { carve } = sampleWaterCarve(x, z);
  h -= carve * 1.25;

  // Keep stone ford deck just above water surface (WATER_SURFACE_Y = -0.58)
  if (distTrail < 2.3 && z > -31.5 && z < -23.5) {
    h = Math.max(h, WATER_SURFACE_Y + 0.14);
  }

  return h;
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
  const trail = 1.0 - smoothstep(1.6, 4.4, distTrail);

  // Flower Valley open clearing (Area 4)
  const meadowZ = smoothstep(-66.0, -56.0, z) * (1.0 - smoothstep(-44.0, -35.0, z));
  const meadowR = 1.0 - smoothstep(6.0, 22.0, distTrail);
  const meadow = meadowZ * meadowR;

  const { wetness } = sampleWaterCarve(x, z);
  const ruinsMoss = smoothstep(-24.0, -4.0, z) * (1.0 - smoothstep(6.0, 18.0, z)) * 0.65;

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
    moss_patch: [],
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
  };
  const obstacles: ObstacleCircle[] = [];
  const wildflowers: ForestLayout['wildflowers'] = [];

  const qScale = quality === 'low' ? 0.38 : quality === 'medium' ? 0.56 : 1.0;

  const tooCloseObstacle = (x: number, z: number, minGap: number): boolean => {
    for (let i = 0; i < obstacles.length; i++) {
      const o = obstacles[i];
      const d = Math.hypot(x - o.x, z - o.z);
      if (d < o.radius + minGap) return true;
    }
    return false;
  };

  const pushGroundAsset = (
    id: ForestAssetId,
    x: number,
    z: number,
    scale: number,
    rotY: number,
    sinkBias = 0.08,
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

  // Solid architectural & waterfall cliff blockers so player horse & camera respect geometry cleanly
  obstacles.push(
    { x: -4.5, z: -68, radius: 1.15, height: 9.5, kind: 'pillar' },
    { x: 4.5, z: -68, radius: 1.15, height: 9.5, kind: 'pillar' },
    { x: -16.4, z: -26.5, radius: 4.8, height: 9.5, kind: 'cliff' },
    { x: -18.2, z: -18.5, radius: 4.6, height: 9.0, kind: 'cliff' },
    { x: -16.5, z: -34.2, radius: 4.2, height: 6.5, kind: 'cliff' }
  );

  // 1. WATERFALL SANCTUARY CLIFF MASSIF (deeply embedded base, zero air gap!)
  placements.cliff_gorge.push(
    { x: -16.4, y: sampleTerrainY(-15.5, -26.5) - 4.4, z: -26.5, scale: 1.12, rotY: Math.PI * 0.48, rotX: 0.08 },
    { x: -18.2, y: sampleTerrainY(-16.5, -18.5) - 4.5, z: -18.5, scale: 1.04, rotY: Math.PI * 0.56, rotX: 0.06 }
  );
  placements.cliff_wall.push(
    { x: -16.5, y: sampleTerrainY(-15.0, -34.2) - 2.6, z: -34.2, scale: 1.15, rotY: Math.PI * 0.4 },
    { x: -24.5, y: sampleTerrainY(-23.0, -25.0) - 2.4, z: -25.0, scale: 1.25, rotY: Math.PI * 0.52 }
  );

  // 2. ANCIENT FOREST RUINS (mossy castle remnants tucked gently into tree-lined flanks)
  pushGroundAsset('ancient_ruins_02', -16.5, -4.5, 0.9, 0.42, 0.75, 3.0, undefined, 5.0, 'ruin');
  pushGroundAsset('ancient_ruins_02', 17.5, -13.5, 0.92, -0.82, 0.75, 3.0, undefined, 5.0, 'ruin');
  pushGroundAsset('ancient_ruins_02', -15.5, -73.5, 0.88, 0.62, 0.75, 3.0, undefined, 5.0, 'ruin');
  pushGroundAsset('ancient_ruins_01', 18.5, -82.0, 0.78, -2.1, 0.8, 3.4, undefined, 6.0, 'ruin');

  // 3. FLOWER VALLEY JACARANDA BLOOMING TREES (Area 4 meadow rim: visible purple blossom crowns!)
  const jacarandaSpots: Array<[number, number, number]> = [
    [-8.8, -43.5, 0.78],
    [8.6, -46.0, 0.82],
    [-11.5, -52.5, 0.86],
    [9.8, -55.0, 0.76],
    [-8.2, -60.5, 0.74],
    [9.2, -62.5, 0.72],
    [15.5, -50.0, 0.85],
    [-15.5, -48.5, 0.8],
  ];
  for (const [x, z, s] of jacarandaSpots) {
    pushGroundAsset('jacaranda_tree', x, z, s, rng() * Math.PI * 2, 0.2, 1.25);
  }

  // 4. WOODLAND & ISLAND BROADLEAF TREES framing trail corridor closely (low lush canopy!)
  const broadleafCount = Math.round(44 * qScale);
  for (let i = 0; i < broadleafCount; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const z = 32 - rng() * 108;
    const tx = getTrailCenterX(z);
    const inFlowerClearing = z < -39 && z > -65;
    const minDist = inFlowerClearing ? 7.8 : 4.2;
    const x = tx + side * (minDist + Math.pow(rng(), 0.8) * 14.0);
    if (sampleWaterCarve(x, z).inWater || tooCloseObstacle(x, z, 2.3)) continue;
    const id: ForestAssetId = i % 2 === 0 ? 'woodland_tree' : 'island_tree';
    const scale = 1.15 + rng() * 0.55;
    pushGroundAsset(id, x, z, scale, rng() * Math.PI * 2, 0.16, 0.85 * scale);
  }

  // 5. TOWERING CONIFERS (Pines & Silver Firs) close-framing Areas 1, 2, 3, 5 + distant ridge
  const heroConiferCount = Math.round(92 * qScale);
  let placed = 0;
  let attempts = 0;
  while (placed < heroConiferCount && attempts < heroConiferCount * 5) {
    attempts++;
    const z = 38 - rng() * 140;
    const tx = getTrailCenterX(z);
    const inFlowerClearing = z < -40 && z > -65;
    const inArrivalGlade = z > 22;
    const minClearance = inFlowerClearing ? 12.5 : inArrivalGlade ? 5.2 : 4.1;
    const maxSpread = 34.0;
    const side = rng() > 0.5 ? 1 : -1;
    const x = tx + side * (minClearance + Math.pow(rng(), 0.85) * (maxSpread - minClearance));

    if (x > -15 && x < -3 && z > -32 && z < -20) continue;
    if (sampleWaterCarve(x, z).inWater) continue;
    if (tooCloseObstacle(x, z, 2.4)) continue;

    const pick = placed % 3;
    const id: ForestAssetId = pick === 0 ? 'pine_hero_01' : pick === 1 ? 'fir_hero_01' : 'pine_hero_02';
    const scale = 0.72 + rng() * 0.36;
    pushGroundAsset(id, x, z, scale, rng() * Math.PI * 2, 0.3, 0.95 * scale);
    placed++;
  }

  // 6. YOUNG SAPLINGS & EYE-LEVEL CONIFERS framing the forest trail edge
  const saplingCount = Math.round(68 * qScale);
  for (let i = 0; i < saplingCount; i++) {
    const z = 35 - rng() * 124;
    const tx = getTrailCenterX(z);
    const minClear = z < -40 && z > -65 ? 8.5 : 3.3;
    const side = i % 2 === 0 ? 1 : -1;
    const x = tx + side * (minClear + Math.pow(rng(), 0.75) * 16.0);
    if (sampleWaterCarve(x, z).inWater || tooCloseObstacle(x, z, 1.15)) continue;
    const id: ForestAssetId = i % 2 === 0 ? 'pine_sapling' : 'fir_sapling';
    const scale = 1.25 + rng() * 0.95;
    pushGroundAsset(id, x, z, scale, rng() * Math.PI * 2, 0.08, 0.45);
  }

  // 7. RIVERBANK BOULDERS, MOSSY ROCKS, FALLEN LOGS & ANCIENT ROOTS
  const riverBoulderSpots: Array<[number, number, ForestAssetId, number]> = [
    [-4.8, -23.6, 'boulder_granite', 0.95],
    [-13.5, -22.2, 'boulder_granite', 1.15],
    [-13.2, -30.8, 'moss_rock_01', 1.25],
    [-5.6, -31.0, 'moss_rock_02', 0.95],
    [-3.2, -24.2, 'moss_rock_01', 1.05],
    [4.4, -26.2, 'moss_rock_01', 0.95],
    [7.2, -29.2, 'boulder_granite', 0.85],
    [-6.8, 22.0, 'moss_rock_01', 1.15],
    [6.6, 22.8, 'boulder_granite', 1.05],
  ];
  for (const [x, z, id, s] of riverBoulderSpots) {
    const isSmallRock = id !== 'boulder_granite';
    pushGroundAsset(
      id,
      x,
      z,
      s,
      rng() * Math.PI * 2,
      0.22,
      0.95 * s,
      isSmallRock ? 0.78 : undefined,
      isSmallRock ? 1.1 : 2.1,
      'rock'
    );
  }

  const propRocks = Math.round(48 * qScale);
  for (let i = 0; i < propRocks; i++) {
    const z = 32 - rng() * 116;
    const tx = getTrailCenterX(z);
    const side = i % 2 === 0 ? -1 : 1;
    const x = tx + side * (2.8 + rng() * 15.0);
    if (tooCloseObstacle(x, z, 1.0)) continue;
    const rRoll = rng();
    const id: ForestAssetId =
      rRoll < 0.45 ? 'moss_rock_01' : rRoll < 0.72 ? 'moss_rock_02' : 'boulder_granite';
    const s = 0.72 + rng() * 0.85;
    const jumpable = id !== 'boulder_granite' || s < 0.95;
    pushGroundAsset(
      id,
      x,
      z,
      s,
      rng() * Math.PI * 2,
      0.16,
      0.72 * s,
      jumpable ? 0.75 : undefined,
      1.3 * s,
      'rock'
    );
  }

  // Curated trailside fallen logs & small obstacles ready for horse jumping
  pushGroundAsset('dead_log_pine', getTrailCenterX(18) + 2.8, 18, 1.05, 0.4, 0.1, 0.85, 0.55, 0.6, 'log');
  pushGroundAsset('dead_log_pine', getTrailCenterX(-45) - 2.9, -45, 1.05, 1.1, 0.1, 0.85, 0.55, 0.6, 'log');

  const logCount = Math.round(22 * qScale);
  for (let i = 0; i < logCount; i++) {
    const z = 25 - rng() * 96;
    const tx = getTrailCenterX(z);
    const side = i % 2 === 0 ? 1 : -1;
    const x = tx + side * (4.1 + rng() * 12.0);
    if (sampleWaterCarve(x, z).inWater || tooCloseObstacle(x, z, 1.6)) continue;
    const r = rng();
    const id: ForestAssetId = r < 0.35 ? 'fallen_log' : r < 0.72 ? 'dead_log_pine' : 'tree_roots';
    pushGroundAsset(id, x, z, 0.9 + rng() * 0.45, rng() * Math.PI * 2, 0.14, 1.0, 0.68, 0.9, 'log');
  }

  // 8. LUSH LAYERED GROUND VEGETATION concentrated visibly beside trail borders
  const fernCount = Math.round(160 * qScale);
  for (let i = 0; i < fernCount; i++) {
    const z = 34 - rng() * 114;
    const tx = getTrailCenterX(z);
    const side = rng() > 0.5 ? 1 : -1;
    const x = tx + side * (2.05 + Math.pow(rng(), 0.72) * 14.5);
    if (sampleWaterCarve(x, z).inWater) continue;
    const id: ForestAssetId = i % 2 === 0 ? 'fern_cluster_01' : 'fern_cluster_02';
    pushGroundAsset(id, x, z, 1.2 + rng() * 0.8, rng() * Math.PI * 2, 0.05);
  }

  const shrubCount = Math.round(110 * qScale);
  for (let i = 0; i < shrubCount; i++) {
    const z = 33 - rng() * 112;
    const tx = getTrailCenterX(z);
    const inFlowerZone = z < -37 && z > -66;
    const side = rng() > 0.5 ? 1 : -1;
    const x = tx + side * (2.3 + Math.pow(rng(), 0.75) * 14.0);
    if (sampleWaterCarve(x, z).inWater) continue;
    const id: ForestAssetId = inFlowerZone || rng() < 0.48 ? 'shrub_flower' : 'shrub_woodland';
    pushGroundAsset(id, x, z, 1.15 + rng() * 0.75, rng() * Math.PI * 2, 0.06);
  }

  const grassCount = Math.round(320 * qScale);
  for (let i = 0; i < grassCount; i++) {
    const z = 38 - rng() * 130;
    const tx = getTrailCenterX(z);
    const inFlowerZone = z < -37 && z > -66;
    const side = rng() > 0.5 ? 1 : -1;
    const x = tx + side * (1.85 + Math.pow(rng(), 0.65) * 16.0);
    if (sampleWaterCarve(x, z).inWater) continue;
    const id: ForestAssetId = inFlowerZone || rng() < 0.45 ? 'grass_tuft_meadow' : 'grass_tuft_forest';
    pushGroundAsset(id, x, z, 1.05 + rng() * 0.85, rng() * Math.PI * 2, 0.05);
  }

  const mossCount = Math.round(52 * qScale);
  for (let i = 0; i < mossCount; i++) {
    const z = 28 - rng() * 90;
    const tx = getTrailCenterX(z);
    const side = rng() > 0.5 ? 1 : -1;
    const x = tx + side * (2.2 + rng() * 12.0);
    if (sampleWaterCarve(x, z).inWater) continue;
    pushGroundAsset('moss_patch', x, z, 0.9 + rng() * 0.8, rng() * Math.PI * 2, 0.12);
  }

  // 9. FLOWER VALLEY BLOSSOM CLUSTERS (vivid Namaqualand gold/daisy/sapphire-violet blooms across Area 4)
  const palette = ['#ffd43b', '#fff099', '#d977ff', '#ff8c42', '#9be2ff'];
  const wildflowerCount = Math.round(420 * qScale);
  for (let i = 0; i < wildflowerCount; i++) {
    const z = -37.5 - rng() * 28.5;
    const tx = getTrailCenterX(z);
    const side = rng() > 0.5 ? 1 : -1;
    const x = tx + side * (1.8 + Math.pow(rng(), 0.62) * 16.0);
    if (sampleWaterCarve(x, z).inWater) continue;
    const y = sampleTerrainY(x, z) + 0.03;
    wildflowers.push({
      x,
      y,
      z,
      scale: 1.25 + rng() * 0.95,
      rotY: rng() * Math.PI * 2,
      colorHex: palette[i % palette.length],
    });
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

  // For long transitions along Z, pull intermediate waypoint toward winding forest trail centerline
  if (totalDist > 7.5) {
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

/** Resolve active forest zone label smoothly from player Z position. */
export function getAreaInfoAtZ(z: number): { chapterId: ChapterId; name: string } {
  if (z >= 14) return { chapterId: 1, name: 'Forest Entrance' };
  if (z >= -12) return { chapterId: 2, name: 'Ancient Forest' };
  if (z >= -37) return { chapterId: 3, name: 'Waterfall Sanctuary' };
  if (z >= -61) return { chapterId: 4, name: 'Flower Valley' };
  return { chapterId: 5, name: 'Legendary Trail' };
}

