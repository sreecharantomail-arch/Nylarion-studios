import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { GraphicsQuality } from '../../types/studio';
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
  varying vec3 vCamRelPosW;
  varying vec3 vDirW;
  varying float vDepthW;
  varying float vWaveH;

  void main() {
    vec3 dir = normalize(aSphereDir);
    float deepMask = smoothstep(0.0, 4.5, max(0.0, aWaterDepth));

    // Seamless 3D spherical swells calibrated to 10,000 m sphere (~22m - 48m wavelengths)
    float w1 = sin(dot(dir, vec3(0.72, 0.28, 0.63)) * 1450.0 + uTime * 1.45);
    float w2 = cos(dot(dir, vec3(-0.54, 0.61, 0.58)) * 2100.0 - uTime * 1.85);
    float w3 = sin(dot(dir, vec3(0.18, -0.78, 0.60)) * 3200.0 + uTime * 2.25);
    float wave = (w1 * 0.22 + w2 * 0.14 + w3 * 0.08) * (0.18 + 0.82 * deepMask);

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
  varying vec3 vCamRelPosW;
  varying vec3 vDirW;
  varying float vDepthW;
  varying float vWaveH;

  void main() {
    if (vDepthW < -0.15) discard;

    vec3 radial = normalize(vDirW);
    vec3 viewDir = normalize(cameraPosition - vCamRelPosW);

    vec3 surfN = radial;
    float rA = 0.0;
    if (uSimpleOcean < 0.5) {
      // High-frequency crisp sunlit wave ripples (unit-sphere seam/pole free)
      rA = sin(dot(radial, vec3(0.80, -0.35, 0.48)) * 16500.0 + uTime * 2.2);
      float rB = cos(dot(radial, vec3(-0.40, 0.72, 0.56)) * 21500.0 - uTime * 2.7);
      surfN = normalize(radial + vec3(rA * 0.045, rB * 0.04, (rA - rB) * 0.035));
    }

    float depth = max(0.0, vDepthW);
    vec3 abyssCol = vec3(0.022, 0.095, 0.24);
    vec3 midSeaCol = vec3(0.045, 0.24, 0.44);
    vec3 coralShallowCol = vec3(0.09, 0.54, 0.66);

    float shallowT = (1.0 - smoothstep(0.25, 6.5, depth)) * 0.82;
    float midT = 1.0 - smoothstep(4.5, 42.0, depth);
    vec3 waterCol = mix(abyssCol, midSeaCol, midT);
    waterCol = mix(waterCol, coralShallowCol, shallowT);

    float fresnel = pow(1.0 - max(0.0, dot(viewDir, surfN)), 3.2);
    vec3 skyReflect = vec3(0.28, 0.62, 0.92);
    waterCol = mix(waterCol, skyReflect, fresnel * 0.52);

    vec3 sunD = normalize(uSunDir);
    vec3 halfV = normalize(sunD + viewDir);
    float spec = pow(max(0.0, dot(surfN, halfV)), 96.0);
    float crestGlint = smoothstep(0.16, 0.36, vWaveH) * 0.14;
    waterCol += vec3(1.0, 0.95, 0.82) * (spec * 1.15 + crestGlint);

    float foamPulse = 0.5 + 0.5 * sin(depth * 7.5 - uTime * 2.9 + rA * 1.4);
    float shoreFoam = (1.0 - smoothstep(0.04, 1.15, depth)) * (0.4 + 0.6 * foamPulse);
    waterCol = mix(waterCol, vec3(0.90, 0.97, 1.0), clamp(shoreFoam * 0.82, 0.0, 0.88));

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
}) => {
  const prof = PLANET_QUALITY_PROFILES[quality];
  const timeUniform = useMemo(() => ({ value: 0 }), []);
  const sunUniform = useMemo(() => ({ value: new THREE.Vector3(0.4, 0.7, 0.6).normalize() }), []);
  const simpleUniform = useMemo(() => ({ value: 0 }), []);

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
        },
        vertexShader: OCEAN_VERTEX_SHADER,
        fragmentShader: OCEAN_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
      }),
    [timeUniform, sunUniform, simpleUniform]
  );

  const cacheRef = useRef<Map<string, BuiltOceanTile | null>>(new Map());
  const builtSegRef = useRef<number>(prof.oceanSeg);
  const meshRefs = useRef<Map<string, THREE.Mesh>>(new Map());
  const [activeTiles, setActiveTiles] = useState<BuiltOceanTile[]>([]);
  const keySigRef = useRef('');
  const evalTimerRef = useRef(0.2);
  const lastEvalCamRef = useRef(new THREE.Vector3(0, 0, 0));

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
    sunUniform.value.copy(sunDirWorldRef.current).normalize();

    const dt = Math.min(rawDelta, 0.08);
    evalTimerRef.current += dt;
    const cam64 = camWorld64Ref.current;
    const origin = renderOriginRef.current;
    const movedLarge = cam64.distanceToSquared(lastEvalCamRef.current) > 250 * 250;

    if (evalTimerRef.current >= 0.11 || activeTiles.length === 0 || movedLarge) {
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

    for (const tile of activeTiles) {
      const m = meshRefs.current.get(tile.key);
      if (m) {
        m.position.set(
          tile.tileCenterSea.x - origin.x,
          tile.tileCenterSea.y - origin.y,
          tile.tileCenterSea.z - origin.z
        );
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
          frustumCulled={false}
        />
      ))}
    </group>
  );
};
