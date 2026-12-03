import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Sparkles } from '@react-three/drei';
import * as THREE from 'three';
import type { GraphicsQuality } from '../../types/studio';
import { PLANET_SEA_RADIUS, type PlanetRegionId } from './planetMath';
import { PLANET_QUALITY_PROFILES } from './planetQuality';

interface Props {
  quality: GraphicsQuality;
  skyTopColor: string;
  orbitGlobe: boolean;
  activeRegion: PlanetRegionId;
  renderOriginRef: React.MutableRefObject<THREE.Vector3>;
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
    float rim = pow(clamp(0.66 - dot(n, v), 0.0, 1.0), 2.6);
    gl_FragColor = vec4(uGlowColor, rim * 0.58);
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
  uniform vec3 uUpDir;
  uniform float uOrbit;
  void main() {
    float localElev = dot(normalize(vDirS), normalize(uUpDir));
    float upBand = smoothstep(-0.18, 0.52, localElev);
    float horizonGlow = exp(-abs(localElev) * 4.5) * (1.0 - uOrbit * 0.7);
    vec3 horizonCol = mix(vec3(0.08, 0.16, 0.28), uTopColor * 1.18 + vec3(0.10, 0.14, 0.18), 1.0 - uOrbit * 0.65);
    vec3 zenithCol = mix(uTopColor * 0.85, vec3(0.015, 0.028, 0.072), uOrbit * 0.72);
    vec3 col = mix(horizonCol, zenithCol, upBand);
    col = mix(col, uTopColor * 1.32 + vec3(0.16, 0.18, 0.20), horizonGlow * 0.45);
    gl_FragColor = vec4(col, 1.0);
  }
`;

export const PlanetAtmosphere: React.FC<Props> = ({
  quality,
  skyTopColor,
  orbitGlobe,
  activeRegion,
  renderOriginRef,
}) => {
  const coreGroupRef = useRef<THREE.Group>(null);
  const skyDomeRef = useRef<THREE.Mesh>(null);
  const localFxRef = useRef<THREE.Group>(null);
  const tmpUpRef = useRef(new THREE.Vector3(0, 1, 0));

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
          uUpDir: { value: new THREE.Vector3(0, 1, 0) },
          uOrbit: { value: orbitGlobe ? 1 : 0 },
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
    spaceMat.uniforms.uOrbit.value = orbitGlobe ? 1 : 0;
  }, [skyTopColor, orbitGlobe, spaceMat]);

  useEffect(() => {
    return () => {
      atmoMat.dispose();
      spaceMat.dispose();
    };
  }, [atmoMat, spaceMat]);

  useFrame(({ camera }) => {
    const o = renderOriginRef.current;
    // Planet-core-centered atmosphere shell sits at -renderOrigin in camera space
    if (coreGroupRef.current) {
      coreGroupRef.current.position.set(-o.x, -o.y, -o.z);
    }
    // Celestial sky dome follows camera smoothly and aligns gradient with local radial up
    if (skyDomeRef.current) {
      skyDomeRef.current.position.copy(camera.position);
      const r = orbitGlobe ? 55000 : 7200;
      skyDomeRef.current.scale.setScalar(r);
      tmpUpRef.current.set(o.x, o.y, o.z);
      if (tmpUpRef.current.lengthSq() > 1) {
        tmpUpRef.current.normalize();
      } else {
        tmpUpRef.current.set(0, 1, 0);
      }
      spaceMat.uniforms.uUpDir.value.copy(tmpUpRef.current);
    }
  });

  const prof = PLANET_QUALITY_PROFILES[quality];
  const count = prof.particleCount;
  const localColor =
    activeRegion === 'desert-dunes'
      ? '#f5c678'
      : activeRegion === 'frozen-glacier'
      ? '#e6f7ff'
      : '#8ef7ff';

  return (
    <group name="SphericalPlanetAtmosphere">
      <mesh ref={skyDomeRef} material={spaceMat} frustumCulled={false}>
        <sphereGeometry args={[1, 24, 16]} />
      </mesh>

      <group ref={coreGroupRef}>
        {/* Rayleigh horizon scatter halo calibrated to 10,000 m sphere */}
        <mesh material={atmoMat} frustumCulled={false}>
          <sphereGeometry args={[PLANET_SEA_RADIUS + 1450.0, 42, 28]} />
        </mesh>
      </group>

      {/* Deep orbit subtle starfield */}
      <Sparkles
        count={count}
        scale={orbitGlobe ? [46000, 46000, 46000] : [6500, 6500, 6500]}
        size={orbitGlobe ? 220 : 28}
        speed={0.08}
        color="#bfe8ff"
        opacity={0.72}
      />

      {/* Local surface weather sparkles (sandstorm / Arctic snowfall / forest motes) around rider */}
      {!orbitGlobe && (
        <group ref={localFxRef} position={[0, 0, 0]}>
          <Sparkles
            count={Math.floor(count * 0.45)}
            scale={[56, 18, 56]}
            size={prof.particleSize}
            speed={activeRegion === 'desert-dunes' ? 1.45 : activeRegion === 'frozen-glacier' ? 0.95 : 0.48}
            color={localColor}
            opacity={0.76}
          />
        </group>
      )}
    </group>
  );
};
