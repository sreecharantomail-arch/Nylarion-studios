import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Sparkles } from '@react-three/drei';
import * as THREE from 'three';
import type { GraphicsQuality } from '../../types/studio';
import { computeSphericalBasis, type PlanetEnvironmentSnapshot } from './planetEnvironment';
import { PLANET_SEA_RADIUS, type PlanetRegionId } from './planetMath';
import { PLANET_QUALITY_PROFILES } from './planetQuality';

interface Props {
  quality: GraphicsQuality;
  orbitGlobe: boolean;
  activeRegion: PlanetRegionId;
  renderOriginRef: React.MutableRefObject<THREE.Vector3>;
  envSnapshotRef: React.MutableRefObject<PlanetEnvironmentSnapshot>;
  paused?: boolean;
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
  uniform float uOrbit;
  uniform float uDayFactor;
  uniform float uStormFactor;
  void main() {
    vec3 n = normalize(vNormalA);
    vec3 v = normalize(vViewPosA);
    float rim = pow(clamp(0.66 - dot(n, v), 0.0, 1.0), 2.6);
    float vis = mix((0.18 + 0.82 * uDayFactor) * (1.0 - uStormFactor * 0.85), 1.0, uOrbit);
    gl_FragColor = vec4(uGlowColor, rim * 0.62 * vis);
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
  uniform vec3 uZenithColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uSunDirWorld;
  uniform vec3 uSunDiscColor;
  uniform vec3 uUpDir;
  uniform float uOrbit;
  uniform float uDayFactor;
  uniform float uTwilight;
  uniform float uAurora;
  uniform float uStormFactor;
  uniform float uLightning;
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
    vec3 dir = normalize(vDirS);
    vec3 up = normalize(uUpDir);
    vec3 sunD = normalize(uSunDirWorld);
    float localElev = dot(dir, up);
    float upBand = smoothstep(-0.14, 0.56, localElev);

    vec3 horizonCol = mix(uHorizonColor, vec3(0.05, 0.12, 0.24), uOrbit * 0.78);
    vec3 zenithCol = mix(uZenithColor, vec3(0.014, 0.026, 0.068), uOrbit * 0.78);
    vec3 col = mix(horizonCol, zenithCol, upBand);

    // Directional solar horizon scattering (amber sunrise/sunset glow in sun azimuth)
    float sunAlign = max(0.0, dot(dir, sunD));
    float horizonBand = exp(-abs(localElev) * 4.2) * (1.0 - uOrbit * 0.75);
    float azimuthGlow = pow(sunAlign, 4.0) * (0.28 + uTwilight * 0.72);
    col = mix(col, uSunDiscColor * 0.85, clamp(horizonBand * (0.24 + azimuthGlow), 0.0, 0.85));

    // Crisp Sun disc & corona above local horizon
    float aboveHorizonMask = smoothstep(-0.08, 0.06, localElev) + uOrbit * 0.85;
    float sunDisc = (pow(sunAlign, 22.0) * 0.22 + pow(sunAlign, 220.0) * 1.45) * (1.0 - uStormFactor * 0.75);
    col += uSunDiscColor * sunDisc * clamp(aboveHorizonMask, 0.0, 1.0);

    // Nighttime sapphire Moon disc opposite solar vector
    float nightMask = 1.0 - uDayFactor;
    if (nightMask > 0.02) {
      vec3 moonDir = normalize(-sunD + up * 0.42);
      float moonAlign = max(0.0, dot(dir, moonDir));
      float moonDisc = (pow(moonAlign, 36.0) * 0.14 + pow(moonAlign, 380.0) * 1.4) * smoothstep(-0.04, 0.10, localElev);
      col += vec3(0.76, 0.88, 1.0) * moonDisc * nightMask * (1.0 - uStormFactor * 0.8);
    }

    // Procedural twinkling starfield (visible at night and in high orbit)
    float starVis = clamp((smoothstep(0.04, 0.25, localElev) * nightMask) + (uOrbit * 0.85), 0.0, 1.0);
    if (starVis > 0.02 && uStormFactor < 0.85) {
      vec3 cell = floor(dir * 200.0);
      float h = fract(sin(dot(cell, vec3(12.9898, 78.233, 45.164))) * 43758.5453);
      if (h > 0.9955) {
        float twinkle = 0.65 + 0.35 * sin(uTime * 1.8 + h * 120.0);
        col += vec3(0.88, 0.94, 1.0) * smoothstep(0.9955, 0.9996, h) * starVis * twinkle * (1.0 - uStormFactor);
      }
    }

    // Procedural FBM sky clouds (billowy cumulus + high cirrus wisps) in Surface View
    if (uOrbit < 0.5 && localElev > 0.0) {
      float cloudHMask = smoothstep(0.01, 0.22, localElev) * (1.0 - uAurora * 0.35);
      if (cloudHMask > 0.01) {
        float invH = 1.0 / (localElev + 0.19);
        vec2 pCu = vec2(dir.x + dir.y * 0.37, dir.z - dir.y * 0.41) * (1.35 * invH) + vec2(uTime * 0.012, uTime * 0.006);
        float fbmCu = cloudNoise(pCu * 1.45) * 0.62 + cloudNoise(pCu * 3.15 + 1.7) * 0.38;
        float cirrus = smoothstep(0.58, 0.90, cloudNoise(vec2(pCu.x * 2.2, pCu.y * 0.75 + 4.1))) * (1.0 - uStormFactor * 0.65);

        float covStart = mix(0.56, 0.28, uStormFactor);
        float cumulus = smoothstep(covStart, covStart + 0.28, fbmCu);
        float edgeShade = clamp(0.62 + 0.38 * (1.0 - smoothstep(0.0, 0.36, fbmCu - covStart)) + pow(sunAlign, 3.0) * 0.42, 0.0, 1.28);
        vec3 cuDayCol = mix(uHorizonColor * 0.68 + vec3(0.24), vec3(0.99, 0.98, 0.96), clamp(edgeShade * (0.45 + 0.55 * uDayFactor), 0.0, 1.0));
        vec3 cuNightCol = mix(uZenithColor * 1.25 + vec3(0.04, 0.07, 0.14), vec3(0.24, 0.34, 0.52), clamp(pow(sunAlign, 2.0), 0.0, 0.6));
        vec3 cuLit = mix(cuNightCol, cuDayCol, uDayFactor);
        cuLit = mix(cuLit, uSunDiscColor * 1.15, clamp(uTwilight * (0.28 + pow(sunAlign, 3.0) * 0.65), 0.0, 0.85));
        cuLit = mix(cuLit, mix(uZenithColor * 0.52, vec3(0.24, 0.29, 0.36), 0.48), uStormFactor * 0.82);

        col = mix(col, cuLit, clamp((cumulus * (0.68 + uStormFactor * 0.24) + cirrus * 0.24) * cloudHMask, 0.0, 0.92));
      }
    }

    // Polar Aurora Borealis / Australis ribbons centered across polar horizon & mid sky
    if (uAurora > 0.02 && uOrbit < 0.5) {
      float waveA = sin(dir.x * 7.5 + sin(dir.z * 4.8 + uTime * 0.38) * 2.2 + uTime * 0.26) * 0.5 + 0.5;
      float waveB = cos(dir.z * 9.5 - sin(dir.x * 4.4 - uTime * 0.31) * 1.9) * 0.5 + 0.5;
      float arch = smoothstep(0.01, 0.09, localElev) * (1.0 - smoothstep(0.24, 0.65, localElev));
      vec3 aurCol = mix(vec3(0.12, 0.98, 0.64), vec3(0.38, 0.72, 1.0), waveB);
      col += aurCol * pow(waveA, 1.65) * arch * uAurora * 1.15 * (1.0 - uStormFactor * 0.65);
    }

    // Storm clouds darken zenith into moody storm slate & reflect sheet-lightning bursts
    if (uStormFactor > 0.02 && uOrbit < 0.5) {
      float deck = sin(dir.x * 7.5 + uTime * 0.16) * cos(dir.z * 6.8 - uTime * 0.12) * 0.5 + 0.5;
      vec3 cloudCol = mix(uZenithColor * 0.75, uHorizonColor * 0.62, deck);
      col = mix(col, cloudCol, uStormFactor * smoothstep(-0.08, 0.48, localElev) * 0.88);
    }
    col += vec3(0.75, 0.88, 1.0) * uLightning * 0.45;

    gl_FragColor = vec4(col, 1.0);
  }
`;

interface ParticleSlot {
  east: Float32Array;
  north: Float32Array;
  height: Float32Array;
  phase: Float32Array;
  speed: Float32Array;
}

const _locEast = new THREE.Vector3();
const _locNorth = new THREE.Vector3();
const _locUp = new THREE.Vector3();
const _baseNorm = new THREE.Vector3();

export const PlanetAtmosphere: React.FC<Props> = ({
  quality,
  orbitGlobe,
  activeRegion,
  renderOriginRef,
  envSnapshotRef,
  paused = false,
}) => {
  const coreGroupRef = useRef<THREE.Group>(null);
  const skyDomeRef = useRef<THREE.Mesh>(null);
  const streakLinesRef = useRef<THREE.LineSegments>(null);
  const flakePointsRef = useRef<THREE.Points>(null);

  const prof = PLANET_QUALITY_PROFILES[quality];
  const maxParticles = Math.max(36, prof.particleCount);

  const atmoMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uGlowColor: { value: new THREE.Color('#42b8ff') },
          uOrbit: { value: orbitGlobe ? 1 : 0 },
          uDayFactor: { value: 1 },
          uStormFactor: { value: 0 },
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
          uZenithColor: { value: new THREE.Color('#134678') },
          uHorizonColor: { value: new THREE.Color('#6ba6d8') },
          uSunDirWorld: { value: new THREE.Vector3(0.45, 0.72, 0.52).normalize() },
          uSunDiscColor: { value: new THREE.Color('#fff4d8') },
          uUpDir: { value: new THREE.Vector3(0, 1, 0) },
          uOrbit: { value: orbitGlobe ? 1 : 0 },
          uDayFactor: { value: 1 },
          uTwilight: { value: 0 },
          uAurora: { value: 0 },
          uStormFactor: { value: 0 },
          uLightning: { value: 0 },
          uTime: { value: 0 },
        },
        vertexShader: SPACE_SKY_VERTEX,
        fragmentShader: SPACE_SKY_FRAGMENT,
        side: THREE.BackSide,
        depthWrite: false,
      }),
    []
  );

  // Pooled local-tangent weather particle state & geometries (Rain/Sandstorm streaks + Snow/Dust/Mote flakes)
  const { streakGeo, streakMat, flakeGeo, flakeMat, slots } = useMemo(() => {
    const sPositions = new Float32Array(maxParticles * 2 * 3);
    const sGeo = new THREE.BufferGeometry();
    const sAttr = new THREE.BufferAttribute(sPositions, 3);
    sAttr.setUsage(THREE.DynamicDrawUsage);
    sGeo.setAttribute('position', sAttr);

    const sMat = new THREE.LineBasicMaterial({
      color: '#b8deff',
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });

    const fPositions = new Float32Array(maxParticles * 3);
    const fGeo = new THREE.BufferGeometry();
    const fAttr = new THREE.BufferAttribute(fPositions, 3);
    fAttr.setUsage(THREE.DynamicDrawUsage);
    fGeo.setAttribute('position', fAttr);

    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 32;
    const ctx2d = canvas.getContext('2d');
    if (ctx2d) {
      const grad = ctx2d.createRadialGradient(16, 16, 1, 16, 16, 15);
      grad.addColorStop(0, 'rgba(255,255,255,1)');
      grad.addColorStop(0.45, 'rgba(255,255,255,0.72)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx2d.fillStyle = grad;
      ctx2d.fillRect(0, 0, 32, 32);
    }
    const dotTex = new THREE.CanvasTexture(canvas);

    const fMat = new THREE.PointsMaterial({
      color: '#eef8ff',
      map: dotTex,
      size: 0.34,
      transparent: true,
      opacity: 0.55,
      alphaTest: 0.02,
      depthWrite: false,
      sizeAttenuation: true,
    });

    const data: ParticleSlot = {
      east: new Float32Array(maxParticles),
      north: new Float32Array(maxParticles),
      height: new Float32Array(maxParticles),
      phase: new Float32Array(maxParticles),
      speed: new Float32Array(maxParticles),
    };
    const boxSpan = 48;
    for (let i = 0; i < maxParticles; i++) {
      data.east[i] = (Math.random() - 0.5) * boxSpan;
      data.north[i] = (Math.random() - 0.5) * boxSpan;
      data.height[i] = -1 + Math.random() * 19;
      data.phase[i] = Math.random() * Math.PI * 2;
      data.speed[i] = 0.78 + Math.random() * 0.48;
    }

    return { streakGeo: sGeo, streakMat: sMat, flakeGeo: fGeo, flakeMat: fMat, slots: data };
  }, [maxParticles]);

  useEffect(() => {
    spaceMat.uniforms.uOrbit.value = orbitGlobe ? 1 : 0;
  }, [orbitGlobe, spaceMat]);

  useEffect(() => {
    return () => {
      atmoMat.dispose();
      spaceMat.dispose();
    };
  }, [atmoMat, spaceMat]);

  useEffect(() => {
    return () => {
      streakGeo.dispose();
      streakMat.dispose();
      flakeGeo.dispose();
      flakeMat.map?.dispose();
      flakeMat.dispose();
    };
  }, [streakGeo, streakMat, flakeGeo, flakeMat]);

  useFrame(({ camera }, rawDelta) => {
    const dt = paused ? 0 : Math.min(rawDelta, 0.06);
    const o = renderOriginRef.current;
    const env = envSnapshotRef.current;

    if (coreGroupRef.current) {
      coreGroupRef.current.position.set(-o.x, -o.y, -o.z);
    }

    if (skyDomeRef.current) {
      skyDomeRef.current.position.copy(camera.position);
      const r = orbitGlobe ? 55000 : 7200;
      skyDomeRef.current.scale.setScalar(r);

      if (o.lengthSq() > 1) {
        _baseNorm.copy(o).normalize();
      } else {
        _baseNorm.set(0, 1, 0);
      }

      const u = spaceMat.uniforms;
      u.uUpDir.value.copy(_baseNorm);
      u.uZenithColor.value.copy(env.skyZenithColor);
      u.uHorizonColor.value.copy(env.skyHorizonColor);
      u.uSunDirWorld.value.copy(env.planetSunDir);
      u.uSunDiscColor.value.copy(env.sunDiscColor);
      u.uDayFactor.value = env.dayFactor;
      u.uTwilight.value = env.twilightFactor;
      u.uAurora.value = env.auroraFactor;
      u.uStormFactor.value = env.stormIntensity;
      u.uLightning.value = env.lightningFlash;
      if (!paused) u.uTime.value += dt;
    }

    atmoMat.uniforms.uGlowColor.value.copy(env.atmosphereGlowColor);
    atmoMat.uniforms.uOrbit.value = orbitGlobe ? 1 : 0;
    atmoMat.uniforms.uDayFactor.value = env.dayFactor;
    atmoMat.uniforms.uStormFactor.value = env.stormIntensity;

    // Spherical Local-Tangent Precipitation (Rain streaks, Sandstorm gusts, Snowflakes & Ambient Motes)
    const streakMesh = streakLinesRef.current;
    const flakeMesh = flakePointsRef.current;
    if (orbitGlobe) {
      if (streakMesh) streakMesh.visible = false;
      if (flakeMesh) flakeMesh.visible = false;
      return;
    }

    if (o.lengthSq() > 1) {
      computeSphericalBasis(o, _locEast, _locNorth, _locUp);
    } else {
      _locEast.set(1, 0, 0);
      _locNorth.set(0, 0, 1);
      _locUp.set(0, 1, 0);
    }

    const rain = env.rainIntensity;
    const sand = env.sandstormIntensity;
    const snow = env.snowIntensity;
    const storm = env.stormIntensity;

    const showStreaks = rain > 0.04 || sand > 0.06;
    if (streakMesh) {
      streakMesh.visible = showStreaks;
      if (showStreaks) {
        const isSand = sand > rain;
        streakMat.color.set(isSand ? '#e8bd7a' : '#bfe2ff');
        streakMat.opacity = isSand
          ? Math.min(0.68, sand * 0.72)
          : Math.min(0.75, rain * 0.72 + storm * 0.16);

        const posAttr = streakGeo.getAttribute('position') as THREE.BufferAttribute;
        const arr = posAttr.array as Float32Array;
        const t = spaceMat.uniforms.uTime.value;
        const windE = env.windTangentEast;
        const windN = env.windTangentNorth;
        const windMul = isSand ? 21.0 * env.windStrength01 + 6.0 : 9.5 * env.windStrength01 + 1.5;
        const fallMul = isSand ? 2.4 : 18.5 + storm * 6.5;
        const lenUp = isSand ? 0.14 : 1.05 + storm * 0.45;
        const lenWind = isSand ? 1.55 : 0.42 * env.windStrength01;

        for (let i = 0; i < maxParticles; i++) {
          const sp = slots.speed[i];
          if (dt > 0) {
            slots.east[i] += windE * windMul * sp * dt;
            slots.north[i] += windN * windMul * sp * dt;
            slots.height[i] -= fallMul * sp * dt;
            if (slots.height[i] < -1.2) slots.height[i] += 18.5;
            if (slots.east[i] > 24) slots.east[i] -= 48;
            else if (slots.east[i] < -24) slots.east[i] += 48;
            if (slots.north[i] > 24) slots.north[i] -= 48;
            else if (slots.north[i] < -24) slots.north[i] += 48;
          }

          const e = slots.east[i];
          const n = slots.north[i];
          const h = slots.height[i] + (isSand ? Math.sin(t * 3.0 + slots.phase[i]) * 0.25 : 0);

          const px = _locEast.x * e + _locNorth.x * n + _locUp.x * h;
          const py = _locEast.y * e + _locNorth.y * n + _locUp.y * h;
          const pz = _locEast.z * e + _locNorth.z * n + _locUp.z * h;

          const dx = (_locEast.x * windE + _locNorth.x * windN) * lenWind - _locUp.x * lenUp;
          const dy = (_locEast.y * windE + _locNorth.y * windN) * lenWind - _locUp.y * lenUp;
          const dz = (_locEast.z * windE + _locNorth.z * windN) * lenWind - _locUp.z * lenUp;

          const base = i * 6;
          arr[base] = px;
          arr[base + 1] = py;
          arr[base + 2] = pz;
          arr[base + 3] = px + dx;
          arr[base + 4] = py + dy;
          arr[base + 5] = pz + dz;
        }
        posAttr.needsUpdate = true;
      }
    }

    if (flakeMesh) {
      const isSnow = snow > 0.04;
      const isNightForest = activeRegion === 'forest-royal' && env.dayFactor < 0.35;
      const allowClearMotes = quality === 'high' || quality === 'ultra';
      const showFlakes =
        isSnow ||
        sand > 0.04 ||
        env.fogIntensity > 0.1 ||
        isNightForest ||
        (allowClearMotes && (activeRegion === 'forest-royal' || activeRegion === 'sapphire-ocean'));
      flakeMesh.visible = showFlakes;
      if (showFlakes) {
        if (isSnow) {
          flakeMat.color.set('#eef8ff');
          flakeMat.size = 0.42 + storm * 0.14;
          flakeMat.opacity = Math.min(0.92, snow * 0.88);
        } else if (sand > 0.04) {
          flakeMat.color.set('#f0c888');
          flakeMat.size = 0.34;
          flakeMat.opacity = Math.min(0.74, sand * 0.78);
        } else if (isNightForest) {
          flakeMat.color.set('#9efcb8');
          flakeMat.size = 0.28;
          flakeMat.opacity = 0.72;
        } else {
          flakeMat.color.set(activeRegion === 'sapphire-ocean' ? '#c8f0ff' : '#a8f2ff');
          flakeMat.size = 0.22;
          flakeMat.opacity = 0.34 + env.fogIntensity * 0.24;
        }

        const fAttr = flakeGeo.getAttribute('position') as THREE.BufferAttribute;
        const arr = fAttr.array as Float32Array;
        const t = spaceMat.uniforms.uTime.value;
        const windE = env.windTangentEast;
        const windN = env.windTangentNorth;
        const windMul = isSnow ? 3.8 + env.windStrength01 * 9.5 : sand > 0.04 ? 14.0 : 1.6 + env.windStrength01 * 4.0;
        const fallMul = isSnow ? 2.6 + storm * 2.4 : sand > 0.04 ? 0.8 : 0.22;

        for (let i = 0; i < maxParticles; i++) {
          const sp = slots.speed[i];
          const ph = slots.phase[i];
          if (dt > 0 && !showStreaks) {
            slots.east[i] += (windE * windMul + Math.sin(t * 1.4 + ph) * 0.8) * sp * dt;
            slots.north[i] += (windN * windMul + Math.cos(t * 1.2 + ph) * 0.8) * sp * dt;
            slots.height[i] -= fallMul * sp * dt;
            if (slots.height[i] < -1.0) slots.height[i] += 18.0;
            if (slots.east[i] > 24) slots.east[i] -= 48;
            else if (slots.east[i] < -24) slots.east[i] += 48;
            if (slots.north[i] > 24) slots.north[i] -= 48;
            else if (slots.north[i] < -24) slots.north[i] += 48;
          }

          // Offset index 17% for flakes when streaks also animate
          const e = slots.east[i] + Math.sin(t * 1.1 + ph) * 0.7;
          const n = slots.north[i] + Math.cos(t * 0.9 + ph) * 0.7;
          const h = slots.height[i];

          const i3 = i * 3;
          arr[i3] = _locEast.x * e + _locNorth.x * n + _locUp.x * h;
          arr[i3 + 1] = _locEast.y * e + _locNorth.y * n + _locUp.y * h;
          arr[i3 + 2] = _locEast.z * e + _locNorth.z * n + _locUp.z * h;
        }
        fAttr.needsUpdate = true;
      }
    }
  });

  return (
    <group name="SphericalPlanetAtmosphere">
      <mesh ref={skyDomeRef} material={spaceMat} renderOrder={1} frustumCulled={false}>
        <sphereGeometry args={[1, 28, 18]} />
      </mesh>

      <group ref={coreGroupRef}>
        {/* Rayleigh horizon scatter halo calibrated to 10,000 m sphere */}
        <mesh material={atmoMat} renderOrder={1} frustumCulled={false}>
          <sphereGeometry args={[PLANET_SEA_RADIUS + 1450.0, 42, 28]} />
        </mesh>
      </group>

      {/* Deep orbit subtle starfield */}
      {orbitGlobe && (
        <Sparkles
          count={Math.max(40, prof.particleCount)}
          scale={[46000, 46000, 46000]}
          size={220}
          speed={0.08}
          color="#bfe8ff"
          opacity={0.78}
        />
      )}

      {/* Spherical-gravity aligned precipitation & drifting local particles */}
      <lineSegments
        ref={streakLinesRef}
        geometry={streakGeo}
        material={streakMat}
        renderOrder={3}
        visible={false}
        frustumCulled={false}
      />
      <points
        ref={flakePointsRef}
        geometry={flakeGeo}
        material={flakeMat}
        renderOrder={3}
        visible={false}
        frustumCulled={false}
      />
    </group>
  );
};
