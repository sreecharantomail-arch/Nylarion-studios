import React, { useEffect, useMemo } from 'react';
import { Sparkles } from '@react-three/drei';
import * as THREE from 'three';
import type { GraphicsQuality } from '../../types/studio';
import { PLANET_SEA_RADIUS } from './planetMath';

interface Props {
  quality: GraphicsQuality;
  skyTopColor: string;
}

const ATMO_VERTEX = `
  varying vec3 vNormalA;
  varying vec3 vViewPosA;
  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormalA = normalize(normalMatrix * normal);
    vViewPosA = -mvPos.xyz;
    gl_Position = projectionMatrix * mvPos;
  }
`;

const ATMO_FRAGMENT = `
  varying vec3 vNormalA;
  varying vec3 vViewPosA;
  uniform vec3 uGlowColor;
  void main() {
    vec3 n = normalize(vNormalA);
    vec3 v = normalize(vViewPosA);
    float rim = pow(clamp(0.65 - dot(n, v), 0.0, 1.0), 2.8);
    gl_FragColor = vec4(uGlowColor, rim * 0.62);
  }
`;

const SPACE_SKY_VERTEX = `
  varying vec3 vDirS;
  void main() {
    vDirS = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SPACE_SKY_FRAGMENT = `
  varying vec3 vDirS;
  uniform vec3 uTopColor;
  void main() {
    float h = clamp(vDirS.y * 0.5 + 0.5, 0.0, 1.0);
    vec3 horizon = mix(vec3(0.025, 0.045, 0.095), uTopColor, 0.65);
    vec3 zenith = mix(vec3(0.015, 0.025, 0.065), uTopColor * 0.72, 0.5);
    vec3 col = mix(horizon, zenith, smoothstep(0.15, 0.9, h));
    gl_FragColor = vec4(col, 1.0);
  }
`;

export const PlanetAtmosphere: React.FC<Props> = ({ quality, skyTopColor }) => {
  const atmoMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uGlowColor: { value: new THREE.Color('#42b8ff') },
        },
        vertexShader: ATMO_VERTEX,
        fragmentShader: ATMO_FRAGMENT,
        side: THREE.BackSide,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    []
  );

  const spaceMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTopColor: { value: new THREE.Color(skyTopColor) },
        },
        vertexShader: SPACE_SKY_VERTEX,
        fragmentShader: SPACE_SKY_FRAGMENT,
        side: THREE.BackSide,
        depthWrite: false,
      }),
    []
  );

  useEffect(() => {
    spaceMat.uniforms.uTopColor.value.set(skyTopColor);
  }, [skyTopColor, spaceMat]);

  useEffect(() => {
    return () => {
      atmoMat.dispose();
      spaceMat.dispose();
    };
  }, [atmoMat, spaceMat]);

  const count = quality === 'low' ? 65 : quality === 'medium' ? 140 : 240;

  return (
    <group name="SphericalPlanetAtmosphere">
      {/* Celestial gradient backdrop */}
      <mesh material={spaceMat}>
        <sphereGeometry args={[340, 24, 16]} />
      </mesh>

      {/* Rayleigh sapphire atmospheric halo hugging planet curvature */}
      <mesh material={atmoMat}>
        <sphereGeometry args={[PLANET_SEA_RADIUS + 14.5, 36, 24]} />
      </mesh>

      {/* Deep orbit subtle starfield */}
      <Sparkles count={count} scale={[290, 290, 290]} size={2.6} speed={0.08} color="#bfe8ff" opacity={0.72} />

      {/* Biome-anchored particle emitters: Desert Sandstorm, Polar Snowfall, Forest/Royal Motes */}
      <Sparkles
        count={Math.floor(count * 0.45)}
        position={[PLANET_SEA_RADIUS * 0.94, PLANET_SEA_RADIUS * 0.11, PLANET_SEA_RADIUS * 0.36]}
        scale={[28, 12, 28]}
        size={quality === 'high' ? 3.2 : 2.4}
        speed={1.35}
        color="#f5c678"
        opacity={0.72}
      />
      <Sparkles
        count={Math.floor(count * 0.45)}
        position={[-PLANET_SEA_RADIUS * 0.06, PLANET_SEA_RADIUS * 0.96, PLANET_SEA_RADIUS * 0.36]}
        scale={[28, 12, 28]}
        size={quality === 'high' ? 3.4 : 2.6}
        speed={0.95}
        color="#e6f7ff"
        opacity={0.8}
      />
      <Sparkles
        count={Math.floor(count * 0.35)}
        position={[PLANET_SEA_RADIUS * 0.06, PLANET_SEA_RADIUS * 0.25, PLANET_SEA_RADIUS * 0.99]}
        scale={[26, 10, 26]}
        size={2.8}
        speed={0.45}
        color="#8ef7ff"
        opacity={0.68}
      />
    </group>
  );
};

