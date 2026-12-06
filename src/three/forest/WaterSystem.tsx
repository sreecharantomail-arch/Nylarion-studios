import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Sparkles } from '@react-three/drei';
import * as THREE from 'three';
import type { GraphicsQuality } from '../../types/studio';
import {
  getStreamCenterZ,
  getTrailCenterX,
  WATER_POOL_CENTER,
  WATER_SURFACE_Y,
  WATERFALL_SOURCE,
} from './forestTerrain';
import { ROYAL_CASTLE_CENTER } from '../castles/castleLayout';

interface Props {
  quality: GraphicsQuality;
  paused?: boolean;
}

const STREAM_VERTEX_SHADER = `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  uniform float uTime;

  void main() {
    vUv = uv;
    vec3 p = position;
    vec4 wp = modelMatrix * vec4(p, 1.0);
    // Subtle micro surface undulation
    wp.y += sin(wp.x * 2.1 - uTime * 3.1) * cos(wp.z * 2.4 + uTime * 2.3) * 0.014;
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const STREAM_FRAGMENT_SHADER = `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  uniform float uTime;
  uniform vec2 uPoolCenter;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  void main() {
    // Dual scrolling ripple normals oriented downstream (+X)
    vec2 flow1 = vWorldPos.xz * vec2(0.55, 0.85) + vec2(-uTime * 0.85, uTime * 0.14);
    vec2 flow2 = vWorldPos.xz * vec2(1.25, 1.55) + vec2(-uTime * 1.45, -uTime * 0.22);
    float r1 = noise(flow1 * 2.4);
    float r2 = noise(flow2 * 3.1);
    float wave = r1 * 0.6 + r2 * 0.4;

    vec3 n = normalize(vec3((r1 - 0.5) * 0.36, 1.0, (r2 - 0.5) * 0.36));
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(1.0 - clamp(dot(viewDir, n), 0.0, 1.0), 3.0);

    // Rich alpine emerald-sapphire depth + sunlit sky reflection + lively rapids even when viewed overhead
    vec3 deepWater = vec3(0.08, 0.28, 0.40);
    vec3 shallowWater = vec3(0.18, 0.48, 0.56);
    vec3 skyReflect = vec3(0.46, 0.72, 0.96);
    vec3 sunGlint = vec3(1.0, 0.91, 0.68);

    vec3 baseCol = mix(deepWater, shallowWater, wave * 0.75);
    // Sunlit shallow stream & plunge-pool riverbed caustic shimmer
    float cA = sin(vWorldPos.x * 4.2 + uTime * 2.6 + cos(vWorldPos.z * 3.8 - uTime * 1.9));
    float cB = cos(vWorldPos.z * 5.1 - uTime * 2.2 + sin(vWorldPos.x * 3.6 + uTime * 1.5));
    float bedCaustic = smoothstep(0.42, 0.95, abs(cA * cB) + 0.2);
    baseCol += vec3(0.16, 0.36, 0.34) * bedCaustic;
    vec3 col = mix(baseCol, skyReflect, clamp(fresnel * 0.78 + 0.24, 0.0, 0.90));

    // Specular sun highlight along ripples
    vec3 sunDir = normalize(vec3(0.48, 0.72, 0.50));
    vec3 halfVec = normalize(sunDir + viewDir);
    float spec = pow(max(dot(n, halfVec), 0.0), 40.0);
    col += sunGlint * spec * 1.45;

    // Aerated whitewater foam rings radiating from waterfall plunge center + flowing brook riffles
    float dPool = length(vWorldPos.xz - uPoolCenter);
    float ringWave = sin(dPool * 3.6 - uTime * 4.6) * 0.5 + 0.5;
    float plungeFoam = (1.0 - smoothstep(1.2, 5.2, dPool)) * smoothstep(0.42, 0.85, wave + ringWave * 0.45);
    float streamFoam = smoothstep(0.60, 0.86, wave) * 0.55;
    float foam = clamp(plungeFoam + streamFoam, 0.0, 1.0);
    col = mix(col, vec3(0.88, 0.96, 1.0), foam * 0.76);

    // Soft feathered bank edge alpha
    float edgeAlpha = smoothstep(0.0, 0.30, vUv.y) * smoothstep(1.0, 0.70, vUv.y);
    float alpha = clamp((0.76 + fresnel * 0.2 + foam * 0.22) * edgeAlpha, 0.0, 0.96);

    gl_FragColor = vec4(col, alpha);
  }
`;

const CASCADE_VERTEX_SHADER = `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vNormalW;
  uniform float uTime;

  void main() {
    vUv = uv;
    vec3 p = position;
    // Slight parabolic bulge outward along chute
    float fallT = 1.0 - uv.y;
    p.z += sin(fallT * 3.14159) * 0.55;
    p.z += sin(uv.y * 12.0 + uTime * 7.0) * 0.045 * fallT;
    vec4 wp = modelMatrix * vec4(p, 1.0);
    vWorldPos = wp.xyz;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const CASCADE_FRAGMENT_SHADER = `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vNormalW;
  uniform float uTime;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  void main() {
    float n1 = noise(vec2(vUv.x * 14.0, vUv.y * 5.5 + uTime * 3.4));
    float n2 = noise(vec2(vUv.x * 26.0 + 1.7, vUv.y * 10.0 + uTime * 5.1));
    float streak = clamp(n1 * 0.62 + n2 * 0.52, 0.0, 1.0);

    vec3 tealCore = vec3(0.18, 0.52, 0.68);
    vec3 whiteFoam = vec3(0.92, 0.97, 1.0);
    vec3 col = mix(tealCore, whiteFoam, smoothstep(0.32, 0.84, streak));

    // Sunlit sparkle near cascade crest & mist bottom
    float crestBoost = smoothstep(0.75, 1.0, vUv.y) * 0.35 + (1.0 - smoothstep(0.0, 0.28, vUv.y)) * 0.45;
    col = mix(col, whiteFoam, crestBoost);

    float sideFeather = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x);
    float topBottomFeather = smoothstep(0.0, 0.08, vUv.y) * smoothstep(1.0, 0.92, vUv.y);
    float alpha = clamp((0.68 + streak * 0.32) * sideFeather * topBottomFeather, 0.0, 0.94);

    gl_FragColor = vec4(col, alpha);
  }
`;

export const WaterSystem: React.FC<Props> = ({ quality, paused = false }) => {
  const timeUniform = useMemo(() => ({ value: 0 }), []);

  // Build curved flowing brook ribbon mesh aligned with getStreamCenterZ(x)
  const streamGeo = useMemo(() => {
    const segsX = quality === 'low' ? 36 : 72;
    const segsZ = 8;
    const geo = new THREE.PlaneGeometry(54, 3.8, segsX, segsZ);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const localX = pos.getX(i);
      const localZ = pos.getZ(i);
      const worldX = localX + 14.0; // Span X from -13 to +41
      const widenPool = worldX < -4.5 ? 2.1 - (worldX + 13.0) * 0.12 : 1.0;
      const worldZ = getStreamCenterZ(worldX) + localZ * Math.max(1.0, widenPool);
      pos.setXYZ(i, worldX, WATER_SURFACE_Y, worldZ);
    }
    geo.computeVertexNormals();
    return geo;
  }, [quality]);

  const poolGeo = useMemo(() => {
    const g = new THREE.CircleGeometry(5.2, quality === 'low' ? 28 : 48);
    g.rotateX(-Math.PI / 2);
    // Keep soft UV edge attenuation in ShaderMaterial: map radial distance into vUv.y in [0.05..0.95]
    const uv = g.attributes.uv;
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      const pz = pos.getZ(i);
      const radial = Math.min(1, Math.hypot(px, pz) / 5.2);
      uv.setXY(i, 0.5, 0.5 - radial * 0.49);
    }
    return g;
  }, [quality]);

  const fountainWaterGeo = useMemo(() => {
    const g = new THREE.CircleGeometry(2.55, 28);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position;
    const uv = g.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const radial = Math.min(1, Math.hypot(pos.getX(i), pos.getZ(i)) / 2.55);
      uv.setXY(i, 0.5, 0.5 - radial * 0.44);
    }
    return g;
  }, []);

  const chasmRiverGeo = useMemo(() => {
    const g = new THREE.PlaneGeometry(46, 10.5, 20, 8);
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);

  const cascadeGeo = useMemo(() => {
    return new THREE.PlaneGeometry(4.4, 9.8, 18, 28);
  }, []);

  const streamMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: timeUniform,
          uPoolCenter: { value: new THREE.Vector2(WATER_POOL_CENTER.x, WATER_POOL_CENTER.z) },
        },
        vertexShader: STREAM_VERTEX_SHADER,
        fragmentShader: STREAM_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
      }),
    [timeUniform]
  );

  const cascadeMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uTime: timeUniform },
        vertexShader: CASCADE_VERTEX_SHADER,
        fragmentShader: CASCADE_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    [timeUniform]
  );

  const splashRef = useRef<THREE.Group>(null);
  const fountainWaterRef = useRef<THREE.Mesh>(null);
  const chasmRiverRef = useRef<THREE.Mesh>(null);

  useFrame(({ camera }, rawDelta) => {
    if (fountainWaterRef.current) {
      const dx = camera.position.x - 38.8;
      const dz = camera.position.z - ROYAL_CASTLE_CENTER.z;
      fountainWaterRef.current.visible = dx * dx + dz * dz < 85 * 85;
    }
    if (chasmRiverRef.current) {
      const dx = camera.position.x;
      const dz = camera.position.z + 93.5;
      chasmRiverRef.current.visible = dx * dx + dz * dz < 85 * 85;
    }
    if (paused) return;
    timeUniform.value += Math.min(rawDelta, 0.05);
  });

  useEffect(() => {
    return () => {
      streamGeo.dispose();
      poolGeo.dispose();
      fountainWaterGeo.dispose();
      chasmRiverGeo.dispose();
      cascadeGeo.dispose();
      streamMat.dispose();
      cascadeMat.dispose();
    };
  }, [streamGeo, poolGeo, fountainWaterGeo, chasmRiverGeo, cascadeGeo, streamMat, cascadeMat]);

  const fordX = getTrailCenterX(-26.8);
  const fordZ = getStreamCenterZ(fordX);

  return (
    <group name="WaterfallSanctuaryWater">
      {/* Tranquil emerald-sapphire plunge pool seated strictly inside gorge basin */}
      <mesh
        geometry={poolGeo}
        material={streamMat}
        position={[WATER_POOL_CENTER.x - 0.65, WATER_SURFACE_Y + 0.01, WATER_POOL_CENTER.z]}
      />

      {/* Winding downstream forest brook */}
      <mesh geometry={streamGeo} material={streamMat} />

      {/* Royal Courtyard Fountain glistening water basin */}
      <mesh
        ref={fountainWaterRef}
        geometry={fountainWaterGeo}
        material={streamMat}
        position={[38.8, ROYAL_CASTLE_CENTER.y + 0.62, ROYAL_CASTLE_CENTER.z]}
      />

      {/* Northern Misty Gorge Chasm river beneath the Ancient Ruined Stone Bridge */}
      <mesh
        ref={chasmRiverRef}
        geometry={chasmRiverGeo}
        material={streamMat}
        position={[0, -1.52, -93.5]}
      />

      {/* Main tumbling waterfall cascade sheet & backing foam veil */}
      <mesh
        geometry={cascadeGeo}
        material={cascadeMat}
        position={[WATERFALL_SOURCE.x + 2.2, WATER_SURFACE_Y + 4.75, WATERFALL_SOURCE.z]}
        rotation={[-0.14, Math.PI * 0.48, 0]}
      />
      <mesh
        geometry={cascadeGeo}
        material={cascadeMat}
        position={[WATERFALL_SOURCE.x + 1.85, WATER_SURFACE_Y + 4.65, WATERFALL_SOURCE.z + 0.35]}
        rotation={[-0.12, Math.PI * 0.44, 0]}
        scale={[0.78, 0.96, 1]}
      />

      {/* Rising plunge mist & sparkling spray droplets */}
      <group ref={splashRef} position={[WATER_POOL_CENTER.x - 1.4, WATER_SURFACE_Y + 1.1, WATER_POOL_CENTER.z]}>
        <Sparkles
          count={quality === 'low' ? 35 : quality === 'medium' ? 75 : quality === 'ultra' ? 160 : 130}
          scale={[6.2, 3.2, 6.2]}
          size={quality === 'high' || quality === 'ultra' ? 4.4 : 3.2}
          speed={0.85}
          color="#d9f4ff"
          opacity={0.72}
        />
        <pointLight position={[1.2, 1.4, 0.8]} color="#68d8ff" intensity={3.4} distance={18} decay={2} />
      </group>

      {/* Low stone ford slabs across the shallow brook along the horse trail */}
      <group position={[fordX, WATER_SURFACE_Y + 0.04, fordZ]}>
        {[-1.5, -0.5, 0.5, 1.5].map((zOff, idx) => (
          <mesh
            key={idx}
            position={[Math.sin(idx * 1.4) * 0.25, 0.02, zOff * 0.8]}
            rotation={[0, idx * 0.7, 0]}
            receiveShadow={quality !== 'low'}
          >
            <cylinderGeometry args={[0.92 - (idx % 2) * 0.14, 1.05, 0.24, 9]} />
            <meshStandardMaterial color="#3c444c" roughness={0.28} metalness={0.08} />
          </mesh>
        ))}
      </group>
    </group>
  );
};
