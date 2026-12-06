import type { GraphicsQuality } from '../../types/studio';

export interface CastleAssetPlacement {
  x: number;
  y: number;
  z: number;
  scale: number;
  rotY: number;
  rotX?: number;
  rotZ?: number;
}

export interface CastleObstacle {
  x: number;
  z: number;
  radius: number;
  clearanceY?: number;
  height?: number;
  kind: 'cliff' | 'ruin' | 'pillar' | 'tree' | 'rock' | 'log';
}

export type OpenWorldAssetKey =
  | 'fort_tower_round'
  | 'fort_gate_wall'
  | 'fort_wall_thick'
  | 'fort_wall_short'
  | 'fort_wall_ruined'
  | 'fort_stairs'
  | 'castle_door_oak'
  | 'castle_iron_gate'
  | 'royal_gothic_statue'
  | 'royal_horse_statue'
  | 'royal_chandelier'
  | 'lantern_chandelier'
  | 'gothic_cabinet'
  | 'council_table'
  | 'courtyard_lantern'
  | 'ancient_brazier'
  | 'brass_goblets'
  | 'brass_candelabra'
  | 'meadow_flower_gold'
  | 'meadow_flower_sun'
  | 'alpine_mountainside'
  | 'mountain_cliff_massif'
  | 'cavern_cliff_rock'
  | 'dark_boulder_01'
  | 'coastal_shelf_rock'
  | 'moss_boulder_03'
  | 'ancient_root_arch'
  | 'ancient_giant_root'
  | 'woodland_shrub_03'
  | 'woodland_shrub_04'
  | 'royal_artisan_cottage'
  | 'royal_artisan_cottage_lod1';

export const OPEN_WORLD_ASSET_PATHS: Record<OpenWorldAssetKey, string> = {
  fort_tower_round: '/models/castles/fort_tower_round.glb',
  fort_gate_wall: '/models/castles/fort_gate_wall.glb',
  fort_wall_thick: '/models/castles/fort_wall_thick.glb',
  fort_wall_short: '/models/castles/fort_wall_short.glb',
  fort_wall_ruined: '/models/castles/fort_wall_ruined.glb',
  fort_stairs: '/models/castles/fort_stairs.glb',
  castle_door_oak: '/models/castles/castle_door_oak.glb',
  castle_iron_gate: '/models/castles/castle_iron_gate.glb',
  royal_gothic_statue: '/models/castles/royal_gothic_statue.glb',
  royal_horse_statue: '/models/castles/royal_horse_statue.glb',
  royal_chandelier: '/models/castles/royal_chandelier.glb',
  lantern_chandelier: '/models/castles/lantern_chandelier.glb',
  gothic_cabinet: '/models/castles/gothic_cabinet.glb',
  council_table: '/models/castles/council_table.glb',
  courtyard_lantern: '/models/castles/courtyard_lantern.glb',
  ancient_brazier: '/models/castles/ancient_brazier.glb',
  brass_goblets: '/models/castles/brass_goblets.glb',
  brass_candelabra: '/models/castles/brass_candelabra.glb',
  meadow_flower_gold: '/models/castles/meadow_flower_gold.glb',
  meadow_flower_sun: '/models/castles/meadow_flower_sun.glb',
  alpine_mountainside: '/models/castles/alpine_mountainside.glb',
  mountain_cliff_massif: '/models/open-world/mountain_cliff_massif.glb',
  cavern_cliff_rock: '/models/open-world/cavern_cliff_rock.glb',
  dark_boulder_01: '/models/open-world/dark_boulder_01.glb',
  coastal_shelf_rock: '/models/open-world/coastal_shelf_rock.glb',
  moss_boulder_03: '/models/open-world/moss_boulder_03.glb',
  ancient_root_arch: '/models/open-world/ancient_root_arch.glb',
  ancient_giant_root: '/models/open-world/ancient_giant_root.glb',
  woodland_shrub_03: '/models/open-world/woodland_shrub_03.glb',
  woodland_shrub_04: '/models/open-world/woodland_shrub_04.glb',
  royal_artisan_cottage: '/models/castles/royal_artisan_cottage.glb',
  royal_artisan_cottage_lod1: '/models/castles/royal_artisan_cottage_lod1.glb',
};

// Sunspire Royal Luxury Castle elevated East Highland Terrace (continuous causeway at Z = -46)
export const ROYAL_CASTLE_CENTER = { x: 44.0, y: 2.65, z: -46.0 } as const;
export const ROYAL_CAUSEWAY_Z = -46.0;
export const ROYAL_HALL_FLOOR_Y = ROYAL_CASTLE_CENTER.y + 0.42;

// Forgotten Mist Citadel Northern Highland Terrace + Chasm Ruined Bridge (Z = -89..-98)
export const ANCIENT_BRIDGE_Z_MIN = -98.5;
export const ANCIENT_BRIDGE_Z_MAX = -88.5;
export const ANCIENT_CASTLE_CENTER = { x: 0.0, y: 1.65, z: -116.0 } as const;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Arched stone bridge riding deck Y over the Misty Gorge (Z in [-98.5, -88.5]). */
export function sampleBridgeDeckY(z: number): number {
  const spanHalf = 5.0;
  const norm = clamp((z + 93.5) / spanHalf, -1, 1);
  return 1.62 + Math.cos(norm * Math.PI * 0.5) * 0.34;
}

/** Check whether (x, z) sits cleanly on the walkable stone bridge span. */
export function isOnAncientBridge(x: number, z: number): boolean {
  return Math.abs(x) <= 2.65 && z >= ANCIENT_BRIDGE_Z_MIN && z <= ANCIENT_BRIDGE_Z_MAX;
}

/** Smooth continuous blend weights for the Royal Castle plateau, East Causeway & Forgotten Citadel. */
export function sampleCastleTerrainMasks(x: number, z: number): {
  royalPlateau: number;
  royalRoad: number;
  ancientGorge: number;
  ancientPlateau: number;
  northRoad: number;
  castleStoneWeight: number;
} {
  // 1. Royal Castle leveled promenade (X in [26..66], Z in [-61..-31])
  const rx = smoothstep(20.5, 26.2, x) * (1.0 - smoothstep(66.0, 74.0, x));
  const rz = smoothstep(-65.5, -60.5, z) * (1.0 - smoothstep(-31.5, -26.5, z));
  const royalPlateau = rx * rz;

  // East Processional Causeway ramp (Flower Valley x=3 -> Royal Gatehouse x=27 at Z = -46)
  const rcX = smoothstep(2.0, 10.0, x) * (1.0 - smoothstep(25.5, 29.0, x));
  const rcZ = 1.0 - smoothstep(2.6, 6.2, Math.abs(z - ROYAL_CAUSEWAY_Z));
  const royalRoad = rcX * rcZ;

  // 2. Misty Chasm Gorge separating Area 5 Trail from Forgotten Citadel (-98.5 <= Z <= -88.5)
  const gorgeZ = smoothstep(-87.0, -90.5, z) * (1.0 - smoothstep(-96.5, -100.2, z));
  const gorgeX = 1.0 - smoothstep(14.0, 32.0, Math.abs(x));
  const ancientGorge = gorgeZ * gorgeX;

  // Forgotten Citadel Courtyard Plateau (X in [-25..25], Z in [-136..-99])
  const ax = 1.0 - smoothstep(23.5, 31.5, Math.abs(x));
  const az = (1.0 - smoothstep(-101.0, -98.5, z)) * smoothstep(-142.0, -135.0, z);
  const ancientPlateau = ax * az;

  // Northern approach straight to bridge
  const northRoad =
    smoothstep(-89.5, -86.0, z) * (1.0 - smoothstep(-74.0, -68.0, z)) * (1.0 - smoothstep(2.2, 5.0, Math.abs(x)));

  const castleStoneWeight = clamp(
    Math.max(royalPlateau, royalRoad * 0.85, ancientPlateau * 0.72, northRoad * 0.75),
    0,
    1
  );

  return { royalPlateau, royalRoad, ancientGorge, ancientPlateau, northRoad, castleStoneWeight };
}

/** Exact collision guard circles for all Royal & Ancient Citadel walls, towers, fountain, props & bridge rails. */
export function generateCastleObstacles(): CastleObstacle[] {
  const obs: CastleObstacle[] = [];
  const rc = ROYAL_CASTLE_CENTER;
  const ac = ANCIENT_CASTLE_CENTER;

  // --- ROYAL LUXURY CASTLE (Z = -46 central aisle kept completely clear >= 5.2m wide!) ---
  // Outer Gatehouse flanking octagonal towers at X = 28, Z = -46 +/- 4.9
  obs.push(
    { x: 28.0, z: rc.z - 5.1, radius: 2.35, height: 18.0, kind: 'ruin' },
    { x: 28.0, z: rc.z + 5.1, radius: 2.35, height: 18.0, kind: 'ruin' },
    // Courtyard four corner spire towers (30, -60), (30, -32), (61, -60), (61, -32)
    { x: 29.5, z: rc.z - 13.8, radius: 2.75, height: 19.5, kind: 'ruin' },
    { x: 29.5, z: rc.z + 13.8, radius: 2.75, height: 19.5, kind: 'ruin' },
    { x: 63.0, z: rc.z - 13.8, radius: 2.85, height: 21.0, kind: 'ruin' },
    { x: 63.0, z: rc.z + 13.8, radius: 2.85, height: 21.0, kind: 'ruin' },
    // Perimeter Curtain Walls (South/North courtyard enclosure)
    ...[-9.5, 9.5].map((dz): CastleObstacle => ({ x: 28.0, z: rc.z + dz, radius: 1.5, height: 8.5, kind: 'ruin' })),
    ...[34.5, 40.5, 46.5, 52.5, 58.0].flatMap((wx): CastleObstacle[] => [
      { x: wx, z: rc.z - 14.2, radius: 1.4, height: 8.5, kind: 'ruin' },
      { x: wx, z: rc.z + 14.2, radius: 1.4, height: 8.5, kind: 'ruin' },
    ]),
    // Centerpiece Royal Marble Fountain (walkable circular plaza all around!)
    { x: 38.8, z: rc.z, radius: 3.1, height: 4.5, kind: 'pillar' },
    // Monumental Equestrian & Gothic Statues in Plaza
    { x: 33.2, z: rc.z - 6.8, radius: 1.15, height: 4.0, kind: 'pillar' },
    { x: 33.2, z: rc.z + 6.8, radius: 1.15, height: 4.0, kind: 'pillar' },
    { x: 45.2, z: rc.z - 7.8, radius: 1.25, height: 4.2, kind: 'pillar' },
    { x: 45.2, z: rc.z + 7.8, radius: 1.25, height: 4.2, kind: 'pillar' },
    // Enterable Royal Throne Hall facade piers (open center arch Z in [-49.2..-42.8])
    { x: 50.8, z: rc.z - 5.6, radius: 1.45, height: 11.0, kind: 'pillar' },
    { x: 50.8, z: rc.z + 5.6, radius: 1.45, height: 11.0, kind: 'pillar' },
    { x: 50.8, z: rc.z - 10.0, radius: 1.8, height: 11.0, kind: 'ruin' },
    { x: 50.8, z: rc.z + 10.0, radius: 1.8, height: 11.0, kind: 'ruin' },
    // Throne Hall side & rear interior walls (leave clear interior riding/exploration floor X in [51..61], Z in [-54..-38])
    { x: 55.5, z: rc.z - 10.4, radius: 1.4, height: 11.0, kind: 'ruin' },
    { x: 60.5, z: rc.z - 10.4, radius: 1.4, height: 11.0, kind: 'ruin' },
    { x: 55.5, z: rc.z + 10.4, radius: 1.4, height: 11.0, kind: 'ruin' },
    { x: 60.5, z: rc.z + 10.4, radius: 1.4, height: 11.0, kind: 'ruin' },
    { x: 64.2, z: rc.z - 4.0, radius: 1.6, height: 12.0, kind: 'ruin' },
    { x: 64.2, z: rc.z, radius: 1.6, height: 12.0, kind: 'ruin' },
    { x: 64.2, z: rc.z + 4.0, radius: 1.6, height: 12.0, kind: 'ruin' },
    // Council Tables & Throne Dais
    { x: 56.2, z: rc.z - 5.8, radius: 1.15, clearanceY: 1.1, height: 1.3, kind: 'pillar' },
    { x: 56.2, z: rc.z + 5.8, radius: 1.15, clearanceY: 1.1, height: 1.3, kind: 'pillar' },
    { x: 61.6, z: rc.z, radius: 1.5, height: 3.5, kind: 'pillar' }
  );

  // --- ANCIENT RUINED STONE BRIDGE GUARDRAILS (Z = -89..-98, central X in [-2.4..2.4] completely rideable) ---
  for (let bz = -89.5; bz >= -97.5; bz -= 2.0) {
    obs.push(
      { x: -3.15, z: bz, radius: 0.75, height: 2.8, kind: 'pillar' },
      { x: 3.15, z: bz, radius: 0.75, height: 2.8, kind: 'pillar' }
    );
  }
  // Prevent horse sliding into deep chasm flanking bridge wings
  for (let gx = -24; gx <= 24; gx += 4.5) {
    if (Math.abs(gx) < 3.4) continue;
    obs.push(
      { x: gx, z: -90.5, radius: 2.1, height: 3.0, kind: 'cliff' },
      { x: gx, z: -96.5, radius: 2.1, height: 3.0, kind: 'cliff' }
    );
  }

  // --- ANCIENT FORGOTTEN CASTLE (Modular Fort Keep at Z = -101..-133, center gate open X = 0) ---
  obs.push(
    // 4 Corner Bastion Round Towers (scaled ~0.72 -> ~11.4m outer diameter, radius ~5.2m)
    { x: -20.5, z: ac.z + 14.0, radius: 4.8, height: 12.0, kind: 'ruin' },
    { x: 20.5, z: ac.z + 14.0, radius: 4.8, height: 12.0, kind: 'ruin' },
    { x: -21.5, z: ac.z - 15.0, radius: 4.9, height: 12.5, kind: 'ruin' },
    { x: 21.5, z: ac.z - 15.0, radius: 4.9, height: 12.5, kind: 'ruin' },
    // South Entrance Gatehouse Piers (open 4.2m center archway at X = 0, Z = -101)
    { x: -3.9, z: ac.z + 15.0, radius: 1.6, height: 8.5, kind: 'ruin' },
    { x: 3.9, z: ac.z + 15.0, radius: 1.6, height: 8.5, kind: 'ruin' },
    // Flanking South, West, East, North Citadel Rampart Walls
    { x: -11.5, z: ac.z + 15.0, radius: 2.4, height: 8.5, kind: 'ruin' },
    { x: 11.5, z: ac.z + 15.0, radius: 2.4, height: 8.5, kind: 'ruin' },
    { x: -21.0, z: ac.z, radius: 2.5, height: 8.5, kind: 'ruin' },
    { x: 21.0, z: ac.z, radius: 2.5, height: 8.5, kind: 'ruin' },
    { x: -11.0, z: ac.z - 16.0, radius: 2.6, height: 8.5, kind: 'ruin' },
    { x: 11.0, z: ac.z - 16.0, radius: 2.6, height: 8.5, kind: 'ruin' },
    // Ancient Mysterious Crypt Altar at north courtyard apex + glowing courtyard braziers
    { x: 0.0, z: ac.z - 11.8, radius: 1.4, clearanceY: 1.05, height: 2.5, kind: 'pillar' },
    { x: -7.5, z: ac.z + 5.5, radius: 0.95, clearanceY: 0.65, height: 1.2, kind: 'pillar' },
    { x: 7.5, z: ac.z + 5.5, radius: 0.95, clearanceY: 0.65, height: 1.2, kind: 'pillar' }
  );

  return obs;
}

export interface OpenWorldLayout {
  placements: Record<OpenWorldAssetKey, CastleAssetPlacement[]>;
}

/** Deterministic curated instanced placements for all newly acquired CC0 Castle + Open-World GLBs. */
export function generateOpenWorldLayout(quality: GraphicsQuality): OpenWorldLayout {
  const placements: Record<OpenWorldAssetKey, CastleAssetPlacement[]> = {
    fort_tower_round: [],
    fort_gate_wall: [],
    fort_wall_thick: [],
    fort_wall_short: [],
    fort_wall_ruined: [],
    fort_stairs: [],
    castle_door_oak: [],
    castle_iron_gate: [],
    royal_gothic_statue: [],
    royal_horse_statue: [],
    royal_chandelier: [],
    lantern_chandelier: [],
    gothic_cabinet: [],
    council_table: [],
    courtyard_lantern: [],
    ancient_brazier: [],
    brass_goblets: [],
    brass_candelabra: [],
    meadow_flower_gold: [],
    meadow_flower_sun: [],
    alpine_mountainside: [],
    mountain_cliff_massif: [],
    cavern_cliff_rock: [],
    dark_boulder_01: [],
    coastal_shelf_rock: [],
    moss_boulder_03: [],
    ancient_root_arch: [],
    ancient_giant_root: [],
    woodland_shrub_03: [],
    woodland_shrub_04: [],
    royal_artisan_cottage: [],
    royal_artisan_cottage_lod1: [],
  };

  const rc = ROYAL_CASTLE_CENTER;
  const ac = ANCIENT_CASTLE_CENTER;
  const ry = rc.y;
  const rHallY = ROYAL_HALL_FLOOR_Y;
  const ay = ac.y;

  // =========================================================================
  // A. ANCIENT FORGOTTEN CASTLE — Modular Poly Haven `modular_fort_01` (CC0)
  // =========================================================================
  placements.fort_tower_round.push(
    { x: -20.5, y: ay, z: ac.z + 14.0, scale: 0.72, rotY: 0.4 },
    { x: 20.5, y: ay, z: ac.z + 14.0, scale: 0.72, rotY: 2.1 },
    { x: -21.5, y: ay, z: ac.z - 15.0, scale: 0.76, rotY: 1.1 },
    { x: 21.5, y: ay, z: ac.z - 15.0, scale: 0.76, rotY: 3.4 }
  );
  // Entrance Gatehouse (rotated along X so central stone gate archway opens north/south along Z!)
  placements.fort_gate_wall.push({ x: 0.0, y: ay, z: ac.z + 15.0, scale: 1.05, rotY: 0.0 });
  placements.fort_wall_thick.push(
    { x: -11.5, y: ay, z: ac.z + 15.0, scale: 1.0, rotY: 0.0 },
    { x: 11.5, y: ay, z: ac.z + 15.0, scale: 1.0, rotY: Math.PI },
    { x: -21.0, y: ay, z: ac.z, scale: 1.0, rotY: Math.PI * 0.5 },
    { x: 21.0, y: ay, z: ac.z, scale: 1.0, rotY: -Math.PI * 0.5 }
  );
  placements.fort_wall_ruined.push(
    { x: -11.0, y: ay, z: ac.z - 16.0, scale: 1.02, rotY: 0.0 },
    { x: 11.0, y: ay, z: ac.z - 16.0, scale: 1.02, rotY: Math.PI }
  );
  placements.fort_wall_short.push(
    { x: -14.2, y: ay - 0.6, z: ac.z - 6.5, scale: 0.9, rotY: 0.35 },
    { x: 14.2, y: ay - 0.6, z: ac.z - 6.5, scale: 0.9, rotY: -0.35 }
  );
  placements.fort_stairs.push(
    { x: 17.5, y: ay, z: ac.z + 4.5, scale: 0.92, rotY: Math.PI * 0.5 }
  );

  // Rusted Iron Portcullis swung partly open at Forgotten Castle Gatehouse & Mysterious Crypt
  placements.castle_iron_gate.push(
    { x: -2.05, y: ay, z: ac.z + 14.2, scale: 0.95, rotY: 0.58 },
    { x: 2.05, y: ay, z: ac.z + 14.2, scale: 0.95, rotY: -0.42 }
  );
  placements.lantern_chandelier.push(
    { x: 0.0, y: ay + 5.8, z: ac.z + 15.0, scale: 1.1, rotY: 0.0 },
    { x: 0.0, y: ay + 5.6, z: ac.z - 9.5, scale: 1.15, rotY: 0.4 }
  );
  placements.ancient_brazier.push(
    { x: -7.5, y: ay, z: ac.z + 5.5, scale: 1.05, rotY: 0.2 },
    { x: 7.5, y: ay, z: ac.z + 5.5, scale: 1.05, rotY: 1.8 },
    { x: -4.2, y: ay, z: ac.z - 10.2, scale: 0.92, rotY: 0.9 },
    { x: 4.2, y: ay, z: ac.z - 10.2, scale: 0.92, rotY: 2.4 }
  );

  // =========================================================================
  // B. ROYAL LUXURY CASTLE — Studded Gates, Statues, Chandeliers & Furnishings
  // =========================================================================
  // Grand Swung-Open Studded Oak Doors inside Royal Gatehouse (at X = 28.0, Z = -46)
  placements.castle_door_oak.push(
    { x: 27.9, y: ry, z: rc.z - 2.65, scale: 1.28, rotY: Math.PI * 0.14 },
    { x: 27.9, y: ry, z: rc.z + 2.65, scale: 1.28, rotY: Math.PI * 0.86 },
    // Grand Hall Entry Doors swung wide at X = 50.8
    { x: 50.6, y: rHallY, z: rc.z - 3.35, scale: 1.35, rotY: Math.PI * 0.12 },
    { x: 50.6, y: rHallY, z: rc.z + 3.35, scale: 1.35, rotY: Math.PI * 0.88 }
  );
  placements.lantern_chandelier.push(
    { x: 28.0, y: ry + 6.8, z: rc.z, scale: 1.25, rotY: 0.0 }
  );
  // Courtyards Sculpture Gallery
  placements.royal_horse_statue.push(
    { x: 33.2, y: ry + 1.1, z: rc.z - 6.8, scale: 1.08, rotY: -Math.PI * 0.35 },
    { x: 33.2, y: ry + 1.1, z: rc.z + 6.8, scale: 1.08, rotY: -Math.PI * 0.65 }
  );
  placements.royal_gothic_statue.push(
    { x: 45.2, y: ry + 0.8, z: rc.z - 7.8, scale: 1.1, rotY: -Math.PI * 0.5 },
    { x: 45.2, y: ry + 0.8, z: rc.z + 7.8, scale: 1.1, rotY: -Math.PI * 0.5 }
  );

  // Vaulted Royal Throne Gallery Interior Furnishings (Y = rHallY)
  placements.royal_chandelier.push(
    { x: 54.5, y: rHallY + 8.6, z: rc.z, scale: 1.45, rotY: 0.0 },
    { x: 59.5, y: rHallY + 8.6, z: rc.z, scale: 1.45, rotY: 0.7 }
  );
  placements.gothic_cabinet.push(
    { x: 54.5, y: rHallY, z: rc.z - 9.2, scale: 1.08, rotY: 0.0 },
    { x: 59.5, y: rHallY, z: rc.z - 9.2, scale: 1.08, rotY: 0.0 },
    { x: 54.5, y: rHallY, z: rc.z + 9.2, scale: 1.08, rotY: Math.PI },
    { x: 59.5, y: rHallY, z: rc.z + 9.2, scale: 1.08, rotY: Math.PI }
  );
  placements.council_table.push(
    { x: 56.2, y: rHallY, z: rc.z - 5.8, scale: 1.05, rotY: 0.4 },
    { x: 56.2, y: rHallY, z: rc.z + 5.8, scale: 1.05, rotY: 1.1 },
    // Ancient Mysterious Sanctum Relic Table
    { x: 0.0, y: ay, z: ac.z - 11.8, scale: 1.0, rotY: 0.0 }
  );
  placements.brass_candelabra.push(
    { x: 56.2, y: rHallY + 1.15, z: rc.z - 5.8, scale: 0.92, rotY: 0.2 },
    { x: 56.2, y: rHallY + 1.15, z: rc.z + 5.8, scale: 0.92, rotY: 1.4 },
    { x: 60.6, y: rHallY + 0.36, z: rc.z - 2.6, scale: 1.18, rotY: 0.0 },
    { x: 60.6, y: rHallY + 0.36, z: rc.z + 2.6, scale: 1.18, rotY: 0.0 },
    { x: 0.0, y: ay + 1.1, z: ac.z - 11.8, scale: 1.05, rotY: 0.3 }
  );
  placements.brass_goblets.push(
    { x: 55.8, y: rHallY + 1.16, z: rc.z - 5.4, scale: 1.05, rotY: 0.6 },
    { x: 56.5, y: rHallY + 1.16, z: rc.z + 5.5, scale: 1.05, rotY: 2.1 }
  );

  // Illuminated Lanterns lining Royal Causeway, Fountain & Ruined Stone Bridge
  const lanternCoords: Array<[number, number, number]> = [
    [10.0, 0.9, rc.z - 3.6],
    [10.0, 0.9, rc.z + 3.6],
    [18.0, 1.9, rc.z - 3.6],
    [18.0, 1.9, rc.z + 3.6],
    [25.2, ry, rc.z - 3.8],
    [25.2, ry, rc.z + 3.8],
    [35.2, ry, rc.z - 4.0],
    [35.2, ry, rc.z + 4.0],
    [42.4, ry, rc.z - 4.0],
    [42.4, ry, rc.z + 4.0],
    [-2.75, 2.25, -89.2],
    [2.75, 2.25, -89.2],
    [-2.75, 2.25, -97.8],
    [2.75, 2.25, -97.8],
  ];
  for (const [lx, ly, lz] of lanternCoords) {
    placements.courtyard_lantern.push({ x: lx, y: ly, z: lz, scale: 1.35, rotY: 0.0 });
  }

  // =========================================================================
  // C. ROYAL COURTYARD GARDENS & NATURAL OPEN-WORLD LANDSCAPE ENRICHMENT
  // =========================================================================
  const parterreCenters: Array<[number, number]> = [
    [34.5, rc.z - 10.6],
    [34.5, rc.z + 10.6],
    [43.5, rc.z - 10.6],
    [43.5, rc.z + 10.6],
    [46.5, rc.z - 3.8],
    [46.5, rc.z + 3.8],
  ];
  for (const [px, pz] of parterreCenters) {
    placements.meadow_flower_gold.push({ x: px - 0.5, y: ry + 0.04, z: pz, scale: 1.2, rotY: 0.4 });
    placements.meadow_flower_sun.push({ x: px + 0.55, y: ry + 0.04, z: pz + 0.25, scale: 1.15, rotY: 1.2 });
    if (quality !== 'low') {
      placements.woodland_shrub_03.push({ x: px, y: ry, z: pz - 0.75, scale: 0.95, rotY: 0.8 });
    }
  }

  // Overgrown Ancient Courtyard Shrubs, Roots & Moss Boulders inside Forgotten Citadel & Ruined Approach
  const ancientFoliage: Array<[number, number, number]> = [
    [-16.5, ay, ac.z + 9.0],
    [16.5, ay, ac.z + 9.0],
    [-16.8, ay, ac.z - 8.0],
    [16.8, ay, ac.z - 8.0],
    [-8.5, ay, ac.z - 13.5],
    [8.5, ay, ac.z - 13.5],
    [-4.8, ay, ac.z + 11.2],
    [4.8, ay, ac.z + 11.2],
  ];
  for (let i = 0; i < ancientFoliage.length; i++) {
    const [fx, fy, fz] = ancientFoliage[i];
    placements.woodland_shrub_04.push({ x: fx, y: fy, z: fz, scale: 1.35, rotY: i * 1.1 });
    placements.moss_boulder_03.push({ x: fx * 0.92, y: fy, z: fz + (i % 2 === 0 ? 1.4 : -1.4), scale: 0.9, rotY: i * 0.7 });
  }
  placements.ancient_root_arch.push(
    { x: -13.5, y: ay, z: ac.z + 2.5, scale: 0.95, rotY: 0.9 },
    { x: 13.5, y: ay, z: ac.z - 2.5, scale: 0.95, rotY: -1.1 },
    { x: -18.5, y: 0.1, z: -12.0, scale: 1.15, rotY: 0.6 }
  );
  placements.ancient_giant_root.push(
    { x: -19.5, y: 0.1, z: -3.0, scale: 1.1, rotY: 1.4 },
    { x: 18.0, y: 0.1, z: -18.0, scale: 1.1, rotY: -0.9 }
  );

  // Chasm & Waterfall Coastal Rocks + Cliff Framing (Open-World Natural Environment Pack)
  placements.cavern_cliff_rock.push(
    { x: -17.5, y: 0.2, z: -93.5, scale: 1.35, rotY: 0.5 },
    { x: 17.5, y: 0.2, z: -93.5, scale: 1.35, rotY: -0.7 },
    { x: -18.0, y: 0.6, z: -26.5, scale: 1.25, rotY: 1.4 }
  );
  placements.coastal_shelf_rock.push(
    { x: -7.5, y: -1.35, z: -93.5, scale: 1.3, rotY: 0.3 },
    { x: 7.5, y: -1.35, z: -93.5, scale: 1.3, rotY: -0.4 },
    { x: -7.2, y: -0.75, z: -29.5, scale: 1.1, rotY: 1.1 }
  );
  placements.dark_boulder_01.push(
    { x: -4.2, y: 1.45, z: -87.2, scale: 1.15, rotY: 0.8 },
    { x: 4.4, y: 1.45, z: -87.5, scale: 1.1, rotY: 2.1 },
    { x: 19.5, y: 1.8, z: -40.5, scale: 1.3, rotY: 0.4 }
  );

  // Horizon Alpine Mountains & Massif Ridgeframing Far Sky (X/Z outer ring)
  placements.mountain_cliff_massif.push(
    { x: -56.0, y: 2.0, z: -135.0, scale: 1.55, rotY: 0.45 },
    { x: 56.0, y: 2.0, z: -132.0, scale: 1.55, rotY: -0.55 },
    { x: 82.0, y: 2.5, z: -46.0, scale: 1.65, rotY: -1.55 },
    { x: -62.0, y: 2.2, z: -34.0, scale: 1.45, rotY: 1.35 }
  );
  if (quality !== 'low') {
    placements.alpine_mountainside.push(
      { x: 0.0, y: 1.2, z: -158.0, scale: 2.2, rotY: 0.0 },
      { x: -46.0, y: 1.2, z: -152.0, scale: 1.9, rotY: 0.35 },
      { x: 46.0, y: 1.2, z: -152.0, scale: 1.9, rotY: -0.35 },
      { x: 86.0, y: 1.8, z: -86.0, scale: 1.85, rotY: -1.1 }
    );
  }

  return { placements };
}

