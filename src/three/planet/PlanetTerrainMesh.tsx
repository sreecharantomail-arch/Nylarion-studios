import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { GraphicsQuality } from '../../types/studio';
import type { PlanetEnvironmentSnapshot } from './planetEnvironment';
import {
  cubeFaceUvToSphereDir,
  PLANET_SEA_RADIUS,
  samplePlanetSurface,
} from './planetMath';
import { PLANET_QUALITY_PROFILES } from './planetQuality';
import { disposeTerrainNrArrayTexture, loadTerrainNrArrayTexture } from './loadTerrainNrArray';
import { evaluateQuadtreeLeaves, type QuadtreeNodeSpec } from './planetQuadtree';

interface Props {
  quality: GraphicsQuality;
  orbitGlobe: boolean;
  renderOriginRef: React.MutableRefObject<THREE.Vector3>;
  camWorld64Ref: React.MutableRefObject<THREE.Vector3>;
  envSnapshotRef: React.MutableRefObject<PlanetEnvironmentSnapshot>;
}

const PERIOD_M = 50.0;  // Common period where scale * 50 is exact integer (0.04->2, 0.06->3, 0.08->4, 0.10->5, 0.14->7)

const cachedTerrainIndices = new Map<number, Uint16Array>();
function getTerrainIndexTemplate(seg: number): Uint16Array {
  let arr = cachedTerrainIndices.get(seg);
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
  let skirtPtr = (seg + 1) * (seg + 1);
  const addSkirtIdx = (edgeStart: number, step: number, reverse: boolean) => {
    const startIdx = skirtPtr;
    skirtPtr += seg + 1;
    for (let i = 0; i < seg; i++) {
      const a = edgeStart + i * step;
      const b = edgeStart + (i + 1) * step;
      const sa = startIdx + i;
      const sb = sa + 1;
      if (reverse) out.push(a, sa, b, b, sa, sb);
      else out.push(a, b, sa, b, sb, sa);
    }
  };
  const stride = seg + 1;
  addSkirtIdx(0, 1, false);                  // bottom
  addSkirtIdx(seg, stride, false);           // right
  addSkirtIdx(seg * stride, 1, true);        // top
  addSkirtIdx(0, stride, true);              // left
  arr = new Uint16Array(out);
  cachedTerrainIndices.set(seg, arr);
  return arr;
}

function loadPlanetTex(url: string, anisotropy = 2): THREE.Texture {
  const tex = new THREE.TextureLoader().load(url);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

interface BuiltTerrainTile {
  key: string;
  geometry: THREE.BufferGeometry;
  tileCenterSea: THREE.Vector3;
}

function floorMultiple(val: number, period: number): number {
  return Math.floor(val / period) * period;
}

function buildQuadtreeTerrainTileGeometry(node: QuadtreeNodeSpec, seg: number): BuiltTerrainTile {
  const gridVerts = (seg + 1) * (seg + 1);
  const skirtVerts = (seg + 1) * 4;
  const totalVerts = gridVerts + skirtVerts;

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const triPos = new Float32Array(totalVerts * 3);
  const sphereDirs = new Float32Array(totalVerts * 3);
  const elevM = new Float32Array(totalVerts);
  const biomeA = new Float32Array(totalVerts * 4);
  const biomeB = new Float32Array(totalVerts * 4);

  const cx = node.tileCenterSea.x;
  const cy = node.tileCenterSea.y;
  const cz = node.tileCenterSea.z;
  const oxFloor = floorMultiple(cx, PERIOD_M);
  const oyFloor = floorMultiple(cy, PERIOD_M);
  const ozFloor = floorMultiple(cz, PERIOD_M);

  // Sample extended (seg+3)x(seg+3) grid once so central-difference normals skip 3x redundant JS noise calls
  const extDim = seg + 3;
  const extWX = new Float64Array(extDim * extDim);
  const extWY = new Float64Array(extDim * extDim);
  const extWZ = new Float64Array(extDim * extDim);
  const extDirX = new Float64Array(extDim * extDim);
  const extDirY = new Float64Array(extDim * extDim);
  const extDirZ = new Float64Array(extDim * extDim);

  const du = (node.u1 - node.u0) / seg;
  const dv = (node.v1 - node.v0) / seg;

  let ptr = 0;
  for (let gy = -1; gy <= seg + 1; gy++) {
    const v = node.v0 + gy * dv;
    for (let gx = -1; gx <= seg + 1; gx++) {
      const u = node.u0 + gx * du;
      const [dx, dy, dz] = cubeFaceUvToSphereDir(node.face, u, v);
      const surf = samplePlanetSurface(dx, dy, dz);
      const wx = dx * surf.radius;
      const wy = dy * surf.radius;
      const wz = dz * surf.radius;
      const ei = (gy + 1) * extDim + (gx + 1);
      extWX[ei] = wx;
      extWY[ei] = wy;
      extWZ[ei] = wz;
      extDirX[ei] = dx;
      extDirY[ei] = dy;
      extDirZ[ei] = dz;

      if (gx >= 0 && gx <= seg && gy >= 0 && gy <= seg) {
        const p3 = ptr * 3;
        positions[p3] = wx - cx;
        positions[p3 + 1] = wy - cy;
        positions[p3 + 2] = wz - cz;
        triPos[p3] = wx - oxFloor;
        triPos[p3 + 1] = wy - oyFloor;
        triPos[p3 + 2] = wz - ozFloor;
        sphereDirs[p3] = dx;
        sphereDirs[p3 + 1] = dy;
        sphereDirs[p3 + 2] = dz;
        elevM[ptr] = surf.height;

        const p4 = ptr * 4;
        biomeA[p4] = surf.biomes.forest;
        biomeA[p4 + 1] = surf.biomes.desert;
        biomeA[p4 + 2] = surf.biomes.frozen;
        biomeA[p4 + 3] = surf.biomes.oceanSeabed;
        biomeB[p4] = surf.biomes.mountainRock;
        biomeB[p4 + 1] = surf.biomes.beachSand;
        biomeB[p4 + 2] = surf.biomes.coralShoal;
        biomeB[p4 + 3] = surf.frozenLakeMask;
        ptr++;
      }
    }
  }

  // Analytical central-difference normals across interior grid from shared samples
  ptr = 0;
  for (let iy = 0; iy <= seg; iy++) {
    for (let ix = 0; ix <= seg; ix++) {
      const gx = ix + 1;
      const gy = iy + 1;
      const l = gy * extDim + (gx - 1);
      const r = gy * extDim + (gx + 1);
      const d = (gy - 1) * extDim + gx;
      const u = (gy + 1) * extDim + gx;
      const e1x = extWX[r] - extWX[l], e1y = extWY[r] - extWY[l], e1z = extWZ[r] - extWZ[l];
      const e2x = extWX[u] - extWX[d], e2y = extWY[u] - extWY[d], e2z = extWZ[u] - extWZ[d];
      let nx = e1y * e2z - e1z * e2y;
      let ny = e1z * e2x - e1x * e2z;
      let nz = e1x * e2y - e1y * e2x;
      const ci = gy * extDim + gx;
      if (nx * extDirX[ci] + ny * extDirY[ci] + nz * extDirZ[ci] < 0) {
        nx = -nx; ny = -ny; nz = -nz;
      }
      const invN = 1 / (Math.hypot(nx, ny, nz) || 1);
      const p3 = ptr * 3;
      normals[p3] = nx * invN;
      normals[p3 + 1] = ny * invN;
      normals[p3 + 2] = nz * invN;
      ptr++;
    }
  }

  const skirtDrop = Math.max(2.6, Math.min(115.0, node.spanMeters * 0.1));
  const copySkirtEdge = (edgeStart: number, step: number) => {
    for (let i = 0; i <= seg; i++) {
      const src = edgeStart + i * step;
      const s3 = src * 3, p3 = ptr * 3;
      const dx = sphereDirs[s3], dy = sphereDirs[s3 + 1], dz = sphereDirs[s3 + 2];
      positions[p3] = positions[s3] - dx * skirtDrop;
      positions[p3 + 1] = positions[s3 + 1] - dy * skirtDrop;
      positions[p3 + 2] = positions[s3 + 2] - dz * skirtDrop;
      triPos[p3] = triPos[s3];
      triPos[p3 + 1] = triPos[s3 + 1];
      triPos[p3 + 2] = triPos[s3 + 2];
      normals[p3] = normals[s3];
      normals[p3 + 1] = normals[s3 + 1];
      normals[p3 + 2] = normals[s3 + 2];
      sphereDirs[p3] = dx;
      sphereDirs[p3 + 1] = dy;
      sphereDirs[p3 + 2] = dz;
      const s4 = src * 4, p4 = ptr * 4;
      biomeA[p4] = biomeA[s4];
      biomeA[p4 + 1] = biomeA[s4 + 1];
      biomeA[p4 + 2] = biomeA[s4 + 2];
      biomeA[p4 + 3] = biomeA[s4 + 3];
      biomeB[p4] = biomeB[s4];
      biomeB[p4 + 1] = biomeB[s4 + 1];
      biomeB[p4 + 2] = biomeB[s4 + 2];
      biomeB[p4 + 3] = biomeB[s4 + 3];
      ptr++;
    }
  };
  const stride = seg + 1;
  copySkirtEdge(0, 1);
  copySkirtEdge(seg, stride);
  copySkirtEdge(seg * stride, 1);
  copySkirtEdge(0, stride);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('aTriPos', new THREE.BufferAttribute(triPos, 3));
  geo.setAttribute('aSphereDir', new THREE.BufferAttribute(sphereDirs, 3));
  geo.setAttribute('aElevM', new THREE.BufferAttribute(elevM, 1));
  geo.setAttribute('aBiomeA', new THREE.BufferAttribute(biomeA, 4));
  geo.setAttribute('aBiomeB', new THREE.BufferAttribute(biomeB, 4));
  geo.setIndex(new THREE.BufferAttribute(getTerrainIndexTemplate(seg), 1));
  geo.computeBoundingSphere();
  if (geo.boundingSphere) geo.boundingSphere.radius += 160;

  return {
    key: node.key,
    geometry: geo,
    tileCenterSea: node.tileCenterSea,
  };
}

export const PlanetTerrainMesh: React.FC<Props> = ({
  quality,
  orbitGlobe,
  renderOriginRef,
  camWorld64Ref,
  envSnapshotRef,
}) => {
  const textures = useMemo(
    () => ({
      forestGround: loadPlanetTex('/assets/forest/textures/forest_ground_04_diff.jpg'),
      desertSand: loadPlanetTex('/assets/planet/textures/desert_sand_diff.jpg'),
      desertRock: loadPlanetTex('/assets/planet/textures/desert_rock_diff.jpg'),
      snowDunes: loadPlanetTex('/assets/planet/textures/snow_dunes_diff.jpg'),
      glacierIce: loadPlanetTex('/assets/planet/textures/glacier_ice_diff.jpg'),
      mountainRock: loadPlanetTex('/assets/forest/textures/rocks_ground_01_diff.jpg'),
      beachSand: loadPlanetTex('/assets/planet/textures/coast_sand_01_diff.jpg'),
      coralBed: loadPlanetTex('/assets/planet/textures/coral_ground_02_diff.jpg'),
    }),
    []
  );

  const biomeNrArray = useMemo(
    () => loadTerrainNrArrayTexture('/assets/planet/textures/biome_nr_array.webp', 512, 8, 2),
    []
  );

  const fastTriplanarUniform = useMemo(() => ({ value: 0 }), []);
  const wetnessUniform = useMemo(() => ({ value: 0 }), []);

  const material = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.88,
      metalness: 0.02,
      envMapIntensity: 0.0,
    });

    mat.customProgramCacheKey = () => 'nylarion-planet-quadtree-triplanar-v7-nr-noenv';
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uForestDiff = { value: textures.forestGround };
      shader.uniforms.uDesertSand = { value: textures.desertSand };
      shader.uniforms.uDesertRock = { value: textures.desertRock };
      shader.uniforms.uSnowDunes = { value: textures.snowDunes };
      shader.uniforms.uGlacierIce = { value: textures.glacierIce };
      shader.uniforms.uMountainRock = { value: textures.mountainRock };
      shader.uniforms.uBeachSand = { value: textures.beachSand };
      shader.uniforms.uCoralBed = { value: textures.coralBed };
      shader.uniforms.uBiomeNRArray = { value: biomeNrArray };
      shader.uniforms.uFastTriplanar = fastTriplanarUniform;
      shader.uniforms.uWetness = wetnessUniform;

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
           attribute vec3 aTriPos;
           attribute vec3 aSphereDir;
           attribute float aElevM;
           attribute vec4 aBiomeA;
           attribute vec4 aBiomeB;
           varying vec3 vTriPosP;
           varying vec3 vSphereDirP;
           varying vec3 vWorldNormP;
           varying vec4 vBiomeAP;
           varying vec4 vBiomeBP;
           varying float vElevSeaP;
           varying float vCamDistP;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           vTriPosP = aTriPos;
           vSphereDirP = normalize(aSphereDir);
           vWorldNormP = normalize(mat3(modelMatrix) * normal);
           vBiomeAP = aBiomeA;
           vBiomeBP = aBiomeB;
           vElevSeaP = aElevM;
           vec4 wPosP = modelMatrix * vec4(transformed, 1.0);
           vCamDistP = length(cameraPosition - wPosP.xyz);`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
           precision highp sampler2DArray;
           uniform sampler2D uForestDiff;
           uniform sampler2D uDesertSand;
           uniform sampler2D uDesertRock;
           uniform sampler2D uSnowDunes;
           uniform sampler2D uGlacierIce;
           uniform sampler2D uMountainRock;
           uniform sampler2D uBeachSand;
           uniform sampler2D uCoralBed;
           uniform sampler2DArray uBiomeNRArray;
           uniform float uFastTriplanar;
           uniform float uWetness;
           varying vec3 vTriPosP;
           varying vec3 vSphereDirP;
           varying vec3 vWorldNormP;
           varying vec4 vBiomeAP;
           varying vec4 vBiomeBP;
           varying float vElevSeaP;
           varying float vCamDistP;

           // Scale factors keep exact integer repeats over PERIOD_M = 50.0 m across seams (0.02=1, 0.04=2, 0.06=3, 0.08=4, 0.10=5, 0.14=7).
           // Single-axis dominant planar lookup on LOW, Orbit, or distant pixels (>88m) saves 3x texture bandwidth.
           vec3 sampleTriplanar(sampler2D tex, vec3 p, vec3 triW, float scale, float distM) {
             if (uFastTriplanar > 0.5 || distM > 88.0 || max(max(triW.x, triW.y), triW.z) > 0.78) {
               if (triW.y >= triW.x && triW.y >= triW.z) {
                 return texture2D(tex, p.xz * scale).rgb;
               } else if (triW.x >= triW.z) {
                 return texture2D(tex, p.yz * scale).rgb;
               } else {
                 return texture2D(tex, p.xy * scale).rgb;
               }
             }
             vec3 xProj = texture2D(tex, p.yz * scale).rgb;
             vec3 yProj = texture2D(tex, p.xz * scale).rgb;
             vec3 zProj = texture2D(tex, p.xy * scale).rgb;
             return xProj * triW.x + yProj * triW.y + zProj * triW.z;
           }

           // Packed Normal.xy + Roughness lookup from single WebGL2 DataArrayTexture (dominant axis when flat/medium)
           void sampleBiomeNR(
             float layerIdx,
             vec3 p,
             vec3 triW,
             float scale,
             out vec3 outWorldOff,
             out float outRough
           ) {
             vec3 nr;
             if (triW.y >= triW.x && triW.y >= triW.z) {
               nr = texture(uBiomeNRArray, vec3(p.xz * scale, layerIdx)).rgb;
               vec2 nxy = nr.xy * 2.0 - 1.0;
               outWorldOff = vec3(nxy.x, 0.0, nxy.y);
             } else if (triW.x >= triW.z) {
               nr = texture(uBiomeNRArray, vec3(p.yz * scale, layerIdx)).rgb;
               vec2 nxy = nr.xy * 2.0 - 1.0;
               outWorldOff = vec3(0.0, nxy.x, nxy.y);
             } else {
               nr = texture(uBiomeNRArray, vec3(p.xy * scale, layerIdx)).rgb;
               vec2 nxy = nr.xy * 2.0 - 1.0;
               outWorldOff = vec3(nxy.x, nxy.y, 0.0);
             }
             outRough = nr.z;
           }`
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
           vec3 an = pow(abs(normalize(vSphereDirP)), vec3(4.0));
           vec3 triW = an / max(0.0001, an.x + an.y + an.z);
           vec3 nGeoW = normalize(vWorldNormP);
           float slope = clamp(1.0 - max(0.0, dot(nGeoW, normalize(vSphereDirP))), 0.0, 1.0);

           // Seamless continuous 3D spherical anti-tiling macro+mid patch variation (zero duplicate diffuse fetches)
           float macroVar = sin(vSphereDirP.x * 260.0 + vSphereDirP.z * 190.0) * cos(vSphereDirP.y * 230.0 - vSphereDirP.x * 170.0);
           float midVar = sin(vSphereDirP.z * 920.0 - vSphereDirP.y * 830.0) * cos(vSphereDirP.x * 890.0 + vSphereDirP.z * 760.0);
           float detailPatch = 0.5 + 0.34 * macroVar + 0.16 * midVar;

           vec3 baseCol = vec3(0.16, 0.28, 0.14);
           float totalW = 0.0;
           vec3 accum = vec3(0.0);

           float wFor = clamp(vBiomeAP.x, 0.0, 1.2);
           if (wFor > 0.02) {
             vec3 fCol = sampleTriplanar(uForestDiff, vTriPosP, triW, 0.08, vCamDistP);
             fCol *= mix(vec3(0.45, 0.85, 0.34), vec3(0.56, 0.98, 0.42), clamp(detailPatch, 0.0, 1.0));
             accum += fCol * wFor;
             totalW += wFor;
           }

           float wDes = clamp(vBiomeAP.y, 0.0, 1.2);
           float cliffT = 0.0;
           if (wDes > 0.02) {
             vec3 sCol = sampleTriplanar(uDesertSand, vTriPosP, triW, 0.08, vCamDistP);
             sCol *= mix(vec3(1.10, 0.87, 0.52), vec3(1.22, 0.97, 0.60), clamp(detailPatch, 0.0, 1.0));
             cliffT = smoothstep(0.14, 0.42, slope);
             if (cliffT > 0.02) {
               vec3 cliffCol = sampleTriplanar(uDesertRock, vTriPosP, triW, 0.06, vCamDistP) * vec3(1.12, 0.72, 0.45);
               sCol = mix(sCol, cliffCol, cliffT);
             }
             accum += sCol * wDes;
             totalW += wDes;
           }

           float wFrz = clamp(vBiomeAP.z, 0.0, 1.2);
           float iceBlend = 0.0;
           if (wFrz > 0.02) {
             vec3 snowCol = sampleTriplanar(uSnowDunes, vTriPosP, triW, 0.08, vCamDistP) * mix(vec3(0.93, 0.98, 1.06), vec3(0.99, 1.02, 1.09), clamp(detailPatch, 0.0, 1.0));
             iceBlend = clamp(smoothstep(0.18, 0.46, slope) + vBiomeBP.w * 0.85, 0.0, 1.0);
             if (iceBlend > 0.02) {
               vec3 iceCol = mix(vec3(0.58, 0.84, 0.98), sampleTriplanar(uGlacierIce, vTriPosP, triW, 0.06, vCamDistP) * vec3(1.15, 1.45, 1.75), 0.7);
               snowCol = mix(snowCol, iceCol, iceBlend);
             }
             accum += snowCol * wFrz;
             totalW += wFrz;
           }

           float wSea = clamp(vBiomeAP.w, 0.0, 1.2);
           if (wSea > 0.02) {
             vec3 coralCol = sampleTriplanar(uCoralBed, vTriPosP, triW, 0.08, vCamDistP) * mix(vec3(0.24, 0.40, 0.52), vec3(0.75, 0.90, 0.80), clamp(vBiomeBP.z, 0.0, 1.0));
             accum += coralCol * wSea;
             totalW += wSea;
           }

           if (totalW > 0.01) {
             baseCol = accum / totalW;
           }

           float steepCliff = smoothstep(0.30, 0.58, slope) * (1.0 - wDes * 0.75);
           float wRock = clamp(max(vBiomeBP.x, steepCliff * 0.76), 0.0, 1.0);
           // Subtle high-altitude rock weathering grain (reuses detailPatch; zero extra texture fetches)
           if (wRock > 0.03) {
             vec3 rFine = sampleTriplanar(uMountainRock, vTriPosP, triW, 0.14, vCamDistP);
             vec3 rCoarse = sampleTriplanar(uMountainRock, vTriPosP, triW, 0.04, vCamDistP);
             vec3 rCol = mix(rCoarse, rFine, 0.55) * mix(vec3(0.78, 0.82, 0.89), vec3(0.92, 0.95, 0.99), clamp(detailPatch, 0.0, 1.0));
             // Subtle lichen & granite weathering tint in lower mountain pass valleys (< 155 m)
             float passMoss = smoothstep(0.08, 0.45, wRock) * (1.0 - smoothstep(115.0, 158.0, vElevSeaP)) * smoothstep(0.55, 0.88, detailPatch) * (1.0 - smoothstep(0.28, 0.52, slope));
             rCol = mix(rCol, vec3(0.19, 0.26, 0.13), passMoss * 0.34);
             // High-altitude alpine ridge frost on gentler ledges > 175 m
             if (vElevSeaP > 175.0 && slope < 0.34) {
               float alpineSnowT = smoothstep(175.0, 245.0, vElevSeaP) * (1.0 - smoothstep(0.18, 0.34, slope));
               rCol = mix(rCol, vec3(0.88, 0.93, 0.99), alpineSnowT * 0.62);
             }
             baseCol = mix(baseCol, rCol, clamp(wRock * 1.15, 0.0, 0.96));
           }

           float wBeach = clamp(vBiomeBP.y, 0.0, 1.0);
           if (wBeach > 0.03) {
             vec3 bCol = sampleTriplanar(uBeachSand, vTriPosP, triW, 0.10, vCamDistP) * vec3(1.06, 0.97, 0.79);
             baseCol = mix(baseCol, bCol, wBeach * 0.82);
           }

           // Single dominant NR lookup at close range (<58 m) for crisp relief & zero multi-layer ALU bloat on Intel UHD
           bool computeCloseNR = (uFastTriplanar < 0.5) && (vCamDistP < 58.0);
           vec3 nrOff = vec3(0.0);
           float nrRough = 0.88;
           if (computeCloseNR) {
             float domLayer = 0.0;
             float domScale = 0.08;
             if (wRock > 0.42) {
               domLayer = 5.0; domScale = 0.14;
             } else if (wBeach > 0.38) {
               domLayer = 6.0; domScale = 0.10;
             } else if (wDes >= wFor && wDes >= wFrz && wDes >= wSea) {
               domLayer = cliffT > 0.45 ? 2.0 : 1.0; domScale = cliffT > 0.45 ? 0.06 : 0.08;
             } else if (wFrz >= wFor && wFrz >= wSea) {
               domLayer = iceBlend > 0.45 ? 4.0 : 3.0; domScale = iceBlend > 0.45 ? 0.06 : 0.08;
             } else if (wSea > wFor) {
               domLayer = 7.0; domScale = 0.08;
             }
             sampleBiomeNR(domLayer, vTriPosP, triW, domScale, nrOff, nrRough);
           }

           // Tidal shoreline wetness band (-0.25m .. +1.35m) outside polar freeze
           float shoreWet = (1.0 - smoothstep(0.15, 1.35, vElevSeaP)) * smoothstep(-1.4, -0.1, vElevSeaP) * (1.0 - clamp(vBiomeAP.z, 0.0, 1.0));
           baseCol *= mix(1.0, 0.64, shoreWet * 0.85);

           float wetDark = mix(1.0, 0.78, uWetness * (1.0 - clamp(vBiomeAP.z, 0.0, 1.0) * 0.85));
           diffuseColor.rgb = baseCol * wetDark;`
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
           if (computeCloseNR) {
             vec3 tanOff = nrOff - nGeoW * dot(nrOff, nGeoW);
             float nrFade = 1.0 - smoothstep(32.0, 58.0, vCamDistP);
             vec3 pertW = normalize(nGeoW + tanOff * (0.62 * nrFade));
             normal = normalize((viewMatrix * vec4(pertW, 0.0)).xyz);
           }`
        )
        .replace(
          '#include <lights_fragment_maps>',
          '// Phase I1.1 perf: honor envMapIntensity = 0.0 on terrain to skip HalfFloat PMREM lookups across fullscreen pixels'
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
           if (computeCloseNR) {
             float nrFadeR = 1.0 - smoothstep(32.0, 58.0, vCamDistP);
             roughnessFactor = mix(roughnessFactor, clamp(nrRough, 0.32, 0.98), 0.72 * nrFadeR);
           }
           roughnessFactor = mix(roughnessFactor, 0.18, clamp(vBiomeBP.w, 0.0, 1.0));
           roughnessFactor = mix(roughnessFactor, 0.68, clamp(vBiomeBP.y, 0.0, 1.0) * 0.65);
           // Natural damp sand/soil grain (0.46-0.66) eliminates mirror-white sun streak on flat oasis banks
           float wetGranularR = clamp(mix(0.46, 0.66, clamp(detailPatch, 0.0, 1.0)) + (nrRough - 0.5) * 0.22, 0.40, 0.74);
           roughnessFactor = mix(roughnessFactor, wetGranularR, shoreWet * 0.88);
           roughnessFactor = mix(roughnessFactor, 0.42, uWetness * 0.60 * (1.0 - clamp(vBiomeAP.z, 0.0, 1.0) * 0.65));`
        );
    };

    return mat;
  }, [textures, biomeNrArray]);

  const prof = PLANET_QUALITY_PROFILES[quality];

  useEffect(() => {
    fastTriplanarUniform.value = prof.fastTriplanar || orbitGlobe ? 1 : 0;
  }, [prof.fastTriplanar, orbitGlobe, fastTriplanarUniform]);

  useEffect(() => {
    Object.values(textures).forEach((t) => {
      if (t.anisotropy !== prof.anisotropy) {
        t.anisotropy = prof.anisotropy;
        t.needsUpdate = true;
      }
    });
    if (biomeNrArray.anisotropy !== prof.anisotropy) {
      biomeNrArray.anisotropy = prof.anisotropy;
      biomeNrArray.needsUpdate = true;
    }
  }, [textures, biomeNrArray, prof.anisotropy]);

  const tileCacheRef = useRef<Map<string, BuiltTerrainTile>>(new Map());
  const builtSegRef = useRef<number>(prof.terrainSeg);
  const meshRefs = useRef<Map<string, THREE.Mesh>>(new Map());
  const [activeTiles, setActiveTiles] = useState<BuiltTerrainTile[]>([]);
  const activeKeySetRef = useRef<string>('');
  const evalTimerRef = useRef(0.2);
  const lastEvalCamRef = useRef(new THREE.Vector3(0, 0, 0));
  const lastPosOriginRef = useRef(new THREE.Vector3(Infinity, Infinity, Infinity));
  const lastPosTilesRef = useRef<BuiltTerrainTile[] | null>(null);

  useEffect(() => {
    if (builtSegRef.current !== prof.terrainSeg) {
      builtSegRef.current = prof.terrainSeg;
      tileCacheRef.current.forEach((t) => t.geometry.dispose());
      tileCacheRef.current.clear();
      activeKeySetRef.current = '';
      setActiveTiles([]);
    }
  }, [prof.terrainSeg]);

  useEffect(() => {
    const cache = tileCacheRef.current;
    return () => {
      Object.values(textures).forEach((t) => t.dispose());
      disposeTerrainNrArrayTexture(biomeNrArray);
      cache.forEach((t) => t.geometry.dispose());
      cache.clear();
      material.dispose();
    };
  }, [textures, biomeNrArray, material]);

  useFrame((_, rawDelta) => {
    wetnessUniform.value = orbitGlobe ? 0 : envSnapshotRef.current.wetness;
    const dt = Math.min(rawDelta, 0.08);
    evalTimerRef.current += dt;
    const cam64 = camWorld64Ref.current;
    const origin = renderOriginRef.current;
    const camDistSq = cam64.distanceToSquared(lastEvalCamRef.current);
    const movedLarge = camDistSq > 250 * 250;

    if (activeTiles.length === 0 || movedLarge || (evalTimerRef.current >= 0.14 && camDistSq > 36)) {
      evalTimerRef.current = 0;
      lastEvalCamRef.current.copy(cam64);
      const minLevel = 1;
      const seg = prof.terrainSeg;
      const nodes = evaluateQuadtreeLeaves({
        camWorld64: cam64,
        orbitGlobe,
        minLevel,
        maxLevel: prof.terrainMaxLevel,
        splitMultiplier: prof.terrainSplitMultiplier,
        maxLeaves: orbitGlobe ? prof.terrainOrbitMaxLeaves : prof.terrainMaxLeaves,
      });

      let buildsRemaining = activeTiles.length === 0 || movedLarge ? 140 : prof.terrainBuildsPerFrame;
      const nextTiles: BuiltTerrainTile[] = [];
      const neededKeys = new Set<string>();

      const pushUnique = (tile: BuiltTerrainTile) => {
        if (!neededKeys.has(tile.key)) {
          neededKeys.add(tile.key);
          nextTiles.push(tile);
        }
      };

      for (const n of nodes) {
        let built = tileCacheRef.current.get(n.key);
        if (!built && (buildsRemaining > 0 || n.level <= minLevel)) {
          built = buildQuadtreeTerrainTileGeometry(n, seg);
          tileCacheRef.current.set(n.key, built);
          if (n.level > minLevel) buildsRemaining--;
        }
        if (built) {
          pushUnique(built);
        } else {
          // Fall back to nearest cached ancestor tile so zero terrain holes ever appear
          let fl = n.level - 1;
          let fx = n.ix >> 1;
          let fy = n.iy >> 1;
          let found = false;
          while (fl >= minLevel) {
            const ak = `${n.face}_${fl}_${fx}_${fy}`;
            const cachedAncestor = tileCacheRef.current.get(ak);
            if (cachedAncestor) {
              pushUnique(cachedAncestor);
              found = true;
              break;
            }
            fl--;
            fx >>= 1;
            fy >>= 1;
          }
          if (!found) {
            // Uncached base ancestor — build minLevel immediately with exact span & anchor
            const baseShift = Math.max(0, n.level - minLevel);
            const bix = n.ix >> baseShift;
            const biy = n.iy >> baseShift;
            const baseScale = 1 / (1 << minLevel);
            const u0 = -1 + bix * 2 * baseScale;
            const u1 = u0 + 2 * baseScale;
            const v0 = -1 + biy * 2 * baseScale;
            const v1 = v0 + 2 * baseScale;
            const [dx, dy, dz] = cubeFaceUvToSphereDir(n.face, 0.5 * (u0 + u1), 0.5 * (v0 + v1));
            const cDir = new THREE.Vector3(dx, dy, dz);
            const spanMeters = (PLANET_SEA_RADIUS * Math.PI * 0.5) * baseScale;
            const baseSpec: QuadtreeNodeSpec = {
              key: `${n.face}_${minLevel}_${bix}_${biy}`,
              face: n.face,
              level: minLevel,
              ix: bix,
              iy: biy,
              u0,
              u1,
              v0,
              v1,
              centerDir: cDir,
              tileCenterSea: cDir.clone().multiplyScalar(PLANET_SEA_RADIUS),
              spanMeters,
              boundingRadiusMeters: spanMeters * 0.92 + 950,
            };
            const baseBuilt = buildQuadtreeTerrainTileGeometry(baseSpec, seg);
            tileCacheRef.current.set(baseSpec.key, baseBuilt);
            pushUnique(baseBuilt);
          }
        }
      }

      if (tileCacheRef.current.size > prof.terrainCacheMax) {
        for (const [k, v] of tileCacheRef.current.entries()) {
          if (!neededKeys.has(k)) {
            v.geometry.dispose();
            tileCacheRef.current.delete(k);
            if (tileCacheRef.current.size <= prof.terrainCacheKeep) break;
          }
        }
      }

      const keySig = Array.from(neededKeys).sort().join('|');
      if (keySig !== activeKeySetRef.current) {
        activeKeySetRef.current = keySig;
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
    <group name="SphericalPlanetQuadtreeTerrain">
      {activeTiles.map((tile) => (
        <mesh
          key={tile.key}
          ref={(el) => {
            if (el) meshRefs.current.set(tile.key, el);
            else meshRefs.current.delete(tile.key);
          }}
          name={`QuadTile_${tile.key}`}
          geometry={tile.geometry}
          material={material}
          renderOrder={-2}
          receiveShadow={quality !== 'low' && !orbitGlobe}
          castShadow={false}
          frustumCulled={true}
        />
      ))}
    </group>
  );
};
