import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { GraphicsQuality } from '../../types/studio';
import {
  cubeFaceUvToSphereDir,
  samplePlanetNormal,
  samplePlanetSurface,
} from './planetMath';

interface Props {
  quality: GraphicsQuality;
}

function loadPlanetTex(url: string, isColor = true): THREE.Texture {
  const tex = new THREE.TextureLoader().load(url);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 2;
  return tex;
}

function buildCubeFaceGeometry(face: number, seg: number): THREE.BufferGeometry {
  const count = (seg + 1) * (seg + 1);
  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const sphereDirs = new Float32Array(count * 3);
  const biomeA = new Float32Array(count * 4);
  const biomeB = new Float32Array(count * 4);
  const uvs = new Float32Array(count * 2);

  const nTmp = new THREE.Vector3();
  let ptr = 0;

  for (let iy = 0; iy <= seg; iy++) {
    const v = (iy / seg) * 2 - 1;
    for (let ix = 0; ix <= seg; ix++) {
      const u = (ix / seg) * 2 - 1;
      const [dx, dy, dz] = cubeFaceUvToSphereDir(face, u, v);
      const surf = samplePlanetSurface(dx, dy, dz);
      samplePlanetNormal(dx, dy, dz, nTmp);

      const p3 = ptr * 3;
      positions[p3] = dx * surf.radius;
      positions[p3 + 1] = dy * surf.radius;
      positions[p3 + 2] = dz * surf.radius;

      normals[p3] = nTmp.x;
      normals[p3 + 1] = nTmp.y;
      normals[p3 + 2] = nTmp.z;

      sphereDirs[p3] = dx;
      sphereDirs[p3 + 1] = dy;
      sphereDirs[p3 + 2] = dz;

      const p2 = ptr * 2;
      uvs[p2] = ix / seg;
      uvs[p2 + 1] = iy / seg;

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

  const indices: number[] = [];
  for (let iy = 0; iy < seg; iy++) {
    for (let ix = 0; ix < seg; ix++) {
      const a = iy * (seg + 1) + ix;
      const b = a + 1;
      const c = (iy + 1) * (seg + 1) + ix;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('aSphereDir', new THREE.BufferAttribute(sphereDirs, 3));
  geo.setAttribute('aBiomeA', new THREE.BufferAttribute(biomeA, 4));
  geo.setAttribute('aBiomeB', new THREE.BufferAttribute(biomeB, 4));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  return geo;
}

export const PlanetTerrainMesh: React.FC<Props> = ({ quality }) => {
  const textures = useMemo(
    () => ({
      forestGround: loadPlanetTex('/assets/forest/textures/forest_ground_04_diff.jpg'),
      forestLeaves: loadPlanetTex('/assets/forest/textures/forest_ground_04_diff.jpg'),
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

  const faceGeometries = useMemo(() => {
    const seg = quality === 'low' ? 48 : quality === 'medium' ? 72 : 90;
    return [0, 1, 2, 3, 4, 5].map((face) => buildCubeFaceGeometry(face, seg));
  }, [quality]);

  const material = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({
      map: textures.forestGround,
      roughness: 0.88,
      metalness: 0.02,
      envMapIntensity: 0.0,
    });

    mat.customProgramCacheKey = () => 'nylarion-planet-triplanar-v1';
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uForestDiff = { value: textures.forestLeaves };
      shader.uniforms.uDesertSand = { value: textures.desertSand };
      shader.uniforms.uDesertRock = { value: textures.desertRock };
      shader.uniforms.uSnowDunes = { value: textures.snowDunes };
      shader.uniforms.uGlacierIce = { value: textures.glacierIce };
      shader.uniforms.uMountainRock = { value: textures.mountainRock };
      shader.uniforms.uBeachSand = { value: textures.beachSand };
      shader.uniforms.uCoralBed = { value: textures.coralBed };

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
           attribute vec3 aSphereDir;
           attribute vec4 aBiomeA;
           attribute vec4 aBiomeB;
           varying vec3 vWorldPosP;
           varying vec3 vSphereDirP;
           varying vec3 vWorldNormP;
           varying vec4 vBiomeAP;
           varying vec4 vBiomeBP;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           vWorldPosP = (modelMatrix * vec4(position, 1.0)).xyz;
           vSphereDirP = normalize(aSphereDir);
           vWorldNormP = normalize(mat3(modelMatrix) * normal);
           vBiomeAP = aBiomeA;
           vBiomeBP = aBiomeB;`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
           uniform sampler2D uForestDiff;
           uniform sampler2D uDesertSand;
           uniform sampler2D uDesertRock;
           uniform sampler2D uSnowDunes;
           uniform sampler2D uGlacierIce;
           uniform sampler2D uMountainRock;
           uniform sampler2D uBeachSand;
           uniform sampler2D uCoralBed;
           varying vec3 vWorldPosP;
           varying vec3 vSphereDirP;
           varying vec3 vWorldNormP;
           varying vec4 vBiomeAP;
           varying vec4 vBiomeBP;

           // Distortion-free triplanar sampler across curved spherical terrain
           vec3 sampleTriplanar(sampler2D tex, vec3 p, vec3 triW, float scale) {
             vec3 xProj = texture2D(tex, p.yz * scale).rgb;
             vec3 yProj = texture2D(tex, p.xz * scale).rgb;
             vec3 zProj = texture2D(tex, p.xy * scale).rgb;
             return xProj * triW.x + yProj * triW.y + zProj * triW.z;
           }`
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
           vec3 an = pow(abs(normalize(vSphereDirP)), vec3(4.0));
           vec3 triW = an / max(0.0001, an.x + an.y + an.z);
           float slope = clamp(1.0 - max(0.0, dot(normalize(vWorldNormP), normalize(vSphereDirP))), 0.0, 1.0);

           vec3 baseCol = vec3(0.16, 0.28, 0.14);
           float totalW = 0.0;
           vec3 accum = vec3(0.0);

           float wFor = clamp(vBiomeAP.x, 0.0, 1.2);
           if (wFor > 0.02) {
             vec3 fCol = sampleTriplanar(uForestDiff, vWorldPosP, triW, 0.095) * vec3(0.48, 0.92, 0.36);
             accum += fCol * wFor;
             totalW += wFor;
           }

           float wDes = clamp(vBiomeAP.y, 0.0, 1.2);
           if (wDes > 0.02) {
             vec3 sCol = sampleTriplanar(uDesertSand, vWorldPosP, triW, 0.09) * vec3(1.16, 0.92, 0.56);
             if (slope > 0.14) {
               vec3 cliffCol = sampleTriplanar(uDesertRock, vWorldPosP, triW, 0.075) * vec3(1.12, 0.72, 0.45);
               sCol = mix(sCol, cliffCol, smoothstep(0.14, 0.42, slope));
             }
             accum += sCol * wDes;
             totalW += wDes;
           }

           float wFrz = clamp(vBiomeAP.z, 0.0, 1.2);
           if (wFrz > 0.02) {
             vec3 snowCol = sampleTriplanar(uSnowDunes, vWorldPosP, triW, 0.085) * vec3(0.96, 1.0, 1.08);
             float iceBlend = clamp(smoothstep(0.18, 0.46, slope) + vBiomeBP.w * 0.85, 0.0, 1.0);
             if (iceBlend > 0.02) {
               vec3 iceCol = mix(vec3(0.58, 0.84, 0.98), sampleTriplanar(uGlacierIce, vWorldPosP, triW, 0.08) * vec3(1.15, 1.45, 1.75), 0.7);
               snowCol = mix(snowCol, iceCol, iceBlend);
             }
             accum += snowCol * wFrz;
             totalW += wFrz;
           }

           float wSea = clamp(vBiomeAP.w, 0.0, 1.2);
           if (wSea > 0.02) {
             vec3 coralCol = sampleTriplanar(uCoralBed, vWorldPosP, triW, 0.09) * mix(vec3(0.24, 0.40, 0.52), vec3(0.75, 0.90, 0.80), clamp(vBiomeBP.z, 0.0, 1.0));
             accum += coralCol * wSea;
             totalW += wSea;
           }

           if (totalW > 0.01) {
             baseCol = accum / totalW;
           }

           // Steep mountain rock strata overlay (strictly on mountain passes/high crags, never washing flat forest)
           float steepCliff = smoothstep(0.32, 0.62, slope) * (1.0 - wDes * 0.75);
           float wRock = clamp(max(vBiomeBP.x, steepCliff * 0.72), 0.0, 1.0);
           if (wRock > 0.03) {
             vec3 rCol = sampleTriplanar(uMountainRock, vWorldPosP, triW, 0.08) * vec3(0.46, 0.50, 0.56);
             baseCol = mix(baseCol, rCol, wRock * 0.86);
           }

           // Coastal beach sand & shallow coral sand blending strictly near sea shore
           float wBeach = clamp(vBiomeBP.y, 0.0, 1.0);
           if (wBeach > 0.03) {
             vec3 bCol = sampleTriplanar(uBeachSand, vWorldPosP, triW, 0.11) * vec3(1.04, 0.96, 0.78);
             baseCol = mix(baseCol, bCol, wBeach * 0.82);
           }

           diffuseColor.rgb = baseCol;`
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
           roughnessFactor = mix(roughnessFactor, 0.14, clamp(vBiomeBP.w, 0.0, 1.0));
           roughnessFactor = mix(roughnessFactor, 0.34, clamp(vBiomeBP.y, 0.0, 1.0) * 0.55);`
        );
    };

    return mat;
  }, [textures]);

  useEffect(() => {
    return () => {
      Object.values(textures).forEach((t) => t.dispose());
      faceGeometries.forEach((g) => g.dispose());
      material.dispose();
    };
  }, [textures, faceGeometries, material]);

  return (
    <group name="SphericalPlanetTerrainChunks">
      {faceGeometries.map((geo, faceIdx) => (
        <mesh
          key={faceIdx}
          name={`PlanetChunk_${faceIdx}`}
          geometry={geo}
          material={material}
          receiveShadow={quality !== 'low'}
          castShadow={quality === 'high'}
        />
      ))}
    </group>
  );
};

