import React, { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { createConfiguredGltfLoader, runStaggeredQueue, yieldToNextFrame } from '../gltfLoader';
import { clone as cloneSkinnedScene } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { GraphicsQuality } from '../../types/studio';
import {
  getActivePropCells,
  PLANET_SEA_RADIUS,
  type PlanetObstacle,
  type PlanetRegionId,
  samplePropCellPlacements,
} from './planetMath';
import { SphericalWildlifeSimulation, type WildlifeAgent, type WildlifeSnapshotSummary } from './planetWildlife';
import {
  WILDLIFE_ASSET_URLS,
  WILDLIFE_QUALITY_BUDGETS,
  type WildlifeAssetId,
  type WildlifeSpeciesId,
  type WildlifeSpeciesSpec,
} from './wildlifeCatalog';
import type { SphericalHorseLiveState } from './SphericalHorseRig';
import type { SphericalPlayerLiveState } from './SphericalPlayerRig';
import type { PlanetEnvironmentSnapshot } from './planetEnvironment';

interface Props {
  quality: GraphicsQuality;
  activeRegion: PlanetRegionId;
  orbitGlobe: boolean;
  startLoading: boolean;
  paused?: boolean;
  macroObstacles: PlanetObstacle[];
  liveStateRef: React.MutableRefObject<SphericalHorseLiveState>;
  playerStateRef?: React.MutableRefObject<SphericalPlayerLiveState>;
  nearestWildlifeDirRef?: React.MutableRefObject<THREE.Vector3 | null>;
  renderOriginRef: React.MutableRefObject<THREE.Vector3>;
  envSnapshotRef: React.MutableRefObject<PlanetEnvironmentSnapshot>;
  onWildlifeSummary?: (summary: WildlifeSnapshotSummary) => void;
  onWildlifeAudioCue?: (cue: NonNullable<WildlifeSpeciesSpec['callKind']>, isWingFlap: boolean) => void;
  onAnimalPrint?: (dir: THREE.Vector3, fwd: THREE.Vector3, normal: THREE.Vector3, sizeScale: number) => void;
}

interface PreparedWildlifeTemplate {
  assetId: WildlifeAssetId;
  scene: THREE.Object3D;
  clips: THREE.AnimationClip[];
  size: THREE.Vector3;
  minY: number;
  centerX: number;
  centerZ: number;
}

interface ActiveVisualAgent {
  uid: string;
  speciesId: WildlifeSpeciesId;
  meshes: THREE.Mesh[];
  outer: THREE.Group;
  pivot: THREE.Group;
  model: THREE.Object3D;
  mixer: THREE.AnimationMixer | null;
  actions: Record<string, THREE.AnimationAction>;
  currentClipName: string;
  lodAccum: number;
  printTimer: number;
  sideToggle: number;
}

const REGION_PRIORITY_ASSETS: Record<PlanetRegionId, WildlifeAssetId[]> = {
  'forest-royal': ['deer', 'stag', 'rabbit', 'fox', 'bird', 'butterfly', 'bee'],
  'desert-dunes': ['fox', 'rabbit', 'snake', 'eagle', 'frog'],
  'frozen-glacier': ['wolf', 'fox', 'polar_bear', 'raven', 'owl', 'penguin'],
  'sapphire-ocean': ['crab', 'bird', 'fish', 'dolphin', 'manta', 'whale'],
  'mountain-caverns': ['alpaca', 'eagle', 'mountain_lynx', 'raven'],
};

const ALL_ASSET_IDS = Object.keys(WILDLIFE_ASSET_URLS) as WildlifeAssetId[];

const _bx = new THREE.Vector3();
const _by = new THREE.Vector3();
const _bz = new THREE.Vector3();
const _mat = new THREE.Matrix4();
const _targetQ = new THREE.Quaternion();
const _bankQ = new THREE.Quaternion();
const _tmpV = new THREE.Vector3();
const _nearestWildDir = new THREE.Vector3();
const _wFrustum = new THREE.Frustum();
const _wProjScreen = new THREE.Matrix4();
const _wSphere = new THREE.Sphere();

function computeSkinnedBox(root: THREE.Object3D): THREE.Box3 {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const v = new THREE.Vector3();
  root.traverse((obj) => {
    const m = obj as THREE.Mesh | THREE.SkinnedMesh;
    if (!m.isMesh || !m.geometry) return;
    const pos = m.geometry.getAttribute('position');
    if (!pos) return;
    const step = Math.max(1, Math.floor(pos.count / 360));
    for (let i = 0; i < pos.count; i += step) {
      v.fromBufferAttribute(pos, i);
      if ((m as THREE.SkinnedMesh).isSkinnedMesh) {
        (m as THREE.SkinnedMesh).applyBoneTransform(i, v);
      }
      v.applyMatrix4(m.matrixWorld);
      if (Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z)) {
        box.expandByPoint(v);
      }
    }
  });
  return box;
}

function getVariantMaterials(
  sourceObj: THREE.Object3D,
  spec: WildlifeSpeciesSpec,
  variantCache: Map<WildlifeSpeciesId, Map<string, THREE.Material>>
): Map<string, THREE.Material> {
  let map = variantCache.get(spec.id);
  if (map) return map;
  map = new Map<string, THREE.Material>();
  const tintColor = spec.tintHex ? new THREE.Color(spec.tintHex) : null;

  sourceObj.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (!m.isMesh || !m.material) return;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    for (const orig of mats) {
      if (map!.has(orig.uuid)) continue;
      const cloned = orig.clone();
      const std = cloned as THREE.MeshStandardMaterial;
      if (std.isMeshStandardMaterial) {
        const nm = (std.name || '').toLowerCase();
        const isEye = nm.includes('eye') || nm.includes('cornea') || nm.includes('nose');
        const isEyeOrHorn = isEye || nm.includes('beak') || nm.includes('claw') || nm.includes('hoov') || nm.includes('horn');
        if (isEye) {
          std.envMapIntensity = 1.55;
          std.roughness = 0.06;
          std.metalness = 0.04;
        } else if (isEyeOrHorn) {
          std.envMapIntensity = 0.72;
          std.roughness = 0.34;
          std.metalness = 0.05;
        } else {
          std.envMapIntensity = 0.22;
          std.roughness = Math.max(std.roughness ?? 0.78, 0.58);
          std.metalness = Math.min(std.metalness ?? 0, 0.08);
        }
        if (tintColor && !isEyeOrHorn) {
          if (nm.includes('main') || nm.includes('fur') || nm.includes('plumage') || nm.includes('material') || std.color.getHex() === 0xffffff || nm.length === 0) {
            std.color.lerp(tintColor, 0.78);
          }
        }
        std.needsUpdate = true;
      }
      map!.set(orig.uuid, cloned);
    }
  });

  variantCache.set(spec.id, map);
  return map;
}

function resolveDesiredClipName(
  actions: Record<string, THREE.AnimationAction>,
  agent: WildlifeAgent
): { name: string; scale: number } | null {
  const keys = Object.keys(actions);
  if (keys.length === 0) return null;

  const findMatch = (regex: RegExp) => keys.find((k) => regex.test(k));

  if (agent.spec.locomotion === 'swim' || agent.spec.locomotion === 'breach') {
    const swim = findMatch(/swim|armature/i) || keys[0];
    return { name: swim, scale: agent.state === 'breach' ? 1.45 : 0.85 + agent.speed * 0.08 };
  }
  if (agent.spec.locomotion === 'fly' || agent.spec.locomotion === 'insect') {
    if (agent.state === 'perched') {
      const rest = findMatch(/stand|idle|sitting1|sitting/i) || keys[0];
      return { name: rest, scale: 0.9 };
    }
    const fly = findMatch(/flying|fly|armatureaction/i) || keys[0];
    return { name: fly, scale: agent.state === 'takeoff' ? 1.45 : 1.05 };
  }

  if (agent.state === 'flee') {
    const run = findMatch(/gallop(?!_jump)|running|\brun\b|walk|snake_walk/i) || keys[0];
    return { name: run, scale: 1.2 };
  }
  if (agent.state === 'roam') {
    const walk = findMatch(/walk|snake_walk|running|\brun\b/i) || keys[0];
    return { name: walk, scale: 1.0 };
  }
  if (agent.state === 'eat') {
    const eat = findMatch(/eating|headlow|sitting\.000|idle_2|idle/i) || keys[0];
    return { name: eat, scale: 0.9 };
  }
  if (agent.state === 'alert') {
    const alert = findMatch(/guarding|idle_2|idle|basic|snake_idle/i) || keys[0];
    return { name: alert, scale: 1.1 };
  }
  const idle = findMatch(/^(?!.*headlow).*idle|stand|sitting|basic|frog_idle|snake_idle/i) || keys[0];
  return { name: idle, scale: 0.95 };
}

export const PlanetWildlifeRig: React.FC<Props> = ({
  quality,
  activeRegion,
  orbitGlobe,
  startLoading,
  paused = false,
  macroObstacles,
  liveStateRef,
  playerStateRef,
  nearestWildlifeDirRef,
  renderOriginRef,
  envSnapshotRef,
  onWildlifeSummary,
  onWildlifeAudioCue,
  onAnimalPrint,
}) => {
  const rootRef = useRef<THREE.Group>(null);
  const simRef = useRef<SphericalWildlifeSimulation>(new SphericalWildlifeSimulation());
  const templatesRef = useRef<Partial<Record<WildlifeAssetId, PreparedWildlifeTemplate>>>({});
  const loadingRef = useRef<Set<WildlifeAssetId>>(new Set());
  const variantMatCacheRef = useRef<Map<WildlifeSpeciesId, Map<string, THREE.Material>>>(new Map());
  const activeVisualsRef = useRef<Map<string, ActiveVisualAgent>>(new Map());
  const visualPoolRef = useRef<Map<WildlifeSpeciesId, ActiveVisualAgent[]>>(new Map());
  const obsCacheRef = useRef<{ dir: THREE.Vector3; obs: PlanetObstacle[] }>({ dir: new THREE.Vector3(), obs: [] });
  const audioCooldownRef = useRef(0);
  const summaryTimerRef = useRef(0.5);
  const clockRef = useRef(0);
  const activeIdsRef = useRef<Set<string>>(new Set());

  // Lazy staggered CC0 GLB loader (prioritizes active biome creatures immediately!)
  useEffect(() => {
    if (!startLoading) return;
    let cancelled = false;
    const loader = createConfiguredGltfLoader();

    const pri = REGION_PRIORITY_ASSETS[activeRegion] || [];
    const rest = ALL_ASSET_IDS.filter((id) => !pri.includes(id));

    const loadOneWildlife = async (id: WildlifeAssetId) => {
      if (templatesRef.current[id] || loadingRef.current.has(id)) return null;
      loadingRef.current.add(id);
      try {
        const gltf = await loader.loadAsync(WILDLIFE_ASSET_URLS[id]);
        if (cancelled) return null;
        const root = gltf.scene;
        if (gltf.animations.length > 0) {
          const m = new THREE.AnimationMixer(root);
          const idleClip = gltf.animations.find((a) => /idle|stand|flying|swim/i.test(a.name)) || gltf.animations[0];
          m.clipAction(idleClip).play();
          m.update(0.1);
        }
        const box = computeSkinnedBox(root);
        const size = box.getSize(new THREE.Vector3());
        const ctr = box.getCenter(new THREE.Vector3());
        templatesRef.current[id] = {
          assetId: id,
          scene: root,
          clips: gltf.animations,
          size,
          minY: Number.isFinite(box.min.y) ? box.min.y : 0,
          centerX: Number.isFinite(ctr.x) ? ctr.x : 0,
          centerZ: Number.isFinite(ctr.z) ? ctr.z : 0,
        };
        return id;
      } catch (err) {
        console.warn(`[Nylarion Wildlife] Failed loading ${id}:`, err);
        return null;
      } finally {
        loadingRef.current.delete(id);
      }
    };

    (async () => {
      const pendingPri = pri.filter((k) => !templatesRef.current[k]);
      await runStaggeredQueue<WildlifeAssetId, WildlifeAssetId>({
        items: pendingPri,
        concurrency: 1,
        yieldMs: 22,
        isAlive: () => !cancelled,
        loadItem: loadOneWildlife,
        onResult: () => {},
      });
      if (cancelled) return;
      const pendingRest = rest.filter((k) => !templatesRef.current[k]);
      await new Promise((r) => setTimeout(r, 1600));
      for (let i = 0; i < pendingRest.length; i++) {
        if (cancelled) break;
        await yieldToNextFrame(220);
        if (cancelled) break;
        await loadOneWildlife(pendingRest[i]);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeRegion, startLoading]);

  // Cleanup GPU objects on unmount
  useEffect(() => {
    const visuals = activeVisualsRef.current;
    const pool = visualPoolRef.current;
    const varCache = variantMatCacheRef.current;
    return () => {
      for (const v of visuals.values()) v.mixer?.stopAllAction();
      visuals.clear();
      for (const list of pool.values()) {
        for (const v of list) v.mixer?.stopAllAction();
      }
      pool.clear();
      for (const matMap of varCache.values()) {
        for (const mat of matMap.values()) mat.dispose();
      }
      varCache.clear();
    };
  }, []);

  const acquireVisualAgent = (agent: WildlifeAgent): ActiveVisualAgent | null => {
    const tpl = templatesRef.current[agent.spec.asset];
    if (!tpl) return null;

    let pooled = visualPoolRef.current.get(agent.speciesId);
    if (pooled && pooled.length > 0) {
      const reused = pooled.pop()!;
      reused.uid = agent.uid;
      reused.outer.visible = true;
      return reused;
    }

    const cloned = cloneSkinnedScene(tpl.scene);
    const varMats = getVariantMaterials(tpl.scene, agent.spec, variantMatCacheRef.current);
    const budget = WILDLIFE_QUALITY_BUDGETS[quality];
    const minShadowSize = quality === 'medium' ? 0.72 : 0.45;
    const cast =
      budget.castShadow &&
      agent.spec.locomotion !== 'insect' &&
      agent.spec.locomotion !== 'swim' &&
      agent.spec.targetSizeM >= minShadowSize;
    const recv = quality !== 'low';
    const meshes: THREE.Mesh[] = [];

    cloned.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = cast;
      m.receiveShadow = recv;
      m.frustumCulled = false;
      meshes.push(m);
      if (Array.isArray(m.material)) {
        m.material = m.material.map((om) => varMats.get(om.uuid) || om);
      } else if (m.material) {
        m.material = varMats.get(m.material.uuid) || m.material;
      }
    });

    let span = tpl.size.y;
    if (agent.spec.sizeAxis === 'z') span = tpl.size.z;
    else if (agent.spec.sizeAxis === 'max') span = Math.max(tpl.size.x, tpl.size.y, tpl.size.z);
    const sc = agent.spec.targetSizeM / Math.max(0.01, span);

    cloned.scale.setScalar(sc);
    cloned.position.set(-tpl.centerX * sc, -tpl.minY * sc, -tpl.centerZ * sc);

    const pivot = new THREE.Group();
    pivot.rotation.y = agent.spec.yawOffsetRad;
    pivot.add(cloned);

    const outer = new THREE.Group();
    outer.name = `Wildlife_${agent.speciesId}`;
    outer.add(pivot);

    let mixer: THREE.AnimationMixer | null = null;
    const actions: Record<string, THREE.AnimationAction> = {};
    if (tpl.clips.length > 0) {
      mixer = new THREE.AnimationMixer(cloned);
      for (const clip of tpl.clips) {
        actions[clip.name] = mixer.clipAction(clip);
      }
    }

    return {
      uid: agent.uid,
      speciesId: agent.speciesId,
      meshes,
      outer,
      pivot,
      model: cloned,
      mixer,
      actions,
      currentClipName: '',
      lodAccum: 0,
      printTimer: 0.2,
      sideToggle: 1,
    };
  };

  useFrame((state, rawDelta) => {
    const root = rootRef.current;
    if (!root) return;

    if (orbitGlobe) {
      root.visible = false;
      return;
    }
    root.visible = true;
    if (paused) return;

    const dt = Math.min(rawDelta, 0.08);
    clockRef.current += dt;
    audioCooldownRef.current = Math.max(0, audioCooldownRef.current - dt);

    const live = liveStateRef.current;
    const horseDir = live.dir;
    const playerLive = playerStateRef?.current;
    const onFoot = !live.mounted && !!playerLive;
    const focusDir = onFoot ? playerLive.dir : horseDir;
    const origin = renderOriginRef.current;
    const env = envSnapshotRef.current;

    // Refresh local obstacle spatial cache every ~55 m traveler shift
    if (
      obsCacheRef.current.obs.length === 0 ||
      obsCacheRef.current.dir.distanceTo(focusDir) > 55 / PLANET_SEA_RADIUS
    ) {
      const cells = getActivePropCells(focusDir, 155);
      const obs: PlanetObstacle[] = [];
      const cutoff = 230 / PLANET_SEA_RADIUS;
      for (let i = 0; i < macroObstacles.length; i++) {
        if (macroObstacles[i].dir.distanceTo(focusDir) < cutoff) obs.push(macroObstacles[i]);
      }
      for (const c of cells) {
        obs.push(...samplePropCellPlacements(c, 1.0).obstacles);
      }
      obsCacheRef.current = { dir: focusDir.clone(), obs };
    }

    // Step AI state machine (gentle stealth radius when exploring on foot vs galloping horseback)
    const simOut = simRef.current.step({
      dt,
      horseDir: focusDir,
      horseSpeed: onFoot ? playerLive.speed : live.speed,
      horseMounted: live.mounted,
      horseMovementState: onFoot ? playerLive.gait : live.movementState,
      horseSkidding: onFoot ? false : live.isSkidding,
      quality,
      localObstacles: obsCacheRef.current.obs,
      rainIntensity: env.rainIntensity,
      windStrength01: env.windStrength01,
      isNight: env.dayFactor < 0.35,
    });

    if (onWildlifeAudioCue && audioCooldownRef.current <= 0 && (simOut.alertedCall || simOut.wingFlap)) {
      audioCooldownRef.current = 1.9;
      onWildlifeAudioCue(simOut.alertedCall || 'bird', Boolean(simOut.wingFlap));
    }

    // Reconcile active agents with pooled Three.js skeleton visuals, frustum cull, and report nearest wildlife to horse
    const activeIds = activeIdsRef.current;
    activeIds.clear();
    const envBudget = WILDLIFE_QUALITY_BUDGETS[quality];
    const minShadowSize = quality === 'medium' ? 0.72 : 0.45;
    const allowCast = envBudget.castShadow;
    let bestWildChord = 28 / PLANET_SEA_RADIUS;
    let foundNearestWild = false;

    state.camera.updateMatrixWorld();
    _wProjScreen.multiplyMatrices(state.camera.projectionMatrix, state.camera.matrixWorldInverse);
    _wFrustum.setFromProjectionMatrix(_wProjScreen);

    for (const agent of simRef.current.getAgents()) {
      activeIds.add(agent.uid);
      if (nearestWildlifeDirRef && agent.spec.locomotion !== 'swim') {
        const chordToHorse = agent.dir.distanceTo(horseDir);
        if (chordToHorse > 2.2 / PLANET_SEA_RADIUS && chordToHorse < bestWildChord) {
          bestWildChord = chordToHorse;
          _nearestWildDir.copy(agent.dir);
          foundNearestWild = true;
        }
      }
      let vis = activeVisualsRef.current.get(agent.uid);
      if (!vis) {
        vis = acquireVisualAgent(agent) || undefined;
        if (!vis) continue;
        activeVisualsRef.current.set(agent.uid, vis);
        if (vis.outer.parent !== root) root.add(vis.outer);
      }

      const relX = agent.worldPos.x - origin.x;
      const relY = agent.worldPos.y - origin.y;
      const relZ = agent.worldPos.z - origin.z;
      const dSq = relX * relX + relY * relY + relZ * relZ;

      _wSphere.center.set(relX, relY, relZ);
      _wSphere.radius = Math.max(2.6, agent.spec.targetSizeM * 2.5);
      const inFrustum = dSq <= 10 * 10 || _wFrustum.intersectsSphere(_wSphere);

      if (!inFrustum) {
        vis.outer.visible = false;
        vis.lodAccum += dt;
        continue;
      }
      vis.outer.visible = true;

      // Position relative to Float64 floating origin
      vis.outer.position.set(relX, relY, relZ);

      // Update shadow flag cleanly (close large creatures only)
      const wantShadow =
        allowCast &&
        dSq <= 42 * 42 &&
        agent.spec.locomotion !== 'insect' &&
        agent.spec.locomotion !== 'swim' &&
        agent.spec.targetSizeM >= minShadowSize;
      for (let mi = 0; mi < vis.meshes.length; mi++) {
        if (vis.meshes[mi].castShadow !== wantShadow) {
          vis.meshes[mi].castShadow = wantShadow;
        }
      }

      // Orient tangent basis to sphere curvature & slope
      _by.copy(agent.surfaceNormal).normalize();
      _bz.copy(agent.forwardTangent).addScaledVector(_by, -agent.forwardTangent.dot(_by));
      if (_bz.lengthSq() > 1e-6) _bz.normalize();
      else _bz.set(0, 0, 1);
      _bx.crossVectors(_by, _bz).normalize();
      _bz.crossVectors(_bx, _by).normalize();
      _mat.makeBasis(_bx, _by, _bz);
      _targetQ.setFromRotationMatrix(_mat);
      if (Math.abs(agent.bankAngle) > 0.004) {
        _bankQ.setFromAxisAngle(_bz, agent.bankAngle);
        _targetQ.premultiply(_bankQ);
      }
      vis.outer.quaternion.slerp(_targetQ, Math.min(1, dt * 10));

      // Animation update (clean distance LOD throttling beyond 38 m / 75 m)
      if (vis.mixer) {
        const nextClip = resolveDesiredClipName(vis.actions, agent);
        if (nextClip && nextClip.name !== vis.currentClipName) {
          const prev = vis.actions[vis.currentClipName];
          const next = vis.actions[nextClip.name];
          if (next) {
            if (prev && prev !== next) prev.fadeOut(0.22);
            next.reset().setEffectiveTimeScale(nextClip.scale).setEffectiveWeight(1).fadeIn(0.22).play();
            vis.currentClipName = nextClip.name;
          }
        } else if (nextClip && vis.actions[nextClip.name]) {
          vis.actions[nextClip.name].timeScale = nextClip.scale;
        }
        if (dSq <= 38 * 38) {
          vis.mixer.update(dt + vis.lodAccum);
          vis.lodAccum = 0;
        } else {
          vis.lodAccum += dt;
          const interval = dSq > 78 * 78 ? 0.14 : 0.085;
          if (vis.lodAccum >= interval) {
            vis.mixer.update(vis.lodAccum);
            vis.lodAccum = 0;
          }
        }
      } else {
        // Organic procedural stride/wing/waddle animation for unclipped CC0 skeletons (bear, penguin, lynx, owl)
        const moveRatio = THREE.MathUtils.clamp(agent.speed / Math.max(0.5, agent.spec.cruiseSpeed), 0, 2);
        const gaitFreq = agent.spec.locomotion === 'fly' ? 11.0 : agent.spec.id === 'antarctic_penguin' ? 8.5 : 6.2;
        const cycle = clockRef.current * gaitFreq + agent.phase;
        if (agent.spec.locomotion === 'fly') {
          vis.pivot.position.y = Math.sin(cycle) * 0.08;
          vis.pivot.rotation.z = Math.sin(cycle * 0.5) * 0.14;
        } else if (moveRatio > 0.08) {
          vis.pivot.position.y = Math.abs(Math.sin(cycle)) * 0.055 * moveRatio;
          vis.pivot.rotation.z = Math.sin(cycle) * 0.075 * moveRatio;
          vis.pivot.rotation.x = Math.cos(cycle) * 0.04 * moveRatio;
        } else {
          vis.pivot.position.y = Math.sin(clockRef.current * 2.1 + agent.phase) * 0.015;
          vis.pivot.rotation.z = 0;
          vis.pivot.rotation.x = 0;
        }
      }

      // Emit snow/sand prints for moving terrestrial mammals (`> 0.6 m/s`) within close camera range (`< 65 m`)
      if (onAnimalPrint && agent.spec.locomotion === 'ground' && agent.speed > 0.6 && agent.lodIntervalScale > 0.6) {
        vis.printTimer -= dt;
        if (vis.printTimer <= 0) {
          vis.printTimer = agent.state === 'flee' ? 0.24 : 0.42;
          vis.sideToggle *= -1;
          _tmpV.copy(agent.dir).addScaledVector(_bx, (vis.sideToggle * 0.14) / PLANET_SEA_RADIUS).normalize();
          onAnimalPrint(_tmpV, _bz, _by, THREE.MathUtils.clamp(agent.spec.targetSizeM * 0.42, 0.25, 0.85));
        }
      }
    }

    if (nearestWildlifeDirRef) {
      nearestWildlifeDirRef.current = foundNearestWild ? _nearestWildDir : null;
    }

    // Recycle despawned visuals back into pool cleanly
    for (const [uid, vis] of activeVisualsRef.current.entries()) {
      if (!activeIds.has(uid)) {
        vis.outer.visible = false;
        vis.mixer?.stopAllAction();
        vis.currentClipName = '';
        activeVisualsRef.current.delete(uid);
        let list = visualPoolRef.current.get(vis.speciesId);
        if (!list) {
          list = [];
          visualPoolRef.current.set(vis.speciesId, list);
        }
        list.push(vis);
      }
    }

    summaryTimerRef.current += Math.min(rawDelta, 0.35);
    if (onWildlifeSummary && summaryTimerRef.current >= 0.45) {
      summaryTimerRef.current = 0;
      onWildlifeSummary(simRef.current.getSummary());
    }
  });

  return <group ref={rootRef} name="SphericalPlanetWildlifeRoot" />;
};
