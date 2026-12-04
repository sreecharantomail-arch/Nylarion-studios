import * as THREE from 'three';
import type { GraphicsQuality } from '../../types/studio';
import { computeSphericalBasis } from './planetEnvironment';
import {
  getActivePropCells,
  LANDMARKS_GEO,
  PLANET_REGIONS,
  PLANET_SEA_RADIUS,
  type PlanetObstacle,
  type PlanetRegionId,
  samplePlanetNormal,
  samplePlanetSurface,
  samplePropCellPlacements,
} from './planetMath';
import {
  WILDLIFE_QUALITY_BUDGETS,
  WILDLIFE_SPECIES,
  type WildlifeSpeciesId,
  type WildlifeSpeciesSpec,
} from './wildlifeCatalog';

export type WildlifeBehaviorState =
  | 'idle'
  | 'eat'
  | 'roam'
  | 'alert'
  | 'flee'
  | 'perched'
  | 'takeoff'
  | 'fly'
  | 'land'
  | 'swim'
  | 'breach';

export interface WildlifeAgent {
  uid: string;
  speciesId: WildlifeSpeciesId;
  spec: WildlifeSpeciesSpec;
  groupId: string;
  homeDir: THREE.Vector3;
  dir: THREE.Vector3;
  worldPos: THREE.Vector3;
  forwardTangent: THREE.Vector3;
  state: WildlifeBehaviorState;
  stateTimer: number;
  speed: number;
  altitudeOffset: number;
  perchAltitude: number;
  perchDir: THREE.Vector3;
  targetAlt: number;
  bankAngle: number;
  phase: number;
  breachPhase: number;
  surfaceNormal: THREE.Vector3;
  lodIntervalScale: number;
  /** Emits true briefly on flee/takeoff transition for SFX trigger */
  justTriggeredCall: boolean;
}

export interface WildlifeSnapshotSummary {
  activeCount: number;
  byClass: Record<'ground' | 'shore' | 'fly' | 'insect' | 'swim' | 'breach', number>;
  speciesActive: WildlifeSpeciesId[];
  alertCount: number;
  fleeingCount: number;
  flyingCount: number;
  perchedCount: number;
}

const _east = new THREE.Vector3();
const _north = new THREE.Vector3();
const _up = new THREE.Vector3();
const _norm = new THREE.Vector3();
const _nextDir = new THREE.Vector3();
const _toGoal = new THREE.Vector3();
const _away = new THREE.Vector3();
const _push = new THREE.Vector3();
const _orbitGoal = new THREE.Vector3();

function tangentPointInto(origin: THREE.Vector3, eastMeters: number, northMeters: number, out: THREE.Vector3): THREE.Vector3 {
  computeSphericalBasis(origin, _east, _north, _up);
  return out
    .copy(origin)
    .addScaledVector(_east, eastMeters / PLANET_SEA_RADIUS)
    .addScaledVector(_north, northMeters / PLANET_SEA_RADIUS)
    .normalize();
}

function tangentPoint(origin: THREE.Vector3, eastMeters: number, northMeters: number): THREE.Vector3 {
  return tangentPointInto(origin, eastMeters, northMeters, new THREE.Vector3());
}

function regionForwardPoint(regionId: PlanetRegionId, forwardMeters: number, rightMeters: number): THREE.Vector3 {
  const cfg = PLANET_REGIONS[regionId];
  const origin = new THREE.Vector3(...cfg.dir).normalize();
  const fwd = new THREE.Vector3(...cfg.horseForwardHint);
  fwd.addScaledVector(origin, -fwd.dot(origin)).normalize();
  const right = new THREE.Vector3().crossVectors(fwd, origin).normalize();
  return origin
    .clone()
    .addScaledVector(fwd, forwardMeters / PLANET_SEA_RADIUS)
    .addScaledVector(right, rightMeters / PLANET_SEA_RADIUS)
    .normalize();
}

function hashSeed(str: string): () => number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return () => {
    h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
    return h / 4294967296;
  };
}

interface HabitatGroupSpec {
  key: string;
  speciesId: WildlifeSpeciesId;
  centerDir: THREE.Vector3;
  count: number;
  perchDirs: Array<{ dir: THREE.Vector3; alt: number }>;
}

/**
 * Guaranteed hero wildlife habitats near all 5 planetary continent spawns so every biome
 * comes alive immediately in clear camera sightlines without overlapping spawn coordinates.
 */
function buildCuratedHabitats(quality: GraphicsQuality): HabitatGroupSpec[] {
  const b = WILDLIFE_QUALITY_BUDGETS[quality];
  const scaleCount = (n: number) => (quality === 'low' ? Math.max(1, Math.ceil(n * 0.65)) : n);
  const o = LANDMARKS_GEO.desertOasis;
  const s = LANDMARKS_GEO.southFrozenValley;
  const c = LANDMARKS_GEO.sapphireSpawn;

  const list: HabitatGroupSpec[] = [
    // Emerald Forest (~16-38 m ahead in camera vista)
    { key: 'hero_forest_deer', speciesId: 'forest_deer', centerDir: regionForwardPoint('forest-royal', 24, -5), count: scaleCount(2), perchDirs: [] },
    { key: 'hero_forest_stag', speciesId: 'forest_stag', centerDir: regionForwardPoint('forest-royal', 30, 8), count: 1, perchDirs: [] },
    { key: 'hero_forest_rabbit', speciesId: 'forest_rabbit', centerDir: regionForwardPoint('forest-royal', 18, 9), count: scaleCount(2), perchDirs: [] },
    { key: 'hero_forest_fox', speciesId: 'forest_fox', centerDir: regionForwardPoint('forest-royal', 22, -13), count: 1, perchDirs: [] },
    {
      key: 'hero_forest_birds',
      speciesId: 'forest_songbird',
      centerDir: regionForwardPoint('forest-royal', 22, 4),
      count: Math.min(b.maxBirds, scaleCount(3)),
      perchDirs: [
        { dir: regionForwardPoint('forest-royal', 21, -8), alt: 4.4 },
        { dir: regionForwardPoint('forest-royal', 28, 12), alt: 4.8 },
        { dir: regionForwardPoint('forest-royal', 36, -15), alt: 4.6 },
      ],
    },
    { key: 'hero_forest_butterflies', speciesId: 'forest_butterfly', centerDir: regionForwardPoint('forest-royal', 12, -3), count: Math.min(b.maxInsects, scaleCount(3)), perchDirs: [] },
    { key: 'hero_forest_bees', speciesId: 'forest_bee', centerDir: regionForwardPoint('forest-royal', 14, 5), count: Math.min(2, b.maxInsects), perchDirs: [] },

    // Golden Desert & Oasis (oriented cleanly along rider sightline)
    { key: 'hero_desert_fox', speciesId: 'desert_fox', centerDir: regionForwardPoint('desert-dunes', 20, -6), count: scaleCount(2), perchDirs: [] },
    { key: 'hero_desert_hare', speciesId: 'desert_hare', centerDir: regionForwardPoint('desert-dunes', 18, 8), count: scaleCount(2), perchDirs: [] },
    { key: 'hero_desert_snake', speciesId: 'desert_snake', centerDir: regionForwardPoint('desert-dunes', 14, -2), count: 1, perchDirs: [] },
    {
      key: 'hero_desert_hawk',
      speciesId: 'desert_hawk',
      centerDir: regionForwardPoint('desert-dunes', 29, 7),
      count: 2,
      perchDirs: [
        { dir: regionForwardPoint('desert-dunes', 24, -10), alt: 4.6 },
        { dir: tangentPoint(LANDMARKS_GEO.desertRuinTerrace, 0, 0), alt: 6.4 },
      ],
    },
    { key: 'hero_oasis_frog', speciesId: 'oasis_frog', centerDir: tangentPoint(o, 18, 12), count: 2, perchDirs: [] },

    // Frostcrown & South Antarctic Glaciers (oriented cleanly past Glacier Spire)
    { key: 'hero_arctic_fox', speciesId: 'arctic_fox', centerDir: regionForwardPoint('frozen-glacier', 19, -7), count: scaleCount(2), perchDirs: [] },
    { key: 'hero_arctic_wolf', speciesId: 'arctic_wolf', centerDir: regionForwardPoint('frozen-glacier', 26, 9), count: scaleCount(2), perchDirs: [] },
    { key: 'hero_polar_bear', speciesId: 'polar_bear', centerDir: regionForwardPoint('frozen-glacier', 36, -12), count: 1, perchDirs: [] },
    {
      key: 'hero_snow_raven',
      speciesId: 'snow_raven',
      centerDir: regionForwardPoint('frozen-glacier', 24, 5),
      count: 2,
      perchDirs: [
        { dir: regionForwardPoint('frozen-glacier', 24, 12), alt: 5.0 },
        { dir: regionForwardPoint('frozen-glacier', 34, -11), alt: 4.8 },
      ],
    },
    {
      key: 'hero_snow_owl',
      speciesId: 'snow_owl',
      centerDir: regionForwardPoint('frozen-glacier', 28, -9),
      count: 1,
      perchDirs: [{ dir: regionForwardPoint('frozen-glacier', 28, -12), alt: 4.6 }],
    },
    { key: 'hero_antarctic_penguin', speciesId: 'antarctic_penguin', centerDir: tangentPoint(s, 18, 22), count: scaleCount(3), perchDirs: [] },

    // Sapphire Ocean & Golden Shore Beach
    { key: 'hero_coastal_crabs', speciesId: 'coastal_crab', centerDir: tangentPoint(c, -12, 22), count: scaleCount(3), perchDirs: [] },
    {
      key: 'hero_coastal_gulls',
      speciesId: 'coastal_gull',
      centerDir: regionForwardPoint('sapphire-ocean', 24, 4),
      count: Math.min(b.maxBirds, scaleCount(3)),
      perchDirs: [
        { dir: LANDMARKS_GEO.harborPier.clone(), alt: 3.6 },
        { dir: tangentPoint(c, -46, 18), alt: 4.8 },
      ],
    },
    { key: 'hero_ocean_fish', speciesId: 'ocean_fish', centerDir: tangentPoint(c, -48, 86), count: Math.min(b.maxMarine, scaleCount(4)), perchDirs: [] },
    { key: 'hero_ocean_dolphins', speciesId: 'ocean_dolphin', centerDir: tangentPoint(c, -58, 108), count: Math.min(b.maxMarine, scaleCount(2)), perchDirs: [] },
    { key: 'hero_ocean_manta', speciesId: 'ocean_manta', centerDir: tangentPoint(c, -36, 98), count: 1, perchDirs: [] },
    { key: 'hero_ocean_whale', speciesId: 'ocean_whale', centerDir: LANDMARKS_GEO.harborShip1.clone(), count: 1, perchDirs: [] },

    // Highland Peaks & Mountain Pass (closer hero vista along alpine pass)
    { key: 'hero_mountain_goats', speciesId: 'mountain_goat', centerDir: regionForwardPoint('mountain-caverns', 22, -7), count: scaleCount(2), perchDirs: [] },
    { key: 'hero_mountain_lynx', speciesId: 'mountain_lynx', centerDir: regionForwardPoint('mountain-caverns', 26, 8), count: 1, perchDirs: [] },
    {
      key: 'hero_mountain_eagles',
      speciesId: 'mountain_eagle',
      centerDir: regionForwardPoint('mountain-caverns', 29, 3),
      count: 2,
      perchDirs: [
        { dir: regionForwardPoint('mountain-caverns', 26, -12), alt: 5.4 },
        { dir: regionForwardPoint('mountain-caverns', 34, 14), alt: 5.8 },
      ],
    },
    {
      key: 'hero_mountain_ravens',
      speciesId: 'mountain_raven',
      centerDir: regionForwardPoint('mountain-caverns', 24, 12),
      count: 2,
      perchDirs: [{ dir: regionForwardPoint('mountain-caverns', 28, 13), alt: 4.5 }],
    },
  ];
  return list;
}

export class SphericalWildlifeSimulation {
  private agents = new Map<string, WildlifeAgent>();
  private heroHabitats: HabitatGroupSpec[] = [];
  private heroQuality: GraphicsQuality | null = null;
  private lastSpawnDir = new THREE.Vector3();
  private elapsed = 0;

  public clear(): void {
    this.agents.clear();
  }

  public getAgents(): IterableIterator<WildlifeAgent> {
    return this.agents.values();
  }

  public getSummary(): WildlifeSnapshotSummary {
    const byClass: WildlifeSnapshotSummary['byClass'] = {
      ground: 0,
      shore: 0,
      fly: 0,
      insect: 0,
      swim: 0,
      breach: 0,
    };
    const seen = new Set<WildlifeSpeciesId>();
    let alertCount = 0;
    let fleeingCount = 0;
    let flyingCount = 0;
    let perchedCount = 0;

    for (const a of this.agents.values()) {
      byClass[a.spec.locomotion]++;
      seen.add(a.speciesId);
      if (a.state === 'alert') alertCount++;
      else if (a.state === 'flee') fleeingCount++;
      else if (a.state === 'fly' || a.state === 'takeoff' || a.state === 'land') flyingCount++;
      else if (a.state === 'perched') perchedCount++;
    }

    return {
      activeCount: this.agents.size,
      byClass,
      speciesActive: Array.from(seen),
      alertCount,
      fleeingCount,
      flyingCount,
      perchedCount,
    };
  }

  private countByCategory(): Record<'land' | 'fly' | 'insect' | 'marine', number> {
    const c = { land: 0, fly: 0, insect: 0, marine: 0 };
    for (const a of this.agents.values()) {
      const k = a.spec.locomotion;
      if (k === 'ground' || k === 'shore') c.land++;
      else if (k === 'fly') c.fly++;
      else if (k === 'insect') c.insect++;
      else c.marine++;
    }
    return c;
  }

  private canSpawnSpecies(speciesId: WildlifeSpeciesId, quality: GraphicsQuality): boolean {
    const b = WILDLIFE_QUALITY_BUDGETS[quality];
    const counts = this.countByCategory();
    const loc = WILDLIFE_SPECIES[speciesId].locomotion;
    if (loc === 'ground' || loc === 'shore') return counts.land < b.maxGroundAndPredator;
    if (loc === 'fly') return counts.fly < b.maxBirds;
    if (loc === 'insect') return counts.insect < b.maxInsects;
    return counts.marine < b.maxMarine;
  }

  private spawnHabitatGroup(
    groupKey: string,
    speciesId: WildlifeSpeciesId,
    centerDir: THREE.Vector3,
    count: number,
    perches: Array<{ dir: THREE.Vector3; alt: number }>,
    horseDir: THREE.Vector3,
    quality: GraphicsQuality
  ): void {
    const spec = WILDLIFE_SPECIES[speciesId];
    const rng = hashSeed(groupKey);

    for (let idx = 0; idx < count; idx++) {
      const uid = `${groupKey}_${idx}`;
      if (this.agents.has(uid)) continue;
      if (!this.canSpawnSpecies(speciesId, quality)) return;

      const spreadM = spec.locomotion === 'insect' ? 4.5 : spec.locomotion === 'swim' || spec.locomotion === 'breach' ? 12.0 : 8.5;
      const ang = rng() * Math.PI * 2;
      const radM = 1.5 + rng() * spreadM;
      const d = tangentPoint(centerDir, Math.cos(ang) * radM, Math.sin(ang) * radM);

      // Avoid spawning inside ocean for land critters or on dry land for marine swimmers
      const surf = samplePlanetSurface(d.x, d.y, d.z);
      if (spec.locomotion === 'ground' && surf.height < 0.6) continue;
      if (spec.locomotion === 'shore' && (surf.height < -0.25 || surf.height > 4.2)) continue;
      if ((spec.locomotion === 'swim' || spec.locomotion === 'breach') && surf.height > -2.5) continue;

      // Never materialize right on top of the rider
      if (d.distanceTo(horseDir) * PLANET_SEA_RADIUS < 7.5 && spec.locomotion !== 'insect') {
        continue;
      }

      computeSphericalBasis(d, _east, _north, _up);
      const yaw = rng() * Math.PI * 2;
      const fwd = _east.clone().multiplyScalar(Math.cos(yaw)).addScaledVector(_north, Math.sin(yaw)).normalize();

      const chosenPerch = perches.length > 0 ? perches[idx % perches.length] : null;
      const isBird = spec.locomotion === 'fly';
      const startPerched = isBird && chosenPerch !== null && idx % 2 === 0;
      const initDir = startPerched && chosenPerch ? chosenPerch.dir.clone() : d;
      const perchAlt = chosenPerch ? chosenPerch.alt : 0;

      let initState: WildlifeBehaviorState = 'roam';
      let initAlt = 0;
      if (spec.locomotion === 'swim' || spec.locomotion === 'breach') {
        initState = 'swim';
        initAlt = spec.id === 'ocean_whale' ? -3.2 : spec.id === 'ocean_manta' ? -1.8 : -1.2;
      } else if (spec.locomotion === 'insect') {
        initState = 'fly';
        initAlt = (spec.flightAltMinM || 0.8) + rng() * 1.4;
      } else if (isBird) {
        if (startPerched) {
          initState = 'perched';
          initAlt = perchAlt;
        } else {
          initState = 'fly';
          initAlt = (spec.flightAltMinM || 6) + rng() * 8;
        }
      } else {
        initState = idx % 2 === 0 ? 'eat' : 'idle';
      }

      const initSurf = samplePlanetSurface(initDir.x, initDir.y, initDir.z);
      const baseR =
        spec.locomotion === 'swim' || spec.locomotion === 'breach' ? PLANET_SEA_RADIUS : initSurf.radius;
      const worldPos = initDir.clone().multiplyScalar(baseR + initAlt);

      this.agents.set(uid, {
        uid,
        speciesId,
        spec,
        groupId: groupKey,
        homeDir: initDir.clone(),
        dir: initDir,
        worldPos,
        forwardTangent: fwd,
        state: initState,
        stateTimer: initState === 'perched' ? 6.0 + rng() * 8.0 : 1.5 + rng() * 6.5,
        speed: initState === 'fly' || initState === 'swim' ? spec.cruiseSpeed : 0,
        altitudeOffset: initAlt,
        perchAltitude: perchAlt,
        perchDir: chosenPerch ? chosenPerch.dir.clone() : initDir.clone(),
        targetAlt: initAlt,
        bankAngle: 0,
        phase: rng() * Math.PI * 2,
        breachPhase: rng() * 14,
        surfaceNormal: initDir.clone(),
        lodIntervalScale: 1,
        justTriggeredCall: false,
      });
    }
  }

  private refreshSpawns(horseDir: THREE.Vector3, quality: GraphicsQuality): void {
    if (this.heroQuality !== quality) {
      this.heroQuality = quality;
      this.heroHabitats = buildCuratedHabitats(quality);
    }
    const b = WILDLIFE_QUALITY_BUDGETS[quality];
    const despawnRad = b.despawnRadiusM / PLANET_SEA_RADIUS;
    const spawnRad = b.spawnRadiusM / PLANET_SEA_RADIUS;

    // 1. Clean out wildlife beyond despawn radius so memory stays strictly bounded anywhere on the 10 km globe
    for (const [uid, agent] of this.agents.entries()) {
      if (agent.dir.distanceTo(horseDir) > despawnRad) {
        this.agents.delete(uid);
      }
    }

    // 2. Activate any curated landmark habitats in range
    for (const hab of this.heroHabitats) {
      if (hab.centerDir.distanceTo(horseDir) <= spawnRad) {
        this.spawnHabitatGroup(hab.key, hab.speciesId, hab.centerDir, hab.count, hab.perchDirs, horseDir, quality);
      }
    }

    // 3. Deterministic procedural cell spawning anywhere on the 20 km globe
    const cells = getActivePropCells(horseDir, b.spawnRadiusM);
    for (const cell of cells) {
      if (cell.centerDir.distanceTo(horseDir) > spawnRad) continue;
      const rng = hashSeed(`wild_${cell.id}`);
      const surf = samplePlanetSurface(cell.centerDir.x, cell.centerDir.y, cell.centerDir.z);

      // Build perch points cleanly from trees/crags in this cell
      const cellProps = samplePropCellPlacements(cell, 0.75);
      const perches: Array<{ dir: THREE.Vector3; alt: number }> = [];
      for (const treeKey of ['forest_pine', 'forest_fir', 'frozen_snow_pine', 'oasis_palm', 'coastal_island_tree', 'mountain_crag'] as const) {
        const list = cellProps.placements[treeKey];
        if (!list) continue;
        for (let k = 0; k < Math.min(2, list.length); k++) {
          perches.push({
            dir: new THREE.Vector3(...list[k].dir).normalize(),
            alt: treeKey === 'mountain_crag' ? 4.8 : 4.5,
          });
        }
      }

      // Marine cells
      if (surf.height <= -4.5) {
        const pick: WildlifeSpeciesId =
          surf.height < -18 && rng() < 0.16
            ? 'ocean_whale'
            : rng() < 0.34
            ? 'ocean_dolphin'
            : rng() < 0.56
            ? 'ocean_manta'
            : 'ocean_fish';
        const spec = WILDLIFE_SPECIES[pick];
        const count = spec.herdMin + Math.floor(rng() * (spec.herdMax - spec.herdMin + 1));
        this.spawnHabitatGroup(`c_${cell.id}_${pick}`, pick, cell.centerDir, count, [], horseDir, quality);
        continue;
      }

      // Shoreline cells
      if (surf.height > -0.25 && surf.height <= 3.5 && surf.biomes.frozen < 0.4) {
        const pick: WildlifeSpeciesId = rng() < 0.55 ? 'coastal_crab' : 'coastal_gull';
        const spec = WILDLIFE_SPECIES[pick];
        const count = spec.herdMin + Math.floor(rng() * (spec.herdMax - spec.herdMin + 1));
        this.spawnHabitatGroup(`c_${cell.id}_${pick}`, pick, cell.centerDir, count, perches, horseDir, quality);
        continue;
      }

      if (surf.height < 1.2) continue;

      // Biome land cells
      let pool: WildlifeSpeciesId[] = [];
      if (surf.biomes.frozen > 0.48) {
        pool =
          cell.centerDir.y < -0.55
            ? ['antarctic_penguin', 'snow_raven', 'snow_owl', 'arctic_fox']
            : ['arctic_fox', 'arctic_wolf', 'polar_bear', 'snow_raven', 'snow_owl'];
      } else if (surf.biomes.desert > 0.45) {
        pool = surf.oasisBowl > 0.25 ? ['oasis_frog', 'desert_hawk'] : ['desert_fox', 'desert_hare', 'desert_snake', 'desert_hawk'];
      } else if (surf.biomes.mountainRock > 0.46) {
        pool = ['mountain_goat', 'mountain_eagle', 'mountain_lynx', 'mountain_raven'];
      } else if (surf.biomes.forest > 0.28) {
        pool = ['forest_deer', 'forest_stag', 'forest_rabbit', 'forest_fox', 'forest_songbird', 'forest_butterfly', 'forest_bee'];
      }

      if (pool.length === 0) continue;
      // Pick 1–2 species deterministically per cell
      const spA = pool[Math.floor(rng() * pool.length)];
      const specA = WILDLIFE_SPECIES[spA];
      const cntA = specA.herdMin + Math.floor(rng() * (specA.herdMax - specA.herdMin + 1));
      this.spawnHabitatGroup(`c_${cell.id}_a_${spA}`, spA, cell.centerDir, cntA, perches, horseDir, quality);

      if (rng() < 0.65) {
        const spB = pool[Math.floor(rng() * pool.length)];
        if (spB !== spA) {
          const specB = WILDLIFE_SPECIES[spB];
          const cntB = specB.herdMin + Math.floor(rng() * (specB.herdMax - specB.herdMin + 1));
          this.spawnHabitatGroup(`c_${cell.id}_b_${spB}`, spB, cell.centerDir, cntB, perches, horseDir, quality);
        }
      }
    }
  }

  public step(params: {
    dt: number;
    horseDir: THREE.Vector3;
    horseSpeed: number;
    horseMounted?: boolean;
    horseMovementState?: string;
    horseSkidding?: boolean;
    quality: GraphicsQuality;
    localObstacles: PlanetObstacle[];
    rainIntensity: number;
    windStrength01: number;
    isNight: boolean;
  }): { alertedCall?: WildlifeSpeciesSpec['callKind']; wingFlap?: boolean } {
    const {
      dt,
      horseDir,
      horseSpeed,
      horseMounted = true,
      horseMovementState = 'Idle',
      horseSkidding = false,
      quality,
      localObstacles,
      rainIntensity,
      isNight,
    } = params;
    this.elapsed += dt;

    const sigCheck = horseDir.distanceTo(this.lastSpawnDir) > 32 / PLANET_SEA_RADIUS || this.agents.size === 0 || this.heroQuality !== quality;
    if (sigCheck) {
      this.lastSpawnDir.copy(horseDir);
      this.refreshSpawns(horseDir, quality);
    }

    let alertedCall: WildlifeSpeciesSpec['callKind'] | undefined;
    let wingFlap = false;

    const quietStance = !horseMounted || horseMovementState === 'Walk' || horseMovementState === 'Idle';
    const stanceMult = quietStance ? 0.72 : 1.0;
    const commotionBonus = horseSkidding || horseMovementState === 'Jump' || horseMovementState === 'Land' ? 4.0 : 0;
    const speedBonusDist = quietStance ? 0 : Math.min(8.4, horseSpeed * 0.62) + commotionBonus;

    for (const agent of this.agents.values()) {
      agent.justTriggeredCall = false;
      const spec = agent.spec;
      const dHorse = agent.dir.distanceTo(horseDir) * PLANET_SEA_RADIUS;
      agent.lodIntervalScale = dHorse > 85 ? 0.4 : dHorse > 48 ? 0.65 : 1.0;

      computeSphericalBasis(agent.dir, _east, _north, _up);
      agent.forwardTangent.addScaledVector(_up, -agent.forwardTangent.dot(_up));
      if (agent.forwardTangent.lengthSq() < 1e-6) agent.forwardTangent.copy(_north);
      agent.forwardTangent.normalize();

      agent.stateTimer -= dt;

      // === FLYING BIRDS & INSECTS ===
      if (spec.locomotion === 'fly' || spec.locomotion === 'insect') {
        const isBird = spec.locomotion === 'fly';
        const effectiveFlee = spec.fleeDistM * stanceMult + speedBonusDist * (isBird ? 0.65 : 0.25);

        if (isBird && agent.state === 'perched') {
          agent.speed = 0;
          agent.altitudeOffset = agent.perchAltitude;
          // Heavy rain or approaching horse flushes perched birds into flight!
          if (dHorse < effectiveFlee || (agent.stateTimer <= 0 && rainIntensity < 0.65)) {
            agent.state = 'takeoff';
            agent.stateTimer = 1.6;
            agent.targetAlt = (spec.flightAltMinM || 6) + (Math.sin(agent.phase) * 0.5 + 0.5) * ((spec.flightAltMaxM || 15) - (spec.flightAltMinM || 6));
            agent.justTriggeredCall = true;
            wingFlap = true;
            if (!alertedCall && spec.callKind && spec.callKind !== 'none') alertedCall = spec.callKind;
          }
        } else if (agent.state === 'takeoff') {
          agent.speed = THREE.MathUtils.lerp(agent.speed, spec.fleeSpeed * 0.85, Math.min(1, dt * 3.5));
          agent.altitudeOffset = THREE.MathUtils.lerp(agent.altitudeOffset, agent.targetAlt, Math.min(1, dt * 2.1));
          // Steer outward away from rider
          _away.copy(agent.dir).sub(horseDir);
          _away.addScaledVector(_up, -_away.dot(_up));
          if (_away.lengthSq() > 1e-6) {
            _away.normalize();
            agent.forwardTangent.lerp(_away, Math.min(1, dt * 3.2)).normalize();
          }
          if (agent.stateTimer <= 0) {
            agent.state = 'fly';
            agent.stateTimer = 7.0 + ((agent.phase * 10) % 9);
          }
        } else if (agent.state === 'land') {
          const dPerch = agent.dir.distanceTo(agent.perchDir) * PLANET_SEA_RADIUS;
          _toGoal.copy(agent.perchDir).sub(agent.dir);
          _toGoal.addScaledVector(_up, -_toGoal.dot(_up));
          if (_toGoal.lengthSq() > 1e-6) {
            _toGoal.normalize();
            agent.forwardTangent.lerp(_toGoal, Math.min(1, dt * 3.8)).normalize();
          }
          agent.speed = THREE.MathUtils.lerp(agent.speed, dPerch < 4 ? 1.8 : spec.cruiseSpeed * 0.65, Math.min(1, dt * 2.8));
          agent.altitudeOffset = THREE.MathUtils.lerp(agent.altitudeOffset, agent.perchAltitude, Math.min(1, dt * 2.4));
          if (dHorse < spec.fleeDistM) {
            agent.state = 'takeoff';
            agent.stateTimer = 1.4;
            wingFlap = true;
          } else if (dPerch < 1.6 && Math.abs(agent.altitudeOffset - agent.perchAltitude) < 0.45) {
            agent.state = 'perched';
            agent.speed = 0;
            agent.dir.copy(agent.perchDir);
            agent.stateTimer = 6.0 + ((agent.phase * 5) % 8);
          }
        } else {
          // Cruising / circling / insect fluttering
          const desiredSpeed = dHorse < spec.fleeDistM ? spec.fleeSpeed : spec.cruiseSpeed;
          agent.speed = THREE.MathUtils.lerp(agent.speed, desiredSpeed, Math.min(1, dt * 3.0));

          const orbitRadius = spec.locomotion === 'insect' ? 4.5 : spec.id === 'mountain_eagle' || spec.id === 'desert_hawk' ? 28.0 : 18.0;
          const ang = this.elapsed * (spec.locomotion === 'insect' ? 1.25 : 0.38) + agent.phase;
          const desiredGoal = tangentPointInto(agent.homeDir, Math.cos(ang) * orbitRadius, Math.sin(ang) * orbitRadius, _orbitGoal);

          if (dHorse < spec.fleeDistM) {
            _toGoal.copy(agent.dir).sub(horseDir);
            _toGoal.addScaledVector(_up, -_toGoal.dot(_up));
          } else {
            _toGoal.copy(desiredGoal).sub(agent.dir);
            _toGoal.addScaledVector(_up, -_toGoal.dot(_up));
          }
          if (_toGoal.lengthSq() > 1e-6) {
            _toGoal.normalize();
            const turnCross = _east.copy(agent.forwardTangent).cross(_toGoal).dot(_up);
            agent.bankAngle = THREE.MathUtils.lerp(agent.bankAngle, THREE.MathUtils.clamp(-turnCross * 0.45, -0.45, 0.45), Math.min(1, dt * 4));
            agent.forwardTangent.lerp(_toGoal, Math.min(1, dt * 2.2)).normalize();
          }
          const bob = spec.locomotion === 'insect' ? Math.sin(this.elapsed * 3.2 + agent.phase) * 0.45 : Math.sin(this.elapsed * 0.8 + agent.phase) * 1.4;
          const altMid = 0.5 * ((spec.flightAltMinM || 4) + (spec.flightAltMaxM || 12));
          agent.altitudeOffset = THREE.MathUtils.lerp(agent.altitudeOffset, altMid + bob + (isNight && spec.locomotion === 'insect' ? 0.4 : 0), Math.min(1, dt * 1.8));

          if (isBird && agent.stateTimer <= 0 && dHorse > spec.calmDistM && agent.perchAltitude > 0.5) {
            agent.state = 'land';
            agent.stateTimer = 8.0;
          }
        }

        const stepAng = (agent.speed * dt) / PLANET_SEA_RADIUS;
        if (stepAng > 1e-7) {
          agent.dir.addScaledVector(agent.forwardTangent, stepAng).normalize();
        }
        const curSurf = samplePlanetSurface(agent.dir.x, agent.dir.y, agent.dir.z);
        const skyBase = Math.max(PLANET_SEA_RADIUS, curSurf.radius);
        agent.worldPos.copy(agent.dir).multiplyScalar(skyBase + agent.altitudeOffset);
        agent.surfaceNormal.copy(agent.dir);
        continue;
      }

      // === MARINE SWIMMERS & BREACHING DOLPHINS / WHALES ===
      if (spec.locomotion === 'swim' || spec.locomotion === 'breach') {
        const ang = this.elapsed * (spec.id === 'ocean_whale' ? 0.14 : 0.36) + agent.phase;
        const swimRadius = spec.id === 'ocean_whale' ? 34 : 18;
        const goal = tangentPointInto(agent.homeDir, Math.cos(ang) * swimRadius, Math.sin(ang) * swimRadius, _orbitGoal);
        _toGoal.copy(goal).sub(agent.dir);
        _toGoal.addScaledVector(_up, -_toGoal.dot(_up));
        if (_toGoal.lengthSq() > 1e-6) {
          _toGoal.normalize();
          agent.forwardTangent.lerp(_toGoal, Math.min(1, dt * 2.0)).normalize();
        }
        agent.speed = dHorse < spec.fleeDistM ? spec.fleeSpeed : spec.cruiseSpeed;
        const stepAng = (agent.speed * dt) / PLANET_SEA_RADIUS;
        _nextDir.copy(agent.dir).addScaledVector(agent.forwardTangent, stepAng).normalize();
        const nSurf = samplePlanetSurface(_nextDir.x, _nextDir.y, _nextDir.z);

        const reqDepth = spec.id === 'ocean_whale' ? -8.5 : -2.2;
        if (nSurf.height <= reqDepth) {
          agent.dir.copy(_nextDir);
        } else {
          // Turn back out to deep water cleanly without beaching!
          agent.forwardTangent.applyAxisAngle(_up, Math.PI * 0.65).normalize();
        }

        if (spec.locomotion === 'breach') {
          agent.breachPhase = (agent.breachPhase + dt) % 13.5;
          if (agent.breachPhase < 2.2) {
            const p = agent.breachPhase / 2.2;
            const arc = Math.sin(p * Math.PI);
            agent.state = 'breach';
            agent.altitudeOffset = (spec.id === 'ocean_whale' ? 3.8 : 2.1) * arc - 0.85 * (1 - arc);
            agent.bankAngle = Math.cos(p * Math.PI) * 0.25;
          } else {
            agent.state = 'swim';
            agent.altitudeOffset = (spec.id === 'ocean_whale' ? -2.8 : -0.95) + Math.sin(this.elapsed * 1.4 + agent.phase) * 0.28;
            agent.bankAngle = 0;
          }
        } else {
          agent.state = 'swim';
          const depthFloor = Math.max(nSurf.height + 0.85, spec.id === 'ocean_manta' ? -1.85 : -1.25);
          agent.altitudeOffset = THREE.MathUtils.clamp(depthFloor + Math.sin(this.elapsed * 1.6 + agent.phase) * 0.22, nSurf.height + 0.6, -0.45);
        }

        agent.worldPos.copy(agent.dir).multiplyScalar(PLANET_SEA_RADIUS + agent.altitudeOffset);
        agent.surfaceNormal.copy(agent.dir);
        continue;
      }

      // === TERRESTRIAL & SHORELINE ANIMALS ===
      const fDist = spec.fleeDistM * stanceMult + speedBonusDist * (spec.temperament === 'prey' ? 0.7 : 0.22);
      const aDist = spec.alertDistM * stanceMult + speedBonusDist * 0.5;

      if (dHorse < fDist && spec.temperament !== 'ambient') {
        if (agent.state !== 'flee') {
          agent.state = 'flee';
          agent.stateTimer = 4.2;
          agent.justTriggeredCall = true;
          if (!alertedCall && spec.callKind && spec.callKind !== 'none') alertedCall = spec.callKind;
        }
      } else if (agent.state === 'flee') {
        if (dHorse > spec.calmDistM || agent.stateTimer <= 0) {
          agent.state = 'roam';
          agent.stateTimer = 4.0 + (agent.phase % 4);
        }
      } else if (dHorse < aDist) {
        if (agent.state !== 'alert') {
          agent.state = 'alert';
          agent.stateTimer = 2.4;
        }
      } else if (agent.state === 'alert' && dHorse > aDist + 4) {
        agent.state = 'roam';
        agent.stateTimer = 4.0;
      } else if (agent.stateTimer <= 0) {
        // Cycle calm grazing / resting / wandering
        const cyclePick = Math.sin(this.elapsed * 1.3 + agent.phase * 7.1);
        if (agent.state === 'roam') {
          agent.state = cyclePick > 0 && spec.locomotion === 'ground' ? 'eat' : 'idle';
          agent.stateTimer = 3.2 + ((agent.phase * 4) % 4.5);
        } else {
          agent.state = 'roam';
          agent.stateTimer = 4.5 + ((agent.phase * 6) % 6.0);
        }
      }

      if (agent.state === 'flee') {
        agent.speed = THREE.MathUtils.lerp(agent.speed, spec.fleeSpeed, Math.min(1, dt * 6.5));
        _away.copy(agent.dir).sub(horseDir);
        _away.addScaledVector(_up, -_away.dot(_up));
        if (_away.lengthSq() > 1e-6) {
          _away.normalize();
          // Subtle lateral scatter by group phase so herds fan naturally instead of stacking on 1 line
          const scatterAngle = Math.sin(agent.phase * 3.1) * 0.38;
          _away.applyAxisAngle(_up, scatterAngle).normalize();
          agent.forwardTangent.lerp(_away, Math.min(1, dt * 7.5)).normalize();
        }
      } else if (agent.state === 'alert') {
        agent.speed = THREE.MathUtils.lerp(agent.speed, 0, Math.min(1, dt * 8));
        _toGoal.copy(horseDir).sub(agent.dir);
        _toGoal.addScaledVector(_up, -_toGoal.dot(_up));
        if (_toGoal.lengthSq() > 1e-6) {
          _toGoal.normalize();
          agent.forwardTangent.lerp(_toGoal, Math.min(1, dt * 5.0)).normalize();
        }
      } else if (agent.state === 'roam') {
        agent.speed = THREE.MathUtils.lerp(agent.speed, spec.cruiseSpeed, Math.min(1, dt * 4));
        const homeDist = agent.dir.distanceTo(agent.homeDir) * PLANET_SEA_RADIUS;
        if (homeDist > 24) {
          _toGoal.copy(agent.homeDir).sub(agent.dir);
          _toGoal.addScaledVector(_up, -_toGoal.dot(_up));
          if (_toGoal.lengthSq() > 1e-6) {
            agent.forwardTangent.lerp(_toGoal.normalize(), Math.min(1, dt * 2.5)).normalize();
          }
        } else {
          agent.forwardTangent.applyAxisAngle(_up, Math.sin(this.elapsed * 0.6 + agent.phase) * 0.45 * dt).normalize();
        }
      } else {
        agent.speed = THREE.MathUtils.lerp(agent.speed, 0, Math.min(1, dt * 6));
      }

      let resolvedRadius = 0;
      let hasNorm = false;

      if (agent.speed > 0.04) {
        const stepAng = (agent.speed * dt) / PLANET_SEA_RADIUS;
        _nextDir.copy(agent.dir).addScaledVector(agent.forwardTangent, stepAng).normalize();

        // Obstacle avoidance (trees, rocks, castle walls)
        const animalRadAng = 0.7 / PLANET_SEA_RADIUS;
        let blocked = false;
        for (let i = 0; i < localObstacles.length; i++) {
          const obs = localObstacles[i];
          if (_nextDir.distanceTo(obs.dir) < obs.arcRadius + animalRadAng) {
            _push.copy(_nextDir).sub(obs.dir);
            _push.addScaledVector(_nextDir, -_push.dot(_nextDir));
            if (_push.lengthSq() > 1e-10) {
              _push.normalize();
              _nextDir.copy(obs.dir).addScaledVector(_push, obs.arcRadius + animalRadAng * 1.3).normalize();
              agent.forwardTangent.lerp(_push, 0.35).normalize();
            }
          }
        }

        // Prevent walking into horse body
        if (_nextDir.distanceTo(horseDir) < 1.9 / PLANET_SEA_RADIUS) {
          blocked = true;
          agent.forwardTangent.applyAxisAngle(_up, Math.PI * 0.45).normalize();
        }

        if (!blocked) {
          const nextSurf = samplePlanetSurface(_nextDir.x, _nextDir.y, _nextDir.z);
          samplePlanetNormal(_nextDir.x, _nextDir.y, _nextDir.z, _norm);
          const minAllowedH = spec.locomotion === 'shore' ? -0.2 : 0.4;
          const maxAllowedH = spec.locomotion === 'shore' ? 3.8 : 999;
          const minSlopeCos = spec.id === 'mountain_goat' || spec.id === 'mountain_lynx' ? 0.62 : 0.76;

          if (
            nextSurf.height >= minAllowedH &&
            nextSurf.height <= maxAllowedH &&
            _norm.dot(_nextDir) >= minSlopeCos
          ) {
            agent.dir.copy(_nextDir);
            resolvedRadius = nextSurf.radius;
            hasNorm = true;
          } else {
            // Turn cleanly parallel along coastline / cliff edge
            agent.forwardTangent.applyAxisAngle(_up, 1.45).normalize();
            agent.speed *= 0.45;
          }
        }
      }

      if (resolvedRadius === 0) {
        if (agent.worldPos.lengthSq() > 100 && dHorse > 35 && agent.speed < 0.04) {
          continue;
        }
        resolvedRadius = samplePlanetSurface(agent.dir.x, agent.dir.y, agent.dir.z).radius;
      }
      if (!hasNorm) {
        samplePlanetNormal(agent.dir.x, agent.dir.y, agent.dir.z, _norm);
      }
      agent.surfaceNormal.copy(agent.dir).lerp(_norm, 0.72).normalize();
      agent.worldPos.copy(agent.dir).multiplyScalar(resolvedRadius);
      agent.altitudeOffset = 0;
    }

    return { alertedCall, wingFlap };
  }
}
