export type CastleSiteId = 'royal' | 'keep';

export interface CastleFloorZone {
  id: string;
  name: string;
  site: CastleSiteId;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  floorY: number;
  ceilingY: number | null; // null = open sky exterior courtyard/gardens
  isInterior: boolean;
  horseAllowed: boolean;
  floorLevel: number; // -1 = crypt, 0 = ground, 1 = upper gallery
}

export interface CastleStairRamp {
  id: string;
  name: string;
  site: CastleSiteId;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  axis: 'x' | 'z';
  startCoord: number;
  endCoord: number;
  startY: number;
  endY: number;
  ceilingY: number | null;
  isInterior: boolean;
  horseAllowed: boolean;
}

export interface CastleWallSegment {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  halfThick: number;
  minY: number;
  maxY: number;
  gateId?: string; // Passable when gate is opened
  blockHorseOnly?: boolean; // Optional threshold barrier preventing horses from entering tight interiors
}

export interface CastleInteractable {
  id: string;
  site: CastleSiteId | 'world';
  kind: 'gate' | 'door' | 'stable' | 'monument' | 'inscription' | 'secret';
  label: string;
  openPrompt?: string;
  closePrompt?: string;
  title?: string;
  description?: string;
  lx: number;
  ly: number;
  lz: number;
  radiusM: number;
  defaultOpen?: boolean;
  secretId?: string;
}

export interface CompoundLayoutSpec {
  site: CastleSiteId;
  baseElevM: number;
  floors: CastleFloorZone[];
  stairs: CastleStairRamp[];
  walls: CastleWallSegment[];
  interactables: CastleInteractable[];
}

/** Helper building a rectangular wall perimeter leaving specified gap ranges. */
function pushBoxWall(
  out: CastleWallSegment[],
  xMin: number,
  xMax: number,
  zMin: number,
  zMax: number,
  halfThick: number,
  minY: number,
  maxY: number,
  sides: {
    west?: Array<[number, number, string?]>; // solid ranges along Z -> [z0, z1, gateId?]
    east?: Array<[number, number, string?]>;
    north?: Array<[number, number, string?]>; // solid ranges along X -> [x0, x1, gateId?]
    south?: Array<[number, number, string?]>;
  }
) {
  for (const [za, zb, gateId] of sides.west || []) {
    out.push({ x0: xMin, z0: za, x1: xMin, z1: zb, halfThick, minY, maxY, gateId });
  }
  for (const [za, zb, gateId] of sides.east || []) {
    out.push({ x0: xMax, z0: za, x1: xMax, z1: zb, halfThick, minY, maxY, gateId });
  }
  for (const [xa, xb, gateId] of sides.north || []) {
    out.push({ x0: xa, z0: zMin, x1: xb, z1: zMin, halfThick, minY, maxY, gateId });
  }
  for (const [xa, xb, gateId] of sides.south || []) {
    out.push({ x0: xa, z0: zMax, x1: xb, z1: zMax, halfThick, minY, maxY, gateId });
  }
}

export const ROYAL_CITADEL_SPEC: CompoundLayoutSpec = (() => {
  const floors: CastleFloorZone[] = [
    // Courtyards & Grounds
    {
      id: 'royal_courtyard',
      name: 'Royal Marble Courtyard',
      site: 'royal',
      minX: -22.5,
      maxX: 8.5,
      minZ: -21.5,
      maxZ: 21.5,
      floorY: 0.0,
      ceilingY: null,
      isInterior: false,
      horseAllowed: true,
      floorLevel: 0,
    },
    {
      id: 'royal_stables',
      name: 'Royal Stables & Courtyard',
      site: 'royal',
      minX: -12.0,
      maxX: 12.0,
      minZ: -38.5,
      maxZ: -22.5,
      floorY: 0.0,
      ceilingY: 5.8,
      isInterior: false, // Open rafters/stable archways allow tall sky camera + horseback riding
      horseAllowed: true,
      floorLevel: 0,
    },
    {
      id: 'royal_gardens',
      name: 'Sunspire Formal Gardens',
      site: 'royal',
      minX: 43.0,
      maxX: 84.0,
      minZ: -24.0,
      maxZ: 34.0,
      floorY: 0.0,
      ceilingY: null,
      isInterior: false,
      horseAllowed: true,
      floorLevel: 0,
    },
    // Ground Gate Guard Rooms (on foot)
    {
      id: 'royal_guard_north',
      name: 'North Gatehouse Guard Room',
      site: 'royal',
      minX: -21.0,
      maxX: -13.5,
      minZ: -20.5,
      maxZ: -11.0,
      floorY: 0.15,
      ceilingY: 4.3,
      isInterior: true,
      horseAllowed: false,
      floorLevel: 0,
    },
    {
      id: 'royal_guard_south',
      name: 'South Gatehouse Guard Room',
      site: 'royal',
      minX: -21.0,
      maxX: -13.5,
      minZ: 11.0,
      maxZ: 20.5,
      floorY: 0.15,
      ceilingY: 4.3,
      isInterior: true,
      horseAllowed: false,
      floorLevel: 0,
    },
    // 1. Grand Throne Hall (Horse & Explorer accessible via 5.8m palace oak doors!)
    {
      id: 'royal_throne_hall',
      name: 'Grand Throne Hall',
      site: 'royal',
      minX: 9.0,
      maxX: 31.8,
      minZ: -7.5,
      maxZ: 7.5,
      floorY: 0.55,
      ceilingY: 10.8,
      isInterior: true,
      horseAllowed: true,
      floorLevel: 0,
    },
    // 2. Royal Audience Chamber (North Ground Wing)
    {
      id: 'royal_audience',
      name: 'Royal Audience Chamber',
      site: 'royal',
      minX: 9.0,
      maxX: 24.5,
      minZ: -20.5,
      maxZ: -7.8,
      floorY: 0.55,
      ceilingY: 4.55,
      isInterior: true,
      horseAllowed: false,
      floorLevel: 0,
    },
    // 3. Royal Dining Hall (South Ground Wing)
    {
      id: 'royal_dining',
      name: 'Royal Banquet Dining Hall',
      site: 'royal',
      minX: 9.0,
      maxX: 24.5,
      minZ: 7.8,
      maxZ: 20.5,
      floorY: 0.55,
      ceilingY: 4.55,
      isInterior: true,
      horseAllowed: false,
      floorLevel: 0,
    },
    // 4. Royal Treasury & Crown Vault (North-East Ground Wing)
    {
      id: 'royal_treasury',
      name: 'Treasury & Crown Vault',
      site: 'royal',
      minX: 24.8,
      maxX: 39.5,
      minZ: -20.5,
      maxZ: -7.8,
      floorY: 0.55,
      ceilingY: 4.55,
      isInterior: true,
      horseAllowed: false,
      floorLevel: 0,
    },
    // 5. East Guard Cloister & Stair Atrium (South-East Ground Wing + Center Atrium)
    {
      id: 'royal_east_guard_cloister',
      name: 'Palace Guard Cloister & Armory',
      site: 'royal',
      minX: 24.8,
      maxX: 39.5,
      minZ: 7.8,
      maxZ: 20.5,
      floorY: 0.55,
      ceilingY: 4.55,
      isInterior: true,
      horseAllowed: false,
      floorLevel: 0,
    },
    {
      id: 'royal_stair_atrium',
      name: 'Grand East Stair Atrium',
      site: 'royal',
      minX: 31.8,
      maxX: 39.5,
      minZ: -7.5,
      maxZ: 7.5,
      floorY: 0.55,
      ceilingY: 10.6,
      isInterior: true,
      horseAllowed: false,
      floorLevel: 0,
    },
    // Upper Floor Wing (y = 4.85 m, reached via twin Marble Staircases)
    // 6. Upper East Mezzanine & Atrium Landing around Twin Staircases
    {
      id: 'royal_mezzanine',
      name: 'Royal Mezzanine & Gallery Overlook',
      site: 'royal',
      minX: 25.0,
      maxX: 32.0,
      minZ: -7.5,
      maxZ: 7.5,
      floorY: 4.85,
      ceilingY: 10.6,
      isInterior: true,
      horseAllowed: false,
      floorLevel: 1,
    },
    {
      id: 'royal_mezzanine_bridge',
      name: 'East Atrium Balcony Bridge',
      site: 'royal',
      minX: 31.8,
      maxX: 39.5,
      minZ: -4.0,
      maxZ: 4.0,
      floorY: 4.85,
      ceilingY: 10.6,
      isInterior: true,
      horseAllowed: false,
      floorLevel: 1,
    },
    {
      id: 'royal_mezzanine_east_landing',
      name: 'East Grand Stair Landing',
      site: 'royal',
      minX: 38.0,
      maxX: 39.5,
      minZ: -7.5,
      maxZ: 7.5,
      floorY: 4.85,
      ceilingY: 10.6,
      isInterior: true,
      horseAllowed: false,
      floorLevel: 1,
    },
    // 7. Upper Art Gallery Wing (Mezzanine North & South Walkways overlooking Throne Hall)
    {
      id: 'royal_gallery_north',
      name: 'Royal Gallery North Loggia',
      site: 'royal',
      minX: 10.0,
      maxX: 25.0,
      minZ: -7.5,
      maxZ: -4.2,
      floorY: 4.85,
      ceilingY: 10.6,
      isInterior: true,
      horseAllowed: false,
      floorLevel: 1,
    },
    {
      id: 'royal_gallery_south',
      name: 'Royal Gallery South Loggia',
      site: 'royal',
      minX: 10.0,
      maxX: 25.0,
      minZ: 4.2,
      maxZ: 7.5,
      floorY: 4.85,
      ceilingY: 10.6,
      isInterior: true,
      horseAllowed: false,
      floorLevel: 1,
    },
    // 8. Royal Library (Upper North Wing)
    {
      id: 'royal_library',
      name: 'Grand Royal Library',
      site: 'royal',
      minX: 9.0,
      maxX: 38.5,
      minZ: -20.5,
      maxZ: -7.8,
      floorY: 4.85,
      ceilingY: 9.6,
      isInterior: true,
      horseAllowed: false,
      floorLevel: 1,
    },
    // 9. Royal Bedchamber & Private Chambers (Upper South Wing)
    {
      id: 'royal_bedchamber',
      name: 'Sovereign Bedchamber & Study',
      site: 'royal',
      minX: 9.0,
      maxX: 38.5,
      minZ: 7.8,
      maxZ: 20.5,
      floorY: 4.85,
      ceilingY: 9.6,
      isInterior: true,
      horseAllowed: false,
      floorLevel: 1,
    },
    // 10. Eastern Garden Overlook Balcony Terrace (Exterior Upper Balcony)
    {
      id: 'royal_east_balcony',
      name: 'Royal Gardens Overlook Balcony',
      site: 'royal',
      minX: 39.5,
      maxX: 44.5,
      minZ: -9.5,
      maxZ: 9.5,
      floorY: 4.85,
      ceilingY: null,
      isInterior: false,
      horseAllowed: false,
      floorLevel: 1,
    },
  ];

  const stairs: CastleStairRamp[] = [
    // Courtyard Marble Steps up to Grand Palace Entry
    {
      id: 'royal_palace_entry_steps',
      name: 'Palace Marble Steps',
      site: 'royal',
      minX: 5.5,
      maxX: 9.0,
      minZ: -4.4,
      maxZ: 4.4,
      axis: 'x',
      startCoord: 5.5,
      endCoord: 9.0,
      startY: 0.0,
      endY: 0.55,
      ceilingY: null,
      isInterior: false,
      horseAllowed: true,
    },
    // Throne Dais Steps (Horse & Foot!)
    {
      id: 'royal_throne_dais_steps',
      name: 'Throne Dais',
      site: 'royal',
      minX: 25.0,
      maxX: 29.8,
      minZ: -2.8,
      maxZ: 2.8,
      axis: 'x',
      startCoord: 25.0,
      endCoord: 27.2,
      startY: 0.55,
      endY: 1.05,
      ceilingY: 10.8,
      isInterior: true,
      horseAllowed: true,
    },
    // North & South Interior Grand Staircases (0.55 -> 4.85 Upper Floor, on foot)
    {
      id: 'royal_stair_north',
      name: 'North Grand Staircase',
      site: 'royal',
      minX: 31.8,
      maxX: 38.6,
      minZ: -7.2,
      maxZ: -4.0,
      axis: 'x',
      startCoord: 31.8,
      endCoord: 38.0,
      startY: 0.55,
      endY: 4.85,
      ceilingY: 10.6,
      isInterior: true,
      horseAllowed: false,
    },
    {
      id: 'royal_stair_south',
      name: 'South Grand Staircase',
      site: 'royal',
      minX: 31.8,
      maxX: 38.6,
      minZ: 4.0,
      maxZ: 7.2,
      axis: 'x',
      startCoord: 31.8,
      endCoord: 38.0,
      startY: 0.55,
      endY: 4.85,
      ceilingY: 10.6,
      isInterior: true,
      horseAllowed: false,
    },
    // East Garden Exit Terrace Steps
    {
      id: 'royal_garden_steps',
      name: 'Garden Steps',
      site: 'royal',
      minX: 39.5,
      maxX: 43.2,
      minZ: 11.2,
      maxZ: 16.5,
      axis: 'x',
      startCoord: 43.2,
      endCoord: 39.5,
      startY: 0.0,
      endY: 0.55,
      ceilingY: null,
      isInterior: false,
      horseAllowed: true,
    },
  ];

  const walls: CastleWallSegment[] = [];

  // 1. Outer Curtain Walls (West Gatehouse at X = -22, leaving 6.6m portal [-3.3..+3.3] controlled by interactive gate_royal_outer)
  pushBoxWall(walls, -22.0, 40.0, -21.8, 21.8, 0.85, 0, 12.0, {
    west: [
      [-21.8, -3.5],
      [-3.5, 3.5, 'gate_royal_outer'],
      [3.5, 21.8],
    ],
    // North wall leaves wide 4.8m Stable Archway [-4.4..+0.4]
    north: [
      [-22.0, -4.4],
      [0.4, 40.0],
    ],
    // South wall connects solid parapet + South Postern Gate [-6..0] to gardens
    south: [
      [-22.0, -6.0],
      [-1.0, 40.0],
    ],
    // East Perimeter leaves Garden Archway Z=[11.4..16.2] open on ground floor AND Balcony Portal [-2.8..2.8] open on upper floor!
  });
  walls.push(
    { x0: 40.0, z0: -21.8, x1: 40.0, z1: 11.4, halfThick: 0.85, minY: 0, maxY: 4.7 },
    { x0: 40.0, z0: 16.2, x1: 40.0, z1: 21.8, halfThick: 0.85, minY: 0, maxY: 4.7 },
    { x0: 40.0, z0: -21.8, x1: 40.0, z1: -2.8, halfThick: 0.85, minY: 4.7, maxY: 12.0 },
    { x0: 40.0, z0: 2.8, x1: 40.0, z1: 21.8, halfThick: 0.85, minY: 4.7, maxY: 12.0 }
  );

  // 2. Royal Stables Outer Timber/Ashlar Bays (open South Archway matching courtyard [-4.4..+0.4])
  pushBoxWall(walls, -12.2, 12.2, -38.8, -22.0, 0.55, 0, 5.5, {
    west: [[-38.8, -22.0]],
    east: [[-38.8, -22.0]],
    north: [[-12.2, 12.2]],
  });

  // 3. Palace Ground Floor Interior Partitions (y: 0..4.6 m)
  // Palace West Facade (at X = +8.8), center entrance [-3.0..+3.0] has interactive double oak door!
  pushBoxWall(walls, 8.8, 39.6, -20.8, 20.8, 0.52, 0, 4.7, {
    west: [
      [-20.8, -3.0],
      [-3.0, 3.0, 'door_royal_palace'],
      [3.0, 20.8],
    ],
  });

  // Ground North Partition (between Throne Hall / Stair Atrium & Audience / Treasury at Z = -7.6)
  // Door at X=[14.5..17.5] (into Audience Chamber); X=[31.8..39.6] solid behind stairs so Treasury stays sealed behind gate_royal_treasury!
  walls.push(
    { x0: 8.8, z0: -7.6, x1: 14.5, z1: -7.6, halfThick: 0.45, minY: 0, maxY: 4.6 },
    { x0: 14.5, z0: -7.6, x1: 17.5, z1: -7.6, halfThick: 0.35, minY: 0, maxY: 4.6, blockHorseOnly: true },
    { x0: 17.5, z0: -7.6, x1: 39.6, z1: -7.6, halfThick: 0.45, minY: 0, maxY: 4.6 }
  );
  // Treasury Gate Wall at X = +24.6, Z = -20.8..-7.6 (Vault door at Z=[-15.5..-12.5])
  walls.push(
    { x0: 24.6, z0: -20.8, x1: 24.6, z1: -15.5, halfThick: 0.45, minY: 0, maxY: 4.6 },
    { x0: 24.6, z0: -15.5, x1: 24.6, z1: -12.5, halfThick: 0.35, minY: 0, maxY: 4.6, gateId: 'gate_royal_treasury' },
    { x0: 24.6, z0: -12.5, x1: 24.6, z1: -7.6, halfThick: 0.45, minY: 0, maxY: 4.6 }
  );

  // Ground South Partition (Throne Hall / Dining / Armory at Z = +7.6)
  walls.push(
    { x0: 8.8, z0: 7.6, x1: 14.5, z1: 7.6, halfThick: 0.45, minY: 0, maxY: 4.6 },
    { x0: 14.5, z0: 7.6, x1: 17.5, z1: 7.6, halfThick: 0.35, minY: 0, maxY: 4.6, blockHorseOnly: true },
    { x0: 17.5, z0: 7.6, x1: 24.6, z1: 7.6, halfThick: 0.45, minY: 0, maxY: 4.6 },
    { x0: 24.6, z0: 7.6, x1: 24.6, z1: 12.2, halfThick: 0.45, minY: 0, maxY: 4.6 },
    { x0: 24.6, z0: 15.2, x1: 24.6, z1: 20.8, halfThick: 0.45, minY: 0, maxY: 4.6 },
    // Connect Atrium south wall door [33.5..36.5] into Guard Cloister
    { x0: 24.6, z0: 7.6, x1: 33.5, z1: 7.6, halfThick: 0.45, minY: 0, maxY: 4.6 },
    { x0: 36.5, z0: 7.6, x1: 39.6, z1: 7.6, halfThick: 0.45, minY: 0, maxY: 4.6 },
    // Block horses from squeezing behind Throne Dais into East Stair Atrium
    { x0: 31.6, z0: -7.6, x1: 31.6, z1: 7.6, halfThick: 0.35, minY: 0, maxY: 4.5, blockHorseOnly: true }
  );

  // Guard Rooms courtyard openings (open doorways facing Z = ±11, horse-blocked interior)
  walls.push(
    { x0: -21.2, z0: -10.8, x1: -18.2, z1: -10.8, halfThick: 0.38, minY: 0, maxY: 4.2 },
    { x0: -18.2, z0: -10.8, x1: -15.6, z1: -10.8, halfThick: 0.3, minY: 0, maxY: 4.2, blockHorseOnly: true },
    { x0: -15.6, z0: -10.8, x1: -13.2, z1: -10.8, halfThick: 0.38, minY: 0, maxY: 4.2 },
    { x0: -13.2, z0: -21.2, x1: -13.2, z1: -10.8, halfThick: 0.38, minY: 0, maxY: 4.2 },
    { x0: -21.2, z0: 10.8, x1: -18.2, z1: 10.8, halfThick: 0.38, minY: 0, maxY: 4.2 },
    { x0: -18.2, z0: 10.8, x1: -15.6, z1: 10.8, halfThick: 0.3, minY: 0, maxY: 4.2, blockHorseOnly: true },
    { x0: -15.6, z0: 10.8, x1: -13.2, z1: 10.8, halfThick: 0.38, minY: 0, maxY: 4.2 },
    { x0: -13.2, z0: 10.8, x1: -13.2, z1: 21.2, halfThick: 0.38, minY: 0, maxY: 4.2 }
  );

  // 4. Upper Floor Safety Rails & Interior Wing Partitions (minY: 4.65, maxY: 9.8 m -> only active upstairs!)
  walls.push(
    // West wall closing upper floor gallery at X = 9.0
    { x0: 9.0, z0: -20.8, x1: 9.0, z1: 20.8, halfThick: 0.45, minY: 4.65, maxY: 9.8 },
    // Mezzanine North & South balustrade overlooking center Throne Hall void (prevents falling off balcony!)
    { x0: 10.0, z0: -4.1, x1: 25.0, z1: -4.1, halfThick: 0.25, minY: 4.65, maxY: 6.2 },
    { x0: 10.0, z0: 4.1, x1: 25.0, z1: 4.1, halfThick: 0.25, minY: 4.65, maxY: 6.2 },
    { x0: 25.0, z0: -4.1, x1: 25.0, z1: 4.1, halfThick: 0.25, minY: 4.65, maxY: 6.2 },
    // Upper Library Doorwall (Z = -7.6, arched entrance X=[26.5..29.5] from Mezzanine)
    { x0: 9.0, z0: -7.6, x1: 26.5, z1: -7.6, halfThick: 0.42, minY: 4.65, maxY: 9.6 },
    { x0: 29.5, z0: -7.6, x1: 39.6, z1: -7.6, halfThick: 0.42, minY: 4.65, maxY: 9.6 },
    // Upper Bedchamber Doorwall (Z = +7.6, arched entrance X=[26.5..29.5])
    { x0: 9.0, z0: 7.6, x1: 26.5, z1: 7.6, halfThick: 0.42, minY: 4.65, maxY: 9.6 },
    { x0: 29.5, z0: 7.6, x1: 39.6, z1: 7.6, halfThick: 0.42, minY: 4.65, maxY: 9.6 },
    // East Observatory Balcony Perimeter Railing at X=44.5, Z=[-9.5..9.5] + Doorway from Mezzanine X=39.6 Z=[-2.8..+2.8]
    { x0: 39.6, z0: -20.8, x1: 39.6, z1: -2.8, halfThick: 0.42, minY: 4.65, maxY: 9.6 },
    { x0: 39.6, z0: 2.8, x1: 39.6, z1: 20.8, halfThick: 0.42, minY: 4.65, maxY: 9.6 },
    { x0: 44.5, z0: -9.5, x1: 44.5, z1: 9.5, halfThick: 0.3, minY: 4.65, maxY: 6.2 },
    { x0: 39.6, z0: -9.5, x1: 44.5, z1: -9.5, halfThick: 0.3, minY: 4.65, maxY: 6.2 },
    { x0: 39.6, z0: 9.5, x1: 44.5, z1: 9.5, halfThick: 0.3, minY: 4.65, maxY: 6.2 }
  );

  // Outer Village Cottage Hitboxes (Southwest Artisan Village outside West Gatehouse)
  // Independent oriented masonry plinth bounds (6.06 m × 5.26 m × slot scale)
  const pushRotatedCottageWalls = (cx: number, cz: number, scale: number, rotY: number) => {
    const halfW = 3.03 * scale;
    const halfD = 2.63 * scale;
    const edgeR = 0.55 * scale;
    const innerX = Math.max(0.25, halfW - edgeR);
    const innerZ = Math.max(0.25, halfD - edgeR);
    const coreR = Math.max(edgeR, halfD);
    const coreX = Math.max(0.2, halfW - coreR * 0.65);
    const cosY = Math.cos(rotY);
    const sinY = Math.sin(rotY);
    const toWorld = (lx: number, lz: number): [number, number] => [
      Number((cx + lx * cosY + lz * sinY).toFixed(3)),
      Number((cz - lx * sinY + lz * cosY).toFixed(3)),
    ];
    const pushLocalSeg = (lx0: number, lz0: number, lx1: number, lz1: number, halfThick: number) => {
      const [x0, z0] = toWorld(lx0, lz0);
      const [x1, z1] = toWorld(lx1, lz1);
      walls.push({ x0, z0, x1, z1, halfThick: Number(halfThick.toFixed(3)), minY: -1.5, maxY: 6.5 });
    };
    pushLocalSeg(-innerX, -innerZ, innerX, -innerZ, edgeR);
    pushLocalSeg(-innerX, innerZ, innerX, innerZ, edgeR);
    pushLocalSeg(-innerX, -innerZ, -innerX, innerZ, edgeR);
    pushLocalSeg(innerX, -innerZ, innerX, innerZ, edgeR);
    pushLocalSeg(-coreX, 0, coreX, 0, coreR);
  };
  pushRotatedCottageWalls(-44, 24, 1.04, 0.25);  // Blacksmith Workshop
  pushRotatedCottageWalls(-56, 31, 1.0, -0.35);  // Village Bakery
  pushRotatedCottageWalls(-33, 33, 0.96, 0.15);  // Weaver's House
  pushRotatedCottageWalls(-50, 14, 0.92, -0.2);  // Gate Ward Cottage
  walls.push(
    { x0: -70, z0: -32, x1: -61, z1: -24, halfThick: 3.0, minY: -1, maxY: 7 }, // Farmstead Granary
    // Courtyard Fountain Basin + Charter Obelisk
    { x0: -13.0, z0: 0.0, x1: -13.0, z1: 0.0, halfThick: 3.45, minY: -0.5, maxY: 4.8 },
    { x0: -5.8, z0: 0.0, x1: -5.8, z1: 0.0, halfThick: 1.25, minY: -0.5, maxY: 8.5 },
    // Village Market Stalls, Well, Forge & Watchtower
    { x0: -37.2, z0: 12.5, x1: -33.8, z1: 12.5, halfThick: 1.05, minY: -2, maxY: 4.5 },
    { x0: -42.2, z0: 12.5, x1: -38.8, z1: 12.5, halfThick: 1.05, minY: -2, maxY: 4.5 },
    { x0: -42.5, z0: 17.5, x1: -42.5, z1: 17.5, halfThick: 1.55, minY: -2, maxY: 4.5 },
    { x0: -39.5, z0: 19.2, x1: -36.5, z1: 21.8, halfThick: 1.2, minY: -2, maxY: 6.0 },
    { x0: -88.0, z0: -11.0, x1: -88.0, z1: -11.0, halfThick: 2.9, minY: -4, maxY: 16.0 },
    // Royal Garden Marble Gazebo Perimeter Columns (center pavilion stays walkable!)
    ...[0, 1, 2, 3, 4, 5].map((idx) => {
      const th = (idx / 6) * Math.PI * 2;
      const cx = +(66 + Math.cos(th) * 3.6).toFixed(2);
      const cz = +(-12 + Math.sin(th) * 3.6).toFixed(2);
      return { x0: cx, z0: cz, x1: cx, z1: cz, halfThick: 0.42, minY: -1, maxY: 6.5 };
    })
  );

  const interactables: CastleInteractable[] = [
    {
      id: 'gate_royal_outer',
      site: 'royal',
      kind: 'gate',
      label: 'Sunspire Outer Gate',
      openPrompt: '[R] Open Sunspire Royal Gate',
      closePrompt: '[R] Close Sunspire Royal Gate',
      lx: -22.0,
      ly: 0.0,
      lz: 0.0,
      radiusM: 5.5,
      defaultOpen: false,
    },
    {
      id: 'door_royal_palace',
      site: 'royal',
      kind: 'door',
      label: 'Grand Palace Oak Doors',
      openPrompt: '[R] Open Throne Hall Doors',
      closePrompt: '[R] Close Throne Hall Doors',
      lx: 8.8,
      ly: 0.55,
      lz: 0.0,
      radiusM: 4.4,
      defaultOpen: true,
    },
    {
      id: 'gate_royal_treasury',
      site: 'royal',
      kind: 'gate',
      label: 'Treasury Vault Grille',
      openPrompt: '[R] Unlatch Crown Vault Grille',
      closePrompt: '[R] Secure Crown Vault Grille',
      lx: 24.6,
      ly: 0.55,
      lz: -14.0,
      radiusM: 3.4,
      defaultOpen: false,
    },
    {
      id: 'stable_care_trough',
      site: 'royal',
      kind: 'stable',
      label: 'Royal Stable Water Trough & Grooming Post',
      openPrompt: '[R] Water & Refresh Steed in Stables',
      title: 'Royal Sunspire Stables',
      description: 'Clean spring water and golden meadow oats replenish your companion’s calm bond.',
      lx: -2.0,
      ly: 0.0,
      lz: -29.0,
      radiusM: 4.5,
    },
    {
      id: 'royal_monument_plaque',
      site: 'royal',
      kind: 'inscription',
      label: 'Sunspire Charter Obelisk',
      openPrompt: '[R] Read Sunspire Charter Inscription',
      title: 'Charter of the Sunspire Realm',
      description:
        'Raised above the Emerald Heartland to bind the Highland Passes, Artisan Villages, and Sapphire Port into one free overland realm.',
      lx: -6.0,
      ly: 0.0,
      lz: 0.0,
      radiusM: 4.8,
    },
    {
      id: 'royal_treasury_secret',
      site: 'royal',
      kind: 'secret',
      label: 'Crown Regalia of Nylarion',
      openPrompt: '[R] Inspect Sovereign Regalia',
      title: 'Hidden Chamber: Sovereign Crown Vault',
      description:
        'An ancient star-sapphire crown resting inside the Sunspire Treasury alongside illuminated chronicles.',
      lx: 32.5,
      ly: 0.55,
      lz: -14.2,
      radiusM: 3.8,
      secretId: 'secret_royal_crown_vault',
    },
  ];

  return {
    site: 'royal',
    baseElevM: 44.0,
    floors,
    stairs,
    walls,
    interactables,
  };
})();

export const FORGOTTEN_KEEP_SPEC: CompoundLayoutSpec = (() => {
  const floors: CastleFloorZone[] = [
    // Overgrown Outer Courtyard (Horse & Foot!)
    {
      id: 'keep_courtyard',
      name: 'Mist Keep Shattered Bailey',
      site: 'keep',
      minX: -22.5,
      maxX: 8.5,
      minZ: -21.5,
      maxZ: 21.5,
      floorY: 0.0,
      ceilingY: null,
      isInterior: false,
      horseAllowed: true,
      floorLevel: 0,
    },
    // Ground Floor Keep Ruins
    // 1. Abandoned Grand Hall
    {
      id: 'keep_grand_hall',
      name: 'Abandoned Grand Hall',
      site: 'keep',
      minX: 9.0,
      maxX: 24.5,
      minZ: -7.5,
      maxZ: 4.0,
      floorY: 0.45,
      ceilingY: 9.2,
      isInterior: true,
      horseAllowed: true,
      floorLevel: 0,
    },
    // 2. Ancient Shattered Throne Room
    {
      id: 'keep_throne_room',
      name: 'Ancient Shattered Throne Room',
      site: 'keep',
      minX: 24.5,
      maxX: 39.5,
      minZ: -7.5,
      maxZ: 4.0,
      floorY: 0.45,
      ceilingY: 9.0,
      isInterior: true,
      horseAllowed: true,
      floorLevel: 0,
    },
    // 3. Forgotten Library (North-West Wing)
    {
      id: 'keep_library',
      name: 'Forgotten Keep Library',
      site: 'keep',
      minX: 9.0,
      maxX: 24.5,
      minZ: -20.5,
      maxZ: -7.8,
      floorY: 0.45,
      ceilingY: 4.5,
      isInterior: true,
      horseAllowed: false,
      floorLevel: 0,
    },
    // 4. Ruined Keep Armory & Forge (North-East Wing)
    {
      id: 'keep_armory',
      name: 'Ruined Keep Armory',
      site: 'keep',
      minX: 24.8,
      maxX: 39.5,
      minZ: -20.5,
      maxZ: -7.8,
      floorY: 0.45,
      ceilingY: 4.5,
      isInterior: true,
      horseAllowed: false,
      floorLevel: 0,
    },
    // 5. Collapsed Dining Chamber (South-West Wing)
    {
      id: 'keep_dining',
      name: 'Collapsed Dining Chamber',
      site: 'keep',
      minX: 9.0,
      maxX: 20.5,
      minZ: 7.8,
      maxZ: 20.5,
      floorY: 0.45,
      ceilingY: 4.5,
      isInterior: true,
      horseAllowed: false,
      floorLevel: 0,
    },
    // 6. Old Royal Ruined Chambers (South-East Wing, avoids crypt stairwell Z=[4..12])
    {
      id: 'keep_royal_chambers',
      name: 'Old Sovereign Ruined Chambers',
      site: 'keep',
      minX: 26.5,
      maxX: 39.5,
      minZ: 4.2,
      maxZ: 20.5,
      floorY: 0.45,
      ceilingY: 4.5,
      isInterior: true,
      horseAllowed: false,
      floorLevel: 0,
    },
    // 7. Upper Shattered Rampart & Watch Archive (`relY: 4.75 m`)
    {
      id: 'keep_upper_archive',
      name: 'Shattered Rampart Archive',
      site: 'keep',
      minX: 9.0,
      maxX: 22.5,
      minZ: -20.5,
      maxZ: -7.8,
      floorY: 4.75,
      ceilingY: null,
      isInterior: false,
      horseAllowed: false,
      floorLevel: 1,
    },
    // Floor -1: Interconnected Subterranean Dungeon (`relY: -5.2 m`, on foot ONLY)
    // 8. Underground Ancestral Crypt
    {
      id: 'keep_crypt',
      name: 'Mist Keep Underground Crypt',
      site: 'keep',
      minX: 16.0,
      maxX: 33.8,
      minZ: -14.0,
      maxZ: 12.2,
      floorY: -5.2,
      ceilingY: -0.65,
      isInterior: true,
      horseAllowed: false,
      floorLevel: -1,
    },
    // 9. Collapsed Passage & Hidden Vault Chamber (`door_keep_secret`)
    {
      id: 'keep_secret_vault',
      name: 'Hidden Runic Vault',
      site: 'keep',
      minX: 34.2,
      maxX: 42.5,
      minZ: -7.0,
      maxZ: 12.2,
      floorY: -5.2,
      ceilingY: -0.65,
      isInterior: true,
      horseAllowed: false,
      floorLevel: -1,
    },
    // 10. Subterranean Pool Cavern & Cliff Escape Tunnel
    {
      id: 'keep_underground_cavern',
      name: 'Subterranean Pool Cavern',
      site: 'keep',
      minX: 20.5,
      maxX: 42.5,
      minZ: 12.0,
      maxZ: 24.5,
      floorY: -5.2,
      ceilingY: -0.55,
      isInterior: true,
      horseAllowed: false,
      floorLevel: -1,
    },
    // Ravine Overlook Stone Terrace bridges Escape Exit (X=51) cleanly onto natural 68m ground (X=72)
    {
      id: 'keep_ravine_overlook',
      name: 'Forgotten Keep East Ravine Overlook',
      site: 'keep',
      minX: 50.8,
      maxX: 72.0,
      minZ: 14.0,
      maxZ: 22.5,
      floorY: 0.0,
      ceilingY: null,
      isInterior: false,
      horseAllowed: true,
      floorLevel: 0,
    },
  ];

  const stairs: CastleStairRamp[] = [
    // Weathered Stone Causeway Ramp rising cleanly from natural ground (-1.98m) to West Portcullis (0.0m)
    {
      id: 'keep_approach_ramp',
      name: 'Mist Keep Approach Bridge',
      site: 'keep',
      minX: -33.2,
      maxX: -22.2,
      minZ: -3.6,
      maxZ: 3.6,
      axis: 'x',
      startCoord: -33.2,
      endCoord: -22.2,
      startY: -1.98,
      endY: 0.0,
      ceilingY: null,
      isInterior: false,
      horseAllowed: true,
    },
    // South Curtain Breach Ramp climbing cleanly into Mist Keep Bailey
    {
      id: 'keep_south_breach_ramp',
      name: 'South Bastion Breach Steps',
      site: 'keep',
      minX: -8.5,
      maxX: -2.0,
      minZ: 21.0,
      maxZ: 26.6,
      axis: 'z',
      startCoord: 26.6,
      endCoord: 21.0,
      startY: -1.98,
      endY: 0.0,
      ceilingY: null,
      isInterior: false,
      horseAllowed: true,
    },
    // Bailey Marble/Moss Steps into Abandoned Grand Hall
    {
      id: 'keep_entry_steps',
      name: 'Mist Keep Steps',
      site: 'keep',
      minX: 6.0,
      maxX: 9.0,
      minZ: -4.2,
      maxZ: 4.2,
      axis: 'x',
      startCoord: 6.0,
      endCoord: 9.0,
      startY: 0.0,
      endY: 0.45,
      ceilingY: null,
      isInterior: false,
      horseAllowed: true,
    },
    // Upper Archive Stone Ramp Stairs (`relY 0.45 -> 4.75`)
    {
      id: 'keep_upper_stairs',
      name: 'Rampart Archive Stairs',
      site: 'keep',
      minX: 10.5,
      maxX: 16.5,
      minZ: -20.2,
      maxZ: -17.0,
      axis: 'x',
      startCoord: 16.5,
      endCoord: 10.5,
      startY: 0.45,
      endY: 4.75,
      ceilingY: null,
      isInterior: false,
      horseAllowed: false,
    },
    // Deep Descending Crypt Stairwell (`LX=21..26, LZ=4..12`, descending +0.45 -> -5.2 m!)
    {
      id: 'keep_crypt_stairs',
      name: 'Crypt Descent Stairwell',
      site: 'keep',
      minX: 21.0,
      maxX: 26.0,
      minZ: 4.0,
      maxZ: 12.0,
      axis: 'z',
      startCoord: 4.0,
      endCoord: 12.0,
      startY: 0.45,
      endY: -5.2,
      ceilingY: null,
      isInterior: true,
      horseAllowed: false,
    },
    // Cavern Escape Tunnel Stairs climbing East Ravine (`LX=42.5..51.0, LZ=16..20`, -5.2 -> 0.0 m)
    {
      id: 'keep_escape_stairs',
      name: 'Cliff Ravine Escape Tunnel',
      site: 'keep',
      minX: 42.5,
      maxX: 51.0,
      minZ: 16.0,
      maxZ: 20.5,
      axis: 'x',
      startCoord: 42.5,
      endCoord: 51.0,
      startY: -5.2,
      endY: 0.0,
      ceilingY: null,
      isInterior: false,
      horseAllowed: false,
    },
  ];

  const walls: CastleWallSegment[] = [];

  // 1. Ruined Outer Curtain Walls (`minY: 0, maxY: 11`)
  pushBoxWall(walls, -22.0, 40.0, -21.8, 21.8, 0.85, 0, 11.0, {
    west: [
      [-21.8, -3.5],
      [-3.5, 3.5, 'gate_keep_outer'],
      [3.5, 21.8],
    ],
    // Collapsed North/South breach gaps allow wild woodland views while keeping keep enclosed
    north: [[-22.0, 40.0]],
    south: [
      [-22.0, -8.0],
      [-2.5, 40.0],
    ],
    east: [[-21.8, 21.8]],
  });

  // 2. Keep Main West Wall (`X = 8.8`, arched ruin entry [-3.4..3.4])
  pushBoxWall(walls, 8.8, 39.6, -20.8, 20.8, 0.55, 0, 5.0, {
    west: [
      [-20.8, -3.4],
      [3.4, 20.8],
    ],
  });

  // 3. Keep Ground Interior Partitions & Crypt Pit Guardrails (`minY: 0, maxY: 4.8`)
  walls.push(
    // North Grand Hall -> Library [17..20] & Armory [28..31] doorways
    { x0: 8.8, z0: -7.6, x1: 17.0, z1: -7.6, halfThick: 0.45, minY: 0, maxY: 4.8 },
    { x0: 17.0, z0: -7.6, x1: 20.0, z1: -7.6, halfThick: 0.35, minY: 0, maxY: 4.8, blockHorseOnly: true },
    { x0: 20.0, z0: -7.6, x1: 28.0, z1: -7.6, halfThick: 0.45, minY: 0, maxY: 4.8 },
    { x0: 28.0, z0: -7.6, x1: 31.0, z1: -7.6, halfThick: 0.35, minY: 0, maxY: 4.8, blockHorseOnly: true },
    { x0: 31.0, z0: -7.6, x1: 39.6, z1: -7.6, halfThick: 0.45, minY: 0, maxY: 4.8 },
    { x0: 24.6, z0: -20.8, x1: 24.6, z1: -7.6, halfThick: 0.45, minY: 0, maxY: 4.8 },
    // South Grand Hall -> Crypt Descent Opening [21..26] & Dining [13..16] & Old Chambers [30..33]
    { x0: 8.8, z0: 7.6, x1: 13.0, z1: 7.6, halfThick: 0.45, minY: 0, maxY: 4.8 },
    { x0: 13.0, z0: 7.6, x1: 16.0, z1: 7.6, halfThick: 0.35, minY: 0, maxY: 4.8, blockHorseOnly: true },
    { x0: 16.0, z0: 7.6, x1: 20.8, z1: 7.6, halfThick: 0.45, minY: 0, maxY: 4.8 },
    // Pit safety walls framing Crypt Descent Stairwell (`LX=20.8, 26.2, LZ=4.0 blockHorseOnly`)
    { x0: 20.8, z0: 4.0, x1: 20.8, z1: 20.8, halfThick: 0.42, minY: 0, maxY: 4.8 },
    { x0: 26.2, z0: 4.0, x1: 26.2, z1: 20.8, halfThick: 0.42, minY: 0, maxY: 4.8 },
    { x0: 21.0, z0: 4.0, x1: 26.0, z1: 4.0, halfThick: 0.35, minY: 0, maxY: 4.8, blockHorseOnly: true },
    { x0: 26.2, z0: 4.0, x1: 30.0, z1: 4.0, halfThick: 0.45, minY: 0, maxY: 4.8 },
    { x0: 30.0, z0: 4.0, x1: 33.0, z1: 4.0, halfThick: 0.35, minY: 0, maxY: 4.8, blockHorseOnly: true },
    { x0: 33.0, z0: 4.0, x1: 39.6, z1: 4.0, halfThick: 0.45, minY: 0, maxY: 4.8 },
    // Upper Archive Broken Battlement Railings (`minY: 4.65, maxY: 6.5`)
    { x0: 9.0, z0: -20.5, x1: 22.5, z1: -20.5, halfThick: 0.35, minY: 4.65, maxY: 6.5 },
    { x0: 9.0, z0: -20.5, x1: 9.0, z1: -7.8, halfThick: 0.35, minY: 4.65, maxY: 6.5 },
    { x0: 22.5, z0: -20.5, x1: 22.5, z1: -7.8, halfThick: 0.35, minY: 4.65, maxY: 6.5 },
    { x0: 14.0, z0: -7.8, x1: 22.5, z1: -7.8, halfThick: 0.35, minY: 4.65, maxY: 6.5 }
  );

  // 4. Subterranean Underground Crypt & Secret Cavern Walls (`minY: -5.6, maxY: -0.45`)
  walls.push(
    // West & North & South Crypt outer containment (open archway LX=[21.0..26.2] straight ahead at Z=12.2!)
    { x0: 15.8, z0: -14.2, x1: 15.8, z1: 12.2, halfThick: 0.55, minY: -5.6, maxY: -0.45 },
    { x0: 15.8, z0: -14.2, x1: 34.0, z1: -14.2, halfThick: 0.55, minY: -5.6, maxY: -0.45 },
    { x0: 15.8, z0: 12.2, x1: 20.8, z1: 12.2, halfThick: 0.55, minY: -5.6, maxY: -0.45 },
    // Crypt -> Secret Runic Vault Partition at X = 34.0 (Sliding secret monolith `door_keep_secret` at Z=[0..3.4])
    { x0: 34.0, z0: -14.2, x1: 34.0, z1: -0.2, halfThick: 0.45, minY: -5.6, maxY: -0.45 },
    { x0: 34.0, z0: -0.2, x1: 34.0, z1: 3.4, halfThick: 0.35, minY: -5.6, maxY: -0.45, gateId: 'door_keep_secret' },
    { x0: 34.0, z0: 3.4, x1: 34.0, z1: 12.2, halfThick: 0.45, minY: -5.6, maxY: -0.45 },
    // Secret Vault east wall & cavern walls enclosing Underground Pool [LX=20.4..42.6, LZ=12.2..24.6]!
    { x0: 42.6, z0: -7.2, x1: 42.6, z1: 16.0, halfThick: 0.55, minY: -5.6, maxY: -0.45 },
    { x0: 42.6, z0: 20.5, x1: 42.6, z1: 24.6, halfThick: 0.55, minY: -5.6, maxY: -0.45 },
    { x0: 20.4, z0: 12.2, x1: 20.4, z1: 24.6, halfThick: 0.55, minY: -5.6, maxY: -0.45 },
    { x0: 20.4, z0: 24.6, x1: 42.6, z1: 24.6, halfThick: 0.55, minY: -5.6, maxY: -0.45 },
    // NW Guard Outpost & Ruined Bridge Stone Parapet Rails (safe walkway [-2.7..+2.7])
    { x0: -52.0, z0: 14.0, x1: -52.0, z1: 14.0, halfThick: 2.9, minY: -4.0, maxY: 12.0 },
    { x0: -48.5, z0: -3.15, x1: -22.5, z1: -3.15, halfThick: 0.35, minY: -2.6, maxY: 1.8 },
    { x0: -48.5, z0: 3.15, x1: -22.5, z1: 3.15, halfThick: 0.35, minY: -2.6, maxY: 1.8 }
  );

  const interactables: CastleInteractable[] = [
    {
      id: 'gate_keep_outer',
      site: 'keep',
      kind: 'gate',
      label: 'Mist Keep Rusted Portcullis',
      openPrompt: '[R] Raise Rusted Portcullis',
      closePrompt: '[R] Lower Rusted Portcullis',
      lx: -22.0,
      ly: 0.0,
      lz: 0.0,
      radiusM: 5.2,
      defaultOpen: false,
    },
    {
      id: 'door_keep_secret',
      site: 'keep',
      kind: 'door',
      label: 'Carved Crypt Runic Slab',
      openPrompt: '[R] Shift Ancient Crypt Slab',
      closePrompt: '[R] Seal Ancient Crypt Slab',
      lx: 34.0,
      ly: -5.2,
      lz: 1.6,
      radiusM: 3.6,
      defaultOpen: false,
    },
    {
      id: 'keep_lore_inscription',
      site: 'keep',
      kind: 'inscription',
      label: 'Shattered Chronicon Tablet',
      openPrompt: '[R] Read Ancient Keep Chronicle',
      title: 'Chronicle of the Mist Keep',
      description:
        'Built centuries before the Sunspire, the northern bastion fractured when the Obsidian Rift opened deep beneath its crypt.',
      lx: 16.5,
      ly: 0.45,
      lz: -14.2,
      radiusM: 4.2,
    },
    {
      id: 'keep_crypt_inscription',
      site: 'keep',
      kind: 'inscription',
      label: 'Ancestral Tomb Epitaph',
      openPrompt: '[R] Decipher Ancestral Epitaph',
      title: 'Oath of the Under-Vault',
      description:
        'Only those who tread on foot beneath the shattered bailey may touch the Star-Sapphire Relic and emerge to the eastern ravine.',
      lx: 23.5,
      ly: -5.2,
      lz: -8.5,
      radiusM: 4.5,
    },
    {
      id: 'keep_relic_secret',
      site: 'keep',
      kind: 'secret',
      label: 'Azure Astral Relic',
      openPrompt: '[R] Claim Forgotten Keep Relic',
      title: 'Secret Discovery: Azure Astral Relic',
      description:
        'A luminous cerulean octahedron humming softly inside the sealed Hidden Runic Vault beneath Mist Keep.',
      lx: 38.5,
      ly: -5.2,
      lz: 2.0,
      radiusM: 3.8,
      secretId: 'secret_keep_astral_relic',
    },
  ];

  return {
    site: 'keep',
    baseElevM: 68.0,
    floors,
    stairs,
    walls,
    interactables,
  };
})();
