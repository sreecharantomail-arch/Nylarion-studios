import * as THREE from 'three';

export const PLANET_SEA_RADIUS = 10000.0; // True 10 km radius (20 km diameter, ~62,832 m circumference)
export const PLANET_MIN_WADE_HEIGHT = -1.15; // Realistic wading limit for 1.05-scaled horse (~1.55 m withers height)
export const PROP_CELL_GRID_RES = 84; // 84x84 deterministic streaming cells per cube face (~187 m x 187 m each)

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
  | 'royal_gate_wall'
  | 'royal_wall_thick'
  | 'royal_horse_statue'
  | 'royal_gothic_statue'
  | 'ancient_fort_gate'
  | 'ancient_fort_wall'
  | 'ancient_ruin_01'
  | 'ancient_ruin_02'
  // Mountain & Cave (reused + sphere-adapted)
  | 'mountain_massif'
  | 'mountain_cavern_cliff'
  | 'mountain_root_arch'
  | 'mountain_crag'
  | 'mountain_boulder'
  // Desert Continent (CC0 Poly Haven + AmbientCG)
  | 'desert_quiver_tree'
  | 'desert_cliff'
  | 'desert_boulder'
  | 'desert_scrub_bush'
  | 'desert_dry_bush'
  | 'desert_ruin_gate'
  | 'oasis_palm'
  | 'oasis_fern'
  // Frozen & Polar Continents (North Arctic + South Antarctic Ice Caps)
  | 'frozen_snow_pine'
  | 'frozen_glacier_spire'
  // Ocean & Coastal
  | 'coastal_cliff'
  | 'coastal_cliff_arch'
  | 'coastal_reef_shelf'
  | 'coastal_island_tree'
  | 'coastal_reef_rock'
  | 'coastal_coral_cluster'
  | 'coastal_shell'
  | 'harbor_pier'
  | 'harbor_ship'
  // Five-Biome Natural Groundcover Grass & Oasis Sedge Clumps
  | 'grass_emerald'
  | 'grass_desert_steppe'
  | 'grass_oasis_reed'
  | 'grass_frost_tundra'
  | 'grass_coastal_marram'
  | 'grass_alpine';

export const PLANET_ASSET_PATHS: Record<PlanetAssetKey, string> = {
  forest_pine: '/models/forest/pine_hero_01.glb',
  forest_fir: '/models/forest/fir_hero_01.glb',
  forest_jacaranda: '/models/forest/jacaranda_tree.glb',
  forest_fern: '/models/forest/fern_cluster_01.glb',
  forest_shrub: '/models/open-world/woodland_shrub_03.glb',
  royal_tower: '/models/castles/fort_tower_round.glb',
  royal_gate_wall: '/models/castles/fort_gate_wall.glb',
  royal_wall_thick: '/models/castles/fort_wall_thick.glb',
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

  grass_emerald: '/models/planet/grass/grass_emerald_clump.glb',
  grass_desert_steppe: '/models/planet/grass/grass_desert_steppe.glb',
  grass_oasis_reed: '/models/planet/grass/grass_oasis_reed.glb',
  grass_frost_tundra: '/models/planet/grass/grass_frost_tundra.glb',
  grass_coastal_marram: '/models/planet/grass/grass_coastal_marram.glb',
  grass_alpine: '/models/planet/grass/grass_alpine_tuft.glb',
};

export interface PlanetPropPlacement {
  dir: [number, number, number];
  heightOffset: number;
  scale: number;
  yaw: number;
  alignToSlope?: boolean;
}

export interface PlanetMacroLayout {
  placements: Record<PlanetAssetKey, PlanetPropPlacement[]>;
  obstacles: PlanetObstacle[];
}

export interface StreamingCellDescriptor {
  id: string;
  face: number;
  ix: number;
  iy: number;
  centerDir: THREE.Vector3;
}

function normVec(x: number, y: number, z: number): THREE.Vector3 {
  return new THREE.Vector3(x, y, z).normalize();
}

function latLonDegToVec(latDeg: number, lonDeg: number): THREE.Vector3 {
  const lat = (latDeg * Math.PI) / 180;
  const lon = (lonDeg * Math.PI) / 180;
  return new THREE.Vector3(
    Math.cos(lat) * Math.sin(lon),
    Math.sin(lat),
    Math.cos(lat) * Math.cos(lon)
  ).normalize();
}

// Designed planetary cartography (latDeg, lonDeg) around S^2 (1° ≈ 174.53 m at equator)
export const LANDMARKS_GEO = {
  forestSpawn: latLonDegToVec(12, -2),
  royalCitadel: latLonDegToVec(12.08, -1.45),    // ~96 m ENE in direct opening clearing ahead of rider
  ancientKeep: latLonDegToVec(18.5, -6.5),       // ~1,580 m NW along highland spur
  northernBridge: latLonDegToVec(44, -8),        // Overland valley Forest -> North Pole Arctic
  northPole: latLonDegToVec(90, 0),
  northFrozenSpawn: latLonDegToVec(74, 24),
  frozenLake: latLonDegToVec(73.2, 26.8),
  southPole: latLonDegToVec(-90, 0),
  southFrozenValley: latLonDegToVec(-72, 128),
  mountainCordilleraNorth: latLonDegToVec(34, 25),
  mountainPassSpawn: latLonDegToVec(12, 26),
  mountainCordilleraSouth: latLonDegToVec(-14, 30),
  desertCenter: latLonDegToVec(8, 76),
  desertSpawn: latLonDegToVec(10, 68),
  desertRuinTerrace: latLonDegToVec(10.12, 68.58), // Dry golden terrace ~102 m ENE along forward dune road
  desertOasis: latLonDegToVec(12.4, 73.2),       // Offset oasis spring (~880 m from pass road)
  desertMesa: latLonDegToVec(-6, 86),
  easternLandBridgeN: latLonDegToVec(-14, 114),  // Broad coastal savanna corridor east of Desert
  easternLandBridgeS: latLonDegToVec(-38, 134),  // Coastal ridge connecting to Southern Ice Continent
  westernCoastSouth: latLonDegToVec(-44, -108),  // Antarctic Western Peninsula step
  westernCoastMid: latLonDegToVec(-22, -62),     // Broad subtropical coastal belt & fjord headland
  sapphireSpawn: latLonDegToVec(10.0, -31.55),   // Dry golden Sapphire Bay beach (~+2.2 m) facing NW open sea
  harborPier: latLonDegToVec(10.35, -31.78),     // ~75 m NNW along smooth lapping shoreline surf (~-0.5 m)
  harborShip1: latLonDegToVec(10.72, -32.06),    // Moored tall galleon prominently framed ~155 m NNW in bay
  harborShip2: latLonDegToVec(11.65, -32.85),    // Second galleon sailing NW in deep Sapphire Ocean (~-45 m+)
  islandAtollA: latLonDegToVec(-16, -142),       // Isolated deep-ocean reef island (non-wadeable)
  islandAtollB: latLonDegToVec(24, 168),         // Isolated eastern deep-ocean volcanic isle
};

const ANCIENT_CRYPT_CARVE_CENTER = (() => {
  const k = LANDMARKS_GEO.ancientKeep;
  const east = new THREE.Vector3(0, 1, 0).cross(k).normalize();
  const south = new THREE.Vector3().crossVectors(east, k).normalize();
  return k
    .clone()
    .addScaledVector(east, 29.0 / PLANET_SEA_RADIUS)
    .addScaledVector(south, 4.0 / PLANET_SEA_RADIUS)
    .normalize();
})();

const FOREST_PLATE_A = latLonDegToVec(14, -4);
const FOREST_PLATE_B = latLonDegToVec(34, -10);
const NORTH_BRIDGE_SPUR = latLonDegToVec(46, -6);
const NORTHERN_DESERT_SPUR = latLonDegToVec(48, 62);
const NORTHERN_WEST_SPUR = latLonDegToVec(50, -56);

const DESERT_PLATE_A = latLonDegToVec(8, 72);
const DESERT_PLATE_B = latLonDegToVec(-2, 98);
const EAST_BRIDGE_A = latLonDegToVec(-16, 114);
const EAST_BRIDGE_B = latLonDegToVec(-42, 134);
const EAST_BRIDGE_C = latLonDegToVec(-60, 148);

const WEST_BRIDGE_A = latLonDegToVec(-56, -124);
const WEST_BRIDGE_B = latLonDegToVec(-34, -84);
const WEST_BRIDGE_C = latLonDegToVec(-10, -46);
const SAPPHIRE_HEADLAND = latLonDegToVec(10, -30);

const ARCTIC_CAP = normVec(0, 1, 0);
const ANTARCTIC_CAP = normVec(0, -1, 0);

// MountainSpine points defining continuous passable divide between Forest and Desert
const DIVIDE_N = latLonDegToVec(32, 24);
const DIVIDE_C = latLonDegToVec(12, 26);
const DIVIDE_S = latLonDegToVec(-10, 29);

export const PLANET_REGIONS: Record<PlanetRegionId, PlanetRegionConfig> = {
  'forest-royal': {
    id: 'forest-royal',
    code: 'I · ROYAL HEARTLAND',
    name: 'Emerald Forest & Royal Lands',
    subtitle: '1:1 Royal Citadel Compound & Temperate Woodlands',
    description:
      'Gallop across kilometers of Scots pines, rolling moss hills, monumental Royal Citadel walls overlooking the Sapphire Sea, and the weathered northern Forgotten Keep.',
    dir: LANDMARKS_GEO.forestSpawn.toArray() as [number, number, number],
    horseForwardHint: [0.95, 0.14, 0.08],
    skyTop: '#081b2f',
    fogColor: '#0f283a',
    sunDir: [5800, 6200, 9200],
    defaultOrbitDistance: 9.2,
  },
  'desert-dunes': {
    id: 'desert-dunes',
    code: 'II · SUNLIT EXANSE',
    name: 'Golden Dune Expanse & Oasis',
    subtitle: 'Sweeping km-Scale Dunes, Sandstone Ruins & Oasis Lagoon',
    description:
      'Traverse vast wind-sculpted desert dunes, dry sandstone arches, canyon mesas, and an offset turquoise oasis ringed by palm groves.',
    dir: LANDMARKS_GEO.desertSpawn.toArray() as [number, number, number],
    horseForwardHint: [0.34, 0.22, -0.91],
    skyTop: '#1f2336',
    fogColor: '#3a2b1c',
    sunDir: [9600, 4200, 3200],
    defaultOrbitDistance: 9.5,
  },
  'frozen-glacier': {
    id: 'frozen-glacier',
    code: 'III · BIPOLAR CROWNS',
    name: 'Frostcrown & Antarctic Glaciers',
    subtitle: 'Permanent North & South Polar Ice Continents',
    description:
      'Explore both polar glacier continents—crystalline ice cathedrals, frozen lakes, snow-draped pine taiga, and overland ice bridges crossing (+90° N) and (-90° S).',
    dir: LANDMARKS_GEO.northFrozenSpawn.toArray() as [number, number, number],
    horseForwardHint: [-0.52, -0.18, 0.84],
    skyTop: '#071a30',
    fogColor: '#133048',
    sunDir: [3400, 8800, 4600],
    defaultOrbitDistance: 9.4,
  },
  'sapphire-ocean': {
    id: 'sapphire-ocean',
    code: 'IV · CORAL ARCHIPELAGO',
    name: 'Sapphire Ocean & Reef Isles',
    subtitle: 'Deep Planetary Seas, Gentle Coral Beaches & Galleons',
    description:
      'Follow gentle golden coastal shelves along multi-kilometer sapphire bays, weathered harbor piers, offshore tall ships, reef clusters, and deep oceanic horizons.',
    dir: LANDMARKS_GEO.sapphireSpawn.toArray() as [number, number, number],
    horseForwardHint: [-0.48, 0.75, -0.45],
    skyTop: '#082542',
    fogColor: '#0b2d44',
    sunDir: [-6800, 4600, 7400],
    defaultOrbitDistance: 9.5,
  },
  'mountain-caverns': {
    id: 'mountain-caverns',
    code: 'V · CONTINENTAL DIVIDE',
    name: 'Highland Peaks & Cavern Pass',
    subtitle: 'Alpine Cordillera (+920 m Peaks) & Carved Pass',
    description:
      'Ride through an immense granite mountain pass carved between alpine summits, ancient root arches, and glacial snowlines linking Forest and Desert.',
    dir: LANDMARKS_GEO.mountainPassSpawn.toArray() as [number, number, number],
    horseForwardHint: [-0.76, 0.61, 0.23],
    skyTop: '#16324d',
    fogColor: '#192d3d',
    sunDir: [6400, 6000, 6800],
    defaultOrbitDistance: 9.6,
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

/** Seamless 3D lattice noise over R^3 (zero cube-face or polar seams). */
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
    freq *= 2.09;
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

function plateMask(dx: number, dy: number, dz: number, center: THREE.Vector3, innerDot: number, outerDot: number, warp: number): number {
  return smoothstep(outerDot, innerDot, dotV(dx, dy, dz, center) + warp);
}

/** Minimum chord-distance ridge along geodesic segments A-B-C for non-linear curved land/mountain spines. */
function spineMask(dx: number, dy: number, dz: number, a: THREE.Vector3, b: THREE.Vector3, halfWidthRad: number, warp: number): number {
  const vx = b.x - a.x, vy = b.y - a.y, vz = b.z - a.z;
  const lenSq = vx * vx + vy * vy + vz * vz || 1;
  const t = Math.max(0, Math.min(1, ((dx - a.x) * vx + (dy - a.y) * vy + (dz - a.z) * vz) / lenSq));
  const px = a.x + t * vx, py = a.y + t * vy, pz = a.z + t * vz;
  const pLen = Math.hypot(px, py, pz) || 1;
  const ang = Math.acos(Math.max(-1, Math.min(1, (dx * px + dy * py + dz * pz) / pLen)));
  return 1.0 - smoothstep(halfWidthRad * 0.45, halfWidthRad, ang + warp);
}

/**
 * Continuous 10,000 m spherical planetary heightfield & multi-biome masks evaluated strictly on S^2.
 * Includes North & South Polar Ice Continents, wide gentle coastal shelves, deep 40% oceans,
 * isolated ocean islands, and an unbroken 360° overland path across all 5 regions & both poles.
 */
export function samplePlanetSurface(dx: number, dy: number, dz: number): PlanetSurfaceSample {
  // Multi-band planetary noise (continent ~4,500m, valley ~1,400m, dune ~210m, walkable ripple ~35m)
  const plateNoise = fbm3D(dx * 2.2 + 2.7, dy * 2.2 - 1.4, dz * 2.2 + 4.9, 3);
  const regionNoise = fbm3D(dx * 6.8 - 3.1, dy * 6.8 + 1.9, dz * 6.8 - 2.3, 3);
  const duneNoise = fbm3D(dx * 46.0 + 7.2, dy * 46.0 - 4.1, dz * 46.0 + 2.8, 3);
  const microNoise = fbm3D(dx * 240.0 + 1.1, dy * 240.0 + 5.7, dz * 240.0 - 3.6, 2);
  const mountRidge = ridged3D(dx * 8.5 - 1.6, dy * 8.5 + 3.4, dz * 8.5 + 0.9, 3);

  const wCoast = plateNoise * 0.085 + regionNoise * 0.025;

  // 1. Core Continental Crusts
  const forestPlate = Math.max(
    plateMask(dx, dy, dz, FOREST_PLATE_A, 0.92, 0.72, wCoast),
    plateMask(dx, dy, dz, FOREST_PLATE_B, 0.94, 0.80, wCoast),
    spineMask(dx, dy, dz, LANDMARKS_GEO.forestSpawn, SAPPHIRE_HEADLAND, 0.22, wCoast * 0.45)
  );
  const desertPlate = Math.max(
    plateMask(dx, dy, dz, DESERT_PLATE_A, 0.90, 0.68, wCoast),
    plateMask(dx, dy, dz, DESERT_PLATE_B, 0.92, 0.75, wCoast)
  );

  // 2. Permanent North Arctic & South Antarctic Ice Continents (strictly polar/high-latitude frosted belts)
  const northCap = smoothstep(0.68, 0.86, dy + wCoast * 0.75);
  const southCap = smoothstep(0.70, 0.88, -dy + wCoast * 0.75);
  const arcticBridgeForest = spineMask(dx, dy, dz, LANDMARKS_GEO.forestSpawn, NORTH_BRIDGE_SPUR, 0.22, wCoast * 0.6);
  const arcticBridgeDesert = spineMask(dx, dy, dz, DESERT_PLATE_A, NORTHERN_DESERT_SPUR, 0.20, wCoast * 0.6);
  const arcticBridgeWest = spineMask(dx, dy, dz, SAPPHIRE_HEADLAND, NORTHERN_WEST_SPUR, 0.22, wCoast * 0.6);
  const northPolarSystem = Math.max(
    northCap,
    plateMask(dx, dy, dz, ARCTIC_CAP, 0.85, 0.66, wCoast),
    arcticBridgeForest * 0.82,
    arcticBridgeDesert * 0.80,
    arcticBridgeWest * 0.82
  );

  // 3. Natural Winding Land Bridges (Southern bridge meets Sapphire Headland cleanly south of the bay!)
  const eastBridge = Math.max(
    spineMask(dx, dy, dz, DESERT_PLATE_B, EAST_BRIDGE_A, 0.27, wCoast * 0.55),
    spineMask(dx, dy, dz, EAST_BRIDGE_A, EAST_BRIDGE_B, 0.25, wCoast * 0.55),
    spineMask(dx, dy, dz, EAST_BRIDGE_B, EAST_BRIDGE_C, 0.25, wCoast * 0.55),
    spineMask(dx, dy, dz, EAST_BRIDGE_C, LANDMARKS_GEO.southFrozenValley, 0.26, wCoast * 0.55)
  );
  const westBridge = Math.max(
    spineMask(dx, dy, dz, LANDMARKS_GEO.southFrozenValley, WEST_BRIDGE_A, 0.24, wCoast * 0.55),
    spineMask(dx, dy, dz, WEST_BRIDGE_A, WEST_BRIDGE_B, 0.23, wCoast * 0.55),
    spineMask(dx, dy, dz, WEST_BRIDGE_B, WEST_BRIDGE_C, 0.23, wCoast * 0.55),
    spineMask(dx, dy, dz, WEST_BRIDGE_C, SAPPHIRE_HEADLAND, 0.22, wCoast * 0.45)
  );
  const southPolarSystem = Math.max(
    southCap,
    plateMask(dx, dy, dz, ANTARCTIC_CAP, 0.86, 0.68, wCoast),
    eastBridge * 0.86,
    westBridge * 0.86
  );

  // 4. Mountain Divide Spine & Carved Pass (continuous road Forest <-> Desert)
  const cordilleraSpine = Math.max(
    spineMask(dx, dy, dz, DIVIDE_N, DIVIDE_C, 0.20, wCoast * 0.45),
    spineMask(dx, dy, dz, DIVIDE_C, DIVIDE_S, 0.21, wCoast * 0.45)
  );
  const passOpening = smoothstep(0.9962, 0.9988, dotV(dx, dy, dz, LANDMARKS_GEO.mountainPassSpawn));

  // 5. Sapphire Bay Headland Coast & Open Western Ocean Shelf
  const sapphirePeninsula = plateMask(dx, dy, dz, SAPPHIRE_HEADLAND, 0.996, 0.985, wCoast * 0.18);
  const sapphireBaySeaCut = smoothstep(0.99972, 0.99993, dotV(dx, dy, dz, LANDMARKS_GEO.harborShip2));

  // 6. Isolated Deep-Ocean Islands (~separated across deep seas)
  const islandA = smoothstep(0.985, 0.994, dotV(dx, dy, dz, LANDMARKS_GEO.islandAtollA) + regionNoise * 0.008);
  const islandB = smoothstep(0.986, 0.995, dotV(dx, dy, dz, LANDMARKS_GEO.islandAtollB) + regionNoise * 0.008);
  const offshoreAtolls = Math.max(islandA, islandB);

  // 7. Combine Continental Crust -> Gentle Shelf -> Ocean Trenches
  const crustRaw = Math.max(
    forestPlate,
    desertPlate,
    northPolarSystem,
    southPolarSystem,
    cordilleraSpine,
    sapphirePeninsula,
    offshoreAtolls
  );

  // Gentle continental coastline curve: broad shallow shelves (`-3m..+14m`) eliminate steep vertical beach cliffs!
  const isLand = smoothstep(0.18, 0.52, crustRaw);
  const deepOceanFloor = -265.0 + plateNoise * 135.0 + regionNoise * 28.0;
  let height = lerp(deepOceanFloor, 18.0 + regionNoise * 14.0, isLand);

  // Emerald Forest rolling fertile valleys + level Citadel Plaza + Ancient Keep plateau
  if (forestPlate > 0.05) {
    const forestMask = smoothstep(0.15, 0.75, forestPlate);
    height += forestMask * (18.0 + regionNoise * 18.0 + duneNoise * 4.5 + microNoise * 0.55);
    const citadelPad = smoothstep(0.99925, 0.99982, dotV(dx, dy, dz, LANDMARKS_GEO.royalCitadel));
    height = lerp(height, 44.0, citadelPad * 0.96);
    const ancientPad = smoothstep(0.99928, 0.99984, dotV(dx, dy, dz, LANDMARKS_GEO.ancientKeep));
    height = lerp(height, 68.0, ancientPad * 0.96);
    const cryptCarve = smoothstep(0.9999905, 0.9999968, dotV(dx, dy, dz, ANCIENT_CRYPT_CARVE_CENTER));
    height -= cryptCarve * 7.6;
  }

  // Highland Cordillera Mountains (+580m..+920m summits) with wide walkable Mountain Pass (+95m..+130m)
  if (cordilleraSpine > 0.02) {
    const mMask = smoothstep(0.08, 0.85, cordilleraSpine);
    const alpinePeaks = mMask * (240.0 + mountRidge * 640.0 + regionNoise * 55.0);
    height += alpinePeaks * (1.0 - passOpening * 0.88);
    height = lerp(height, 108.0 + duneNoise * 3.5, passOpening * 0.88);
  }

  // Golden Desert Dunes (`+12m..+68m` wavelength dunes) + Red Sandstone Mesas (`+190m`) + Offset Oasis Pool (`-2.4m`)
  const oasisDistDot = dotV(dx, dy, dz, LANDMARKS_GEO.desertOasis);
  const oasisBowl = smoothstep(0.9988, 0.99985, oasisDistDot);
  if (desertPlate > 0.05) {
    const dMask = smoothstep(0.15, 0.78, desertPlate);
    const duneWave = Math.sin((dx * 0.65 + dz * 0.76) * 285.0 + plateNoise * 7.5 + regionNoise * 4.0);
    const duneCrest = 1.0 - Math.abs(duneWave);
    const mesa = smoothstep(0.992, 0.9975, dotV(dx, dy, dz, LANDMARKS_GEO.desertMesa));
    height += dMask * (16.0 + duneCrest * 36.0 + duneNoise * 8.0 + microNoise * 0.65 + mesa * 155.0);
    // Dry flat ruin terrace cleanly clear of oasis basin slope
    const ruinPad = smoothstep(0.99955, 0.99992, dotV(dx, dy, dz, LANDMARKS_GEO.desertRuinTerrace));
    height = lerp(height, 36.0, ruinPad * 0.94);
    height = lerp(height, -2.6, oasisBowl * 0.94);
  }

  // Bipolar Arctic & Antarctic Snowfields strictly poleward of mid-latitudes (no tropical glacier bleed!)
  const frozenCont = Math.max(
    northCap,
    southCap,
    smoothstep(-0.46, -0.72, dy) * 0.92,
    smoothstep(0.56, 0.76, dy) * 0.92
  );
  const frozenLakeMask = smoothstep(0.9988, 0.9998, dotV(dx, dy, dz, LANDMARKS_GEO.frozenLake));
  if (frozenCont > 0.04) {
    height += frozenCont * (38.0 + mountRidge * 290.0 + duneNoise * 6.5 + microNoise * 0.5);
    const nPoleSmooth = smoothstep(0.97, 0.996, dy);
    const sPoleSmooth = smoothstep(0.97, 0.996, -dy);
    height = lerp(height, 118.0 + duneNoise * 3.5, Math.max(nPoleSmooth, sPoleSmooth) * 0.72);
    height = lerp(height, 92.0, frozenLakeMask * 0.92);
  }

  // Sapphire Bay gentle sandy beach -> open NW ocean cove (clear dry foreground & shallow pier!)
  const sapphireChannelStart = latLonDegToVec(10.62, -32.02);
  const sapphireOpenChannel = spineMask(dx, dy, dz, sapphireChannelStart, LANDMARKS_GEO.harborShip2, 0.026, 0.0);
  const harborMouth = smoothstep(0.99990, 0.999975, dotV(dx, dy, dz, LANDMARKS_GEO.harborShip1));
  const pierWaterSlope = smoothstep(0.999965, 0.999992, dotV(dx, dy, dz, LANDMARKS_GEO.harborPier));
  const bayCoastRamp = smoothstep(0.99995, 0.999992, dotV(dx, dy, dz, LANDMARKS_GEO.sapphireSpawn));
  if (harborMouth > 0.01 || sapphireBaySeaCut > 0.01 || sapphireOpenChannel > 0.02) {
    const cut = Math.max(harborMouth, sapphireBaySeaCut, sapphireOpenChannel * 0.94);
    height = lerp(height, -28.0, cut * 0.96);
  }
  if (pierWaterSlope > 0.01) {
    height = lerp(height, -0.35, pierWaterSlope * 0.90);
  }
  if (bayCoastRamp > 0.01) {
    height = lerp(height, 2.25 + duneNoise * 0.35, bayCoastRamp * 0.95);
  }

  if (offshoreAtolls > 0.05) {
    height = lerp(height, 22.0 + mountRidge * 85.0, offshoreAtolls);
  }

  // Smooth beach & shallow coral shoal weights tuned for multi-hundred-meter coastal transitions
  const coralShoal = Math.exp(-Math.pow((height + 3.2) / 5.5, 2.0)) * (1.0 - frozenCont * 0.85);
  const beachSand = Math.max(
    Math.exp(-Math.pow((height - 0.8) / 4.2, 2.0)) * (1.0 - frozenCont * 0.9) * Math.max(0.25, 1.0 - cordilleraSpine),
    bayCoastRamp * 0.88
  );

  const highLatFrost = smoothstep(0.56, 0.80, Math.abs(dy) + wCoast * 0.5);
  const snowSuppr = 1.0 - smoothstep(0.18, 0.55, Math.max(frozenCont, highLatFrost));
  const forestW = Math.max(
    0,
    (forestPlate * (1.0 - cordilleraSpine * 0.96) + offshoreAtolls * 0.5 + oasisBowl * 0.95 + sapphirePeninsula * 0.4) *
    snowSuppr *
    (1.0 - bayCoastRamp * 0.85) *
    (1.0 - smoothstep(0.25, 0.65, desertPlate) * (1.0 - oasisBowl))
  );
  const desertW = Math.max(
    0,
    desertPlate * (1.0 - oasisBowl * 0.82) * (1.0 - highLatFrost) * (1.0 - cordilleraSpine * 0.88)
  );
  const frozenW = Math.max(0, Math.max(frozenCont, highLatFrost * smoothstep(0.0, 2.0, height), smoothstep(420.0, 680.0, height) * 0.85));
  const oceanW = smoothstep(0.5, -18.0, height);
  const rockW = Math.max(
    cordilleraSpine * 0.98 * (1.0 - passOpening * 0.35),
    smoothstep(180.0, 420.0, height) * (1.0 - desertPlate * 0.55)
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

/** Finite-difference surface normal directly in R^3 over 2.5m tangent baseline on R=10,000m sphere. */
export function samplePlanetNormal(dx: number, dy: number, dz: number, target = new THREE.Vector3()): THREE.Vector3 {
  const eps = 0.00025; // ~2.5 m tangent baseline on R = 10,000 m sphere
  const invL = 1 / (Math.hypot(dx, dy, dz) || 1);
  const nx = dx * invL, ny = dy * invL, nz = dz * invL;
  const rx = Math.abs(ny) < 0.9 ? 0 : 1;
  const ry = Math.abs(ny) < 0.9 ? 1 : 0;
  // t1 = norm(ref x dir)
  let t1x = ry * nz - 0 * ny;
  let t1y = 0 * nx - rx * nz;
  let t1z = rx * ny - ry * nx;
  const t1L = 1 / (Math.hypot(t1x, t1y, t1z) || 1);
  t1x *= t1L; t1y *= t1L; t1z *= t1L;
  // t2 = dir x t1
  const t2x = ny * t1z - nz * t1y;
  const t2y = nz * t1x - nx * t1z;
  const t2z = nx * t1y - ny * t1x;

  const r0 = samplePlanetSurface(nx, ny, nz).radius;
  const p0x = nx * r0, p0y = ny * r0, p0z = nz * r0;

  let d1x = nx + t1x * eps, d1y = ny + t1y * eps, d1z = nz + t1z * eps;
  const d1L = 1 / Math.hypot(d1x, d1y, d1z);
  d1x *= d1L; d1y *= d1L; d1z *= d1L;
  const r1 = samplePlanetSurface(d1x, d1y, d1z).radius;

  let d2x = nx + t2x * eps, d2y = ny + t2y * eps, d2z = nz + t2z * eps;
  const d2L = 1 / Math.hypot(d2x, d2y, d2z);
  d2x *= d2L; d2y *= d2L; d2z *= d2L;
  const r2 = samplePlanetSurface(d2x, d2y, d2z).radius;

  const e1x = d1x * r1 - p0x, e1y = d1y * r1 - p0y, e1z = d1z * r1 - p0z;
  const e2x = d2x * r2 - p0x, e2y = d2y * r2 - p0y, e2z = d2z * r2 - p0z;

  let cx = e1y * e2z - e1z * e2y;
  let cy = e1z * e2x - e1x * e2z;
  let cz = e1x * e2y - e1y * e2x;
  const cL = 1 / (Math.hypot(cx, cy, cz) || 1);
  cx *= cL; cy *= cL; cz *= cL;
  if (cx * nx + cy * ny + cz * nz < 0) {
    cx = -cx; cy = -cy; cz = -cz;
  }
  return target.set(cx, cy, cz);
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

function gnomonicUv(face: number, x: number, y: number, z: number): [number, number, number] {
  let primary = 1, rawU = 0, rawV = 0;
  switch (face) {
    case 0: primary = x; rawU = -z; rawV = y; break;
    case 1: primary = -x; rawU = z; rawV = y; break;
    case 2: primary = y; rawU = x; rawV = -z; break;
    case 3: primary = -y; rawU = x; rawV = z; break;
    case 4: primary = z; rawU = x; rawV = y; break;
    default: primary = -z; rawU = -x; rawV = y; break;
  }
  const denom = Math.max(0.15, primary);
  return [primary, rawU / denom, rawV / denom];
}

/** Inverse project a unit vector onto candidate cube faces' equal-area (u, v) for exact cell queries. */
export function sphereDirToCubeFaceUv(face: number, dir: THREE.Vector3): [number, number, number] {
  const [primary, targetU, targetV] = gnomonicUv(face, dir.x, dir.y, dir.z);
  let u = Math.max(-1.6, Math.min(1.6, targetU));
  let v = Math.max(-1.6, Math.min(1.6, targetV));
  if (primary > 0.25) {
    for (let iter = 0; iter < 4; iter++) {
      const [sx, sy, sz] = cubeFaceUvToSphereDir(face, u, v);
      const [, su, sv] = gnomonicUv(face, sx, sy, sz);
      u = Math.max(-1.6, Math.min(1.6, u + (targetU - su)));
      v = Math.max(-1.6, Math.min(1.6, v + (targetV - sv)));
    }
  }
  return [primary, u, v];
}

/** Active regional telemetry identity resolved directly from surface biome & geography on S^2. */
export function getPlanetRegionAtDir(dir: THREE.Vector3): PlanetRegionId {
  const surf = samplePlanetSurface(dir.x, dir.y, dir.z);
  if (surf.height < -0.8 && surf.oasisBowl < 0.3) return 'sapphire-ocean';
  if (surf.biomes.frozen > 0.48 || Math.abs(dir.y) > 0.72) return 'frozen-glacier';
  if (surf.biomes.mountainRock > 0.52) return 'mountain-caverns';
  if (surf.biomes.desert > 0.45 || surf.oasisBowl > 0.15) return 'desert-dunes';
  if (dir.dot(LANDMARKS_GEO.sapphireSpawn) > 0.88 && surf.height < 18.0) return 'sapphire-ocean';
  return 'forest-royal';
}

/** Generate persistent 1:1 macro continental landmarks, fortress plazas, ships & compound hitboxes. */
export function generatePlanetMacroLayout(): PlanetMacroLayout {
  let seed = 7919421;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const placements: Record<PlanetAssetKey, PlanetPropPlacement[]> = {
    forest_pine: [], forest_fir: [], forest_jacaranda: [], forest_fern: [], forest_shrub: [],
    royal_tower: [], royal_gate_wall: [], royal_wall_thick: [], royal_horse_statue: [], royal_gothic_statue: [],
    ancient_fort_gate: [], ancient_fort_wall: [], ancient_ruin_01: [], ancient_ruin_02: [],
    mountain_massif: [], mountain_cavern_cliff: [], mountain_root_arch: [], mountain_crag: [], mountain_boulder: [],
    desert_quiver_tree: [], desert_cliff: [], desert_boulder: [], desert_scrub_bush: [], desert_dry_bush: [],
    desert_ruin_gate: [], oasis_palm: [], oasis_fern: [],
    frozen_snow_pine: [], frozen_glacier_spire: [],
    coastal_cliff: [], coastal_cliff_arch: [], coastal_reef_shelf: [], coastal_island_tree: [],
    coastal_reef_rock: [], coastal_coral_cluster: [], coastal_shell: [], harbor_pier: [], harbor_ship: [],
    grass_emerald: [], grass_desert_steppe: [], grass_oasis_reed: [],
    grass_frost_tundra: [], grass_coastal_marram: [], grass_alpine: [],
  };

  const obstacles: PlanetObstacle[] = [];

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

  const tangentOffset = (center: THREE.Vector3, eastMeters: number, northMeters: number): THREE.Vector3 => {
    const ref = Math.abs(center.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    const east = new THREE.Vector3().crossVectors(ref, center).normalize();
    const north = new THREE.Vector3().crossVectors(center, east).normalize();
    return center
      .clone()
      .addScaledVector(east, eastMeters / PLANET_SEA_RADIUS)
      .addScaledVector(north, northMeters / PLANET_SEA_RADIUS)
      .normalize();
  };

  // 1. Stage 4 Royal Citadel complex renders full palace/stables/gardens/village at LANDMARKS_GEO.royalCitadel;
  // place outer roadside sentinel statues welcoming riders along the Royal Highway beyond r=98 m.
  const royalC = LANDMARKS_GEO.royalCitadel;
  placeProp('royal_horse_statue', tangentOffset(royalC, -102, -8), 1.15, 0.25, -0.1, 1.5);
  placeProp('royal_gothic_statue', tangentOffset(royalC, -102, 8), 1.15, -0.25, -0.1, 1.4);

  // 2. Stage 5 Ancient Forgotten Keep renders full ruined bastion + crypt beneath LANDMARKS_GEO.ancientKeep;
  // place weathered approach ruin boulders along the outer approach ravine beyond r=65 m.
  const keepC = LANDMARKS_GEO.ancientKeep;
  placeProp('ancient_ruin_01', tangentOffset(keepC, -68, -12), 1.1, 1.1, -0.45, 3.8);
  placeProp('ancient_ruin_02', tangentOffset(keepC, -68, 12), 1.1, 2.3, -0.45, 3.4);

  // 3. Desert Sandstone Temple Ruin Gate (dry level terrace + left/right arch pillar collisions leaving open center!)
  const desGate = LANDMARKS_GEO.desertRuinTerrace;
  placeProp('desert_ruin_gate', desGate, 1.22, 1.18, -0.55, 0);
  obstacles.push({ dir: tangentOffset(desGate, -3.4, 0), arcRadius: 1.85 / PLANET_SEA_RADIUS, jumpable: false, label: 'desert_ruin_pillar_L' });
  obstacles.push({ dir: tangentOffset(desGate, 3.4, 0), arcRadius: 1.85 / PLANET_SEA_RADIUS, jumpable: false, label: 'desert_ruin_pillar_R' });
  // Second distant sandstone temple gate on Mesa overlook
  const desGate2 = tangentOffset(LANDMARKS_GEO.desertMesa, -25, 18);
  placeProp('desert_ruin_gate', desGate2, 1.28, 2.4, -0.65, 0);
  obstacles.push({ dir: tangentOffset(desGate2, -3.5, 0), arcRadius: 1.9 / PLANET_SEA_RADIUS, jumpable: false, label: 'desert_mesa_pillar_L' });
  obstacles.push({ dir: tangentOffset(desGate2, 3.5, 0), arcRadius: 1.9 / PLANET_SEA_RADIUS, jumpable: false, label: 'desert_mesa_pillar_R' });

  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    const rad = 180 + rand() * 340;
    placeProp('desert_cliff', tangentOffset(LANDMARKS_GEO.desertMesa, Math.cos(ang) * rad, Math.sin(ang) * rad), 2.4 + rand() * 1.1, rand() * Math.PI * 2, -2.5, 9.5);
  }

  // Oasis Palm Ring cleanly circling dry sandy banks around the turquoise Oasis lagoon (never submerged!)
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    let placedDir: THREE.Vector3 | null = null;
    for (let rProbe = 72 + (i % 3) * 16; rProbe <= 290; rProbe += 12) {
      const cand = tangentOffset(LANDMARKS_GEO.desertOasis, Math.cos(a) * rProbe, Math.sin(a) * rProbe);
      const cs = samplePlanetSurface(cand.x, cand.y, cand.z);
      if (cs.height >= 0.58 && cs.height <= 6.2) {
        const cn = samplePlanetNormal(cand.x, cand.y, cand.z);
        if (1.0 - Math.max(0, cn.dot(cand)) < 0.22) {
          placedDir = cand;
          break;
        }
      }
    }
    if (placedDir) {
      placeProp('oasis_palm', placedDir, 2.0 + rand() * 0.55, rand() * Math.PI * 2, -0.22, 1.1);
    }
    const fernDir = tangentOffset(LANDMARKS_GEO.desertOasis, Math.cos(a + 0.25) * 62, Math.sin(a + 0.25) * 62);
    const fsSurf = samplePlanetSurface(fernDir.x, fernDir.y, fernDir.z);
    if (fsSurf.height >= 0.16 && fsSurf.height <= 4.5) {
      placeProp('oasis_fern', fernDir, 1.55, a, -0.06, 0);
    }
  }

  // 4. Bipolar Glacier Spires & Highland Lake (North Arctic + South Antarctic Polar Crowns!)
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const r = 85 + rand() * 160;
    placeProp('frozen_glacier_spire', tangentOffset(LANDMARKS_GEO.frozenLake, Math.cos(a) * r, Math.sin(a) * r), 2.1 + rand() * 1.1, rand() * Math.PI * 2, -1.1, 4.2);
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const r = 35 + rand() * 110;
    placeProp('frozen_glacier_spire', tangentOffset(LANDMARKS_GEO.northPole, Math.cos(a) * r, Math.sin(a) * r), 2.4 + rand() * 1.2, rand() * Math.PI * 2, -1.1, 4.5);
    placeProp('frozen_glacier_spire', tangentOffset(LANDMARKS_GEO.southPole, Math.cos(a) * r, Math.sin(a) * r), 2.4 + rand() * 1.2, rand() * Math.PI * 2, -1.1, 4.5);
  }

  // 5. Mountain Cavern Pass & Alpine Massif Monuments flanking the WNW alpine corridor
  const passC = LANDMARKS_GEO.mountainPassSpawn;
  for (const [ex, ny, sc, tp, dyOff] of [
    [-125, -45, 1.35, 'mountain_massif', -6.2],
    [-110, 125, 1.4, 'mountain_massif', -6.2],
    [-85, 78, 1.65, 'mountain_cavern_cliff', -1.8],
    [-92, -32, 1.6, 'mountain_cavern_cliff', -1.8],
    [-46, 26, 3.6, 'mountain_root_arch', -0.18],
    [-78, 48, 3.9, 'mountain_root_arch', -0.2],
  ] as const) {
    placeProp(tp, tangentOffset(passC, ex, ny), sc, rand() * Math.PI * 2, dyOff, tp === 'mountain_root_arch' ? 0 : 7.5);
  }

  // Approach glade pines & boulders framing Forest -> Citadel, WNW Mountain Pass, Desert Ruins, & NW Sapphire Cove
  for (const [ex, ny, k, sc] of [
    [24, -18, 'forest_pine', 1.15],
    [32, 22, 'forest_fir', 1.05],
    [48, -22, 'forest_jacaranda', 1.1],
    [54, 24, 'forest_pine', 1.2],
  ] as const) {
    placeProp(k, tangentOffset(LANDMARKS_GEO.forestSpawn, ex, ny), sc, rand() * Math.PI * 2, -0.45, 1.2);
  }
  for (const [ex, ny, k, sc] of [
    [-34, 4, 'mountain_crag', 2.4],
    [-28, 42, 'mountain_crag', 2.6],
    [-58, 12, 'forest_pine', 1.25],
    [-44, 52, 'frozen_snow_pine', 1.3],
    [-24, 18, 'mountain_boulder', 2.1],
    [-42, 34, 'mountain_boulder', 1.85],
  ] as const) {
    placeProp(k, tangentOffset(passC, ex, ny), sc, rand() * Math.PI * 2, -0.5, 1.5);
  }
  for (const [ex, ny, k, sc] of [
    [-46, 18, 'coastal_island_tree', 1.35],
    [24, 34, 'coastal_cliff', 0.95],
    [-58, 56, 'coastal_cliff_arch', 1.25],
  ] as const) {
    placeProp(k, tangentOffset(LANDMARKS_GEO.sapphireSpawn, ex, ny), sc, rand() * Math.PI * 2, k === 'coastal_island_tree' ? -0.35 : -1.2, 2.2);
  }
  for (const [ex, ny, k, sc] of [
    [28, 22, 'desert_quiver_tree', 1.55],
    [34, -14, 'desert_boulder', 1.9],
    [52, 26, 'desert_dry_bush', 1.8],
    [44, -24, 'desert_scrub_bush', 1.8],
  ] as const) {
    placeProp(k, tangentOffset(LANDMARKS_GEO.desertSpawn, ex, ny), sc, rand() * Math.PI * 2, -0.35, 1.2);
  }
  // Signature Arctic Snow Pines & Crystals framing North Frozen clearing
  for (const [ex, ny, k, sc] of [
    [-24, 34, 'frozen_snow_pine', 1.35],
    [22, 42, 'frozen_snow_pine', 1.25],
    [-38, 62, 'frozen_snow_pine', 1.35],
    [34, 68, 'frozen_glacier_spire', 1.7],
  ] as const) {
    placeProp(k, tangentOffset(LANDMARKS_GEO.northFrozenSpawn, ex, ny), sc, rand() * Math.PI * 2, k === 'frozen_snow_pine' ? -0.45 : -0.9, 1.5);
  }

  // Sandstone Canyon cliffs along Desert Ruin sightline
  for (let i = 0; i < 6; i++) {
    const radX = 95 + (i % 3) * 65;
    const radY = (i % 2 === 0 ? 1 : -1) * (36 + i * 11);
    placeProp('desert_cliff', tangentOffset(LANDMARKS_GEO.desertSpawn, radX, radY), 1.9 + rand() * 0.7, rand() * Math.PI * 2, -2.4, 7.5);
  }

  // 6. Harbor Wooden Pier (clear of spawn by >100 m on gentle cove) & Moored Tall Ships WITH compound hull collision
  const pierDir = LANDMARKS_GEO.harborPier;
  placeProp('harbor_pier', pierDir, 1.95, 0.85, -0.35, 3.2);
  const addShip = (shipCenter: THREE.Vector3, scale: number, yaw: number) => {
    placeProp('harbor_ship', shipCenter, scale, yaw, 0.0, 4.4);
    obstacles.push({
      dir: tangentOffset(shipCenter, Math.sin(yaw) * 7.5 * (scale / 3.4), Math.cos(yaw) * 7.5 * (scale / 3.4)),
      arcRadius: 4.0 / PLANET_SEA_RADIUS,
      jumpable: false,
      label: 'harbor_ship_bow',
    });
    obstacles.push({
      dir: tangentOffset(shipCenter, -Math.sin(yaw) * 7.5 * (scale / 3.4), -Math.cos(yaw) * 7.5 * (scale / 3.4)),
      arcRadius: 4.0 / PLANET_SEA_RADIUS,
      jumpable: false,
      label: 'harbor_ship_stern',
    });
  };
  addShip(LANDMARKS_GEO.harborShip1, 3.4, 1.35);
  addShip(LANDMARKS_GEO.harborShip2, 3.1, 2.25);

  return { placements, obstacles };
}

/** Find unique active spatial cells within `radiusMeters` around `centerDir` across all 6 faces (pole/edge seamless). */
export function getActivePropCells(centerDir: THREE.Vector3, radiusMeters: number): StreamingCellDescriptor[] {
  const chordLimit = radiusMeters / PLANET_SEA_RADIUS;
  const cells: StreamingCellDescriptor[] = [];
  const res = PROP_CELL_GRID_RES;

  for (let face = 0; face < 6; face++) {
    const [primary, cu, cv] = sphereDirToCubeFaceUv(face, centerDir);
    if (primary < -0.25) continue;

    // Conservative grid window around projected UV
    const uvHalfSpan = Math.min(1.8, (chordLimit * 1.45) / Math.max(0.25, Math.abs(primary)));
    const ixMin = Math.max(0, Math.floor(((cu - uvHalfSpan + 1) * 0.5) * res));
    const ixMax = Math.min(res - 1, Math.ceil(((cu + uvHalfSpan + 1) * 0.5) * res));
    const iyMin = Math.max(0, Math.floor(((cv - uvHalfSpan + 1) * 0.5) * res));
    const iyMax = Math.min(res - 1, Math.ceil(((cv + uvHalfSpan + 1) * 0.5) * res));

    for (let iy = iyMin; iy <= iyMax; iy++) {
      const v = ((iy + 0.5) / res) * 2 - 1;
      for (let ix = ixMin; ix <= ixMax; ix++) {
        const u = ((ix + 0.5) / res) * 2 - 1;
        const [dx, dy, dz] = cubeFaceUvToSphereDir(face, u, v);
        const cDir = new THREE.Vector3(dx, dy, dz);
        if (cDir.distanceTo(centerDir) <= chordLimit + 180 / PLANET_SEA_RADIUS) {
          cells.push({
            id: `${face}_${ix}_${iy}`,
            face,
            ix,
            iy,
            centerDir: cDir,
          });
        }
      }
    }
  }
  cells.sort((a, b) => a.centerDir.distanceToSquared(centerDir) - b.centerDir.distanceToSquared(centerDir));
  return cells;
}

function buildLocalProjBasis(anchorRaw: THREE.Vector3) {
  const anchor = anchorRaw.clone().normalize();
  const ref = Math.abs(anchor.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const axisX = new THREE.Vector3().crossVectors(ref, anchor).normalize();
  const axisZ = new THREE.Vector3().crossVectors(axisX, anchor).normalize();
  return { anchor, axisX, axisZ };
}

const ROYAL_EXCL_BASIS = buildLocalProjBasis(LANDMARKS_GEO.royalCitadel);
const KEEP_EXCL_BASIS = buildLocalProjBasis(LANDMARKS_GEO.ancientKeep);

// Clear discs around all named monuments, shrines, cairns, caravan camps & observatories (no circular import)
const MONUMENT_EXCL_DIRS: Array<{ dir: THREE.Vector3; radM: number }> = [
  { dir: latLonDegToVec(11.45, -2.55), radM: 13 }, // emerald_mossglen_shrine
  { dir: latLonDegToVec(10.65, 69.38), radM: 16 }, // desert_caravan_outpost
  { dir: LANDMARKS_GEO.desertMesa, radM: 18 },     // desert_mesa_overlook
  { dir: latLonDegToVec(-5.5, 85.4), radM: 13 },   // desert_sundial_secret
  { dir: LANDMARKS_GEO.northFrozenSpawn, radM: 14 },
  { dir: latLonDegToVec(74.7, 25.1), radM: 15 },   // frostcrown_polar_observatory
  { dir: LANDMARKS_GEO.northPole, radM: 16 },
  { dir: LANDMARKS_GEO.southPole, radM: 16 },
  { dir: latLonDegToVec(9.6, -31.1), radM: 14 },   // sapphire_lighthouse_beacon
  { dir: latLonDegToVec(10.95, -31.05), radM: 14 },// sapphire_tide_shrine
  { dir: LANDMARKS_GEO.islandAtollA, radM: 15 },   // sapphire_deep_reef_atoll
  { dir: latLonDegToVec(12.6, 26.75), radM: 14 },  // mountain_cloud_monastery
  { dir: latLonDegToVec(11.45, 25.35), radM: 13 }, // mountain_ancient_stone_arch
  { dir: latLonDegToVec(12.35, 25.25), radM: 13 }, // mountain_crystal_grotto_secret
  { dir: LANDMARKS_GEO.harborShip1, radM: 16 },
  { dir: LANDMARKS_GEO.harborShip2, radM: 15 },
];

const _exclDelta = new THREE.Vector3();
const _grassRefY = new THREE.Vector3(0, 1, 0);
const _grassRefX = new THREE.Vector3(1, 0, 0);
const _grassTx = new THREE.Vector3();
const _grassTz = new THREE.Vector3();
const _grassSubD = new THREE.Vector3();

function distPointToSeg2D(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const abx = bx - ax;
  const abz = bz - az;
  const lenSq = abx * abx + abz * abz || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (pz - az) * abz) / lenSq));
  return Math.hypot(px - (ax + abx * t), pz - (az + abz * t));
}

function isInsideBuiltOrRoadExclusion(d: THREE.Vector3): boolean {
  for (let i = 0; i < MONUMENT_EXCL_DIRS.length; i++) {
    if (d.distanceTo(MONUMENT_EXCL_DIRS[i].dir) < MONUMENT_EXCL_DIRS[i].radM / PLANET_SEA_RADIUS) {
      return true;
    }
  }

  // Royal Citadel approach causeway, individual village footprints, farmstead, walls, interiors & gardens
  if (d.distanceTo(ROYAL_EXCL_BASIS.anchor) < 145 / PLANET_SEA_RADIUS) {
    _exclDelta.copy(d).sub(ROYAL_EXCL_BASIS.anchor);
    const lx = _exclDelta.dot(ROYAL_EXCL_BASIS.axisX) * PLANET_SEA_RADIUS;
    const lz = _exclDelta.dot(ROYAL_EXCL_BASIS.axisZ) * PLANET_SEA_RADIUS;
    if (lx >= -96 && lx <= -18 && Math.abs(lz) <= 5.8) return true; // Causeway road & curbs
    if (Math.hypot(lx + 88, lz + 11) <= 7.2) return true; // Roadside Watchtower
    if (distPointToSeg2D(lx, lz, -24, 6.5, -54, 28) <= 4.3) return true; // SW Village spur road
    if (distPointToSeg2D(lx, lz, -27, -9, -62, -25) <= 4.3) return true; // NW Farmstead road
    // Exact Village cottages (`Blacksmith`, `Bakery`, `Weaver`, `Gate Ward`), plaza well/market/forge & Farmstead buildings
    if (Math.hypot(lx + 44, lz - 24) <= 6.8) return true; // Blacksmith workshop
    if (Math.hypot(lx + 56, lz - 31) <= 6.6) return true; // Bakery
    if (Math.hypot(lx + 33, lz - 33) <= 6.4) return true; // Weaver house
    if (Math.hypot(lx + 50, lz - 14) <= 6.3) return true; // Gate Ward cottage
    if (Math.hypot(lx + 39, lz - 16.5) <= 7.8) return true; // Market stalls + Well + Forge square
    if (Math.hypot(lx + 65.5, lz + 28) <= 7.2) return true; // Granary barn
    if (Math.hypot(lx + 57.5, lz + 26.5) <= 4.6) return true; // Haystacks
    if (lx >= -25 && lx <= 47 && lz >= -42.0 && lz <= 25.0) return true; // Inner Citadel courtyard, palace & stables
    if (lx >= 42 && lx <= 86 && lz >= -26.0 && lz <= 29.0) return true; // East Formal Gardens, gazebo & reflection pond
  }

  // Forgotten Keep bridge, graveyard, outpost, fortress walls, crypt & tunnel
  if (d.distanceTo(KEEP_EXCL_BASIS.anchor) < 105 / PLANET_SEA_RADIUS) {
    _exclDelta.copy(d).sub(KEEP_EXCL_BASIS.anchor);
    const lx = _exclDelta.dot(KEEP_EXCL_BASIS.axisX) * PLANET_SEA_RADIUS;
    const lz = _exclDelta.dot(KEEP_EXCL_BASIS.axisZ) * PLANET_SEA_RADIUS;
    if (lx >= -64 && lx <= -19 && Math.abs(lz) <= 5.6) return true; // Ruined bridge & causeway
    if (lx >= -59 && lx <= -20 && lz >= -31.0 && lz <= 21.0) return true; // Graveyard & outpost tower
    if (lx >= -25 && lx <= 72 && lz >= -25.0 && lz <= 26.0) return true; // Fortress bailey, crypt & tunnel
  }

  // Mountain Divide central pass roadway corridor & cairn clearing
  if (d.distanceTo(LANDMARKS_GEO.mountainPassSpawn) < 38 / PLANET_SEA_RADIUS) {
    _exclDelta.copy(d).sub(LANDMARKS_GEO.mountainPassSpawn);
    if (_exclDelta.length() * PLANET_SEA_RADIUS < 12.5) return true;
  }

  return false;
}

/** Deterministic seeded vegetation, boulders, snow pines, coral & cliff instances for one ~187m cell. */
export function samplePropCellPlacements(
  cell: StreamingCellDescriptor,
  densityFactor = 1.0
): { placements: Partial<Record<PlanetAssetKey, PlanetPropPlacement[]>>; obstacles: PlanetObstacle[] } {
  let seed = (((cell.face + 1) * 73856093) ^ ((cell.ix + 11) * 19349663) ^ ((cell.iy + 29) * 83492791)) >>> 0;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const placements: Partial<Record<PlanetAssetKey, PlanetPropPlacement[]>> = {};
  const obstacles: PlanetObstacle[] = [];
  const res = PROP_CELL_GRID_RES;

  const pushItem = (
    key: PlanetAssetKey,
    d: THREE.Vector3,
    scale: number,
    yaw: number,
    heightOffset: number,
    collisionMeters = 0,
    jumpable = false,
    alignToSlope = false
  ) => {
    (placements[key] ??= []).push({
      dir: [d.x, d.y, d.z],
      scale,
      yaw,
      heightOffset,
      alignToSlope,
    });
    if (collisionMeters > 0) {
      obstacles.push({
        dir: d,
        arcRadius: collisionMeters / PLANET_SEA_RADIUS,
        jumpable,
        label: key,
      });
    }
  };

  // Clear tight starting stance & Citadel plaza circles (keep foreground vistas rich within 20–60 m!)
  const keepClearDirs = [
    { dir: LANDMARKS_GEO.forestSpawn, rad: 16 },
    { dir: LANDMARKS_GEO.royalCitadel, rad: 92 },
    { dir: LANDMARKS_GEO.ancientKeep, rad: 62 },
    { dir: LANDMARKS_GEO.desertSpawn, rad: 16 },
    { dir: LANDMARKS_GEO.desertRuinTerrace, rad: 19 },
    { dir: LANDMARKS_GEO.northFrozenSpawn, rad: 15 },
    { dir: LANDMARKS_GEO.sapphireSpawn, rad: 16 },
    { dir: LANDMARKS_GEO.harborPier, rad: 25 },
    { dir: LANDMARKS_GEO.mountainPassSpawn, rad: 18 },
  ];

  const cellObsDirs: Array<{ dir: THREE.Vector3; radChord: number }> = [];

  const baseCount = Math.max(14, Math.round(58 * densityFactor));
  for (let i = 0; i < baseCount; i++) {
    const u = ((cell.ix + rand()) / res) * 2 - 1;
    const v = ((cell.iy + rand()) / res) * 2 - 1;
    const [dx, dy, dz] = cubeFaceUvToSphereDir(cell.face, u, v);
    const d = new THREE.Vector3(dx, dy, dz);

    if (keepClearDirs.some((kc) => kc.dir.distanceTo(d) < kc.rad / PLANET_SEA_RADIUS)) continue;

    const surf = samplePlanetSurface(dx, dy, dz);
    const norm = samplePlanetNormal(dx, dy, dz);
    const slopeSin = 1.0 - Math.max(0, norm.dot(d));
    const yaw = rand() * Math.PI * 2;
    const roll = rand();

    // Shallow Coral Reefs (`-8 m..-0.8 m`)
    if (surf.height >= -8.0 && surf.height <= -0.8) {
      if (surf.biomes.coralShoal > 0.25 && roll < 0.45) {
        pushItem('coastal_coral_cluster', d, 1.3 + rand() * 0.9, yaw, -0.35, 0);
      } else if (roll < 0.72) {
        pushItem('coastal_reef_rock', d, 0.55 + rand() * 0.35, yaw, -0.45, 0, false, true);
      }
      continue;
    }

    // Coastal & Oasis Shorelines (`-0.8 m..+10 m`: palms strictly anchored on dry/damp banks >= +0.48 m)
    if (surf.height > -0.8 && surf.height <= 10.0 && surf.biomes.frozen < 0.4) {
      if (surf.biomes.desert > 0.35 && surf.oasisBowl > 0.25) {
        if (roll < 0.48 && surf.height >= 0.48 && slopeSin < 0.20) {
          pushItem('oasis_palm', d, 1.85 + rand() * 0.6, yaw, -0.22, 1.0);
          cellObsDirs.push({ dir: d, radChord: 1.8 / PLANET_SEA_RADIUS });
        } else if (surf.height >= 0.14 && slopeSin < 0.24) {
          pushItem('oasis_fern', d, 1.45 + rand() * 0.55, yaw, -0.06, 0);
        }
      } else if (surf.biomes.beachSand > 0.35 || surf.biomes.forest > 0.2) {
        if (roll < 0.32 && surf.height >= 0.48) {
          pushItem('coastal_island_tree', d, 1.2 + rand() * 0.5, yaw, -0.35, 1.2);
          cellObsDirs.push({ dir: d, radChord: 1.9 / PLANET_SEA_RADIUS });
        } else if (roll < 0.58) {
          pushItem('coastal_shell', d, 1.1 + rand() * 0.7, yaw, -0.06, 0);
        } else if (roll < 0.85 && surf.height >= 0.12) {
          pushItem('oasis_fern', d, 1.45 + rand() * 0.6, yaw, -0.06, 0);
        } else if (slopeSin < 0.18) {
          pushItem('coastal_reef_shelf', d, 0.45 + rand() * 0.25, yaw, -0.55, 1.8, true, true);
          cellObsDirs.push({ dir: d, radChord: 2.6 / PLANET_SEA_RADIUS });
        }
      }
      continue;
    }

    if (surf.height <= 2.0) continue;

    // Bipolar Arctic & Antarctic Snowfields & Glacier Valleys
    if (surf.biomes.frozen > 0.48) {
      if (surf.frozenLakeMask > 0.45) continue;
      if (surf.height < 210 && roll < 0.48) {
        pushItem('frozen_snow_pine', d, 0.95 + rand() * 0.45, yaw, -0.45, 1.25);
        cellObsDirs.push({ dir: d, radChord: 2.0 / PLANET_SEA_RADIUS });
      } else if (roll < 0.80) {
        pushItem('frozen_glacier_spire', d, 1.4 + rand() * 0.85, yaw, -0.85, 2.2);
        cellObsDirs.push({ dir: d, radChord: 3.1 / PLANET_SEA_RADIUS });
      } else if (slopeSin < 0.22) {
        pushItem('mountain_boulder', d, 1.25 + rand() * 0.65, yaw, -0.45, 1.4, true, true);
        cellObsDirs.push({ dir: d, radChord: 2.2 / PLANET_SEA_RADIUS });
      }
      continue;
    }

    // Desert Dunes & Mesas
    if (surf.biomes.desert > 0.45) {
      if (roll < 0.22) {
        pushItem('desert_quiver_tree', d, 1.2 + rand() * 0.5, yaw, -0.35, 1.0);
        cellObsDirs.push({ dir: d, radChord: 1.8 / PLANET_SEA_RADIUS });
      } else if (roll < 0.50) {
        pushItem('desert_scrub_bush', d, 1.2 + rand() * 0.6, yaw, -0.14, 0);
      } else if (roll < 0.76) {
        pushItem('desert_dry_bush', d, 1.25 + rand() * 0.65, yaw, -0.12, 0);
      } else if (slopeSin < 0.24) {
        pushItem('desert_boulder', d, 1.2 + rand() * 0.65, yaw, -0.45, 1.35, true, true);
        cellObsDirs.push({ dir: d, radChord: 2.2 / PLANET_SEA_RADIUS });
      }
      continue;
    }

    // Alpine Cordillera & Mountain Passes (well-scaled crags, boulders, conifers & modest roots)
    if (surf.biomes.mountainRock > 0.52) {
      if (roll < 0.32) {
        pushItem('mountain_crag', d, 1.65 + rand() * 0.85, yaw, -1.0, 3.2);
        cellObsDirs.push({ dir: d, radChord: 4.0 / PLANET_SEA_RADIUS });
      } else if (roll < 0.42 && slopeSin < 0.18) {
        pushItem('mountain_root_arch', d, 2.4 + rand() * 1.1, yaw, -0.14, 0, false, true);
      } else if (roll < 0.70) {
        pushItem('forest_pine', d, 0.92 + rand() * 0.38, yaw, -0.45, 1.15);
        cellObsDirs.push({ dir: d, radChord: 1.9 / PLANET_SEA_RADIUS });
      } else if (slopeSin < 0.24) {
        pushItem('mountain_boulder', d, 1.45 + rand() * 0.7, yaw, -0.40, 1.4, true, true);
        cellObsDirs.push({ dir: d, radChord: 2.3 / PLANET_SEA_RADIUS });
      }
      continue;
    }

    // Emerald Forest & Woodlands (excluded strictly from desert flats; keep lightweight pine/fir dominance)
    if (surf.biomes.forest > 0.30 && surf.biomes.desert < 0.14) {
      if (roll < 0.38) {
        pushItem('forest_pine', d, 0.95 + rand() * 0.42, yaw, -0.45, 1.25);
        cellObsDirs.push({ dir: d, radChord: 2.0 / PLANET_SEA_RADIUS });
      } else if (roll < 0.62) {
        pushItem('forest_fir', d, 0.90 + rand() * 0.40, yaw, -0.45, 1.25);
        cellObsDirs.push({ dir: d, radChord: 2.0 / PLANET_SEA_RADIUS });
      } else if (roll < 0.68) {
        pushItem('forest_jacaranda', d, 0.95 + rand() * 0.38, yaw, -0.4, 1.35);
        cellObsDirs.push({ dir: d, radChord: 2.2 / PLANET_SEA_RADIUS });
      } else if (roll < 0.85) {
        pushItem('forest_shrub', d, 1.35 + rand() * 0.5, yaw, -0.1, 0);
      } else {
        pushItem('forest_fern', d, 1.45 + rand() * 0.55, yaw, -0.06, 0);
      }
    }
  }

  // Clear tight starting stance for grass while keeping exact road/building/monument exclusions
  const grassSpawnClear = [
    { dir: LANDMARKS_GEO.forestSpawn, rad: 4.5 },
    { dir: LANDMARKS_GEO.desertSpawn, rad: 4.5 },
    { dir: LANDMARKS_GEO.northFrozenSpawn, rad: 4.5 },
    { dir: LANDMARKS_GEO.sapphireSpawn, rad: 4.5 },
    { dir: LANDMARKS_GEO.mountainPassSpawn, rad: 6.5 },
  ];

  // Dedicated Natural Five-Biome Grass & Oasis Sedge Pass (organic tuft drifts; strictly respecting roads, buildings, plazas, water & slope guards)
  const spawnCluster = (
    key: PlanetAssetKey,
    centerD: THREE.Vector3,
    clusterSize: number,
    spreadM: number,
    minScale: number,
    maxScale: number,
    yOff: number
  ) => {
    const tRef = Math.abs(centerD.y) < 0.9 ? _grassRefY : _grassRefX;
    _grassTx.crossVectors(tRef, centerD).normalize();
    _grassTz.crossVectors(_grassTx, centerD).normalize();
    for (let k = 0; k < clusterSize; k++) {
      let sd = centerD;
      if (k > 0) {
        const ang = rand() * Math.PI * 2;
        const rM = (0.45 + rand() * 0.75) * spreadM;
        _grassSubD
          .copy(centerD)
          .addScaledVector(_grassTx, (Math.cos(ang) * rM) / PLANET_SEA_RADIUS)
          .addScaledVector(_grassTz, (Math.sin(ang) * rM) / PLANET_SEA_RADIUS)
          .normalize();
        sd = _grassSubD;
        if (grassSpawnClear.some((kc) => kc.dir.distanceTo(sd) < kc.rad / PLANET_SEA_RADIUS)) continue;
        if (isInsideBuiltOrRoadExclusion(sd)) continue;
        if (cellObsDirs.some((obs) => obs.dir.distanceTo(sd) < obs.radChord)) continue;
        const subSurf = samplePlanetSurface(sd.x, sd.y, sd.z);
        if (subSurf.height <= 0.14 || (subSurf.height <= 0.35 && subSurf.oasisBowl <= 0.22)) continue;
        const subNorm = samplePlanetNormal(sd.x, sd.y, sd.z);
        if (1.0 - Math.max(0, subNorm.dot(sd)) >= 0.16) continue;
      }
      const yaw = rand() * Math.PI * 2;
      const sc = minScale + rand() * (maxScale - minScale);
      pushItem(key, sd, sc, yaw, yOff, 0, false, true);
    }
  };

  const grassPatches = Math.max(48, Math.round(185 * densityFactor));
  for (let gi = 0; gi < grassPatches; gi++) {
    const u = ((cell.ix + rand()) / res) * 2 - 1;
    const v = ((cell.iy + rand()) / res) * 2 - 1;
    const [dx, dy, dz] = cubeFaceUvToSphereDir(cell.face, u, v);
    const d = new THREE.Vector3(dx, dy, dz);

    if (grassSpawnClear.some((kc) => kc.dir.distanceTo(d) < kc.rad / PLANET_SEA_RADIUS)) continue;
    if (isInsideBuiltOrRoadExclusion(d)) continue;
    if (cellObsDirs.some((obs) => obs.dir.distanceTo(d) < obs.radChord)) continue;

    const surf = samplePlanetSurface(dx, dy, dz);
    if (surf.height <= 0.14 || (surf.height <= 0.35 && surf.oasisBowl <= 0.22)) continue; // never underwater (allow oasis shallow cattail reeds down to +0.14 m)

    const norm = samplePlanetNormal(dx, dy, dz);
    const slopeSin = 1.0 - Math.max(0, norm.dot(d));
    if (slopeSin >= 0.16) continue; // never on vertical cliff walls or steep ridges

    const roll = rand();

    // 1. Desert Oasis Wetland Sedge & Reeds
    if (surf.oasisBowl > 0.22 && surf.height > 0.14 && surf.height < 7.5 && slopeSin < 0.15) {
      if (roll < 0.85) {
        spawnCluster('grass_oasis_reed', d, 2 + Math.floor(rand() * 3), 1.6, 0.92, 1.42, -0.04);
      }
      continue;
    }

    // 2. Dry Desert Steppe Bunchgrass (strictly sheltered dune troughs only, never dense carpets)
    if (surf.biomes.desert > 0.36) {
      const troughMask = (Math.sin(dx * 320.0 + dz * 290.0) * 0.5 + 0.5) > 0.45;
      if (surf.height > 2.2 && slopeSin < 0.11 && troughMask && roll < 0.36) {
        spawnCluster('grass_desert_steppe', d, 1 + Math.floor(rand() * 2), 1.3, 0.90, 1.38, -0.03);
      }
      continue;
    }

    // 3. Frozen Tundra Frost Tussocks (sub-arctic taiga & ridge belts up to ~77 deg; excluded from polar ice caps, frozen lakes & alpine peaks)
    if (surf.biomes.frozen > 0.18) {
      if (
        Math.abs(d.y) < 0.976 &&
        surf.frozenLakeMask < 0.10 &&
        surf.biomes.mountainRock < 0.45 &&
        surf.height > 2.2 &&
        surf.height < 215.0 &&
        slopeSin < 0.14 &&
        roll < 0.62
      ) {
        spawnCluster('grass_frost_tundra', d, 2 + Math.floor(rand() * 2), 1.5, 0.92, 1.38, -0.03);
      }
      continue;
    }

    // 4. Mountain Alpine Shelf Tuft Grass (rocky alpine shelves below snow/timberline)
    if (surf.biomes.mountainRock > 0.32) {
      if (surf.height > 12.0 && surf.height < 235.0 && surf.biomes.frozen < 0.36 && slopeSin < 0.15 && roll < 0.68) {
        spawnCluster('grass_alpine', d, 2 + Math.floor(rand() * 2), 1.4, 0.86, 1.32, -0.03);
      }
      continue;
    }

    // 5. Coastal Marram & Sea Oats on Sandy Headlands & Berm Dunes above high tide
    if (surf.biomes.beachSand > 0.25 && surf.height > 1.05 && surf.height < 22.0 && slopeSin < 0.15) {
      if (roll < 0.72) {
        spawnCluster('grass_coastal_marram', d, 2 + Math.floor(rand() * 3), 1.65, 0.94, 1.44, -0.03);
      }
      continue;
    }

    // 6. Emerald Forest & Royal Lands Meadow Grass Drifts (wave modulates cluster height/fullness without leaving sterile bald voids)
    if (surf.biomes.forest > 0.26 && surf.height > 2.0 && surf.height < 140.0) {
      const meadowPatch = Math.sin(dx * 480.0 - dz * 410.0) * Math.cos(dz * 520.0 + dx * 390.0);
      const lush01 = meadowPatch * 0.5 + 0.5;
      if (roll < 0.58 + lush01 * 0.32) {
        const count = lush01 > 0.45 ? 2 + Math.floor(rand() * 3) : 1 + Math.floor(rand() * 2);
        const sMin = 0.86 + lush01 * 0.18;
        const sMax = 1.24 + lush01 * 0.34;
        spawnCluster('grass_emerald', d, count, 1.85, sMin, sMax, -0.04);
      }
    }
  }

  return { placements, obstacles };
}

const _sphPush = new THREE.Vector3();
const _sphProbe = new THREE.Vector3();

/** Refresh local spatial obstacle slice (~145 m radius) only when traveler moves > 55 m. */
export function refreshSphericalObstacleCache(
  dir: THREE.Vector3,
  macroObstacles: PlanetObstacle[],
  cache: { dir: THREE.Vector3; obs: PlanetObstacle[] },
  cellRadiusMeters = 145
): PlanetObstacle[] {
  if (cache.obs.length === 0 || cache.dir.distanceTo(dir) > 55 / PLANET_SEA_RADIUS) {
    const nearbyCells = getActivePropCells(dir, cellRadiusMeters);
    const obs: PlanetObstacle[] = [];
    const localChordCutoff = 220 / PLANET_SEA_RADIUS;
    for (let i = 0; i < macroObstacles.length; i++) {
      if (macroObstacles[i].dir.distanceTo(dir) < localChordCutoff) {
        obs.push(macroObstacles[i]);
      }
    }
    for (const c of nearbyCells) {
      obs.push(...samplePropCellPlacements(c, 1.0).obstacles);
    }
    cache.dir.copy(dir);
    cache.obs = obs;
  }
  return cache.obs;
}

/** Resolve S^2 obstacle overlaps, sliding smoothly along obstacle circumferences. */
export function resolveSphericalObstacles(
  nextDir: THREE.Vector3,
  obstacles: PlanetObstacle[],
  airOffset: number,
  extraPaddingMeters = 0
): { collided: boolean; jumpableNearby: boolean } {
  const padAng = extraPaddingMeters / PLANET_SEA_RADIUS;
  let collided = false;
  let jumpableNearby = false;

  for (let i = 0; i < obstacles.length; i++) {
    const obs = obstacles[i];
    const effRadius = obs.arcRadius + padAng;
    const chordDist = nextDir.distanceTo(obs.dir);
    if (obs.jumpable && chordDist < effRadius + 3.5 / PLANET_SEA_RADIUS) {
      jumpableNearby = true;
    }
    if (chordDist < effRadius) {
      if (obs.jumpable && airOffset > 0.35) continue;
      collided = true;
      _sphPush.copy(nextDir).sub(obs.dir);
      _sphPush.addScaledVector(nextDir, -_sphPush.dot(nextDir));
      if (_sphPush.lengthSq() > 1e-10) {
        _sphPush.normalize();
        nextDir.copy(obs.dir).addScaledVector(_sphPush, effRadius).normalize();
      }
    }
  }
  return { collided, jumpableNearby };
}

/** Check whether next step approaches a sustained sheer cliff wall rather than a brief crest. */
export function isSustainedSphericalCliff(
  dir: THREE.Vector3,
  moveDir: THREE.Vector3,
  curHeight: number,
  nextDir: THREE.Vector3,
  nextSlopeNorm: THREE.Vector3,
  maxSlopeDeg = 55.0,
  sustainedGradeThreshold = 1.12
): boolean {
  const slopeDeg =
    (Math.acos(Math.max(-1, Math.min(1, nextDir.dot(nextSlopeNorm)))) * 180) / Math.PI;
  const climbSin = -moveDir.dot(nextSlopeNorm);
  if (slopeDeg > maxSlopeDeg && climbSin > 0.25) {
    _sphProbe
      .copy(dir)
      .addScaledVector(moveDir, 6.0 / PLANET_SEA_RADIUS)
      .normalize();
    const probeSurf = samplePlanetSurface(_sphProbe.x, _sphProbe.y, _sphProbe.z);
    return (probeSurf.height - curHeight) / 6.0 > sustainedGradeThreshold;
  }
  return false;
}

/** Select a safe dry dismount point beside the horse clear of obstacles and water. */
export function findSafeDismountDir(
  horseDir: THREE.Vector3,
  horseFwd: THREE.Vector3,
  obstacles: PlanetObstacle[],
  minHeight = -0.55
): THREE.Vector3 {
  const up = horseDir.clone().normalize();
  const fwd = horseFwd.clone().addScaledVector(up, -horseFwd.dot(up)).normalize();
  const left = new THREE.Vector3().crossVectors(up, fwd).normalize();

  const offsets: Array<[number, number]> = [
    [1.65, 0.15],
    [-1.65, 0.15],
    [1.45, -1.6],
    [-1.45, -1.6],
    [0, -2.1],
    [2.3, 0.5],
  ];

  for (const [lOff, fOff] of offsets) {
    const cand = up
      .clone()
      .addScaledVector(left, lOff / PLANET_SEA_RADIUS)
      .addScaledVector(fwd, fOff / PLANET_SEA_RADIUS)
      .normalize();
    const surf = samplePlanetSurface(cand.x, cand.y, cand.z);
    if (surf.height < minHeight) continue;
    let blocked = false;
    for (let i = 0; i < obstacles.length; i++) {
      if (cand.distanceTo(obstacles[i].dir) < obstacles[i].arcRadius + 0.45 / PLANET_SEA_RADIUS) {
        blocked = true;
        break;
      }
    }
    if (!blocked) return cand;
  }

  return up
    .clone()
    .addScaledVector(left, 1.55 / PLANET_SEA_RADIUS)
    .normalize();
}

