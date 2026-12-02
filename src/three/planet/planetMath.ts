import * as THREE from 'three';

export const PLANET_SEA_RADIUS = 68.0;
export const PLANET_MIN_WADE_HEIGHT = -0.48; // Horse can wade coastal shallows safely, prevented from deep trenches

export type PlanetRegionId =
  | 'forest-royal'
  | 'desert-dunes'
  | 'frozen-glacier'
  | 'sapphire-ocean'
  | 'mountain-caverns';

export interface PlanetBiomeWeights {
  forest: number;
  desert: number;
  frozen: number;
  oceanSeabed: number;
  mountainRock: number;
  beachSand: number;
  coralShoal: number;
}

export interface PlanetSurfaceSample {
  height: number;
  radius: number;
  biomes: PlanetBiomeWeights;
  oasisBowl: number;
  frozenLakeMask: number;
}

export interface PlanetRegionConfig {
  id: PlanetRegionId;
  code: string;
  name: string;
  subtitle: string;
  description: string;
  dir: [number, number, number];
  horseForwardHint: [number, number, number];
  skyTop: string;
  fogColor: string;
  sunDir: [number, number, number];
  defaultOrbitDistance: number;
}

export interface PlanetObstacle {
  dir: THREE.Vector3;
  arcRadius: number;
  jumpable: boolean;
  label: string;
}

export type PlanetAssetKey =
  // Forest, Royal & Ancient Citadels (reused local GLBs - zero duplication)
  | 'forest_pine'
  | 'forest_fir'
  | 'forest_jacaranda'
  | 'forest_fern'
  | 'forest_shrub'
  | 'royal_tower'
  | 'royal_horse_statue'
  | 'royal_gothic_statue'
  | 'ancient_fort_gate'
  | 'ancient_fort_wall'
  | 'ancient_ruin_01'
  | 'ancient_ruin_02'
  // Mountain & Cave (reused + newly optimized)
  | 'mountain_massif'
  | 'mountain_cavern_cliff'
  | 'mountain_root_arch'
  | 'mountain_crag'
  | 'mountain_boulder'
  // Desert Continent (newly acquired & adapted CC0)
  | 'desert_quiver_tree'
  | 'desert_cliff'
  | 'desert_boulder'
  | 'desert_scrub_bush'
  | 'desert_dry_bush'
  | 'desert_ruin_gate'
  | 'oasis_palm'
  | 'oasis_fern'
  // Frozen Continent (newly acquired & derived CC0)
  | 'frozen_snow_pine'
  | 'frozen_glacier_spire'
  // Ocean & Coastal (newly acquired CC0)
  | 'coastal_cliff'
  | 'coastal_cliff_arch'
  | 'coastal_reef_shelf'
  | 'coastal_island_tree'
  | 'coastal_reef_rock'
  | 'coastal_coral_cluster'
  | 'coastal_shell'
  | 'harbor_pier'
  | 'harbor_ship';

export const PLANET_ASSET_PATHS: Record<PlanetAssetKey, string> = {
  forest_pine: '/models/forest/pine_hero_01.glb',
  forest_fir: '/models/forest/fir_hero_01.glb',
  forest_jacaranda: '/models/forest/jacaranda_tree.glb',
  forest_fern: '/models/forest/fern_cluster_01.glb',
  forest_shrub: '/models/open-world/woodland_shrub_03.glb',
  royal_tower: '/models/castles/fort_tower_round.glb',
  royal_horse_statue: '/models/castles/royal_horse_statue.glb',
  royal_gothic_statue: '/models/castles/royal_gothic_statue.glb',
  ancient_fort_gate: '/models/castles/fort_gate_wall.glb',
  ancient_fort_wall: '/models/castles/fort_wall_ruined.glb',
  ancient_ruin_01: '/models/forest/ancient_ruins_01.glb',
  ancient_ruin_02: '/models/forest/ancient_ruins_02.glb',

  mountain_massif: '/models/open-world/mountain_cliff_massif.glb',
  mountain_cavern_cliff: '/models/open-world/cavern_cliff_rock.glb',
  mountain_root_arch: '/models/open-world/ancient_root_arch.glb',
  mountain_crag: '/models/planet/mountain_crag_07.glb',
  mountain_boulder: '/models/planet/mountain_boulder_09.glb',

  desert_quiver_tree: '/models/planet/desert_quiver_tree.glb',
  desert_cliff: '/models/planet/desert_sandstone_cliff.glb',
  desert_boulder: '/models/planet/desert_boulder.glb',
  desert_scrub_bush: '/models/planet/desert_scrub_bush.glb',
  desert_dry_bush: '/models/planet/desert_dry_bush.glb',
  desert_ruin_gate: '/models/planet/desert_sandstone_ruin.glb',
  oasis_palm: '/models/planet/oasis_palm_canopy.glb',
  oasis_fern: '/models/planet/tropical_shore_fern.glb',

  frozen_snow_pine: '/models/planet/snow_pine_tree.glb',
  frozen_glacier_spire: '/models/planet/glacier_ice_spire.glb',

  coastal_cliff: '/models/planet/ocean_coastal_cliff.glb',
  coastal_cliff_arch: '/models/planet/ocean_cliff_arch.glb',
  coastal_reef_shelf: '/models/planet/coastal_reef_shelf.glb',
  coastal_island_tree: '/models/planet/coastal_island_tree.glb',
  coastal_reef_rock: '/models/planet/underwater_reef_rock.glb',
  coastal_coral_cluster: '/models/planet/coral_reef_cluster.glb',
  coastal_shell: '/models/planet/coral_shell_relic.glb',
  harbor_pier: '/models/planet/harbor_wooden_pier.glb',
  harbor_ship: '/models/planet/royal_harbor_ship.glb',
};

export interface PlanetPropPlacement {
  dir: [number, number, number];
  heightOffset: number;
  scale: number;
  yaw: number;
  alignToSlope?: boolean;
  sectorId: number;
}

export interface PlanetWorldLayout {
  placements: Record<PlanetAssetKey, PlanetPropPlacement[]>;
  obstacles: PlanetObstacle[];
  sectorCenters: THREE.Vector3[];
}

function normVec(x: number, y: number, z: number): THREE.Vector3 {
  return new THREE.Vector3(x, y, z).normalize();
}

// Primary continental anchors around S^2 (geographically separated on one globe)
const FOREST_ANCHOR = normVec(0.06, 0.16, 0.985);
const ROYAL_PLATEAU_DIR = normVec(0.14, 0.20, 0.97);
const ANCIENT_KEEP_DIR = normVec(-0.18, 0.32, 0.93);

const DESERT_ANCHOR = normVec(0.95, -0.04, 0.309);
const OASIS_CENTER_DIR = normVec(0.89, 0.08, 0.449);
const DESERT_MESA_DIR = normVec(0.95, -0.09, -0.299);

const FROZEN_ANCHOR = normVec(0.0, 0.99, 0.14);
const FROZEN_LAKE_DIR = normVec(-0.14, 0.90, 0.413);

const MOUNTAIN_DIVIDE_A = normVec(0.55, 0.36, 0.753);
const MOUNTAIN_PASS_DIR = normVec(0.57, 0.16, 0.806);

const CORAL_ISLAND_A = normVec(-0.88, -0.02, 0.474);
const CORAL_ISLAND_B = normVec(-0.92, 0.09, -0.382);
const SOUTHERN_ARCHIPELAGO = normVec(-0.42, -0.70, -0.578);

export const PLANET_REGIONS: Record<PlanetRegionId, PlanetRegionConfig> = {
  'forest-royal': {
    id: 'forest-royal',
    code: 'I · ROYAL HEARTLAND',
    name: 'Emerald Forest & Royal Lands',
    subtitle: 'Temperate Highland & Citadel Outpost',
    description:
      'Ancient Scots pines, royal citadel towers, and weathered northern keeps perched above sapphire bays on the sunlit equator.',
    dir: [-0.04, 0.16, 0.986],
    horseForwardHint: [0.94, 0.20, -0.01],
    skyTop: '#081b2f',
    fogColor: '#0e2838',
    sunDir: [45, 52, 82],
    defaultOrbitDistance: 7.8,
  },
  'desert-dunes': {
    id: 'desert-dunes',
    code: 'II · SUNLIT EXANSE',
    name: 'Golden Dune Expanse & Oasis',
    subtitle: 'Wind-Rippled Dunes, Sandstone Cliffs & Spring',
    description:
      'Ride across sweeping golden sand dunes, sandstone mesas, dry desert scrub, ancient sandstone ruins, and an emerald oasis spring.',
    dir: [0.95, -0.04, 0.31],
    horseForwardHint: [-0.36, 0.58, 0.73],
    skyTop: '#1f2336',
    fogColor: '#3a2b1c',
    sunDir: [92, 40, 30],
    defaultOrbitDistance: 8.4,
  },
  'frozen-glacier': {
    id: 'frozen-glacier',
    code: 'III · ARCTIC CROWN',
    name: 'Frostcrown Glacier & Peaks',
    subtitle: 'Snow Pines, Ice Spires & Frozen Lake',
    description:
      'Traverse frosted pine ridges overlooking translucent glacier spires, frozen highland ice, and snow-swept northern mountain peaks.',
    dir: [-0.06, 0.92, 0.387],
    horseForwardHint: [-0.55, -0.25, 0.79],
    skyTop: '#071a30',
    fogColor: '#122c42',
    sunDir: [34, 82, 48],
    defaultOrbitDistance: 8.2,
  },
  'sapphire-ocean': {
    id: 'sapphire-ocean',
    code: 'IV · CORAL ARCHIPELAGO',
    name: 'Sapphire Ocean & Reef Isles',
    subtitle: 'Spherical Ocean Waves, Coastal Cliffs & Shoals',
    description:
      'Explore sunlit tropical island beaches, wooden piers, moored ships, shallow coral reefs, and spherical waves wrapping the entire globe.',
    dir: [-0.962, -0.172, 0.211],
    horseForwardHint: [0.06, -0.92, -0.39],
    skyTop: '#061d34',
    fogColor: '#0a2b40',
    sunDir: [-65, 38, 72],
    defaultOrbitDistance: 8.6,
  },
  'mountain-caverns': {
    id: 'mountain-caverns',
    code: 'V · CONTINENTAL DIVIDE',
    name: 'Highland Peaks & Cavern Pass',
    subtitle: 'Alpine Cordillera & Ancient Rock Arches',
    description:
      'Gallop through rugged granite passes and natural rock arches dividing the Emerald Forest, Sunlit Desert, and Frozen Crown.',
    dir: [0.54, 0.17, 0.824],
    horseForwardHint: [0.35, 0.68, -0.64],
    skyTop: '#0c1f33',
    fogColor: '#182b3a',
    sunDir: [58, 56, 64],
    defaultOrbitDistance: 8.6,
  },
};

function fract(x: number): number {
  return x - Math.floor(x);
}

function hash3(ix: number, iy: number, iz: number): number {
  const n = Math.sin(ix * 127.1 + iy * 311.7 + iz * 74.7) * 43758.5453123;
  return fract(n);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Deterministic seamless 3D lattice noise over R^3 (zero cube-face or pole seams). */
export function valueNoise3D(x: number, y: number, z: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const uz = fz * fz * (3 - 2 * fz);

  const c000 = hash3(ix, iy, iz);
  const c100 = hash3(ix + 1, iy, iz);
  const c010 = hash3(ix, iy + 1, iz);
  const c110 = hash3(ix + 1, iy + 1, iz);
  const c001 = hash3(ix, iy, iz + 1);
  const c101 = hash3(ix + 1, iy, iz + 1);
  const c011 = hash3(ix, iy + 1, iz + 1);
  const c111 = hash3(ix + 1, iy + 1, iz + 1);

  const x00 = lerp(c000, c100, ux);
  const x10 = lerp(c010, c110, ux);
  const x01 = lerp(c001, c101, ux);
  const x11 = lerp(c011, c111, ux);

  return lerp(lerp(x00, x10, uy), lerp(x01, x11, uy), uz) * 2.0 - 1.0;
}

export function fbm3D(x: number, y: number, z: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.52;
  let freq = 1.0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise3D(x * freq, y * freq, z * freq);
    freq *= 2.07;
    amp *= 0.48;
  }
  return sum;
}

export function ridged3D(x: number, y: number, z: number, octaves = 3): number {
  let sum = 0;
  let amp = 0.55;
  let freq = 1.0;
  for (let i = 0; i < octaves; i++) {
    const v = 1.0 - Math.abs(valueNoise3D(x * freq, y * freq, z * freq));
    sum += amp * v * v;
    freq *= 2.15;
    amp *= 0.5;
  }
  return sum;
}

function dotV(dx: number, dy: number, dz: number, v: THREE.Vector3): number {
  return dx * v.x + dy * v.y + dz * v.z;
}

/** Deterministic spherical planet heightfield & biome distribution evaluated purely on S^2. */
export function samplePlanetSurface(dx: number, dy: number, dz: number): PlanetSurfaceSample {
  const macroNoise = fbm3D(dx * 2.4 + 3.1, dy * 2.4 - 1.7, dz * 2.4 + 5.2, 4);
  const detailNoise = fbm3D(dx * 7.5 + 9.2, dy * 7.5 + 2.4, dz * 7.5 - 4.1, 3);
  const ridgeVal = ridged3D(dx * 3.8 - 2.2, dy * 3.8 + 4.0, dz * 3.8 + 1.5, 3);

  // Continental provenance masks (seamless dot products perturbed gently with 3D FBM)
  const wNoise = macroNoise * 0.11;
  const dForest = dotV(dx, dy, dz, FOREST_ANCHOR) + wNoise;
  const dDesert = dotV(dx, dy, dz, DESERT_ANCHOR) + wNoise * 0.9;
  const dFrozen = Math.max(dotV(dx, dy, dz, FROZEN_ANCHOR), dy * 1.04) + wNoise * 0.85;

  const forestCont = smoothstep(0.46, 0.76, dForest);
  const desertCont = smoothstep(0.46, 0.75, dDesert);
  const frozenCont = smoothstep(0.55, 0.80, dFrozen);

  // Archipelago islands in Sapphire Ocean
  const islandA = smoothstep(0.90, 0.968, dotV(dx, dy, dz, CORAL_ISLAND_A) + macroNoise * 0.04);
  const islandB = smoothstep(0.905, 0.972, dotV(dx, dy, dz, CORAL_ISLAND_B) + macroNoise * 0.04);
  const islandC = smoothstep(0.89, 0.965, dotV(dx, dy, dz, SOUTHERN_ARCHIPELAGO) + macroNoise * 0.05);
  const atollMask = Math.max(islandA, islandB, islandC);

  // Tighter tectonic mountain divide separating Forest / Desert / Frozen
  const dMount = Math.max(dotV(dx, dy, dz, MOUNTAIN_DIVIDE_A), dotV(dx, dy, dz, MOUNTAIN_PASS_DIR) * 0.96) + macroNoise * 0.04;
  const mountCordillera = smoothstep(0.84, 0.96, dMount);
  const passCarve = smoothstep(0.94, 0.992, dotV(dx, dy, dz, MOUNTAIN_PASS_DIR));

  // Compact sunken oasis spring inside Desert
  const dOasis = dotV(dx, dy, dz, OASIS_CENTER_DIR);
  const oasisBowl = smoothstep(0.988, 0.997, dOasis);

  // Frozen glacial lake basin inside Frozen Continent
  const dFrozenLake = dotV(dx, dy, dz, FROZEN_LAKE_DIR);
  const frozenLakeMask = smoothstep(0.955, 0.994, dFrozenLake);

  // Land vs Ocean base continental elevation
  const rawLandPresence = Math.min(1.0, forestCont * 1.05 + desertCont * 1.05 + frozenCont * 1.05 + atollMask);
  let height = -5.6 + macroNoise * 1.85 + rawLandPresence * 8.0;

  // Emerald Forest rolling hills + flattened Royal Citadel plateau
  if (forestCont > 0.01) {
    height += forestCont * (0.65 + detailNoise * 0.45);
    const royalFlat = smoothstep(0.962, 0.994, dotV(dx, dy, dz, ROYAL_PLATEAU_DIR));
    height = lerp(height, 2.95, royalFlat * 0.92);
    const ancientSpur = smoothstep(0.968, 0.995, dotV(dx, dy, dz, ANCIENT_KEEP_DIR));
    height = lerp(height, 3.65, ancientSpur * 0.86);
  }

  // Desert Continent wind-rippled dunes & flat-topped sandstone mesas
  if (desertCont > 0.01) {
    const duneWave = Math.sin(dx * 22.0 + dz * 16.0 + macroNoise * 3.8);
    const duneCrests = 1.0 - Math.abs(duneWave);
    const mesa = smoothstep(0.95, 0.99, dotV(dx, dy, dz, DESERT_MESA_DIR));
    height += desertCont * (duneCrests * 2.1 + detailNoise * 0.4 + mesa * 3.0);
    height = lerp(height, -0.82, oasisBowl * 0.92);
  }

  // Frozen Continent smoothed glacier peaks + frozen flat lake
  if (frozenCont > 0.01) {
    height += frozenCont * (ridgeVal * 2.25 + detailNoise * 0.42);
    height = lerp(height, 2.85, frozenLakeMask * 0.92);
  }

  // Continental mountain chain + carved pass for horseback traversal
  if (mountCordillera > 0.01) {
    const peakBoost = mountCordillera * (ridgeVal * 4.4 + 1.8) * (1.0 - passCarve * 0.72);
    height += peakBoost;
    height = lerp(height, 3.25, passCarve * 0.74);
  }

  // Coral archipelago islands
  if (atollMask > 0.01) {
    height += atollMask * (2.2 + ridgeVal * 1.15);
  }

  // Subtle submerged reef shelf bands near coasts
  const shoreBand = Math.exp(-Math.pow((height + 0.55) / 1.15, 2.0));
  const coralShoal = shoreBand * (1.0 - frozenCont) * (0.45 + 0.55 * smoothstep(-0.2, 0.4, macroNoise));
  const beachSand =
    Math.exp(-Math.pow((height - 0.15) / 0.85, 2.0)) *
    (1.0 - frozenCont) *
    Math.max(0.2, 1.0 - mountCordillera);

  // Biome surface material weights (clean continental isolation)
  const snowSuppr = 1.0 - smoothstep(0.16, 0.48, frozenCont);
  const forestW = Math.max(0, (forestCont * (1.0 - mountCordillera * 0.88) + atollMask * 0.45 + oasisBowl * 0.95) * snowSuppr);
  const desertW = Math.max(0, desertCont * (1.0 - oasisBowl * 0.82) * (1.0 - frozenCont) * (1.0 - mountCordillera * 0.92));
  const frozenW = Math.max(0, frozenCont + smoothstep(6.6, 9.5, height) * 0.65);
  const oceanW = smoothstep(0.15, -2.1, height);
  const rockW = Math.max(
    mountCordillera * 0.98,
    smoothstep(5.9, 8.6, height) * (1.0 - desertCont * 0.55),
    smoothstep(0.972, 0.996, dotV(dx, dy, dz, ANCIENT_KEEP_DIR)) * 0.42
  );

  return {
    height,
    radius: PLANET_SEA_RADIUS + height,
    biomes: {
      forest: forestW,
      desert: desertW,
      frozen: frozenW,
      oceanSeabed: oceanW,
      mountainRock: rockW,
      beachSand,
      coralShoal,
    },
    oasisBowl,
    frozenLakeMask,
  };
}

/** Finite-difference surface normal directly in R^3 so neighbouring Cube-Sphere chunks share identical normals. */
export function samplePlanetNormal(dx: number, dy: number, dz: number, target = new THREE.Vector3()): THREE.Vector3 {
  const eps = 0.008;
  const dir = new THREE.Vector3(dx, dy, dz).normalize();
  const ref = Math.abs(dir.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const t1 = new THREE.Vector3().crossVectors(ref, dir).normalize();
  const t2 = new THREE.Vector3().crossVectors(dir, t1).normalize();

  const p0 = dir.clone().multiplyScalar(samplePlanetSurface(dir.x, dir.y, dir.z).radius);

  const d1 = dir.clone().addScaledVector(t1, eps).normalize();
  const p1 = d1.clone().multiplyScalar(samplePlanetSurface(d1.x, d1.y, d1.z).radius);

  const d2 = dir.clone().addScaledVector(t2, eps).normalize();
  const p2 = d2.clone().multiplyScalar(samplePlanetSurface(d2.x, d2.y, d2.z).radius);

  const edge1 = p1.sub(p0);
  const edge2 = p2.sub(p0);
  target.crossVectors(edge1, edge2).normalize();
  if (target.dot(dir) < 0) target.negate();
  return target;
}

/** Equal-area spherified cube mapping: converts cube-face grid (u, v in [-1,1]) to seamless unit sphere S^2. */
export function cubeFaceUvToSphereDir(face: number, u: number, v: number): [number, number, number] {
  let x = 0;
  let y = 0;
  let z = 0;
  switch (face) {
    case 0: x = 1; y = v; z = -u; break;   // +X
    case 1: x = -1; y = v; z = u; break;   // -X
    case 2: x = u; y = 1; z = -v; break;   // +Y
    case 3: x = u; y = -1; z = v; break;   // -Y
    case 4: x = u; y = v; z = 1; break;    // +Z
    default: x = -u; y = v; z = -1; break; // -Z
  }
  const x2 = x * x;
  const y2 = y * y;
  const z2 = z * z;
  const sx = x * Math.sqrt(Math.max(0, 1 - y2 * 0.5 - z2 * 0.5 + (y2 * z2) / 3));
  const sy = y * Math.sqrt(Math.max(0, 1 - z2 * 0.5 - x2 * 0.5 + (z2 * x2) / 3));
  const sz = z * Math.sqrt(Math.max(0, 1 - x2 * 0.5 - y2 * 0.5 + (x2 * y2) / 3));
  const inv = 1 / (Math.hypot(sx, sy, sz) || 1);
  return [sx * inv, sy * inv, sz * inv];
}

/** Determine the active geographic region on the sphere from any unit vector. */
export function getPlanetRegionAtDir(dir: THREE.Vector3): PlanetRegionId {
  const candidates: Array<[PlanetRegionId, THREE.Vector3]> = [
    ['forest-royal', FOREST_ANCHOR],
    ['desert-dunes', DESERT_ANCHOR],
    ['frozen-glacier', FROZEN_ANCHOR],
    ['mountain-caverns', MOUNTAIN_PASS_DIR],
  ];
  let best: PlanetRegionId = 'sapphire-ocean';
  let bestScore = 0.42;
  for (const [id, anchor] of candidates) {
    const score = dir.dot(anchor);
    if (score > bestScore) {
      bestScore = score;
      best = id;
    }
  }
  const surf = samplePlanetSurface(dir.x, dir.y, dir.z);
  if (surf.height < -0.25 && surf.oasisBowl < 0.3) return 'sapphire-ocean';
  if (surf.biomes.frozen > 0.55) return 'frozen-glacier';
  if (surf.biomes.mountainRock > 0.65 && dir.dot(MOUNTAIN_DIVIDE_A) > 0.68) return 'mountain-caverns';
  return best;
}

/** Deterministic seeded scatter & landmark placement around the curved sphere surface. */
export function generatePlanetWorldLayout(quality: 'low' | 'medium' | 'high'): PlanetWorldLayout {
  let seed = 7919421;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // 26 uniform Fibonacci sphere sector centers for clean hemisphere/sector culling & LOD
  const sectorCenters: THREE.Vector3[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < 26; i++) {
    const y = 1 - (i / 25) * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const th = golden * i;
    sectorCenters.push(new THREE.Vector3(Math.cos(th) * r, y, Math.sin(th) * r));
  }

  const nearestSector = (d: THREE.Vector3): number => {
    let best = 0;
    let bestDot = -2;
    for (let i = 0; i < sectorCenters.length; i++) {
      const dp = d.dot(sectorCenters[i]);
      if (dp > bestDot) {
        bestDot = dp;
        best = i;
      }
    }
    return best;
  };

  const placements: Record<PlanetAssetKey, PlanetPropPlacement[]> = {
    forest_pine: [],
    forest_fir: [],
    forest_jacaranda: [],
    forest_fern: [],
    forest_shrub: [],
    royal_tower: [],
    royal_horse_statue: [],
    royal_gothic_statue: [],
    ancient_fort_gate: [],
    ancient_fort_wall: [],
    ancient_ruin_01: [],
    ancient_ruin_02: [],
    mountain_massif: [],
    mountain_cavern_cliff: [],
    mountain_root_arch: [],
    mountain_crag: [],
    mountain_boulder: [],
    desert_quiver_tree: [],
    desert_cliff: [],
    desert_boulder: [],
    desert_scrub_bush: [],
    desert_dry_bush: [],
    desert_ruin_gate: [],
    oasis_palm: [],
    oasis_fern: [],
    frozen_snow_pine: [],
    frozen_glacier_spire: [],
    coastal_cliff: [],
    coastal_cliff_arch: [],
    coastal_reef_shelf: [],
    coastal_island_tree: [],
    coastal_reef_rock: [],
    coastal_coral_cluster: [],
    coastal_shell: [],
    harbor_pier: [],
    harbor_ship: [],
  };

  const obstacles: PlanetObstacle[] = [];

  const spawnClearPoints = Object.values(PLANET_REGIONS).flatMap((r) => {
    const sp = new THREE.Vector3(...r.dir).normalize();
    const fwd = new THREE.Vector3(...r.horseForwardHint)
      .addScaledVector(sp, -new THREE.Vector3(...r.horseForwardHint).dot(sp))
      .normalize();
    const camSpot = sp.clone().addScaledVector(fwd, -(r.defaultOrbitDistance / PLANET_SEA_RADIUS)).normalize();
    return [sp, camSpot];
  });
  const isNearSpawn = (d: THREE.Vector3) => spawnClearPoints.some((sp) => sp.distanceTo(d) < 0.145);

  const placeProp = (
    key: PlanetAssetKey,
    dir: THREE.Vector3,
    scale: number,
    yaw: number,
    heightOffset = 0,
    collisionMeters = 0,
    jumpable = false,
    alignToSlope = false
  ) => {
    const nDir = dir.clone().normalize();
    placements[key].push({
      dir: [nDir.x, nDir.y, nDir.z],
      heightOffset,
      scale,
      yaw,
      alignToSlope,
      sectorId: nearestSector(nDir),
    });
    if (collisionMeters > 0) {
      obstacles.push({
        dir: nDir,
        arcRadius: collisionMeters / PLANET_SEA_RADIUS,
        jumpable,
        label: key,
      });
    }
  };

  const tangentScatter = (center: THREE.Vector3, minAng: number, maxAng: number): THREE.Vector3 => {
    const ref = Math.abs(center.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    const t1 = new THREE.Vector3().crossVectors(ref, center).normalize();
    const t2 = new THREE.Vector3().crossVectors(center, t1).normalize();
    const ang = rand() * Math.PI * 2;
    const rad = minAng + rand() * (maxAng - minAng);
    return center
      .clone()
      .addScaledVector(t1, Math.cos(ang) * rad)
      .addScaledVector(t2, Math.sin(ang) * rad)
      .normalize();
  };

  // 1. Hand-placed signature continental landmarks
  // Royal Citadel Outpost firmly sunk on flattened highland plateau
  placeProp('royal_tower', tangentScatter(ROYAL_PLATEAU_DIR, 0.040, 0.046), 0.27, 0.3, -0.45, 2.2);
  placeProp('royal_tower', tangentScatter(ROYAL_PLATEAU_DIR, 0.065, 0.072), 0.25, 2.2, -0.45, 2.1);
  placeProp('royal_horse_statue', ROYAL_PLATEAU_DIR, 0.78, 0.4, -0.05, 1.2);
  placeProp('royal_gothic_statue', tangentScatter(ROYAL_PLATEAU_DIR, 0.025, 0.032), 0.80, 1.4, -0.05, 0.95);
  // Hero forest framing pines, firs & jacarandas flanking the Royal Heartland avenue
  for (let i = 0; i < 12; i++) {
    placeProp(i % 2 === 0 ? 'forest_pine' : 'forest_fir', tangentScatter(FOREST_ANCHOR, 0.148, 0.24), 0.34 + rand() * 0.16, rand() * Math.PI * 2, -0.35, 0.95);
  }
  placeProp('forest_jacaranda', tangentScatter(FOREST_ANCHOR, 0.15, 0.20), 0.38, 1.1, -0.3, 1.0);
  placeProp('forest_jacaranda', tangentScatter(ROYAL_PLATEAU_DIR, 0.07, 0.11), 0.35, 2.6, -0.3, 1.0);

  // Ancient Forgotten Keep Ruins on northern Emerald ridge
  placeProp('ancient_fort_gate', ANCIENT_KEEP_DIR, 0.50, 0.25, -0.35, 0);
  placeProp('ancient_fort_wall', tangentScatter(ANCIENT_KEEP_DIR, 0.055, 0.062), 0.42, 1.5, -0.45, 2.4);
  placeProp('ancient_ruin_01', tangentScatter(ANCIENT_KEEP_DIR, 0.04, 0.055), 0.60, 0.8, -0.35, 2.0);
  placeProp('ancient_ruin_02', tangentScatter(ANCIENT_KEEP_DIR, 0.045, 0.06), 0.58, 2.5, -0.35, 1.6);

  // Desert Ancient Sandstone Gate Ruins on level dune ridge overlooking the Palm Oasis
  placeProp('desert_ruin_gate', normVec(0.932, -0.025, 0.361), 0.68, 1.15, -0.35, 0);
  placeProp('desert_ruin_gate', tangentScatter(DESERT_MESA_DIR, 0.03, 0.05), 0.70, 2.1, -0.45, 0);
  for (let i = 0; i < 5; i++) {
    placeProp('oasis_palm', tangentScatter(OASIS_CENTER_DIR, 0.072, 0.105), 1.45 + rand() * 0.45, rand() * Math.PI * 2, -0.25, 0.85);
    placeProp('oasis_fern', tangentScatter(OASIS_CENTER_DIR, 0.07, 0.11), 1.15 + rand() * 0.35, rand() * Math.PI * 2, -0.05, 0);
  }
  for (let i = 0; i < 5; i++) {
    placeProp('desert_cliff', tangentScatter(DESERT_MESA_DIR, 0.06, 0.22), 0.38 + rand() * 0.14, rand() * Math.PI * 2, -0.75, 2.0);
  }

  // Arctic Crown signature Glacier Spires & Snow Pines framing Frozen Lake
  for (let i = 0; i < 7; i++) {
    placeProp('frozen_glacier_spire', tangentScatter(FROZEN_LAKE_DIR, 0.07, 0.17), 0.72 + rand() * 0.32, rand() * Math.PI * 2, -0.45, 1.5);
  }
  for (let i = 0; i < 6; i++) {
    placeProp('frozen_snow_pine', tangentScatter(normVec(-0.06, 0.92, 0.387), 0.148, 0.23), 0.35 + rand() * 0.16, rand() * Math.PI * 2, -0.35, 0.95);
  }

  // Highland Pass framing Cliffs, Arches & Alpine Pines
  for (let i = 0; i < 4; i++) {
    placeProp('mountain_cavern_cliff', tangentScatter(MOUNTAIN_PASS_DIR, 0.148, 0.22), 0.42 + rand() * 0.16, rand() * Math.PI * 2, -0.55, 1.4);
    placeProp('mountain_root_arch', tangentScatter(MOUNTAIN_PASS_DIR, 0.148, 0.21), 0.72 + rand() * 0.24, rand() * Math.PI * 2, -0.22, 0);
    placeProp('forest_pine', tangentScatter(MOUNTAIN_PASS_DIR, 0.155, 0.24), 0.32 + rand() * 0.14, rand() * Math.PI * 2, -0.32, 0.95);
  }

  // Harbor Pier (shoreline) & Tall Ships moored cleanly in the open Sapphire Ocean bay
  const pierDir = normVec(-0.961, -0.184, 0.197);
  placeProp('harbor_pier', pierDir, 0.95, 1.92, -0.22, 1.2);
  const shipDir = normVec(-0.946, -0.252, 0.201);
  placements.harbor_ship.push({
    dir: [shipDir.x, shipDir.y, shipDir.z],
    heightOffset: 0.0,
    scale: 0.96,
    yaw: 1.48,
    sectorId: nearestSector(shipDir),
  });
  const ship2Dir = normVec(-0.928, -0.312, 0.200);
  placements.harbor_ship.push({
    dir: [ship2Dir.x, ship2Dir.y, ship2Dir.z],
    heightOffset: 0.0,
    scale: 0.9,
    yaw: 2.15,
    sectorId: nearestSector(ship2Dir),
  });
  for (const palmDir of [
    normVec(-0.915, -0.155, 0.372),
    normVec(-0.935, -0.175, 0.308),
    normVec(-0.905, -0.195, 0.378),
  ]) {
    placeProp('coastal_island_tree', palmDir, 0.68 + rand() * 0.22, rand() * Math.PI * 2, -0.25, 0.9);
  }
  for (let i = 0; i < 5; i++) {
    placeProp('coastal_coral_cluster', tangentScatter(normVec(-0.96, -0.19, 0.20), 0.03, 0.09), 0.58 + rand() * 0.35, rand() * Math.PI * 2, -0.15, 0);
  }

  // 2. Global Fibonacci & biome-driven instanced scattering (LOD budget by quality)
  const sampleCount = quality === 'low' ? 680 : quality === 'medium' ? 1150 : 1650;
  for (let i = 0; i < sampleCount; i++) {
    const y = 1 - ((i + 0.5) / sampleCount) * 2 + (rand() - 0.5) * 0.04;
    const cy = Math.max(-0.998, Math.min(0.998, y));
    const r = Math.sqrt(1 - cy * cy);
    const th = golden * i + (rand() - 0.5) * 0.16;
    const d = new THREE.Vector3(Math.cos(th) * r, cy, Math.sin(th) * r).normalize();
    if (isNearSpawn(d)) continue;

    const surf = samplePlanetSurface(d.x, d.y, d.z);
    const yaw = rand() * Math.PI * 2;
    const roll = rand();

    // Shallow Coral Reefs & Underwater Rocks
    if (surf.height >= -1.85 && surf.height <= -0.15) {
      if (surf.biomes.coralShoal > 0.25 && roll < 0.40) {
        placeProp('coastal_coral_cluster', d, 0.55 + rand() * 0.42, yaw, -0.14, 0);
      } else if (roll < 0.56) {
        placeProp('coastal_reef_rock', d, 0.30 + rand() * 0.24, yaw, -0.18, 0);
      }
      continue;
    }

    // Coastal shorelines (just above water)
    if (surf.height > -0.15 && surf.height < 1.15 && surf.biomes.frozen < 0.45) {
      if (surf.biomes.desert > 0.35 && surf.oasisBowl > 0.32) {
        if (roll < 0.44) placeProp('oasis_palm', d, 1.35 + rand() * 0.52, yaw, -0.2, 0.85);
        else if (roll < 0.84) placeProp('oasis_fern', d, 1.0 + rand() * 0.42, yaw, -0.05, 0);
      } else if (surf.biomes.forest > 0.25 || surf.biomes.beachSand > 0.4) {
        if (roll < 0.32) placeProp('coastal_island_tree', d, 0.72 + rand() * 0.35, yaw, -0.2, 0.9);
        else if (roll < 0.46) placeProp('coastal_cliff', d, 0.26 + rand() * 0.12, yaw, -0.55, 1.4);
        else if (roll < 0.62) placeProp('coastal_reef_shelf', d, 0.24 + rand() * 0.14, yaw, -0.25, 1.1, true);
        else if (roll < 0.80) placeProp('coastal_shell', d, 0.8 + rand() * 0.5, yaw, -0.04, 0);
        else placeProp('oasis_fern', d, 1.0 + rand() * 0.42, yaw, -0.04, 0);
      }
      continue;
    }

    if (surf.height < 0.25) continue;

    // Frozen Continent & Snowy Highland Peaks
    if (surf.biomes.frozen > 0.52) {
      if (surf.frozenLakeMask > 0.45) continue;
      if (surf.height < 6.4 && roll < 0.48) {
        placeProp('frozen_snow_pine', d, 0.34 + rand() * 0.22, yaw, -0.32, 0.95);
      } else if (roll < 0.78) {
        placeProp('frozen_glacier_spire', d, 0.62 + rand() * 0.36, yaw, -0.45, 1.4);
      } else if (surf.height > 4.6) {
        placeProp('mountain_crag', d, 0.68 + rand() * 0.35, yaw, -0.45, 1.2);
      }
      continue;
    }

    // Golden Desert Continent
    if (surf.biomes.desert > 0.50) {
      if (roll < 0.18) {
        placeProp('desert_quiver_tree', d, 0.82 + rand() * 0.38, yaw, -0.22, 0.8);
      } else if (roll < 0.46) {
        placeProp('desert_scrub_bush', d, 0.68 + rand() * 0.38, yaw, -0.08, 0);
      } else if (roll < 0.72) {
        placeProp('desert_dry_bush', d, 0.8 + rand() * 0.42, yaw, -0.06, 0);
      } else if (roll < 0.88) {
        placeProp('desert_boulder', d, 0.65 + rand() * 0.38, yaw, -0.28, 0.9, true);
      } else if (surf.height > 4.2) {
        placeProp('desert_cliff', d, 0.36 + rand() * 0.18, yaw, -0.68, 1.6);
      }
      continue;
    }

    // Highland Mountain Cordillera & Passes
    if (surf.biomes.mountainRock > 0.58) {
      if (roll < 0.18) placeProp('mountain_massif', d, 0.12 + rand() * 0.06, yaw, -0.85, 1.8);
      else if (roll < 0.42) placeProp('mountain_cavern_cliff', d, 0.38 + rand() * 0.22, yaw, -0.55, 1.4);
      else if (roll < 0.58) placeProp('mountain_root_arch', d, 0.65 + rand() * 0.28, yaw, -0.22, 0);
      else if (roll < 0.82) placeProp('mountain_crag', d, 0.68 + rand() * 0.35, yaw, -0.45, 1.1);
      else placeProp('mountain_boulder', d, 0.65 + rand() * 0.32, yaw, -0.28, 0.9, true);
      continue;
    }

    // Emerald Forest & Archipelago Highlands (strictly excluded from Desert / Oasis margins)
    if (surf.biomes.forest > 0.35 && surf.biomes.desert < 0.14) {
      if (roll < 0.32) placeProp('forest_pine', d, 0.34 + rand() * 0.20, yaw, -0.32, 0.95);
      else if (roll < 0.52) placeProp('forest_fir', d, 0.32 + rand() * 0.18, yaw, -0.32, 0.95);
      else if (roll < 0.64) placeProp('forest_jacaranda', d, 0.36 + rand() * 0.18, yaw, -0.28, 1.0);
      else if (roll < 0.82) placeProp('forest_shrub', d, 0.85 + rand() * 0.32, yaw, -0.06, 0);
      else placeProp('forest_fern', d, 0.95 + rand() * 0.36, yaw, -0.04, 0);
    }
  }

  return { placements, obstacles, sectorCenters };
}

