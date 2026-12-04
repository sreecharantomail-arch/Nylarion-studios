import * as THREE from 'three';
import { cubeFaceUvToSphereDir, PLANET_SEA_RADIUS } from './planetMath';

export interface QuadtreeNodeSpec {
  key: string;
  face: number;
  level: number;
  ix: number;
  iy: number;
  u0: number;
  u1: number;
  v0: number;
  v1: number;
  centerDir: THREE.Vector3;
  tileCenterSea: THREE.Vector3;
  spanMeters: number;
  boundingRadiusMeters: number;
}

interface ActiveLeaf {
  spec: QuadtreeNodeSpec;
  distToCam: number;
  priority: number;
}

const _qCamDir = new THREE.Vector3();
const _qCDirTmp = new THREE.Vector3();
const _qSeaTmp = new THREE.Vector3();

/**
 * Best-first visible cube-sphere quadtree evaluator centered around camWorld64.
 * Seeds complete horizon-visible minLevel base tiles first (preventing holes on any
 * cube face), then iteratively subdivides highest screen-space priority leaves.
 */
export function evaluateQuadtreeLeaves(params: {
  camWorld64: THREE.Vector3;
  orbitGlobe: boolean;
  minLevel: number;
  maxLevel: number;
  splitMultiplier: number;
  maxLeaves: number;
  skipSubtree?: (face: number, level: number, u0: number, u1: number, v0: number, v1: number, cDir: THREE.Vector3) => boolean;
}): QuadtreeNodeSpec[] {
  const { camWorld64, orbitGlobe, minLevel, maxLevel, splitMultiplier, maxLeaves, skipSubtree } = params;
  const camDistFromCore = Math.max(PLANET_SEA_RADIUS + 1.0, camWorld64.length());
  _qCamDir.copy(camWorld64).divideScalar(camDistFromCore);
  // Generous horizon arc (+0.34 rad) accounts for 850m mountain peaks and cube-corner distortion
  const horizonAng = Math.acos(Math.min(1, PLANET_SEA_RADIUS / camDistFromCore)) + 0.34;
  const effectiveMinLevel = Math.max(1, Math.min(2, minLevel));
  const effectiveMaxLevel = orbitGlobe ? Math.min(maxLevel, 3) : maxLevel;

  const tryCreateLeaf = (face: number, level: number, ix: number, iy: number): ActiveLeaf | null => {
    const scale = 1 / (1 << level);
    const u0 = -1 + ix * 2 * scale;
    const u1 = u0 + 2 * scale;
    const v0 = -1 + iy * 2 * scale;
    const v1 = v0 + 2 * scale;
    const [dx, dy, dz] = cubeFaceUvToSphereDir(face, 0.5 * (u0 + u1), 0.5 * (v0 + v1));
    _qCDirTmp.set(dx, dy, dz);

    const spanMeters = (PLANET_SEA_RADIUS * Math.PI * 0.5) * scale;
    const halfDiagAng = (spanMeters * 0.92) / PLANET_SEA_RADIUS;

    const angToCam = Math.acos(Math.max(-1, Math.min(1, _qCDirTmp.dot(_qCamDir))));
    if (angToCam - halfDiagAng > horizonAng) {
      return null;
    }

    if (skipSubtree && skipSubtree(face, level, u0, u1, v0, v1, _qCDirTmp)) {
      return null;
    }

    _qSeaTmp.copy(_qCDirTmp).multiplyScalar(PLANET_SEA_RADIUS);
    const distToCam = Math.max(1.0, camWorld64.distanceTo(_qSeaTmp) - spanMeters * 0.55);

    const canSplit =
      level < effectiveMaxLevel &&
      (orbitGlobe ? distToCam < camDistFromCore * 1.15 : distToCam < spanMeters * splitMultiplier);

    const priority = canSplit ? spanMeters / distToCam : -1;

    return {
      spec: {
        key: `${face}_${level}_${ix}_${iy}`,
        face,
        level,
        ix,
        iy,
        u0,
        u1,
        v0,
        v1,
        centerDir: _qCDirTmp.clone(),
        tileCenterSea: _qSeaTmp.clone(),
        spanMeters,
        boundingRadiusMeters: spanMeters * 0.92 + 950,
      },
      distToCam,
      priority,
    };
  };

  // Phase A: Seed 100% of horizon-visible base tiles across all 6 faces
  const active: ActiveLeaf[] = [];
  const baseDim = 1 << effectiveMinLevel;
  for (let face = 0; face < 6; face++) {
    for (let iy = 0; iy < baseDim; iy++) {
      for (let ix = 0; ix < baseDim; ix++) {
        const leaf = tryCreateLeaf(face, effectiveMinLevel, ix, iy);
        if (leaf) active.push(leaf);
      }
    }
  }

  // Phase B: Best-first refinement — always split highest angular-size leaf first
  while (active.length + 3 <= maxLeaves) {
    let bestIdx = -1;
    let bestPriority = 0;
    for (let i = 0; i < active.length; i++) {
      if (active[i].priority > bestPriority) {
        bestPriority = active[i].priority;
        bestIdx = i;
      }
    }
    if (bestIdx < 0) break;

    const parent = active[bestIdx].spec;
    active[bestIdx] = active[active.length - 1];
    active.pop();

    const nl = parent.level + 1;
    const bx = parent.ix * 2;
    const by = parent.iy * 2;
    const c00 = tryCreateLeaf(parent.face, nl, bx, by);
    const c10 = tryCreateLeaf(parent.face, nl, bx + 1, by);
    const c01 = tryCreateLeaf(parent.face, nl, bx, by + 1);
    const c11 = tryCreateLeaf(parent.face, nl, bx + 1, by + 1);
    if (c00) active.push(c00);
    if (c10) active.push(c10);
    if (c01) active.push(c01);
    if (c11) active.push(c11);
  }

  return active.map((a) => a.spec);
}

