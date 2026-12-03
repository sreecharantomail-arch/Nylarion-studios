import * as THREE from 'three';
import type { PlanetRegionId } from './planetMath';

export type TimeOfDayPreset = 'auto' | 'dawn' | 'day' | 'sunset' | 'night';
export type WeatherKind = 'auto' | 'clear' | 'mist' | 'rain' | 'storm' | 'snow' | 'sandstorm' | 'fog';
export type ActiveWeatherType = Exclude<WeatherKind, 'auto'>;

export interface PlanetEnvironmentSnapshot {
  /** 24-hour planetary solar clock [0..24) oriented so ~10.5h illuminates starting lands */
  solarHour: number;
  timeLabel: 'Dawn' | 'Morning' | 'Afternoon' | 'Sunset' | 'Twilight' | 'Night';
  /** Raw planetary sun direction (unclamped, true globe illumination for Orbit Globe & sky dome) */
  planetSunDir: THREE.Vector3;
  /** Safe upper-hemisphere key light direction in Surface View so shadows never invert at night */
  surfaceKeyDir: THREE.Vector3;
  /** Cosine of local zenith-to-sun angle at rider's spherical normal [-1..1] */
  localSunElev: number;
  /** Normalized daylight strength [0..1] (0 = full night, 1 = bright noon) */
  dayFactor: number;
  /** Warm twilight peak factor [0..1] around sunrise / sunset horizon crossings */
  twilightFactor: number;
  /** High-latitude night aurora factor [0..1] */
  auroraFactor: number;
  /** Resolved regional weather condition */
  weather: ActiveWeatherType;
  weatherLabel: string;
  /** Smoothly interpolated weather effect intensities [0..1] */
  rainIntensity: number;
  snowIntensity: number;
  sandstormIntensity: number;
  fogIntensity: number;
  stormIntensity: number;
  /** Normalized wetness darkening & specular sheen on terrain/props [0..1] */
  wetness: number;
  /** Local spherical tangent wind speed (m/s) and normalized unit tangent vector in E/N plane */
  windSpeedMs: number;
  windStrength01: number;
  windTangentEast: number;
  windTangentNorth: number;
  /** Instantaneous sheet-lightning flash intensity [0..1] during storms */
  lightningFlash: number;
  /** True only on the single frame a lightning bolt fires (for Web Audio thunder trigger) */
  lightningTriggered: boolean;
  /** Computed palette & light scalars */
  skyZenithColor: THREE.Color;
  skyHorizonColor: THREE.Color;
  sunDiscColor: THREE.Color;
  fogColor: THREE.Color;
  fogDensity: number;
  ambientColor: THREE.Color;
  ambientIntensity: number;
  hemiSkyColor: THREE.Color;
  hemiGroundColor: THREE.Color;
  hemiIntensity: number;
  keyColor: THREE.Color;
  keyIntensity: number;
  fillColor: THREE.Color;
  fillIntensity: number;
  atmosphereGlowColor: THREE.Color;
}

const REGION_WEATHER_SCHEDULES: Record<PlanetRegionId, readonly ActiveWeatherType[]> = {
  'forest-royal': ['clear', 'mist', 'rain', 'clear', 'storm', 'mist'],
  'desert-dunes': ['clear', 'clear', 'sandstorm', 'clear', 'mist', 'sandstorm'],
  'frozen-glacier': ['snow', 'clear', 'snow', 'storm', 'snow', 'mist'],
  'sapphire-ocean': ['clear', 'mist', 'rain', 'storm', 'fog', 'clear'],
  'mountain-caverns': ['mist', 'clear', 'fog', 'rain', 'snow', 'storm'],
};

const WEATHER_LABELS: Record<ActiveWeatherType, string> = {
  clear: 'Clear Sky',
  mist: 'Morning Mist',
  rain: 'Rainfall',
  storm: 'Tempest Storm',
  snow: 'Snowfall',
  sandstorm: 'Sandstorm',
  fog: 'Deep Fog',
};

const PRESET_TO_LOCAL_ELEV_SOLAR_OFFSET: Record<Exclude<TimeOfDayPreset, 'auto'>, number> = {
  dawn: 0.08,
  day: 0.68,
  sunset: 0.09,
  night: -0.45,
};

// Reusable scratch colors to maintain zero GC churn per frame
const _cDayZenith = new THREE.Color('#134678');
const _cDawnZenith = new THREE.Color('#212b54');
const _cNightZenith = new THREE.Color('#040919');

const _cDayHorizon = new THREE.Color('#6ba6d8');
const _cDawnHorizon = new THREE.Color('#e08a58');
const _cNightHorizon = new THREE.Color('#0c1b36');

const _cSunDay = new THREE.Color('#fff4d8');
const _cSunDawn = new THREE.Color('#ff8f48');
const _cMoon = new THREE.Color('#9ec4ff');

const _cFogDesert = new THREE.Color('#c89d63');
const _cFogSnow = new THREE.Color('#b6cce0');
const _cFogStorm = new THREE.Color('#3b4552');
const _cStormSky = new THREE.Color('#27303b');
const _cFogNight = new THREE.Color('#091326');

const _cAtmoDay = new THREE.Color('#42b8ff');
const _cAtmoSunset = new THREE.Color('#ff8b4a');
const _cAtmoNight = new THREE.Color('#2962b8');
const _cWarmWhite = new THREE.Color('#eef4ff');
const _cPureWhite = new THREE.Color('#ffffff');

const _tmpUp = new THREE.Vector3();
const _tmpEast = new THREE.Vector3();
const _tmpNorth = new THREE.Vector3();
const _tmpSun = new THREE.Vector3();
const _tmpHorizonSun = new THREE.Vector3();

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Resolves the active deterministic regional weather state for the given world clock & biome.
 */
export function resolveRegionalWeather(
  region: PlanetRegionId,
  weatherMode: WeatherKind,
  worldElapsedSec: number
): ActiveWeatherType {
  if (weatherMode !== 'auto') return weatherMode;
  const seq = REGION_WEATHER_SCHEDULES[region];
  // 52-second smooth chapter dwell starting in slot 0 ('clear' / 'snow' for glacier)
  const slot = Math.floor(Math.max(0, worldElapsedSec) / 52) % seq.length;
  return seq[slot];
}

/**
 * Computes a local tangent orthonormal basis (east, north, up) at any unit direction on the 10 km sphere.
 */
export function computeSphericalBasis(
  dir: THREE.Vector3,
  outEast: THREE.Vector3,
  outNorth: THREE.Vector3,
  outUp: THREE.Vector3
): void {
  outUp.copy(dir).normalize();
  // Avoid gimbal lock right at +/-90° geographic poles
  if (Math.abs(outUp.y) > 0.992) {
    outEast.set(1, 0, 0).addScaledVector(outUp, -outUp.x).normalize();
  } else {
    outEast.set(outUp.z, 0, -outUp.x).normalize();
  }
  outNorth.crossVectors(outUp, outEast).normalize();
}

export interface PlanetEnvControllerState {
  /** Normalized cycle phase [0..1), 0.5 = local reference noon */
  cyclePhase: number;
  lastLightningAt: number;
  lightningLevel: number;
  wetnessLevel: number;
  rainLevel: number;
  snowLevel: number;
  sandLevel: number;
  fogLevel: number;
  stormLevel: number;
  windStrengthLevel: number;
  snapshot: PlanetEnvironmentSnapshot;
}

export function createInitialEnvControllerState(): PlanetEnvControllerState {
  return {
    // 0.94 puts solar meridian around +21.6° E (+20° N), bathing all 5 continents & Orbit Globe in crisp morning sunlight
    cyclePhase: 0.94,
    lastLightningAt: -10,
    lightningLevel: 0,
    wetnessLevel: 0,
    rainLevel: 0,
    snowLevel: 0,
    sandLevel: 0,
    fogLevel: 0,
    stormLevel: 0,
    windStrengthLevel: 0.28,
    snapshot: {
      solarHour: 10.5,
      timeLabel: 'Morning',
      planetSunDir: new THREE.Vector3(0.45, 0.72, 0.52).normalize(),
      surfaceKeyDir: new THREE.Vector3(0.45, 0.72, 0.52).normalize(),
      localSunElev: 0.68,
      dayFactor: 1,
      twilightFactor: 0,
      auroraFactor: 0,
      weather: 'clear',
      weatherLabel: 'Clear Sky',
      rainIntensity: 0,
      snowIntensity: 0,
      sandstormIntensity: 0,
      fogIntensity: 0,
      stormIntensity: 0,
      wetness: 0,
      windSpeedMs: 4.2,
      windStrength01: 0.25,
      windTangentEast: 0.85,
      windTangentNorth: 0.52,
      lightningFlash: 0,
      lightningTriggered: false,
      skyZenithColor: new THREE.Color('#134678'),
      skyHorizonColor: new THREE.Color('#6ba6d8'),
      sunDiscColor: new THREE.Color('#fff4d8'),
      fogColor: new THREE.Color('#4f7ea6'),
      fogDensity: 0.00042,
      ambientColor: new THREE.Color('#edf2fa'),
      ambientIntensity: 0.86,
      hemiSkyColor: new THREE.Color('#8ec8ff'),
      hemiGroundColor: new THREE.Color('#2a3a26'),
      hemiIntensity: 0.55,
      keyColor: new THREE.Color('#fff4de'),
      keyIntensity: 2.45,
      fillColor: new THREE.Color('#b8d4f4'),
      fillIntensity: 0.58,
      atmosphereGlowColor: new THREE.Color('#42b8ff'),
    },
  };
}

/**
 * Updates all spherical astronomy, solar twilight colors, regional weather blends, wind vectors,
 * and storm lightning in place with zero object allocations.
 */
export function stepPlanetEnvironment(
  ctrl: PlanetEnvControllerState,
  params: {
    dt: number;
    elapsedSec: number;
    riderDir: THREE.Vector3;
    region: PlanetRegionId;
    orbitGlobe: boolean;
    timePreset: TimeOfDayPreset;
    weatherMode: WeatherKind;
    cycleDurationSec?: number;
  }
): PlanetEnvironmentSnapshot {
  const {
    dt,
    elapsedSec,
    riderDir,
    region,
    orbitGlobe,
    timePreset,
    weatherMode,
    cycleDurationSec = 240,
  } = params;
  const s = ctrl.snapshot;

  if (timePreset === 'auto') {
    ctrl.cyclePhase = (ctrl.cyclePhase + dt / cycleDurationSec) % 1;
  }

  computeSphericalBasis(riderDir, _tmpEast, _tmpNorth, _tmpUp);

  // Build planetary solar vector:
  // If user selected Dawn/Day/Sunset/Night preset, orient sun smoothly relative to rider's active meridian
  // so every biome and pole experiences authentic sunrise/sunset/night!
  let sunLonRad = 0;
  if (timePreset === 'auto') {
    // Sun moves East -> West (-cyclePhase * 2π): at initial 0.94, sun sits at +21.6° E (Morning over Royal Lands)
    sunLonRad = -ctrl.cyclePhase * Math.PI * 2;
    const tilt = Math.sin(elapsedSec * 0.015) * 0.14 + 0.34;
    const cosTilt = Math.sqrt(Math.max(0.1, 1 - tilt * tilt));
    s.planetSunDir.set(Math.sin(sunLonRad) * cosTilt, tilt, Math.cos(sunLonRad) * cosTilt).normalize();
  } else {
    const targetElev = PRESET_TO_LOCAL_ELEV_SOLAR_OFFSET[timePreset];
    const azimuth = timePreset === 'dawn' ? Math.PI * 0.42 : timePreset === 'sunset' ? -Math.PI * 0.48 : 0.65;
    const horiz = Math.sqrt(Math.max(0.05, 1 - targetElev * targetElev));
    s.planetSunDir
      .copy(_tmpUp)
      .multiplyScalar(targetElev)
      .addScaledVector(_tmpEast, Math.sin(azimuth) * horiz)
      .addScaledVector(_tmpNorth, Math.cos(azimuth) * horiz)
      .normalize();
  }

  // Raw solar elevation at rider's surface normal (or sunlit front hemisphere in Orbit)
  const localElev = orbitGlobe ? 0.72 : THREE.MathUtils.clamp(_tmpUp.dot(s.planetSunDir), -1, 1);
  s.localSunElev = localElev;

  // Approximate local 24h solar hour for display
  const eastDot = _tmpEast.dot(s.planetSunDir);
  if (timePreset === 'dawn') {
    s.solarHour = 6.2;
    s.timeLabel = 'Dawn';
  } else if (timePreset === 'day') {
    s.solarHour = 12.6;
    s.timeLabel = 'Afternoon';
  } else if (timePreset === 'sunset') {
    s.solarHour = 18.4;
    s.timeLabel = 'Sunset';
  } else if (timePreset === 'night') {
    s.solarHour = 23.2;
    s.timeLabel = 'Night';
  } else {
    const riderLonRad = Math.atan2(_tmpUp.x, _tmpUp.z);
    const deltaHours = (((sunLonRad - riderLonRad) / (Math.PI * 2)) * 24) % 24;
    s.solarHour = ((12 - deltaHours) % 24 + 24) % 24;
    if (localElev < -0.14) s.timeLabel = 'Night';
    else if (localElev < 0.02) s.timeLabel = eastDot >= 0 ? 'Dawn' : 'Twilight';
    else if (localElev < 0.24) s.timeLabel = eastDot >= 0 ? 'Dawn' : 'Sunset';
    else if (eastDot >= -0.05) s.timeLabel = 'Morning';
    else s.timeLabel = 'Afternoon';
  }

  const dayT = smoothstep(-0.08, 0.28, localElev);
  const twilightT = Math.exp(-Math.pow((localElev - 0.02) / 0.16, 2));
  const nightT = 1 - smoothstep(-0.22, 0.06, localElev);
  const absLat = Math.abs(_tmpUp.y);
  const polarBand = smoothstep(0.58, 0.88, absLat);

  s.dayFactor = dayT;
  s.twilightFactor = twilightT;
  s.auroraFactor = nightT * polarBand;

  // Resolve surface shadow-casting key light: keep directional light above local tangent horizon at night (moonlight)
  if (localElev >= 0.14) {
    s.surfaceKeyDir.copy(s.planetSunDir);
  } else {
    // Project sun horizontally and lift gently toward upper hemisphere as sun dips for moonlight
    _tmpHorizonSun.copy(s.planetSunDir).addScaledVector(_tmpUp, -_tmpUp.dot(s.planetSunDir));
    if (_tmpHorizonSun.lengthSq() < 1e-4) _tmpHorizonSun.copy(_tmpEast);
    _tmpHorizonSun.normalize();
    const minLift = localElev < -0.05 ? 0.42 : 0.16;
    const mixAmt = localElev < -0.05 ? smoothstep(-0.05, -0.25, localElev) : 0;
    // Flip horizontal side gently to opposite moonlight arc once deep night hits
    _tmpSun
      .copy(_tmpHorizonSun)
      .multiplyScalar(1 - 2 * mixAmt * 0.65)
      .addScaledVector(_tmpUp, minLift)
      .normalize();
    s.surfaceKeyDir.copy(_tmpSun);
  }

  // Regional Weather progression
  const resolved = orbitGlobe ? 'clear' : resolveRegionalWeather(region, weatherMode, elapsedSec);
  s.weather = resolved;
  s.weatherLabel = WEATHER_LABELS[resolved];

  const blend = Math.min(1, dt * 0.75);
  const targetRain = resolved === 'rain' ? 0.72 : resolved === 'storm' ? 1.0 : 0;
  const targetSnow =
    resolved === 'snow'
      ? 0.78
      : resolved === 'storm' && (region === 'frozen-glacier' || polarBand > 0.5)
      ? 1.0
      : 0;
  const targetSand = resolved === 'sandstorm' ? 1.0 : 0;
  const targetFog = resolved === 'fog' ? 1.0 : resolved === 'mist' ? 0.55 : resolved === 'storm' ? 0.48 : 0;
  const targetStorm = resolved === 'storm' ? 1.0 : 0;

  // On frozen continent, rain converts cleanly to sleet/snow visually
  const adjRain = region === 'frozen-glacier' ? 0 : targetRain;
  const adjSnow = region === 'frozen-glacier' && resolved === 'rain' ? 0.88 : targetSnow;

  ctrl.rainLevel += (adjRain - ctrl.rainLevel) * blend;
  ctrl.snowLevel += (adjSnow - ctrl.snowLevel) * blend;
  ctrl.sandLevel += (targetSand - ctrl.sandLevel) * blend;
  ctrl.fogLevel += (targetFog - ctrl.fogLevel) * blend;
  ctrl.stormLevel += (targetStorm - ctrl.stormLevel) * blend;

  const targetWet = Math.max(ctrl.rainLevel * 0.95, ctrl.stormLevel * 0.9, resolved === 'mist' ? 0.18 : 0);
  ctrl.wetnessLevel += (targetWet - ctrl.wetnessLevel) * Math.min(1, dt * 0.45);

  const baseWind =
    region === 'mountain-caverns'
      ? 0.48
      : region === 'sapphire-ocean'
      ? 0.44
      : region === 'frozen-glacier'
      ? 0.42
      : 0.25;
  const weatherWindBoost =
    ctrl.stormLevel * 0.52 + ctrl.sandLevel * 0.58 + ctrl.snowLevel * 0.24 + ctrl.rainLevel * 0.22;
  const targetWind = THREE.MathUtils.clamp(baseWind + weatherWindBoost + Math.sin(elapsedSec * 0.31) * 0.08, 0.1, 1.0);
  ctrl.windStrengthLevel += (targetWind - ctrl.windStrengthLevel) * blend;

  s.rainIntensity = ctrl.rainLevel;
  s.snowIntensity = ctrl.snowLevel;
  s.sandstormIntensity = ctrl.sandLevel;
  s.fogIntensity = ctrl.fogLevel;
  s.stormIntensity = ctrl.stormLevel;
  s.wetness = ctrl.wetnessLevel;
  s.windStrength01 = ctrl.windStrengthLevel;
  s.windSpeedMs = +(2.0 + ctrl.windStrengthLevel * 19.5).toFixed(1);

  const windAng = Math.sin(elapsedSec * 0.07) * 0.65 + (region === 'desert-dunes' ? 0.4 : 0.9);
  s.windTangentEast = Math.cos(windAng);
  s.windTangentNorth = Math.sin(windAng);

  // Sheet lightning trigger during heavy storms (never desert clear sky)
  s.lightningTriggered = false;
  if (ctrl.stormLevel > 0.55 && elapsedSec - ctrl.lastLightningAt > 6.5) {
    // Deterministic pseudorandom lightning cadence so automated capture stays predictable
    const pulse = Math.sin(elapsedSec * 1.93) * Math.cos(elapsedSec * 0.71);
    if (pulse > 0.88) {
      ctrl.lastLightningAt = elapsedSec;
      ctrl.lightningLevel = 1.0;
      s.lightningTriggered = true;
    }
  }
  ctrl.lightningLevel = Math.max(0, ctrl.lightningLevel - dt * 3.8);
  s.lightningFlash = ctrl.lightningLevel * ctrl.stormLevel;

  // Dynamic Sky, Fog & Directional Lighting Colors
  s.skyZenithColor.copy(_cNightZenith).lerp(_cDayZenith, dayT).lerp(_cDawnZenith, twilightT * 0.65);
  s.skyHorizonColor.copy(_cNightHorizon).lerp(_cDayHorizon, dayT).lerp(_cDawnHorizon, twilightT * 0.78);

  if (region === 'frozen-glacier') {
    s.skyZenithColor.lerp(_cFogSnow, dayT * 0.16);
  }
  if (ctrl.stormLevel > 0.05) {
    s.skyZenithColor.lerp(_cStormSky, ctrl.stormLevel * 0.92);
    s.skyHorizonColor.lerp(_cFogStorm, ctrl.stormLevel * 0.88);
  }
  if (ctrl.sandLevel > 0.05) {
    s.skyHorizonColor.lerp(_cFogDesert, ctrl.sandLevel * 0.72 * (0.35 + 0.65 * dayT));
  }

  s.sunDiscColor.copy(_cMoon).lerp(_cSunDawn, smoothstep(-0.15, 0.08, localElev)).lerp(_cSunDay, dayT);
  s.atmosphereGlowColor.copy(_cAtmoNight).lerp(_cAtmoDay, dayT).lerp(_cAtmoSunset, twilightT * 0.72);

  // Dynamic surface exponential fog (clean distance haze + thick storm / snow / sandstorm / deep fog)
  s.fogColor.copy(s.skyHorizonColor).lerp(_cNightFog(nightT, region), 0.25);
  if (ctrl.sandLevel > 0.05) s.fogColor.lerp(_cFogDesert, ctrl.sandLevel * 0.78 * (0.35 + 0.65 * dayT));
  if (ctrl.snowLevel > 0.25) s.fogColor.lerp(_cFogSnow, ctrl.snowLevel * 0.42 * (0.35 + 0.65 * dayT));

  const baseFogDensity = orbitGlobe ? 0.0 : 0.00038;
  const weatherFogAdd =
    ctrl.fogLevel * 0.00145 +
    ctrl.stormLevel * 0.00095 +
    ctrl.sandLevel * 0.00165 +
    ctrl.snowLevel * 0.00072 +
    ctrl.rainLevel * 0.00048;
  s.fogDensity = baseFogDensity + (orbitGlobe ? 0 : weatherFogAdd);

  // Lighting: Key + Ambient + Fill (+ lightning flash)
  const flashAdd = s.lightningFlash * 2.2;
  const weatherDim = 1 - ctrl.stormLevel * 0.42 - ctrl.sandLevel * 0.28 - ctrl.fogLevel * 0.25;

  s.keyColor.copy(_cMoon).lerp(_cSunDawn, twilightT).lerp(_cSunDay, dayT);
  s.keyIntensity = THREE.MathUtils.clamp((0.88 + dayT * 1.62) * weatherDim + flashAdd, 0.55, 4.2);

  s.ambientColor.copy(s.skyHorizonColor).lerp(_cWarmWhite, 0.45);
  s.ambientIntensity = THREE.MathUtils.clamp(0.48 + dayT * 0.40 - ctrl.stormLevel * 0.1 + s.lightningFlash * 0.6, 0.36, 1.35);

  s.hemiSkyColor.copy(s.skyHorizonColor).lerp(_cPureWhite, 0.28);
  s.hemiGroundColor
    .set(region === 'desert-dunes' ? '#664a28' : region === 'frozen-glacier' ? '#4a6275' : '#263824')
    .multiplyScalar(0.45 + 0.55 * dayT);
  s.hemiIntensity = 0.42 + dayT * 0.28;

  s.fillColor.copy(s.skyZenithColor).lerp(new THREE.Color('#d8e6f8'), 0.55);
  s.fillIntensity = 0.38 + dayT * 0.26;

  return s;
}

function _cNightFog(nightT: number, region: PlanetRegionId): THREE.Color {
  if (nightT < 0.05) {
    return region === 'desert-dunes' ? _cFogDesert : region === 'frozen-glacier' ? _cFogSnow : _cDayHorizon;
  }
  return _cFogNight;
}
