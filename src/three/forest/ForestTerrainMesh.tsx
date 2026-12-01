import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { GraphicsQuality } from '../../types/studio';
import { sampleBiomeWeights, sampleTerrainY } from './forestTerrain';

interface Props {
  quality: GraphicsQuality;
}

function loadRepeatingTexture(url: string, repeat: number, isColor: boolean): THREE.Texture {
  const tex = new THREE.TextureLoader().load(url);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export const ForestTerrainMesh: React.FC<Props> = ({ quality }) => {
  const textures = useMemo(() => {
    return {
      groundDiff: loadRepeatingTexture('/assets/forest/textures/forest_ground_04_diff.jpg', 22, true),
      groundNor: loadRepeatingTexture('/assets/forest/textures/forest_ground_04_nor.jpg', 22, false),
      groundRough: loadRepeatingTexture('/assets/forest/textures/forest_ground_04_rough.jpg', 22, false),
      trailDiff: loadRepeatingTexture('/assets/forest/textures/rocky_trail_diff.jpg', 20, true),
      trailNor: loadRepeatingTexture('/assets/forest/textures/rocky_trail_nor.jpg', 20, false),
      meadowDiff: loadRepeatingTexture('/assets/forest/textures/dirt_floor_diff.jpg', 22, true),
    };
  }, []);

  useEffect(() => {
    return () => {
      Object.values(textures).forEach((t) => t.dispose());
    };
  }, [textures]);

  const geometry = useMemo(() => {
    const segX = quality === 'low' ? 68 : quality === 'medium' ? 104 : 136;
    const segZ = quality === 'low' ? 110 : quality === 'medium' ? 168 : 220;
    const geo = new THREE.PlaneGeometry(114, 168, segX, segZ);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const biome = new Float32Array(pos.count * 4);

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i) - 36; // Span Z from +48 down to -120
      pos.setZ(i, z);
      const y = sampleTerrainY(x, z);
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
      map: textures.groundDiff,
      normalMap: textures.groundNor,
      roughnessMap: textures.groundRough,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughness: 0.92,
      metalness: 0.04,
      envMapIntensity: 0.65,
    });

    mat.customProgramCacheKey = () => 'nylarion-forest-splat-v1';
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTrailDiff = { value: textures.trailDiff };
      shader.uniforms.uTrailNor = { value: textures.trailNor };
      shader.uniforms.uMeadowDiff = { value: textures.meadowDiff };

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
           attribute vec4 aBiome;
           varying vec4 vBiome;
           varying vec2 vWorldXZ;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           vBiome = aBiome;
           vWorldXZ = position.xz;`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
           uniform sampler2D uTrailDiff;
           uniform sampler2D uTrailNor;
           uniform sampler2D uMeadowDiff;
           varying vec4 vBiome;
           varying vec2 vWorldXZ;`
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
           vec2 splatUv = vWorldXZ * 0.16;
           vec3 trailCol = texture2D(uTrailDiff, splatUv).rgb;
           vec3 meadowCol = texture2D(uMeadowDiff, splatUv * 1.15).rgb;
           // Anti-tiling macro forest emerald moss & needle modulation
           float macroWave = sin(vWorldXZ.x * 0.13 + vWorldXZ.y * 0.09) * cos(vWorldXZ.y * 0.11 - vWorldXZ.x * 0.06);
           vec3 forestTint = mix(vec3(0.56, 0.78, 0.54), vec3(0.84, 0.96, 0.72), macroWave * 0.5 + 0.5);
           diffuseColor.rgb *= forestTint;

           // Blend warm sunlit emerald/clover meadow floor in Area 4 (Flower Valley)
           float wMeadow = clamp(vBiome.y * 0.72, 0.0, 0.85);
           diffuseColor.rgb = mix(diffuseColor.rgb, meadowCol * vec3(0.62, 0.88, 0.48), wMeadow);

           // Blend subtle stony forest trail along winding trail spine
           float wTrail = clamp(vBiome.x * 0.82, 0.0, 0.88);
           diffuseColor.rgb = mix(diffuseColor.rgb, trailCol * vec3(0.82, 0.80, 0.75), wTrail);

           // Darken riverbank & plunge-pool perimeter with wet soil sheen
           float wWet = clamp(vBiome.z, 0.0, 1.0);
           diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.44, wWet * 0.85);`
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
           roughnessFactor = mix(roughnessFactor, 0.16, clamp(vBiome.z, 0.0, 1.0));`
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

