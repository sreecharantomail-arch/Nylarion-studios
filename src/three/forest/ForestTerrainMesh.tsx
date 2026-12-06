import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { GraphicsQuality } from '../../types/studio';
import { sampleBiomeWeights, sampleGroundTerrainY } from './forestTerrain';
import { disposeTerrainNrArrayTexture, loadTerrainNrArrayTexture } from '../planet/loadTerrainNrArray';

interface Props {
  quality: GraphicsQuality;
}

function loadRepeatingTexture(url: string, repeat: number, isColor: boolean): THREE.Texture {
  const tex = new THREE.TextureLoader().load(url);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 2;
  return tex;
}

export const ForestTerrainMesh: React.FC<Props> = ({ quality }) => {
  const textures = useMemo(() => {
    const aniso = quality === 'low' ? 1 : quality === 'high' ? 4 : quality === 'ultra' ? 4 : 2;
    return {
      leavesDiff: loadRepeatingTexture('/assets/forest/textures/forest_leaves_04_diff.jpg', 28, true),
      groundDiff: loadRepeatingTexture('/assets/forest/textures/forest_ground_04_diff.jpg', 22, true),
      trailDiff: loadRepeatingTexture('/assets/forest/textures/rocky_trail_diff.jpg', 24, true),
      rocksDiff: loadRepeatingTexture('/assets/forest/textures/rocks_ground_01_diff.jpg', 18, true),
      nrArray: loadTerrainNrArrayTexture('/assets/forest/textures/forest_nr_array.webp', 512, 4, aniso),
    };
  }, [quality]);

  useEffect(() => {
    return () => {
      textures.leavesDiff.dispose();
      textures.groundDiff.dispose();
      textures.trailDiff.dispose();
      textures.rocksDiff.dispose();
      disposeTerrainNrArrayTexture(textures.nrArray);
    };
  }, [textures]);

  const geometry = useMemo(() => {
    const segX = quality === 'low' ? 56 : quality === 'medium' ? 72 : quality === 'ultra' ? 104 : 88;
    const segZ = quality === 'low' ? 80 : quality === 'medium' ? 104 : quality === 'ultra' ? 148 : 124;
    const geo = new THREE.PlaneGeometry(184, 240, segX, segZ);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const biome = new Float32Array(pos.count * 4);

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i) - 48; // Span X in [-92,+92], Z in [-168,+72]
      pos.setZ(i, z);
      const y = sampleGroundTerrainY(x, z);
      pos.setY(i, y);

      const w = sampleBiomeWeights(x, z);
      biome[i * 4] = w.trail;
      biome[i * 4 + 1] = w.meadow;
      biome[i * 4 + 2] = w.wetness;
      biome[i * 4 + 3] = w.ruinsMoss;
    }

    geo.setAttribute('aBiome', new THREE.BufferAttribute(biome, 4));
    geo.computeVertexNormals();
    return geo;
  }, [quality]);

  const material = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({
      map: textures.leavesDiff,
      roughness: 0.90,
      metalness: 0.02,
      envMapIntensity: 0.0,
    });

    mat.customProgramCacheKey = () => 'nylarion-forest-splat-v3-nr-noenv';
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTrailDiff = { value: textures.trailDiff };
      shader.uniforms.uGroundDiff = { value: textures.groundDiff };
      shader.uniforms.uRocksDiff = { value: textures.rocksDiff };
      shader.uniforms.uForestNRArray = { value: textures.nrArray };

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
           attribute vec4 aBiome;
           varying vec4 vBiome;
           varying vec2 vWorldXZ;
           varying vec3 vWorldNormF;
           varying float vWorldY;
           varying float vCamDistF;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           vBiome = aBiome;
           vWorldXZ = position.xz;
           vWorldNormF = normalize(mat3(modelMatrix) * normal);
           vWorldY = position.y;
           vCamDistF = length(cameraPosition - (modelMatrix * vec4(transformed, 1.0)).xyz);`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
           precision highp sampler2DArray;
           uniform sampler2D uTrailDiff;
           uniform sampler2D uGroundDiff;
           uniform sampler2D uRocksDiff;
           uniform sampler2DArray uForestNRArray;
           varying vec4 vBiome;
           varying vec2 vWorldXZ;
           varying vec3 vWorldNormF;
           varying float vWorldY;
           varying float vCamDistF;`
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
           vec2 uvDetail = vWorldXZ * 0.22;
           float macroMod = 0.88 + 0.14 * sin(vWorldXZ.x * 0.08 + vWorldXZ.y * 0.06);
           vec3 groundCol = texture2D(uGroundDiff, uvDetail).rgb * macroMod;

           // Rich mossy emerald woodland floor woven with dappled pine needles & fallen leaves
           float mossWave = sin(vWorldXZ.x * 0.21 + vWorldXZ.y * 0.16) * cos(vWorldXZ.y * 0.18 - vWorldXZ.x * 0.12);
           float mossPatch = smoothstep(-0.28, 0.42, mossWave);
           vec3 dampFloor = diffuseColor.rgb * vec3(0.56, 0.54, 0.44);
           vec3 mossCarpet = groundCol * vec3(0.36, 0.60, 0.26);
           diffuseColor.rgb = mix(dampFloor, mossCarpet, mossPatch * 0.72);

           // Vibrant sunlit alpine meadow clover & grass carpet in Area 4 (Flower Valley)
           float wMeadow = clamp(vBiome.y * 0.90, 0.0, 0.94);
           if (vBiome.y > 0.01) {
             vec3 meadowTint = mix(groundCol * vec3(0.30, 0.62, 0.24), diffuseColor.rgb * vec3(0.66, 0.90, 0.44), 0.28);
             diffuseColor.rgb = mix(diffuseColor.rgb, meadowTint, wMeadow);
           }

           // Damp forest earth path with natural grassy verges (only sampled near trails/banks)
           float wTrail = clamp(vBiome.x * 0.86, 0.0, 0.90);
           float wWet = clamp(vBiome.z, 0.0, 1.0);
           if (wTrail > 0.01 || wWet > 0.01) {
             vec3 trailCol = texture2D(uTrailDiff, uvDetail * 0.95).rgb * macroMod;
             diffuseColor.rgb = mix(diffuseColor.rgb, trailCol * vec3(0.54, 0.47, 0.40), wTrail);
             diffuseColor.rgb = mix(diffuseColor.rgb, trailCol * vec3(0.36, 0.35, 0.33), wWet * 0.62);
           }

           // Rocky stone transitions on steep ridges & canyon banks
           float cBlend = 0.0;
           if (vWorldY > 2.2 && wTrail < 0.98) {
             vec3 rockCol = texture2D(uRocksDiff, uvDetail * 0.65).rgb;
             float cliffMask = smoothstep(2.2, 5.2, vWorldY) * (1.0 - wTrail);
             cBlend = clamp(cliffMask, 0.0, 0.66);
             diffuseColor.rgb = mix(diffuseColor.rgb, rockCol * vec3(0.58, 0.60, 0.56), cBlend);
           }

           // Single dominant NR lookup only in foreground (<56 m) so distant hills burn 0 extra bandwidth
           vec3 activeNR = vec3(0.5, 0.5, 0.90);
           bool useCloseNR = vCamDistF < 56.0;
           if (useCloseNR) {
             if (cBlend > 0.35) {
               activeNR = texture(uForestNRArray, vec3(uvDetail * 0.65, 3.0)).rgb;
             } else if (wTrail > 0.42 || wWet > 0.45) {
               activeNR = texture(uForestNRArray, vec3(uvDetail * 0.95, 2.0)).rgb;
             } else if (mossPatch > 0.46 || wMeadow > 0.25) {
               activeNR = texture(uForestNRArray, vec3(uvDetail, 1.0)).rgb;
             } else {
               activeNR = texture(uForestNRArray, vec3(vWorldXZ * 0.15, 0.0)).rgb;
             }
           }`
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
           if (useCloseNR) {
             vec3 nGeoF = normalize(vWorldNormF);
             vec2 nxyF = activeNR.xy * 2.0 - 1.0;
             float fFade = 1.0 - smoothstep(28.0, 56.0, vCamDistF);
             vec3 pertF = normalize(nGeoF + vec3(nxyF.x, 0.0, -nxyF.y) * (0.68 * fFade));
             normal = normalize((viewMatrix * vec4(pertF, 0.0)).xyz);
           }`
        )
        .replace(
          '#include <lights_fragment_maps>',
          '// Phase I1.1 perf: honor envMapIntensity = 0.0 on terrain to skip HalfFloat PMREM lookups'
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
           if (useCloseNR) {
             roughnessFactor = mix(roughnessFactor, clamp(activeNR.z, 0.32, 0.96), 0.72 * (1.0 - smoothstep(28.0, 56.0, vCamDistF)));
           }
           roughnessFactor = mix(roughnessFactor, 0.24, wWet * 0.72);`
        );
    };

    return mat;
  }, [textures]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  return (
    <mesh geometry={geometry} material={material} receiveShadow={quality !== 'low'} name="ForestTerrain" />
  );
};

