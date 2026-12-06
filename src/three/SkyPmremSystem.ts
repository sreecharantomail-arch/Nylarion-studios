import * as THREE from 'three';

export interface SkyPmremConfig {
  eqWidth: number;
  eqHeight: number;
  minUpdateIntervalSec: number;
  intensity: number;
}

export interface SkyPmremUpdateParams {
  upDir: THREE.Vector3;
  sunDir: THREE.Vector3;
  zenithColor: THREE.Color;
  horizonColor: THREE.Color;
  sunColor: THREE.Color;
  groundColor: THREE.Color;
  dayFactor: number;
  twilightFactor: number;
  stormFactor: number;
  lightning: number;
  orbitGlobe: number;
}

const EQUIRECT_SKY_VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// Inverse of Three.js equirectUv(dir) so cubemap world directions align 1:1 with scene sun & surface normal
const EQUIRECT_SKY_FRAGMENT = `
  varying vec2 vUv;
  uniform vec3 uUpDir;
  uniform vec3 uSunDir;
  uniform vec3 uZenithColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uSunColor;
  uniform vec3 uGroundColor;
  uniform float uDayFactor;
  uniform float uTwilight;
  uniform float uStorm;
  uniform float uLightning;
  uniform float uOrbit;

  void main() {
    float phi = (vUv.x - 0.5) * 6.28318530718;
    float theta = (vUv.y - 0.5) * 3.14159265359;
    float cosT = cos(theta);
    vec3 dir = normalize(vec3(cosT * cos(phi), sin(theta), cosT * sin(phi)));

    vec3 up = normalize(uUpDir);
    vec3 sunD = normalize(uSunDir);
    float elev = dot(dir, up);
    float sunAlign = max(0.0, dot(dir, sunD));

    vec3 col;
    if (uOrbit > 0.5) {
      // Deep space backdrop with luminous solar specular key for orbiting globe oceans & ice
      vec3 spaceFill = mix(vec3(0.015, 0.032, 0.075), vec3(0.07, 0.14, 0.26), clamp(sunAlign, 0.0, 1.0));
      float orbSpec = pow(sunAlign, 18.0) * 1.15 + pow(sunAlign, 120.0) * 4.2;
      col = spaceFill + uSunColor * orbSpec;
    } else {
      // Warm sunlit limestone/atmosphere scatter along daylight horizon prevents olive tint on vertical gold
      float skyT = smoothstep(-0.02, 0.62, elev);
      float hGlow = exp(-abs(elev) * 4.2) * pow(sunAlign, 2.5) * (0.34 + uTwilight * 0.92);
      vec3 warmHoriz = mix(uHorizonColor * 0.95, uSunColor * 1.05, 0.24 * uDayFactor + 0.44 * uTwilight);
      vec3 skyBase = mix(warmHoriz, uZenithColor * 0.82, skyT);
      skyBase += uSunColor * hGlow * (1.0 - uStorm * 0.65);

      // Neutral-warm sunlit courtyard stone ground bounce so downward-facing metal/brass bevels gleam amber-gold
      float gndT = smoothstep(0.05, -0.36, elev);
      vec3 warmStoneBounce = mix(uGroundColor * 0.48, vec3(0.32, 0.27, 0.20), 0.65 * uDayFactor);
      vec3 gndCol = mix(warmHoriz * 0.44, warmStoneBounce, gndT);

      float hemiMask = smoothstep(-0.08, 0.08, elev);
      col = mix(gndCol, skyBase * (0.48 + 0.26 * uDayFactor), hemiMask);

      // HDR Solar & Moonlight specular peaks (clean contrast without washing out matte terrain)
      float aboveHoriz = smoothstep(-0.12, 0.08, elev);
      float daySunScale = (0.34 + 0.66 * uDayFactor) * (1.0 - uStorm * 0.75);
      float solarSpec = (pow(sunAlign, 10.0) * 0.55 + pow(sunAlign, 64.0) * 2.8 + pow(sunAlign, 280.0) * 6.2) * aboveHoriz * daySunScale;
      col += uSunColor * solarSpec;

      // Subtle cool rim boost on clouds/sky overhead during lightning bursts
      col += vec3(0.65, 0.82, 1.0) * uLightning * hemiMask * 0.85;
    }

    gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
  }
`;

/**
 * Reusable zero-allocation GPU Sky PMREM probe.
 * Renders a compact procedural equirectangular HDR sky pass and prefilters it into a cached
 * PMREM RenderTarget strictly on dirty-threshold / cooldown cadence to prevent frame stalls.
 */
export class SkyPmremProbe {
  private pmrem: THREE.PMREMGenerator;
  private eqTarget: THREE.WebGLRenderTarget;
  private pmremTarget: THREE.WebGLRenderTarget | null = null;
  private pendingDisposeTargets: THREE.WebGLRenderTarget[] = [];
  private quadScene: THREE.Scene;
  private quadCam: THREE.OrthographicCamera;
  private quadMat: THREE.ShaderMaterial;
  private quadMesh: THREE.Mesh;

  private eqWidth: number;
  private eqHeight: number;
  private minIntervalSec: number;
  private useHalfFloat: boolean;
  private timeSinceUpdate = 999;
  private hasBakedOnce = false;

  private lastUp = new THREE.Vector3(0, 1, 0);
  private lastSun = new THREE.Vector3(0, 1, 0);
  private lastZenith = new THREE.Color();
  private lastHorizon = new THREE.Color();
  private lastSunCol = new THREE.Color();
  private lastGroundCol = new THREE.Color();
  private lastDay = -1;
  private lastTwilight = -1;
  private lastStorm = -1;
  private lastOrbit = -1;
  private lastLightning = -1;

  public updatesCount = 0;
  public lastBakeMs = 0;

  constructor(renderer: THREE.WebGLRenderer, cfg: SkyPmremConfig) {
    this.eqWidth = cfg.eqWidth;
    this.eqHeight = cfg.eqHeight;
    this.minIntervalSec = cfg.minUpdateIntervalSec;

    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.pmrem.compileEquirectangularShader();
    this.useHalfFloat =
      renderer.extensions.has('EXT_color_buffer_float') ||
      renderer.extensions.has('EXT_color_buffer_half_float');

    this.eqTarget = this.createEqTarget(this.eqWidth, this.eqHeight);
    this.quadScene = new THREE.Scene();
    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    this.quadMat = new THREE.ShaderMaterial({
      uniforms: {
        uUpDir: { value: new THREE.Vector3(0, 1, 0) },
        uSunDir: { value: new THREE.Vector3(0.45, 0.72, 0.52).normalize() },
        uZenithColor: { value: new THREE.Color('#134678') },
        uHorizonColor: { value: new THREE.Color('#6ba6d8') },
        uSunColor: { value: new THREE.Color('#fff4d8') },
        uGroundColor: { value: new THREE.Color('#263824') },
        uDayFactor: { value: 1 },
        uTwilight: { value: 0 },
        uStorm: { value: 0 },
        uLightning: { value: 0 },
        uOrbit: { value: 0 },
      },
      vertexShader: EQUIRECT_SKY_VERTEX,
      fragmentShader: EQUIRECT_SKY_FRAGMENT,
      depthTest: false,
      depthWrite: false,
    });
    this.quadMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.quadMat);
    this.quadMesh.frustumCulled = false;
    this.quadScene.add(this.quadMesh);
  }

  private createEqTarget(w: number, h: number): THREE.WebGLRenderTarget {
    const rt = new THREE.WebGLRenderTarget(w, h, {
      type: this.useHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      generateMipmaps: false,
      depthBuffer: false,
      stencilBuffer: false,
    });
    rt.texture.mapping = THREE.EquirectangularReflectionMapping;
    rt.texture.colorSpace = THREE.LinearSRGBColorSpace;
    rt.texture.name = 'SkyPmremEquirect';
    return rt;
  }

  public setConfig(cfg: SkyPmremConfig): void {
    this.minIntervalSec = cfg.minUpdateIntervalSec;
    if (cfg.eqWidth !== this.eqWidth || cfg.eqHeight !== this.eqHeight) {
      this.eqWidth = cfg.eqWidth;
      this.eqHeight = cfg.eqHeight;
      this.pendingDisposeTargets.push(this.eqTarget);
      this.eqTarget = this.createEqTarget(this.eqWidth, this.eqHeight);
      if (this.pmremTarget) {
        this.pendingDisposeTargets.push(this.pmremTarget);
        this.pmremTarget = null;
      }
      this.hasBakedOnce = false;
      this.timeSinceUpdate = 999;
    }
  }

  private colorDiffSq(a: THREE.Color, b: THREE.Color): number {
    const dr = a.r - b.r;
    const dg = a.g - b.g;
    const db = a.b - b.b;
    return dr * dr + dg * dg + db * db;
  }

  public update(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    dtSec: number,
    p: SkyPmremUpdateParams,
    force = false
  ): void {
    this.timeSinceUpdate += Math.max(0, dtSec);
    const orbitChanged = Math.abs(p.orbitGlobe - this.lastOrbit) > 0.5;
    const immediateShift =
      force ||
      !this.hasBakedOnce ||
      orbitChanged ||
      p.upDir.dot(this.lastUp) < 0.996 ||
      this.colorDiffSq(p.zenithColor, this.lastZenith) > 0.014 ||
      this.colorDiffSq(p.horizonColor, this.lastHorizon) > 0.014 ||
      Math.abs(p.lightning - this.lastLightning) > 0.2;

    if (!immediateShift && this.timeSinceUpdate < this.minIntervalSec) {
      return;
    }

    const dirty =
      immediateShift ||
      p.upDir.dot(this.lastUp) < 0.9985 ||
      p.sunDir.dot(this.lastSun) < 0.9965 ||
      this.colorDiffSq(p.zenithColor, this.lastZenith) > 0.004 ||
      this.colorDiffSq(p.horizonColor, this.lastHorizon) > 0.004 ||
      this.colorDiffSq(p.sunColor, this.lastSunCol) > 0.006 ||
      this.colorDiffSq(p.groundColor, this.lastGroundCol) > 0.006 ||
      Math.abs(p.dayFactor - this.lastDay) > 0.04 ||
      Math.abs(p.twilightFactor - this.lastTwilight) > 0.06 ||
      Math.abs(p.stormFactor - this.lastStorm) > 0.07;

    if (!dirty) return;

    const t0 = typeof performance !== 'undefined' ? performance.now() : 0;

    const u = this.quadMat.uniforms;
    u.uUpDir.value.copy(p.upDir).normalize();
    u.uSunDir.value.copy(p.sunDir).normalize();
    u.uZenithColor.value.copy(p.zenithColor);
    u.uHorizonColor.value.copy(p.horizonColor);
    u.uSunColor.value.copy(p.sunColor);
    u.uGroundColor.value.copy(p.groundColor);
    u.uDayFactor.value = p.dayFactor;
    u.uTwilight.value = p.twilightFactor;
    u.uStorm.value = p.stormFactor;
    u.uLightning.value = p.lightning;
    u.uOrbit.value = p.orbitGlobe;

    const prevTarget = renderer.getRenderTarget();
    const prevAutoClear = renderer.autoClear;
    const prevToneMapping = renderer.toneMapping;

    renderer.toneMapping = THREE.NoToneMapping;
    renderer.autoClear = true;
    renderer.setRenderTarget(this.eqTarget);
    renderer.render(this.quadScene, this.quadCam);

    // Reusing existing pmremTarget prevents GPU allocation churn and keeps scene.environment handle stable
    const nextPmrem = this.pmrem.fromEquirectangular(this.eqTarget.texture, this.pmremTarget ?? undefined);
    this.pmremTarget = nextPmrem;
    if (scene.environment !== nextPmrem.texture) {
      scene.environment = nextPmrem.texture;
    }
    if (this.pendingDisposeTargets.length > 0) {
      for (let i = 0; i < this.pendingDisposeTargets.length; i++) {
        this.pendingDisposeTargets[i].dispose();
      }
      this.pendingDisposeTargets.length = 0;
    }

    renderer.toneMapping = prevToneMapping;
    renderer.autoClear = prevAutoClear;
    renderer.setRenderTarget(prevTarget);

    this.lastUp.copy(p.upDir).normalize();
    this.lastSun.copy(p.sunDir).normalize();
    this.lastZenith.copy(p.zenithColor);
    this.lastHorizon.copy(p.horizonColor);
    this.lastSunCol.copy(p.sunColor);
    this.lastGroundCol.copy(p.groundColor);
    this.lastDay = p.dayFactor;
    this.lastTwilight = p.twilightFactor;
    this.lastStorm = p.stormFactor;
    this.lastOrbit = p.orbitGlobe;
    this.lastLightning = p.lightning;
    this.timeSinceUpdate = 0;
    this.hasBakedOnce = true;
    this.updatesCount += 1;
    if (t0 > 0) {
      this.lastBakeMs = +(performance.now() - t0).toFixed(3);
    }
  }

  public dispose(scene?: THREE.Scene): void {
    if (scene && this.pmremTarget && scene.environment === this.pmremTarget.texture) {
      scene.environment = null;
    }
    this.pmremTarget?.dispose();
    this.pmremTarget = null;
    for (let i = 0; i < this.pendingDisposeTargets.length; i++) {
      this.pendingDisposeTargets[i].dispose();
    }
    this.pendingDisposeTargets.length = 0;
    this.eqTarget.dispose();
    this.quadMesh.geometry.dispose();
    this.quadMat.dispose();
    this.pmrem.dispose();
  }
}
