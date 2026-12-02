import React, { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { GraphicsQuality } from '../../types/studio';
import { PLANET_SEA_RADIUS, samplePlanetSurface } from './planetMath';

interface Props {
  quality: GraphicsQuality;
  paused?: boolean;
  sunPosition: [number, number, number];
}

const OCEAN_VERTEX_SHADER = `
  attribute float aWaterDepth;
  uniform float uTime;
  varying vec3 vWorldPosW;
  varying vec3 vDirW;
  varying float vDepthW;
  varying float vWaveH;

  void main() {
    vec3 dir = normalize(position);
    float deepMask = smoothstep(0.0, 1.35, max(0.0, aWaterDepth));

    // Seamless 3D spherical multi-wave swells along unit sphere direction
    float w1 = sin(dot(dir, vec3(0.72, 0.28, 0.63)) * 28.0 + uTime * 1.45);
    float w2 = cos(dot(dir, vec3(-0.54, 0.61, 0.58)) * 39.0 - uTime * 1.85);
    float w3 = sin(dot(dir, vec3(0.18, -0.78, 0.60)) * 54.0 + uTime * 2.35);
    float wave = (w1 * 0.065 + w2 * 0.042 + w3 * 0.025) * (0.25 + 0.75 * deepMask);

    vec3 displaced = dir * (${PLANET_SEA_RADIUS.toFixed(1)} + wave);
    vWorldPosW = (modelMatrix * vec4(displaced, 1.0)).xyz;
    vDirW = dir;
    vDepthW = aWaterDepth;
    vWaveH = wave;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(displaced, 1.0);
  }
`;

const OCEAN_FRAGMENT_SHADER = `
  uniform float uTime;
  uniform vec3 uSunDir;
  varying vec3 vWorldPosW;
  varying vec3 vDirW;
  varying float vDepthW;
  varying float vWaveH;

  void main() {
    if (vDepthW < -0.04) discard;

    vec3 radial = normalize(vDirW);
    vec3 viewDir = normalize(cameraPosition - vWorldPosW);

    // Procedural spherical tangent-plane ripple perturbation (pole/seam free)
    float rA = sin(dot(radial, vec3(0.8, -0.35, 0.48)) * 135.0 + uTime * 2.1);
    float rB = cos(dot(radial, vec3(-0.4, 0.72, 0.56)) * 165.0 - uTime * 2.6);
    vec3 surfN = normalize(radial + vec3(rA * 0.045, rB * 0.04, (rA - rB) * 0.035));

    float depth = max(0.0, vDepthW);
    vec3 abyssCol = vec3(0.022, 0.095, 0.24);
    vec3 midSeaCol = vec3(0.045, 0.24, 0.44);
    vec3 coralShallowCol = vec3(0.09, 0.52, 0.64);

    float shallowT = (1.0 - smoothstep(0.08, 1.45, depth)) * 0.78;
    float midT = 1.0 - smoothstep(0.9, 4.6, depth);
    vec3 waterCol = mix(abyssCol, midSeaCol, midT);
    waterCol = mix(waterCol, coralShallowCol, shallowT);

    // Fresnel sky & twilight atmospheric sheen
    float fresnel = pow(1.0 - max(0.0, dot(viewDir, surfN)), 3.2);
    vec3 skyReflect = vec3(0.28, 0.62, 0.92);
    waterCol = mix(waterCol, skyReflect, fresnel * 0.52);

    // Crisp sun specular sparkle over curved ocean waves
    vec3 sunD = normalize(uSunDir);
    vec3 halfV = normalize(sunD + viewDir);
    float spec = pow(max(0.0, dot(surfN, halfV)), 96.0);
    float crestGlint = smoothstep(0.045, 0.11, vWaveH) * 0.12;
    waterCol += vec3(1.0, 0.95, 0.82) * (spec * 1.15 + crestGlint);

    // Tight animated shoreline surf foam strictly at coast edge
    float foamPulse = 0.5 + 0.5 * sin(depth * 28.0 - uTime * 2.9 + rA * 1.4);
    float shoreFoam = (1.0 - smoothstep(0.01, 0.34, depth)) * (0.4 + 0.6 * foamPulse);
    waterCol = mix(waterCol, vec3(0.90, 0.97, 1.0), clamp(shoreFoam * 0.82, 0.0, 0.88));

    float alpha = clamp(0.62 + smoothstep(0.0, 1.8, depth) * 0.34 + shoreFoam * 0.2, 0.52, 0.95);
    gl_FragColor = vec4(waterCol, alpha);
  }
`;

export const SphericalOceanMesh: React.FC<Props> = ({ quality, paused = false, sunPosition }) => {
  const timeUniform = useMemo(() => ({ value: 0 }), []);
  const sunUniform = useMemo(() => ({ value: new THREE.Vector3(...sunPosition).normalize() }), []);

  useEffect(() => {
    sunUniform.value.set(...sunPosition).normalize();
  }, [sunPosition, sunUniform]);

  const geometry = useMemo(() => {
    const detail = quality === 'low' ? 14 : quality === 'medium' ? 22 : 30;
    const geo = new THREE.IcosahedronGeometry(PLANET_SEA_RADIUS, detail);
    const pos = geo.attributes.position;
    const depthArr = new Float32Array(pos.count);
    const dir = new THREE.Vector3();

    for (let i = 0; i < pos.count; i++) {
      dir.set(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize();
      const surf = samplePlanetSurface(dir.x, dir.y, dir.z);
      depthArr[i] = PLANET_SEA_RADIUS - surf.radius;
    }

    geo.setAttribute('aWaterDepth', new THREE.BufferAttribute(depthArr, 1));
    return geo;
  }, [quality]);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: timeUniform,
          uSunDir: sunUniform,
        },
        vertexShader: OCEAN_VERTEX_SHADER,
        fragmentShader: OCEAN_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
      }),
    [timeUniform, sunUniform]
  );

  useFrame((_, rawDelta) => {
    if (paused) return;
    timeUniform.value += Math.min(rawDelta, 0.05);
  });

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  return <mesh name="SphericalPlanetaryOcean" geometry={geometry} material={material} renderOrder={2} />;
};

