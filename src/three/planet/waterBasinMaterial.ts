import * as THREE from 'three';

export const SHARED_BASIN_WATER_TIME = { value: 0 };

/**
 * Lightweight shared PBR ripple + caustic shimmer material for courtyard fountains,
 * garden ponds, village wells, horse troughs, and arcane crypt springs.
 */
export function createSharedWaterBasinMaterial(options: {
  color: string;
  emissive?: string;
  emissiveIntensity?: number;
  opacity?: number;
  causticTint?: string;
}): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: options.color,
    emissive: options.emissive ?? '#000000',
    emissiveIntensity: options.emissiveIntensity ?? 0.0,
    roughness: 0.08,
    metalness: 0.26,
    transparent: true,
    opacity: options.opacity ?? 0.84,
    envMapIntensity: 1.5,
  });

  const causticTint = new THREE.Color(options.causticTint ?? '#8ce8ff');
  mat.customProgramCacheKey = () => 'nylarion-basin-water-v2';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWaterTime = SHARED_BASIN_WATER_TIME;
    shader.uniforms.uCausticTint = { value: causticTint };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vWaterObjPos;
         varying vec3 vWaterAxisX;
         varying vec3 vWaterAxisZ;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vWaterObjPos = position;
         vWaterAxisX = normalize(normalMatrix * vec3(1.0, 0.0, 0.0));
         vWaterAxisZ = normalize(normalMatrix * vec3(0.0, 0.0, 1.0));`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform float uWaterTime;
         uniform vec3 uCausticTint;
         varying vec3 vWaterObjPos;
         varying vec3 vWaterAxisX;
         varying vec3 vWaterAxisZ;`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
         float wCa1 = sin(vWaterObjPos.x * 3.1 + uWaterTime * 2.1) * cos(vWaterObjPos.z * 2.8 - uWaterTime * 1.7);
         float wCa2 = sin((vWaterObjPos.x + vWaterObjPos.z) * 4.4 - uWaterTime * 2.6);
         float wCaust = smoothstep(0.32, 0.96, 0.5 + 0.5 * (wCa1 * 0.6 + wCa2 * 0.4));
         diffuseColor.rgb += uCausticTint * (wCaust * 0.24);`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
         float rX = cos(vWaterObjPos.x * 5.8 + uWaterTime * 2.8) * sin(vWaterObjPos.z * 5.2 - uWaterTime * 2.1);
         float rZ = sin(vWaterObjPos.z * 6.2 - uWaterTime * 2.5) * cos(vWaterObjPos.x * 4.9 + uWaterTime * 1.9);
         normal = normalize(normal + vWaterAxisX * (rX * 0.14) + vWaterAxisZ * (rZ * 0.14));`
      );
  };

  return mat;
}
