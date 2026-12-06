import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { GraphicsQuality } from '../../types/studio';
import type { PlanetEnvironmentSnapshot } from './planetEnvironment';
import { cubeFaceUvToSphereDir, PLANET_SEA_RADIUS, samplePlanetSurface } from './planetMath';
import { PLANET_QUALITY_PROFILES } from './planetQuality';
import { evaluateQuadtreeLeaves, type QuadtreeNodeSpec } from './planetQuadtree';

interface Props {
  quality: GraphicsQuality;
  orbitGlobe: boolean;
  renderOriginRef: React.MutableRefObject<THREE.Vector3>;
  camWorld64Ref: React.MutableRefObject<THREE.Vector3>;
  paused?: boolean;
  sunDirWorldRef: React.MutableRefObject<THREE.Vector3>;
  envSnapshotRef: React.MutableRefObject<PlanetEnvironmentSnapshot>;
}

const cachedOceanIndices = new Map<number, Uint16Array>();
function getOceanIndexTemplate(seg: number): Uint16Array {
  let arr = cachedOceanIndices.get(seg);
  if (arr) return arr;
  const out: number[] = [];
  for (let iy = 0; iy < seg; iy++) {
    for (let ix = 0; ix < seg; ix++) {
      const a = iy * (seg + 1) + ix;
      const b = a + 1;
      const c = (iy + 1) * (seg + 1) + ix;
      const d = c + 1;
      out.push(a, b, c, b, d, c);
    }
  }
  arr = new Uint16Array(out);
  cachedOceanIndices.set(seg, arr);
  return arr;
}

const OCEAN_VERTEX_SHADER = `
  attribute float aWaterDepth;
  attribute vec3 aSphereDir;
  attribute vec3 aSeaPosLocal;
  uniform float uTime;
  uniform float uWindStrength;
  varying vec3 vCamRelPosW;
  varying vec3 vDirW;
  varying float vDepthW;
  varying float vWaveH;

  void main() {
    vec3 dir = normalize(aSphereDir);
    float deepMask = smoothstep(0.0, 4.5, max(0.0, aWaterDepth));

    // Seamless 3D spherical swells calibrated to 10,000 m sphere + wind-driven storm chop
    float stormAmp = 0.85 + uWindStrength * 0.95;
    float spd = 1.0 + uWindStrength * 0.55;
    float w1 = sin(dot(dir, vec3(0.72, 0.28, 0.63)) * 1450.0 + uTime * 1.45 * spd);
    float w2 = cos(dot(dir, vec3(-0.54, 0.61, 0.58)) * 2100.0 - uTime * 1.85 * spd);
    float w3 = sin(dot(dir, vec3(0.18, -0.78, 0.60)) * 3200.0 + uTime * 2.25 * spd);
    float wave = (w1 * 0.22 + w2 * 0.14 + w3 * 0.08) * stormAmp * (0.18 + 0.82 * deepMask);

    vec3 displacedLocal = aSeaPosLocal + dir * wave;
    vec4 viewRel = modelMatrix * vec4(displacedLocal, 1.0);
    vCamRelPosW = viewRel.xyz;
    vDirW = dir;
    vDepthW = aWaterDepth;
    vWaveH = wave;

    gl_Position = projectionMatrix * viewMatrix * viewRel;
  }
`;

const OCEAN_FRAGMENT_SHADER = `
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform float uSimpleOcean;
  uniform vec3 uSkyColor;
  uniform vec3 uSunColor;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform float uDayFactor;
  uniform float uWindStrength;
  varying vec3 vCamRelPosW;
  varying vec3 vDirW;
  varying float vDepthW;
  varying float vWaveH;

  void main() {
    if (vDepthW < -0.15) discard;

    vec3 radial = normalize(vDirW);
    vec3 toCam = cameraPosition - vCamRelPosW;
    float camDist = length(toCam);
    vec3 viewDir = toCam / max(0.0001, camDist);

    vec3 surfN = radial;
    float rA = 0.0;
    if (uSimpleOcean < 0.5) {
      rA = sin(dot(radial, vec3(0.80, -0.35, 0.48)) * 16500.0 + uTime * (2.2 + uWindStrength));
      float rB = cos(dot(radial, vec3(-0.40, 0.72, 0.56)) * 21500.0 - uTime * (2.7 + uWindStrength));
      float ripAmp = 1.0 + uWindStrength * 0.65;
      surfN = normalize(radial + vec3(rA * 0.045 * ripAmp, rB * 0.04 * ripAmp, (rA - rB) * 0.035 * ripAmp));
    }

    float depth = max(0.0, vDepthW);
    vec3 abyssCol = mix(vec3(0.008, 0.025, 0.075), vec3(0.022, 0.095, 0.24), uDayFactor);
    vec3 midSeaCol = mix(vec3(0.015, 0.065, 0.14), vec3(0.045, 0.24, 0.44), uDayFactor);
    vec3 coralShallowCol = mix(vec3(0.03, 0.14, 0.22), vec3(0.09, 0.54, 0.66), uDayFactor);

    float shallowT = (1.0 - smoothstep(0.25, 6.5, depth)) * 0.82;
    float midT = 1.0 - smoothstep(4.5, 42.0, depth);
    vec3 waterCol = mix(abyssCol, midSeaCol, midT);
    waterCol = mix(waterCol, coralShallowCol, shallowT);

    // Dual-layer animated sunlight caustics across shallow reefs & sandy coastlines
    if (uSimpleOcean < 0.5 && depth < 5.5 && depth > 0.02 && uDayFactor > 0.08 && camDist < 190.0) {
      float cMask = (1.0 - smoothstep(0.45, 5.5, depth)) * smoothstep(0.02, 0.35, depth) * (1.0 - smoothstep(110.0, 190.0, camDist));
      float ca1 = sin(dot(radial, vec3(0.84, 0.38, -0.39)) * 22000.0 + uTime * 2.1 + rA * 1.1);
      float ca2 = sin(dot(radial, vec3(-0.32, 0.78, 0.54)) * 27000.0 - uTime * 2.5);
      float causticNet = smoothstep(0.55, 0.98, abs(ca1 * ca2) + 0.15 * max(0.0, ca1 + ca2));
      waterCol += uSunColor * (causticNet * cMask * uDayFactor * vec3(0.32, 0.42, 0.38));
    }

    float fresnel = pow(max(0.0, 1.0 - max(0.0, dot(viewDir, surfN))), 3.2);
    vec3 skyReflect = mix(vec3(0.08, 0.18, 0.34), uSkyColor * 1.15, 0.78);
    waterCol = mix(waterCol, skyReflect, fresnel * 0.58);

    vec3 sunD = normalize(uSunDir);
    vec3 halfV = normalize(sunD + viewDir);
    float spec = pow(max(0.0, dot(surfN, halfV)), 88.0);
    // Backlit turquoise-emerald wave crest subsurface scatter (SSS) + specular glint
    float crestBand = smoothstep(0.04, 0.36, vWaveH);
    float sssForward = pow(max(0.0, dot(viewDir, -sunD)), 2.0);
    vec3 waveSss = vec3(0.10, 0.78, 0.68) * crestBand * (0.12 + sssForward * 0.42) * uDayFactor;
    float crestGlint = smoothstep(0.16, 0.42, vWaveH) * (0.14 + uWindStrength * 0.14);
    waterCol += waveSss + uSunColor * (spec * (0.55 + 0.72 * uDayFactor) + crestGlint);

    // Cellular broken shoreline wash foam
    float foamCell = sin(dot(radial, vec3(0.65, -0.45, 0.61)) * 18500.0 + uTime * 1.4) * cos(dot(radial, vec3(-0.55, 0.68, 0.49)) * 21000.0 - uTime * 1.7);
    float foamPulse = clamp(0.48 + 0.40 * sin(depth * 7.5 - uTime * (2.9 + uWindStrength) + rA * 1.4) + foamCell * 0.24, 0.0, 1.0);
    float shoreFoam = (1.0 - smoothstep(0.04, 1.25, depth)) * (0.35 + 0.65 * foamPulse);
    vec3 foamCol = mix(vec3(0.45, 0.58, 0.75), vec3(0.92, 0.97, 1.0), uDayFactor);
    waterCol = mix(waterCol, foamCol, clamp(shoreFoam * 0.84, 0.0, 0.90));

    if (uFogDensity > 0.00001) {
      float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * camDist * camDist);
      waterCol = mix(waterCol, uFogColor, clamp(fogFactor, 0.0, 1.0));
    }

    float alpha = clamp(0.62 + smoothstep(0.0, 7.5, depth) * 0.34 + shoreFoam * 0.2, 0.54, 0.96);
    gl_FragColor = vec4(waterCol, alpha);
  }
`;

interface BuiltOceanTile {
  key: string;
  geometry: THREE.BufferGeometry;
  tileCenterSea: THREE.Vector3;
}

function buildQuadtreeOceanTileGeometry(node: QuadtreeNodeSpec, seg: number): BuiltOceanTile | null {
  const count = (seg + 1) * (seg + 1);
  const positions = new Float32Array(count * 3);
  const seaPosLocal = new Float32Array(count * 3);
  const sphereDirs = new Float32Array(count * 3);
  const depthArr = new Float32Array(count);

  const cx = node.tileCenterSea.x;
  const cy = node.tileCenterSea.y;
  const cz = node.tileCenterSea.z;

  let maxDepth = -999;
  let ptr = 0;
  for (let iy = 0; iy <= seg; iy++) {
    const v = node.v0 + (iy / seg) * (node.v1 - node.v0);
    for (let ix = 0; ix <= seg; ix++) {
      const u = node.u0 + (ix / seg) * (node.u1 - node.u0);
      const [dx, dy, dz] = cubeFaceUvToSphereDir(node.face, u, v);
      const surf = samplePlanetSurface(dx, dy, dz);
      const d = PLANET_SEA_RADIUS - surf.radius;
      if (d > maxDepth) maxDepth = d;

      const sx = dx * PLANET_SEA_RADIUS - cx;
      const sy = dy * PLANET_SEA_RADIUS - cy;
      const sz = dz * PLANET_SEA_RADIUS - cz;

      const p3 = ptr * 3;
      positions[p3] = sx;
      positions[p3 + 1] = sy;
      positions[p3 + 2] = sz;
      seaPosLocal[p3] = sx;
      seaPosLocal[p3 + 1] = sy;
      seaPosLocal[p3 + 2] = sz;
      sphereDirs[p3] = dx;
      sphereDirs[p3 + 1] = dy;
      sphereDirs[p3 + 2] = dz;
      depthArr[ptr] = d;
      ptr++;
    }
  }

  // Strictly dry inland tiles (no vertex anywhere near sea/oasis depth) skip cleanly
  if (maxDepth < -2.5) return null;

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aSeaPosLocal', new THREE.BufferAttribute(seaPosLocal, 3));
  geo.setAttribute('aSphereDir', new THREE.BufferAttribute(sphereDirs, 3));
  geo.setAttribute('aWaterDepth', new THREE.BufferAttribute(depthArr, 1));
  geo.setIndex(new THREE.BufferAttribute(getOceanIndexTemplate(seg), 1));
  geo.computeBoundingSphere();
  if (geo.boundingSphere) geo.boundingSphere.radius += 120;

  return {
    key: node.key,
    geometry: geo,
    tileCenterSea: node.tileCenterSea,
  };
}

export const SphericalOceanMesh: React.FC<Props> = ({
  quality,
  orbitGlobe,
  renderOriginRef,
  camWorld64Ref,
  paused = false,
  sunDirWorldRef,
  envSnapshotRef,
}) => {
  const prof = PLANET_QUALITY_PROFILES[quality];
  const timeUniform = useMemo(() => ({ value: 0 }), []);
  const sunUniform = useMemo(() => ({ value: new THREE.Vector3(0.4, 0.7, 0.6).normalize() }), []);
  const simpleUniform = useMemo(() => ({ value: 0 }), []);
  const skyUniform = useMemo(() => ({ value: new THREE.Color('#6ba6d8') }), []);
  const sunColorUniform = useMemo(() => ({ value: new THREE.Color('#fff4d8') }), []);
  const fogColorUniform = useMemo(() => ({ value: new THREE.Color('#4f7ea6') }), []);
  const fogDensityUniform = useMemo(() => ({ value: 0.00038 }), []);
  const dayFactorUniform = useMemo(() => ({ value: 1 }), []);
  const windStrengthUniform = useMemo(() => ({ value: 0.25 }), []);

  useEffect(() => {
    simpleUniform.value = prof.oceanSimpleShading || orbitGlobe ? 1 : 0;
  }, [prof.oceanSimpleShading, orbitGlobe, simpleUniform]);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: timeUniform,
          uSunDir: sunUniform,
          uSimpleOcean: simpleUniform,
          uSkyColor: skyUniform,
          uSunColor: sunColorUniform,
          uFogColor: fogColorUniform,
          uFogDensity: fogDensityUniform,
          uDayFactor: dayFactorUniform,
          uWindStrength: windStrengthUniform,
        },
        vertexShader: OCEAN_VERTEX_SHADER,
        fragmentShader: OCEAN_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
      }),
    [
      timeUniform,
      sunUniform,
      simpleUniform,
      skyUniform,
      sunColorUniform,
      fogColorUniform,
      fogDensityUniform,
      dayFactorUniform,
      windStrengthUniform,
    ]
  );

  const cacheRef = useRef<Map<string, BuiltOceanTile | null>>(new Map());
  const builtSegRef = useRef<number>(prof.oceanSeg);
  const meshRefs = useRef<Map<string, THREE.Mesh>>(new Map());
  const [activeTiles, setActiveTiles] = useState<BuiltOceanTile[]>([]);
  const keySigRef = useRef('');
  const evalTimerRef = useRef(0.2);
  const lastEvalCamRef = useRef(new THREE.Vector3(0, 0, 0));
  const lastPosOriginRef = useRef(new THREE.Vector3(Infinity, Infinity, Infinity));
  const lastPosTilesRef = useRef<BuiltOceanTile[] | null>(null);

  useEffect(() => {
    if (builtSegRef.current !== prof.oceanSeg) {
      builtSegRef.current = prof.oceanSeg;
      cacheRef.current.forEach((v) => v?.geometry.dispose());
      cacheRef.current.clear();
      keySigRef.current = '';
      setActiveTiles([]);
    }
  }, [prof.oceanSeg]);

  useEffect(() => {
    const cache = cacheRef.current;
    return () => {
      cache.forEach((v) => v?.geometry.dispose());
      cache.clear();
      material.dispose();
    };
  }, [material]);

  useFrame((_, rawDelta) => {
    if (!paused) {
      timeUniform.value += Math.min(rawDelta, 0.05);
    }
    const env = envSnapshotRef.current;
    sunUniform.value.copy(orbitGlobe ? env.planetSunDir : sunDirWorldRef.current).normalize();
    skyUniform.value.copy(env.skyHorizonColor);
    sunColorUniform.value.copy(env.sunDiscColor);
    fogColorUniform.value.copy(env.fogColor);
    fogDensityUniform.value = orbitGlobe ? 0 : env.fogDensity;
    dayFactorUniform.value = orbitGlobe ? 0.92 : env.dayFactor;
    windStrengthUniform.value = orbitGlobe ? 0.25 : env.windStrength01;

    const dt = Math.min(rawDelta, 0.08);
    evalTimerRef.current += dt;
    const cam64 = camWorld64Ref.current;
    const origin = renderOriginRef.current;
    const camDistSq = cam64.distanceToSquared(lastEvalCamRef.current);
    const movedLarge = camDistSq > 250 * 250;

    if (activeTiles.length === 0 || movedLarge || (evalTimerRef.current >= 0.16 && camDistSq > 36)) {
      evalTimerRef.current = 0;
      lastEvalCamRef.current.copy(cam64);
      const seg = prof.oceanSeg;
      const minLevel = 1;
      const nodes = evaluateQuadtreeLeaves({
        camWorld64: cam64,
        orbitGlobe,
        minLevel,
        maxLevel: prof.oceanMaxLevel,
        splitMultiplier: 2.45,
        maxLeaves: orbitGlobe ? prof.oceanOrbitMaxLeaves : prof.oceanMaxLeaves,
      });

      let buildsRemaining = activeTiles.length === 0 || movedLarge ? 110 : prof.oceanBuildsPerFrame;
      const nextTiles: BuiltOceanTile[] = [];
      const neededKeys = new Set<string>();

      for (const n of nodes) {
        let built = cacheRef.current.get(n.key);
        if (built === undefined && (buildsRemaining > 0 || n.level <= minLevel)) {
          built = buildQuadtreeOceanTileGeometry(n, seg);
          cacheRef.current.set(n.key, built);
          if (n.level > minLevel) buildsRemaining--;
        }
        if (built) {
          if (!neededKeys.has(built.key)) {
            nextTiles.push(built);
            neededKeys.add(built.key);
          }
        } else if (built === undefined) {
          let fl = n.level - 1;
          let fx = n.ix >> 1;
          let fy = n.iy >> 1;
          while (fl >= minLevel) {
            const ak = `${n.face}_${fl}_${fx}_${fy}`;
            const cachedAncestor = cacheRef.current.get(ak);
            if (cachedAncestor !== undefined) {
              if (cachedAncestor && !neededKeys.has(cachedAncestor.key)) {
                nextTiles.push(cachedAncestor);
                neededKeys.add(cachedAncestor.key);
              }
              break;
            }
            fl--;
            fx >>= 1;
            fy >>= 1;
          }
        }
      }

      if (cacheRef.current.size > prof.oceanCacheMax) {
        for (const [k, v] of cacheRef.current.entries()) {
          if (!neededKeys.has(k)) {
            v?.geometry.dispose();
            cacheRef.current.delete(k);
            if (cacheRef.current.size <= prof.oceanCacheKeep) break;
          }
        }
      }

      const sig = Array.from(neededKeys).sort().join('|');
      if (sig !== keySigRef.current) {
        keySigRef.current = sig;
        setActiveTiles(nextTiles);
      }
    }

    if (
      lastPosTilesRef.current !== activeTiles ||
      origin.distanceToSquared(lastPosOriginRef.current) > 1e-6
    ) {
      lastPosTilesRef.current = activeTiles;
      lastPosOriginRef.current.copy(origin);
      for (let i = 0; i < activeTiles.length; i++) {
        const tile = activeTiles[i];
        const m = meshRefs.current.get(tile.key);
        if (m) {
          m.position.set(
            tile.tileCenterSea.x - origin.x,
            tile.tileCenterSea.y - origin.y,
            tile.tileCenterSea.z - origin.z
          );
          m.matrixAutoUpdate = false;
          m.updateMatrix();
        }
      }
    }
  });

  return (
    <group name="SphericalPlanetaryOceanQuadtree">
      {activeTiles.map((tile) => (
        <mesh
          key={tile.key}
          ref={(el) => {
            if (el) meshRefs.current.set(tile.key, el);
            else meshRefs.current.delete(tile.key);
          }}
          geometry={tile.geometry}
          material={material}
          renderOrder={2}
          frustumCulled={true}
        />
      ))}
    </group>
  );
};
