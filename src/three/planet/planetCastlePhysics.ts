import * as THREE from 'three';
import {
  PLANET_SEA_RADIUS,
  samplePlanetSurface,
} from './planetMath';
import {
  ROYAL_CITADEL_SPEC,
  type CastleInteractable,
  type CastleSiteId,
  type CompoundLayoutSpec,
} from './planetCastleData';

export interface CompoundBasis {
  site: CastleSiteId;
  anchorDir: THREE.Vector3;
  axisX: THREE.Vector3; // Local East (+X)
  axisY: THREE.Vector3; // Local Radial Up (+Y)
  axisZ: THREE.Vector3; // Local South (+Z)
  originWorld64: THREE.Vector3;
  baseRadius: number;
  quaternion: THREE.Quaternion;
}

export function createCompoundBasis(
  site: CastleSiteId,
  anchorDirRaw: THREE.Vector3,
  baseElevM: number
): CompoundBasis {
  const anchorDir = anchorDirRaw.clone().normalize();
  const ref = Math.abs(anchorDir.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const axisX = new THREE.Vector3().crossVectors(ref, anchorDir).normalize(); // East
  const axisZ = new THREE.Vector3().crossVectors(axisX, anchorDir).normalize(); // South (-North)
  const axisY = anchorDir.clone();

  const baseRadius = PLANET_SEA_RADIUS + baseElevM;
  const originWorld64 = anchorDir.clone().multiplyScalar(baseRadius);
  const mat = new THREE.Matrix4().makeBasis(axisX, axisY, axisZ);
  const quaternion = new THREE.Quaternion().setFromRotationMatrix(mat);

  return {
    site,
    anchorDir,
    axisX,
    axisY,
    axisZ,
    originWorld64,
    baseRadius,
    quaternion,
  };
}

/** Convert unit sphere dir + exact radius into local compound coordinates (meters). */
export function worldToCompoundLocal(
  dir: THREE.Vector3,
  worldRadius: number,
  basis: CompoundBasis,
  out: THREE.Vector3
): THREE.Vector3 {
  const wx = dir.x * worldRadius - basis.originWorld64.x;
  const wy = dir.y * worldRadius - basis.originWorld64.y;
  const wz = dir.z * worldRadius - basis.originWorld64.z;
  return out.set(
    wx * basis.axisX.x + wy * basis.axisX.y + wz * basis.axisX.z,
    wx * basis.axisY.x + wy * basis.axisY.y + wz * basis.axisY.z,
    wx * basis.axisZ.x + wy * basis.axisZ.y + wz * basis.axisZ.z
  );
}

/** Project local compound (lx, ly, lz) back onto normalized sphere dir + total radius. */
export function compoundLocalToSphere(
  lx: number,
  ly: number,
  lz: number,
  basis: CompoundBasis,
  outDir: THREE.Vector3
): number {
  const wx = basis.originWorld64.x + basis.axisX.x * lx + basis.axisY.x * ly + basis.axisZ.x * lz;
  const wy = basis.originWorld64.y + basis.axisX.y * lx + basis.axisY.y * ly + basis.axisZ.y * lz;
  const wz = basis.originWorld64.z + basis.axisX.z * lx + basis.axisY.z * ly + basis.axisZ.z * lz;
  outDir.set(wx, wy, wz);
  const len = outDir.length() || basis.baseRadius;
  outDir.divideScalar(len);
  return basis.baseRadius + ly;
}

/** Sample spherical planet terrain height in local Y meters relative to the compound base elevation. */
export function sampleCompoundLocalGroundY(lx: number, lz: number, basis: CompoundBasis): number {
  const dx = basis.originWorld64.x + basis.axisX.x * lx + basis.axisZ.x * lz;
  const dy = basis.originWorld64.y + basis.axisX.y * lx + basis.axisZ.y * lz;
  const dz = basis.originWorld64.z + basis.axisX.z * lx + basis.axisZ.z * lz;
  const inv = 1 / (Math.hypot(dx, dy, dz) || 1);
  return samplePlanetSurface(dx * inv, dy * inv, dz * inv).radius - basis.baseRadius;
}

export interface CompoundStepResolution {
  collided: boolean;
  horseBlockedByNarrow: boolean;
  overrideWorldRadius: number | null;
  roomId: string | null;
  roomName: string | null;
  isInterior: boolean;
  ceilingRelY: number | null;
  nearbyInteractable: CastleInteractable | null;
}

export type GateOpenStateMap = Record<string, boolean>;

export function createInitialGateStates(specs: CompoundLayoutSpec[]): GateOpenStateMap {
  const map: GateOpenStateMap = {};
  for (const spec of specs) {
    for (const item of spec.interactables) {
      if (item.kind === 'gate' || item.kind === 'door') {
        map[item.id] = Boolean(item.defaultOpen);
      }
    }
  }
  return map;
}

const _locTmp = new THREE.Vector3();
const _dirPush = new THREE.Vector3();

function closestPointOnSegment2D(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): [number, number] {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-8) return [ax, az];
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq));
  return [ax + dx * t, az + dz * t];
}

/**
 * Resolve player OR horse movement against multi-floor compound slabs, stairs, walls,
 * interactive gates, narrow doorways, and indoor ceiling heights on the 10 km sphere.
 */
export function resolveCompoundMovement(params: {
  dir: THREE.Vector3;
  currentWorldRadius: number;
  actorRadiusM: number;
  isHorse: boolean;
  compounds: Array<{ basis: CompoundBasis; spec: CompoundLayoutSpec }>;
  gateStates: GateOpenStateMap;
}): CompoundStepResolution {
  const { dir, currentWorldRadius, actorRadiusM, isHorse, compounds, gateStates } = params;

  let activeComp: { basis: CompoundBasis; spec: CompoundLayoutSpec } | null = null;
  let bestAng = 140 / PLANET_SEA_RADIUS;

  for (let i = 0; i < compounds.length; i++) {
    const c = compounds[i];
    const chord = dir.distanceTo(c.basis.anchorDir);
    if (chord < bestAng) {
      bestAng = chord;
      activeComp = c;
    }
  }

  if (!activeComp) {
    return {
      collided: false,
      horseBlockedByNarrow: false,
      overrideWorldRadius: null,
      roomId: null,
      roomName: null,
      isInterior: false,
      ceilingRelY: null,
      nearbyInteractable: null,
    };
  }

  const { basis, spec } = activeComp;
  worldToCompoundLocal(dir, currentWorldRadius, basis, _locTmp);
  let lx = _locTmp.x;
  let lz = _locTmp.z;
  const curRelY = currentWorldRadius - basis.baseRadius;

  let collided = false;
  let horseBlockedByNarrow = false;

  // 1. Resolve multi-floor wall segments (2 passes for crisp corner sliding)
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < spec.walls.length; i++) {
      const w = spec.walls[i];
      if (w.gateId && gateStates[w.gateId]) continue;
      if (w.blockHorseOnly && !isHorse) continue;
      // Strict floor isolation so ground walls (maxY~4.7) never block upper floors (floorY=4.85) or crypt!
      if (curRelY + 1.45 < w.minY || curRelY + 0.05 > w.maxY) continue;

      const [cx, cz] = closestPointOnSegment2D(lx, lz, w.x0, w.z0, w.x1, w.z1);
      const dx = lx - cx;
      const dz = lz - cz;
      const d = Math.hypot(dx, dz);
      const minD = w.halfThick + actorRadiusM;
      if (d < minD) {
        if (w.blockHorseOnly && isHorse) horseBlockedByNarrow = true;
        collided = true;
        if (d > 1e-4) {
          lx = cx + (dx / d) * minD;
          lz = cz + (dz / d) * minD;
        } else {
          lx = cx + minD;
        }
      }
    }
  }

  // 2. Determine reachable StairRamp or FloorZone matching (lx, lz) nearest to curRelY
  let matchedFloorY: number | null = null;
  let matchedDiff = 999;
  let roomId: string | null = null;
  let roomName: string | null = null;
  let isInterior = false;
  let ceilingRelY: number | null = null;

  for (let i = 0; i < spec.stairs.length; i++) {
    const st = spec.stairs[i];
    if (lx < st.minX || lx > st.maxX || lz < st.minZ || lz > st.maxZ) continue;
    const coord = st.axis === 'x' ? lx : lz;
    const span = st.endCoord - st.startCoord || 1;
    const t = Math.max(0, Math.min(1, (coord - st.startCoord) / span));
    const sy = st.startY + (st.endY - st.startY) * t;
    const diff = Math.abs(sy - curRelY);
    if (diff < 1.95 && diff < matchedDiff) {
      if (isHorse && !st.horseAllowed) {
        horseBlockedByNarrow = true;
        continue;
      }
      matchedDiff = diff;
      matchedFloorY = sy;
      roomId = st.id;
      roomName = st.name;
      isInterior = st.isInterior;
      ceilingRelY = st.ceilingY;
    }
  }

  for (let i = 0; i < spec.floors.length; i++) {
    const fl = spec.floors[i];
    if (lx < fl.minX || lx > fl.maxX || lz < fl.minZ || lz > fl.maxZ) continue;
    const diff = Math.abs(fl.floorY - curRelY);
    // Favor overlapping active stair ramps (+0.65 bias) so underlying flat floors never pin walkers off stair entries
    const effectiveDiff = diff + 0.65;
    if (diff < 1.95 && effectiveDiff < matchedDiff) {
      if (isHorse && !fl.horseAllowed) {
        horseBlockedByNarrow = true;
        continue;
      }
      matchedDiff = effectiveDiff;
      matchedFloorY = fl.floorY;
      roomId = fl.id;
      roomName = fl.name;
      isInterior = fl.isInterior;
      ceilingRelY = fl.ceilingY;
    }
  }

  // Prevent horse from stepping onto forbidden floor zone by nudging back toward old dir if needed
  const resolvedRelY = matchedFloorY ?? curRelY;
  if (collided) {
    compoundLocalToSphere(lx, resolvedRelY, lz, basis, _dirPush);
    dir.copy(_dirPush);
  }

  // 3. Find closest interactive gate / door / monument / secret within range
  let nearbyInteractable: CastleInteractable | null = null;
  let bestInteractDist = 999;
  for (let i = 0; i < spec.interactables.length; i++) {
    const it = spec.interactables[i];
    const idist = Math.hypot(lx - it.lx, lz - it.lz);
    const dy = Math.abs(resolvedRelY - it.ly);
    if (idist <= it.radiusM && dy < 2.6 && idist < bestInteractDist) {
      bestInteractDist = idist;
      nearbyInteractable = it;
    }
  }

  return {
    collided,
    horseBlockedByNarrow,
    overrideWorldRadius: matchedFloorY !== null ? basis.baseRadius + matchedFloorY : null,
    roomId,
    roomName,
    isInterior,
    ceilingRelY,
    nearbyInteractable,
  };
}

export function buildActivePlanetCompounds(
  royalDir: THREE.Vector3,
  keepDir?: THREE.Vector3,
  keepSpec?: CompoundLayoutSpec
): Array<{ basis: CompoundBasis; spec: CompoundLayoutSpec }> {
  const list = [
    {
      basis: createCompoundBasis('royal', royalDir, ROYAL_CITADEL_SPEC.baseElevM),
      spec: ROYAL_CITADEL_SPEC,
    },
  ];
  if (keepDir && keepSpec) {
    list.push({
      basis: createCompoundBasis('keep', keepDir, keepSpec.baseElevM),
      spec: keepSpec,
    });
  }
  return list;
}

