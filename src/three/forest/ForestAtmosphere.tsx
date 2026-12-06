import React, { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { Sparkles } from '@react-three/drei';
import * as THREE from 'three';
import type { GraphicsQuality } from '../../types/studio';
import { getTrailCenterX, sampleTerrainY } from './forestTerrain';

interface Props {
  quality: GraphicsQuality;
  paused?: boolean;
  skyTopColor: string;
}

const SUNBEAM_VERTEX = `
  varying vec2 vUv;
  varying vec3 vNormalV;
  varying vec3 vViewPos;

  void main() {
    vUv = uv;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewPos = -mvPos.xyz;
    vNormalV = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const SUNBEAM_FRAGMENT = `
  varying vec2 vUv;
  varying vec3 vNormalV;
  varying vec3 vViewPos;
  uniform float uTime;
  uniform vec3 uColor;
  uniform float uIntensity;

  void main() {
    vec3 viewDir = normalize(vViewPos);
    float edgeFade = pow(abs(dot(normalize(vNormalV), viewDir)), 1.65);
    float verticalFade = smoothstep(0.0, 0.25, vUv.y) * (1.0 - smoothstep(0.65, 1.0, vUv.y));
    float pulse = 0.85 + 0.15 * sin(uTime * 0.7 + vUv.x * 6.2831);
    float alpha = edgeFade * verticalFade * uIntensity * pulse;
    gl_FragColor = vec4(uColor, alpha);
  }
`;

const SKY_VERTEX = `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_FRAGMENT = `
  varying vec3 vWorldDir;
  uniform vec3 uZenithColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uSunColor;
  uniform vec3 uSunDir;
  uniform float uTime;

  float cloudNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5453);
    float b = fract(sin(dot(i + vec2(1.0, 0.0), vec2(127.1, 311.7))) * 43758.5453);
    float c = fract(sin(dot(i + vec2(0.0, 1.0), vec2(127.1, 311.7))) * 43758.5453);
    float d = fract(sin(dot(i + vec2(1.0, 1.0), vec2(127.1, 311.7))) * 43758.5453);
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  void main() {
    float h = clamp(vWorldDir.y, -0.15, 1.0);
    float horizonT = smoothstep(-0.04, 0.55, h);
    vec3 sky = mix(uHorizonColor, uZenithColor, horizonT);

    // Crisp upper-canopy sun scatter & procedural layered cloud wisps coherent with /planet sky
    vec3 dir = normalize(vWorldDir);
    float sunAlign = max(dot(dir, normalize(uSunDir)), 0.0);
    float halo = pow(sunAlign, 36.0) * 0.28 + pow(sunAlign, 180.0) * 0.65;
    float upperMask = smoothstep(0.06, 0.42, h);
    sky += uSunColor * halo * upperMask;

    if (h > 0.02) {
      vec2 cp = dir.xz / (h + 0.20) * 1.45 + vec2(uTime * 0.009, uTime * 0.005);
      float fbm = cloudNoise(cp) * 0.65 + cloudNoise(cp * 2.2 + 1.3) * 0.35;
      float cloud = smoothstep(0.56, 0.86, fbm) * upperMask;
      vec3 cloudCol = mix(uHorizonColor * 0.85 + vec3(0.28), uSunColor * 0.98, clamp(0.35 + pow(sunAlign, 3.0) * 0.55, 0.0, 1.0));
      sky = mix(sky, cloudCol, cloud * 0.58);
    }

    gl_FragColor = vec4(sky, 1.0);
  }
`;

export const ForestAtmosphere: React.FC<Props> = ({ quality, paused = false, skyTopColor }) => {
  const timeUniform = useMemo(() => ({ value: 0 }), []);

  const skyMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uZenithColor: { value: new THREE.Color(skyTopColor) },
          uHorizonColor: { value: new THREE.Color('#1a2c38') },
          uSunColor: { value: new THREE.Color('#ffecc4') },
          uSunDir: { value: new THREE.Vector3(0.45, 0.56, -0.68).normalize() },
          uTime: timeUniform,
        },
        vertexShader: SKY_VERTEX,
        fragmentShader: SKY_FRAGMENT,
        side: THREE.BackSide,
        depthWrite: false,
      }),
    []
  );

  useEffect(() => {
    skyMat.uniforms.uZenithColor.value.set(skyTopColor);
  }, [skyTopColor, skyMat]);

  const rayGeo = useMemo(() => new THREE.CylinderGeometry(1.1, 4.6, 22, 16, 1, true), []);
  const rayMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: timeUniform,
          uColor: { value: new THREE.Color('#fff0c8') },
          uIntensity: { value: 0.065 },
        },
        vertexShader: SUNBEAM_VERTEX,
        fragmentShader: SUNBEAM_FRAGMENT,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    [timeUniform]
  );

  // Curated volumetric sunbeams filtering across key vista areas
  const sunbeams = useMemo(
    () => [
      { pos: [getTrailCenterX(24) + 1.8, sampleTerrainY(0, 24) + 9.5, 24] as const, rot: [0.24, 0, -0.34] as const, s: 1.0 },
      { pos: [getTrailCenterX(5) - 2.2, sampleTerrainY(0, 5) + 9.8, 5] as const, rot: [0.22, 0.3, -0.32] as const, s: 1.1 },
      { pos: [-8.5, sampleTerrainY(-8.5, -26) + 10.2, -26] as const, rot: [0.26, -0.1, -0.36] as const, s: 1.25 },
      { pos: [getTrailCenterX(-48) - 1.5, sampleTerrainY(-2, -48) + 10.0, -48] as const, rot: [0.2, 0.1, -0.34] as const, s: 1.35 },
      { pos: [2.5, sampleTerrainY(2.5, -56) + 10.2, -56] as const, rot: [0.22, 0, -0.32] as const, s: 1.25 },
    ],
    []
  );

  // Distant pine mountain silhouette ring framing boundless horizon depth across forest & both citadels
  const horizonRidgeGeo = useMemo(() => {
    const g = new THREE.CylinderGeometry(162, 178, 28, 48, 1, true);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      if (y > 0) {
        const ang = Math.atan2(pos.getZ(i), pos.getX(i));
        const peak =
          Math.sin(ang * 7) * 5.2 +
          Math.cos(ang * 13 + 0.8) * 3.6 +
          Math.sin(ang * 23) * 1.8;
        pos.setY(i, y + peak);
      }
    }
    g.computeVertexNormals();
    return g;
  }, []);

  useFrame((_, rawDelta) => {
    if (paused) return;
    timeUniform.value += Math.min(rawDelta, 0.05);
  });

  useEffect(() => {
    return () => {
      skyMat.dispose();
      rayGeo.dispose();
      rayMat.dispose();
      horizonRidgeGeo.dispose();
    };
  }, [skyMat, rayGeo, rayMat, horizonRidgeGeo]);

  const moteCount = quality === 'low' ? 110 : quality === 'medium' ? 240 : quality === 'ultra' ? 560 : 440;

  return (
    <group name="ForestAtmosphere">
      {/* Enchanted atmospheric sky dome */}
      <mesh material={skyMat} position={[0, 8, -48]}>
        <sphereGeometry args={[245, 24, 16]} />
      </mesh>

      {/* Distant misty evergreen treeline & mountain ridge silhouette */}
      <mesh geometry={horizonRidgeGeo} position={[0, 5.5, -48]}>
        <meshStandardMaterial color="#0d1e1b" roughness={0.96} side={THREE.BackSide} />
      </mesh>

      {/* Golden volumetric light shafts filtering through canopy */}
      {sunbeams.map((b, idx) => (
        <mesh
          key={idx}
          geometry={rayGeo}
          material={rayMat}
          position={[b.pos[0], b.pos[1], b.pos[2]]}
          rotation={[b.rot[0], b.rot[1], b.rot[2]]}
          scale={[b.s, 1.0, b.s]}
        />
      ))}

      {/* Sunlit pollen, morning dew motes, and subtle emerald-gold fireflies */}
      <Sparkles
        count={moteCount}
        scale={[124, 14, 175]}
        position={[0, 5.0, -48]}
        size={quality === 'high' || quality === 'ultra' ? 3.2 : 2.4}
        speed={0.32}
        color="#ffe29a"
        opacity={0.68}
      />
      <Sparkles
        count={Math.floor(moteCount * 0.5)}
        scale={[110, 11, 165]}
        position={[0, 3.6, -48]}
        size={2.6}
        speed={0.28}
        color="#7df4ff"
        opacity={0.55}
      />
    </group>
  );
};

