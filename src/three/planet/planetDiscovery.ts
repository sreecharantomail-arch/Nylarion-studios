import * as THREE from 'three';
import { LANDMARKS_GEO, PLANET_SEA_RADIUS, type PlanetRegionId } from './planetMath';

export type DiscoveryCategory = 'castle' | 'shrine' | 'overlook' | 'camp' | 'secret';
export type MonumentStyle =
  | 'none'
  | 'shrine'
  | 'cairn'
  | 'caravan'
  | 'observatory'
  | 'beacon'
  | 'monastery'
  | 'grotto';

export interface WorldDiscoveryLandmark {
  id: string;
  title: string;
  subtitle: string;
  region: PlanetRegionId;
  category: DiscoveryCategory;
  latDeg: number;
  lonDeg: number;
  spawnLatDeg?: number;
  spawnLonDeg?: number;
  dir: THREE.Vector3;
  radiusM: number;
  isSecret?: boolean;
  requiresRoomId?: string;
  monumentStyle: MonumentStyle;
  description: string;
}

function vecFromLatLon(latDeg: number, lonDeg: number): THREE.Vector3 {
  const lat = (latDeg * Math.PI) / 180;
  const lon = (lonDeg * Math.PI) / 180;
  return new THREE.Vector3(
    Math.cos(lat) * Math.sin(lon),
    Math.sin(lat),
    Math.cos(lat) * Math.cos(lon)
  ).normalize();
}

function latLonFromVec(v: THREE.Vector3): { latDeg: number; lonDeg: number } {
  const latDeg = +((Math.asin(Math.max(-1, Math.min(1, v.y))) * 180) / Math.PI).toFixed(3);
  const lonDeg = +((Math.atan2(v.x, v.z) * 180) / Math.PI).toFixed(3);
  return { latDeg, lonDeg };
}

function mkLandmark(spec: {
  id: string;
  title: string;
  subtitle: string;
  region: PlanetRegionId;
  category: DiscoveryCategory;
  dir?: THREE.Vector3;
  latDeg?: number;
  lonDeg?: number;
  spawnLatDeg?: number;
  spawnLonDeg?: number;
  radiusM?: number;
  isSecret?: boolean;
  requiresRoomId?: string;
  monumentStyle?: MonumentStyle;
  description: string;
}): WorldDiscoveryLandmark {
  const dir = spec.dir
    ? spec.dir.clone().normalize()
    : vecFromLatLon(spec.latDeg ?? 0, spec.lonDeg ?? 0);
  const { latDeg, lonDeg } = latLonFromVec(dir);
  return {
    id: spec.id,
    title: spec.title,
    subtitle: spec.subtitle,
    region: spec.region,
    category: spec.category,
    latDeg,
    lonDeg,
    spawnLatDeg: spec.spawnLatDeg,
    spawnLonDeg: spec.spawnLonDeg,
    dir,
    radiusM: spec.radiusM ?? 32,
    isSecret: Boolean(spec.isSecret),
    requiresRoomId: spec.requiresRoomId,
    monumentStyle: spec.monumentStyle ?? 'none',
    description: spec.description,
  };
}

export const WORLD_DISCOVERY_LANDMARKS: WorldDiscoveryLandmark[] = [
  // ===========================================================================
  // I. EMERALD FOREST & ROYAL LANDS (5 Landmarks + 2 Castles + Secret)
  // ===========================================================================
  mkLandmark({
    id: 'sunspire_royal_citadel',
    title: 'Sunspire Royal Citadel',
    subtitle: 'Grand Royal Palace, Marble Courtyard & 10 Chambers',
    region: 'forest-royal',
    category: 'castle',
    dir: LANDMARKS_GEO.royalCitadel,
    spawnLatDeg: 12.0258,
    spawnLonDeg: -1.51416,
    radiusM: 48,
    description:
      'Seat of the Sunspire Kingdom—featuring twin Gatehouse towers, Marble Fountain Courtyard, Throne Hall, Library, Sovereign Bedchamber, Royal Stables, Formal Gardens, and Artisan Village.',
  }),
  mkLandmark({
    id: 'royal_gardens_stables',
    title: 'Sunspire Stables & Reflection Gardens',
    subtitle: 'North Courtyard Stables, Marble Gazebo & Pond Bridge',
    region: 'forest-royal',
    category: 'overlook',
    latDeg: 12.08,
    lonDeg: -1.16,
    radiusM: 28,
    description:
      'Formal trimmed gardens flanking the eastern palace balcony, home to the Sunspire Marble Gazebo, tranquil arched pond footbridge, and sheltered oak horse stalls.',
  }),
  mkLandmark({
    id: 'secret_royal_crown_vault',
    title: 'Hidden Chamber: Sovereign Crown Vault',
    subtitle: 'Locked Royal Treasury behind North Audience Wing',
    region: 'forest-royal',
    category: 'secret',
    requiresRoomId: 'royal_treasury',
    dir: LANDMARKS_GEO.royalCitadel,
    spawnLatDeg: 12.13419,
    spawnLonDeg: -1.51418,
    radiusM: 55,
    isSecret: true,
    description:
      'Secured behind the gilded iron grille of the North Palace Wing rests the Star-Sapphire Crown of Nylarion alongside royal ingots and chronicles.',
  }),
  mkLandmark({
    id: 'emerald_mossglen_shrine',
    title: 'Mossglen Whispering Shrine',
    subtitle: 'Ancient Emerald Grove Wayshrine',
    region: 'forest-royal',
    category: 'shrine',
    latDeg: 11.45,
    lonDeg: -2.55,
    radiusM: 26,
    monumentStyle: 'shrine',
    description:
      'A vine-wreathed carved stone sanctuary deep inside the Emerald Canopy where pilgrims leave lanterns before crossing south toward Sapphire Bay.',
  }),
  mkLandmark({
    id: 'mist_keep_bastion',
    title: 'Ancient Forgotten Keep & Crypt',
    subtitle: 'Overgrown Northern Fortress & Subterranean Vaults',
    region: 'forest-royal',
    category: 'castle',
    dir: LANDMARKS_GEO.ancientKeep,
    spawnLatDeg: 18.49972,
    spawnLonDeg: -6.82405,
    radiusM: 52,
    description:
      'Crumbled red-brick and moss bastion contrasting against the distant white Sunspire—concealing an abandoned Throne Room, shattered ramparts, and deep stone crypts.',
  }),
  mkLandmark({
    id: 'secret_keep_astral_relic',
    title: 'Secret Under-Vault: Azure Astral Relic',
    subtitle: 'Hidden Crypt Chamber beneath Mist Keep',
    region: 'forest-royal',
    category: 'secret',
    requiresRoomId: 'keep_secret_vault',
    dir: LANDMARKS_GEO.ancientKeep,
    spawnLatDeg: 18.49972,
    spawnLonDeg: -6.82405,
    radiusM: 55,
    isSecret: true,
    description:
      'Reached only on foot down the Mist Keep Crypt Stairwell and behind a sliding runic stone slab—guarding an ancient luminous cerulean octahedron and underground escape spring.',
  }),

  // ===========================================================================
  // II. GOLDEN DUNE EXPANSE & OASIS (5 Landmarks)
  // ===========================================================================
  mkLandmark({
    id: 'desert_sun_temple_gate',
    title: 'Sunlit Sandstone Temple Gate',
    subtitle: 'Eastern Dune Road Ruins',
    region: 'desert-dunes',
    category: 'shrine',
    dir: LANDMARKS_GEO.desertRuinTerrace,
    radiusM: 32,
    description:
      'A colossal weathered sandstone archway spanning the forward dune trail, marking the ancient caravan route across the Golden Expanse.',
  }),
  mkLandmark({
    id: 'desert_whispering_oasis',
    title: 'Whispering Palms Oasis',
    subtitle: 'Turquoise Spring Basin & Palm Ring',
    region: 'desert-dunes',
    category: 'overlook',
    dir: LANDMARKS_GEO.desertOasis,
    spawnLatDeg: 12.21523,
    spawnLonDeg: 72.49788,
    radiusM: 42,
    description:
      'A cool turquoise oasis spring fed by deep bedrock aquifers, circled by palms, coastal ferns, lizards, and desert birds.',
  }),
  mkLandmark({
    id: 'desert_caravan_outpost',
    title: 'Golden Dune Caravan Waystation',
    subtitle: 'Woven Nomad Tents & Desert Water Cistern',
    region: 'desert-dunes',
    category: 'camp',
    latDeg: 10.65,
    lonDeg: 69.38,
    radiusM: 28,
    monumentStyle: 'caravan',
    description:
      'Rich woven crimson and gold canopies pitched along sheltered sand crests where cross-continental riders rest and check compass bearings.',
  }),
  mkLandmark({
    id: 'desert_mesa_overlook',
    title: 'Red Sandstone Mesa Temple',
    subtitle: 'High Southern Canyon Overlook',
    region: 'desert-dunes',
    category: 'overlook',
    dir: LANDMARKS_GEO.desertMesa,
    radiusM: 46,
    monumentStyle: 'cairn',
    description:
      'Flat-topped red canyon mesa commanding sweeping views toward the distant Eastern Savanna land bridge.',
  }),
  mkLandmark({
    id: 'desert_sundial_secret',
    title: 'Secret: Buried Sundial Monolith',
    subtitle: 'Hidden Amber Spire beneath Mesa Ridge',
    region: 'desert-dunes',
    category: 'secret',
    latDeg: -5.5,
    lonDeg: 85.4,
    radiusM: 26,
    isSecret: true,
    monumentStyle: 'grotto',
    description:
      'An ancient solar-aligned obelisk half-submerged in windblown red dunes, humming quietly with desert gold trim.',
  }),

  // ===========================================================================
  // III. FROSTCROWN & ANTARCTIC GLACIERS (5 Landmarks)
  // ===========================================================================
  mkLandmark({
    id: 'frostcrown_borealis_outlook',
    title: 'Frostcrown Bastion Ridge',
    subtitle: 'Sub-Arctic Taiga & Glacier Approach',
    region: 'frozen-glacier',
    category: 'overlook',
    dir: LANDMARKS_GEO.northFrozenSpawn,
    radiusM: 34,
    monumentStyle: 'cairn',
    description:
      'Wind-swept snowy taiga plateau overlooking sapphire crystalline ice spires and wandering arctic wolves.',
  }),
  mkLandmark({
    id: 'frostcrown_mirror_lake',
    title: 'Mirror of Stars Frozen Lake',
    subtitle: 'Glacial Basin Sheet',
    region: 'frozen-glacier',
    category: 'overlook',
    dir: LANDMARKS_GEO.frozenLake,
    radiusM: 45,
    description:
      'An expansive sheet of clear glacial ice surrounded by snow pines and frost spires where hooves crackle across frozen crystal.',
  }),
  mkLandmark({
    id: 'frostcrown_polar_observatory',
    title: 'Polar Astrolabe Observatory',
    subtitle: 'Stone Brass Dome at the Arctic Rim',
    region: 'frozen-glacier',
    category: 'shrine',
    latDeg: 74.7,
    lonDeg: 25.1,
    radiusM: 28,
    monumentStyle: 'observatory',
    description:
      'A high-latitude stone observatory crowned with a tarnished gold celestial dome built to chart the twin polar auroras.',
  }),
  mkLandmark({
    id: 'frostcrown_north_pole_crown',
    title: 'True North Polar Crown (90° N)',
    subtitle: 'Apex of the Northern Ice Continent',
    region: 'frozen-glacier',
    category: 'secret',
    dir: LANDMARKS_GEO.northPole,
    radiusM: 52,
    isSecret: true,
    monumentStyle: 'observatory',
    description:
      'Standing atop the planetary spin axis at +90° North surrounded by eternal polar ice plateaus and aurora horizons.',
  }),
  mkLandmark({
    id: 'frostcrown_south_pole_crown',
    title: 'Antarctic Southern Crown (90° S)',
    subtitle: 'Overland Southern Polar Convergence',
    region: 'frozen-glacier',
    category: 'secret',
    dir: LANDMARKS_GEO.southPole,
    radiusM: 52,
    isSecret: true,
    monumentStyle: 'cairn',
    description:
      'Reached overland across the Eastern Savanna Land Bridge, marking the remote Southern Pole of the 20 km planet.',
  }),

  // ===========================================================================
  // IV. SAPPHIRE OCEAN & REEF ISLES (5 Landmarks)
  // ===========================================================================
  mkLandmark({
    id: 'sapphire_bay_landing',
    title: 'Sapphire Bay Golden Cove',
    subtitle: 'Warm Coral Shoreline',
    region: 'sapphire-ocean',
    category: 'overlook',
    dir: LANDMARKS_GEO.sapphireSpawn,
    radiusM: 32,
    description:
      'Gentle sun-warmed coastal sand shelf framing rolling sapphire swells and soaring seabirds.',
  }),
  mkLandmark({
    id: 'sapphire_harbor_pier',
    title: 'Star-Port Harbor & Galleons',
    subtitle: 'Weathered Timber Pier & Offshore Ships',
    region: 'sapphire-ocean',
    category: 'camp',
    dir: LANDMARKS_GEO.harborPier,
    spawnLatDeg: 10.30416,
    spawnLonDeg: -31.78,
    radiusM: 36,
    description:
      'Deep timber maritime quay anchoring two ocean-going tall ships amidst glistening shallow turquoise coral reefs.',
  }),
  mkLandmark({
    id: 'sapphire_lighthouse_beacon',
    title: 'Mariner Beacon & Sea Cairn',
    subtitle: 'Southern Headland Lookout',
    region: 'sapphire-ocean',
    category: 'overlook',
    latDeg: 9.6,
    lonDeg: -31.1,
    radiusM: 28,
    monumentStyle: 'beacon',
    description:
      'A tall coastal stone beacon burning warm amber light to guide vessels safe past shallow coastal coral shoals.',
  }),
  mkLandmark({
    id: 'sapphire_tide_shrine',
    title: 'Tidecaller Shell Shrine',
    subtitle: 'Northern Driftwood Coast Sanctuary',
    region: 'sapphire-ocean',
    category: 'shrine',
    latDeg: 10.95,
    lonDeg: -31.05,
    radiusM: 28,
    monumentStyle: 'shrine',
    description:
      'Weathered basalt columns inlaid with tidal turquoise crystals overlooking the Sapphire Archipelago channel.',
  }),
  mkLandmark({
    id: 'sapphire_deep_reef_atoll',
    title: 'Secret: Crescent Coral Atoll',
    subtitle: 'Remote Oceanic Volcanic Isle',
    region: 'sapphire-ocean',
    category: 'secret',
    dir: LANDMARKS_GEO.islandAtollA,
    radiusM: 58,
    isSecret: true,
    monumentStyle: 'beacon',
    description:
      'An isolated deep-ocean reef island rising far west across the endless cerulean sea.',
  }),

  // ===========================================================================
  // V. HIGHLAND PEAKS & CAVERN PASS (4 Landmarks)
  // ===========================================================================
  mkLandmark({
    id: 'mountain_cordillera_pass',
    title: 'Highland Divide Trailhead',
    subtitle: 'Gateway to +920 m Cordillera Spires',
    region: 'mountain-caverns',
    category: 'overlook',
    dir: LANDMARKS_GEO.mountainPassSpawn,
    radiusM: 34,
    description:
      'Carved mountain road cleaving between sheer alpine granite spires connecting the Emerald Heartland and Golden Dunes.',
  }),
  mkLandmark({
    id: 'mountain_cloud_monastery',
    title: 'Cloudspire Mountain Monastery',
    subtitle: 'High-Ridge Sanctuary & Bell Archway',
    region: 'mountain-caverns',
    category: 'shrine',
    latDeg: 12.6,
    lonDeg: 26.75,
    radiusM: 30,
    monumentStyle: 'monastery',
    description:
      'High-altitude carved stone shrine pavilion wrapped in prayer banners where highland hawks circle above the mists.',
  }),
  mkLandmark({
    id: 'mountain_ancient_stone_arch',
    title: 'Granite Divide Memorial Bridge',
    subtitle: 'Southern Pass Stone Cairn',
    region: 'mountain-caverns',
    category: 'camp',
    latDeg: 11.45,
    lonDeg: 25.35,
    radiusM: 28,
    monumentStyle: 'cairn',
    description:
      'Centuries-old traveler trail marker overlooking terraced alpine valleys and mountain goats grazing the rocky ledges.',
  }),
  mkLandmark({
    id: 'mountain_crystal_grotto_secret',
    title: 'Secret: Whispering Crystal Grotto',
    subtitle: 'Luminous Alpine Hollow',
    region: 'mountain-caverns',
    category: 'secret',
    latDeg: 12.35,
    lonDeg: 25.25,
    radiusM: 28,
    isSecret: true,
    monumentStyle: 'grotto',
    description:
      'A serene azure crystal shrine tucked along the western Cordillera crags reflecting starlight across alpine stone.',
  }),
];

export const DISCOVERY_STORAGE_KEY = 'nylarion_planet_discoveries_v1';
export const DISCOVERY_PROFILE_KEY = 'nylarion_explorer_profile_v1';

export function getOrCreateExplorerProfileId(): string {
  if (typeof window === 'undefined') return 'local_explorer';
  try {
    const existing = window.localStorage.getItem(DISCOVERY_PROFILE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{4,64}$/.test(existing)) return existing;
    const next = `exp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    window.localStorage.setItem(DISCOVERY_PROFILE_KEY, next);
    return next;
  } catch {
    return 'local_explorer';
  }
}

export function loadLocalDiscoveryIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(DISCOVERY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((x): x is string => typeof x === 'string');
  } catch {
    return [];
  }
}

export function saveLocalDiscoveryIds(ids: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DISCOVERY_STORAGE_KEY, JSON.stringify(Array.from(new Set(ids))));
  } catch {
    // storage unavailable
  }
}

/** Compute exact angular chord threshold cleanly on 10 km sphere. */
export function getLandmarkChordRadius(lm: WorldDiscoveryLandmark): number {
  return lm.radiusM / PLANET_SEA_RADIUS;
}

