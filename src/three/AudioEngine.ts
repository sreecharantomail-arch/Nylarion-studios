import type { PlanetRegionId } from './planet/planetMath';

export interface EnvironmentalAudioState {
  region: PlanetRegionId | 'forest-universe';
  dayFactor: number; // 0 = night, 1 = noon
  windStrength: number; // 0..1
  rainIntensity: number; // 0..1
  snowIntensity: number; // 0..1
  sandstormIntensity: number; // 0..1
  coastalProximity: number; // 0..1
  orbitGlobe?: boolean;
}

export type HoofSurfaceType = 'grass' | 'sand' | 'snow' | 'ice' | 'stone' | 'water';

const REGION_CHORDS: Record<EnvironmentalAudioState['region'], [number, number, number, number]> = {
  'forest-universe': [73.42, 110.0, 164.81, 185.0],
  'forest-royal': [73.42, 110.0, 164.81, 185.0],
  'desert-dunes': [73.42, 110.0, 155.56, 196.0],
  'frozen-glacier': [69.3, 103.83, 164.81, 246.94],
  'sapphire-ocean': [65.41, 98.0, 146.83, 185.0],
  'mountain-caverns': [82.41, 123.47, 164.81, 220.0],
};

/**
 * Procedural Web Audio Engine for Nylarion Studios.
 * Muted by default; initializes only after explicit user interaction.
 */
export class NylarionAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private ambienceStarted = false;

  private droneOscs: OscillatorNode[] = [];
  private padFilter: BiquadFilterNode | null = null;
  private padLevel: GainNode | null = null;

  private windNode: AudioBufferSourceNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;

  private rainNode: AudioBufferSourceNode | null = null;
  private rainGain: GainNode | null = null;

  private surfNode: AudioBufferSourceNode | null = null;
  private surfLfo: OscillatorNode | null = null;
  private surfGain: GainNode | null = null;

  private gritNode: AudioBufferSourceNode | null = null;
  private gritGain: GainNode | null = null;

  private noiseBuffer: AudioBuffer | null = null;
  private pinkBuffer: AudioBuffer | null = null;
  private lastAccentAt = 0;

  private muted = true;
  private musicVolume = 0.35;
  private sfxVolume = 0.55;

  private envState: EnvironmentalAudioState = {
    region: 'forest-universe',
    dayFactor: 1,
    windStrength: 0.25,
    rainIntensity: 0,
    snowIntensity: 0,
    sandstormIntensity: 0,
    coastalProximity: 0,
    orbitGlobe: false,
  };

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();

      this.masterGain.gain.value = this.muted ? 0 : 1;
      this.musicGain.gain.value = this.musicVolume;
      this.sfxGain.gain.value = this.sfxVolume;

      this.musicGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
    }

    if (this.ctx.state === 'suspended' && !this.muted) {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setMuted(mute: boolean) {
    this.muted = mute;
    if (!mute) {
      const ctx = this.ensureContext();
      if (ctx && !this.ambienceStarted) {
        this.startForestAmbience();
      }
      if (ctx && this.masterGain) {
        this.masterGain.gain.setTargetAtTime(1, ctx.currentTime, 0.25);
        this.applyEnvironmentToNodes(this.envState);
      }
    } else if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.12);
    }
  }

  public setMusicVolume(v: number) {
    this.musicVolume = Math.min(1, Math.max(0, v));
    if (this.ctx && this.musicGain) {
      this.musicGain.gain.setTargetAtTime(this.musicVolume, this.ctx.currentTime, 0.1);
    }
  }

  public setSfxVolume(v: number) {
    this.sfxVolume = Math.min(1, Math.max(0, v));
    if (this.ctx && this.sfxGain) {
      this.sfxGain.gain.setTargetAtTime(this.sfxVolume, this.ctx.currentTime, 0.08);
    }
  }

  public suspendForBackground() {
    if (this.ctx && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    }
  }

  public resumeFromBackground() {
    if (!this.muted && this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private getNoiseBuffers(ctx: AudioContext) {
    if (!this.pinkBuffer) {
      const bufferSize = ctx.sampleRate * 3;
      const pb = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const out = pb.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        out[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = out[i];
        out[i] *= 2.5;
      }
      this.pinkBuffer = pb;
    }
    if (!this.noiseBuffer) {
      const len = ctx.sampleRate * 2;
      const wb = ctx.createBuffer(1, len, ctx.sampleRate);
      const ch = wb.getChannelData(0);
      for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
      this.noiseBuffer = wb;
    }
    return { pink: this.pinkBuffer, white: this.noiseBuffer };
  }

  private startForestAmbience() {
    const ctx = this.ctx;
    if (!ctx || !this.musicGain || this.ambienceStarted) return;
    this.ambienceStarted = true;

    const { pink, white } = this.getNoiseBuffers(ctx);

    // 1. Biome-reactive musical harmonic drone pad
    const freqs = REGION_CHORDS[this.envState.region] || REGION_CHORDS['forest-universe'];
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 340;
    const padLevel = ctx.createGain();
    padLevel.gain.value = 0.06;
    padFilter.connect(padLevel);
    padLevel.connect(this.musicGain);
    this.padFilter = padFilter;
    this.padLevel = padLevel;

    for (const freq of freqs) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      osc.connect(padFilter);
      osc.start();
      this.droneOscs.push(osc);
    }

    // 2. Wind bed (cutoff & intensity tracks dynamic windStrength)
    const windSource = ctx.createBufferSource();
    windSource.buffer = pink;
    windSource.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 360;
    windFilter.Q.value = 1.4;
    const windGain = ctx.createGain();
    windGain.gain.value = 0.08;
    windSource.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(this.musicGain);
    windSource.start();
    this.windNode = windSource;
    this.windFilter = windFilter;
    this.windGain = windGain;

    // 3. Rain / Squall patter bed
    const rainSource = ctx.createBufferSource();
    rainSource.buffer = white;
    rainSource.loop = true;
    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 1280;
    rainFilter.Q.value = 0.7;
    const rainGain = ctx.createGain();
    rainGain.gain.value = 0;
    rainSource.connect(rainFilter);
    rainFilter.connect(rainGain);
    rainGain.connect(this.musicGain);
    rainSource.start();
    this.rainNode = rainSource;
    this.rainGain = rainGain;

    // 4. Slow rolling coastal surf bed
    const surfSource = ctx.createBufferSource();
    surfSource.buffer = pink;
    surfSource.loop = true;
    const surfFilter = ctx.createBiquadFilter();
    surfFilter.type = 'lowpass';
    surfFilter.frequency.value = 260;
    const surfBaseGain = ctx.createGain();
    surfBaseGain.gain.value = 0.0;
    const surfLfo = ctx.createOscillator();
    surfLfo.frequency.value = 0.13;
    const surfLfoDepth = ctx.createGain();
    surfLfoDepth.gain.value = 95;
    surfLfo.connect(surfLfoDepth);
    surfLfoDepth.connect(surfFilter.frequency);
    surfSource.connect(surfFilter);
    surfFilter.connect(surfBaseGain);
    surfBaseGain.connect(this.musicGain);
    surfSource.start();
    surfLfo.start();
    this.surfNode = surfSource;
    this.surfLfo = surfLfo;
    this.surfGain = surfBaseGain;

    // 5. High-frequency blowing sand / blizzard crystal hiss
    const gritSource = ctx.createBufferSource();
    gritSource.buffer = white;
    gritSource.loop = true;
    const gritFilter = ctx.createBiquadFilter();
    gritFilter.type = 'bandpass';
    gritFilter.frequency.value = 2700;
    gritFilter.Q.value = 1.9;
    const gritGain = ctx.createGain();
    gritGain.gain.value = 0;
    gritSource.connect(gritFilter);
    gritFilter.connect(gritGain);
    gritGain.connect(this.musicGain);
    gritSource.start();
    this.gritNode = gritSource;
    this.gritGain = gritGain;

    this.applyEnvironmentToNodes(this.envState);
  }

  public setEnvironmentState(next: EnvironmentalAudioState) {
    this.envState = { ...next };
    if (this.muted || !this.ctx || !this.ambienceStarted) return;
    this.applyEnvironmentToNodes(next);

    // Subtle organic ambient nature cues (birdsong by day in temperate woods, soft crickets at twilight/night)
    const now = this.ctx.currentTime;
    if (!next.orbitGlobe && now - this.lastAccentAt > 4.2 && next.rainIntensity < 0.35 && next.sandstormIntensity < 0.35) {
      if ((next.region === 'forest-royal' || next.region === 'sapphire-ocean') && next.dayFactor > 0.52) {
        this.lastAccentAt = now;
        this.playForestBird();
      } else if (next.region === 'forest-royal' && next.dayFactor < 0.22) {
        this.lastAccentAt = now;
        this.playNightCricket();
      }
    }
  }

  private applyEnvironmentToNodes(env: EnvironmentalAudioState) {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const orbitAtten = env.orbitGlobe ? 0.25 : 1.0;

    // Update biome chord & day/night pad warmth
    const chord = REGION_CHORDS[env.region] || REGION_CHORDS['forest-universe'];
    for (let i = 0; i < this.droneOscs.length && i < chord.length; i++) {
      this.droneOscs[i].frequency.setTargetAtTime(chord[i], now, 1.4);
    }
    if (this.padFilter) {
      this.padFilter.frequency.setTargetAtTime(240 + env.dayFactor * 180, now, 0.9);
    }
    if (this.padLevel) {
      this.padLevel.gain.setTargetAtTime(env.orbitGlobe ? 0.08 : 0.055, now, 0.8);
    }

    // Wind, Rain, Coastal Surf & Sand/Blizzard crystal layers
    if (this.windFilter && this.windGain) {
      this.windFilter.frequency.setTargetAtTime(260 + env.windStrength * 640, now, 0.5);
      this.windGain.gain.setTargetAtTime((0.035 + env.windStrength * 0.14) * orbitAtten, now, 0.5);
    }
    if (this.rainGain) {
      this.rainGain.gain.setTargetAtTime(env.rainIntensity * 0.13 * orbitAtten, now, 0.45);
    }
    if (this.surfGain) {
      const coastBoost = env.region === 'sapphire-ocean' ? 1.0 : env.coastalProximity;
      this.surfGain.gain.setTargetAtTime(coastBoost * 0.11 * orbitAtten, now, 0.65);
    }
    if (this.gritGain) {
      const gritAmt = Math.max(env.sandstormIntensity, env.snowIntensity * env.windStrength * 0.72);
      this.gritGain.gain.setTargetAtTime(gritAmt * 0.07 * orbitAtten, now, 0.45);
    }
  }

  private playForestBird() {
    const ctx = this.ctx;
    if (!ctx || !this.musicGain) return;
    const now = ctx.currentTime;
    const base = 1650 + Math.random() * 650;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.28, now + 0.07);
    osc.frequency.exponentialRampToValueAtTime(base * 0.92, now + 0.16);
    g.gain.setValueAtTime(0.0005, now);
    g.gain.linearRampToValueAtTime(0.022, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    osc.connect(g);
    g.connect(this.musicGain);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  private playNightCricket() {
    const ctx = this.ctx;
    if (!ctx || !this.musicGain) return;
    const now = ctx.currentTime;
    for (let k = 0; k < 2; k++) {
      const t0 = now + k * 0.09;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(4150 + k * 45, t0);
      g.gain.setValueAtTime(0.0003, t0);
      g.gain.linearRampToValueAtTime(0.012, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.065);
      osc.connect(g);
      g.connect(this.musicGain);
      osc.start(t0);
      osc.stop(t0 + 0.08);
    }
  }

  public playThunder(intensity = 0.8) {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const { pink } = this.getNoiseBuffers(ctx);
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = pink;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(190, now);
    filter.frequency.exponentialRampToValueAtTime(48, now + 2.4);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.28 * intensity, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 2.6);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 2.7);
  }

  public playWildlifeCue(
    kind: 'bird' | 'eagle' | 'raven' | 'seagull' | 'rustle' | 'wolf' | 'none',
    isWingFlap = false
  ) {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    if (isWingFlap) {
      const { white } = this.getNoiseBuffers(ctx);
      for (let i = 0; i < 2; i++) {
        const t0 = now + i * 0.14;
        const src = ctx.createBufferSource();
        src.buffer = white;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(620, t0);
        bp.frequency.exponentialRampToValueAtTime(280, t0 + 0.11);
        bp.Q.value = 1.4;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.001, t0);
        g.gain.linearRampToValueAtTime(0.055, t0 + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0005, t0 + 0.12);
        src.connect(bp);
        bp.connect(g);
        g.connect(this.sfxGain);
        src.start(t0);
        src.stop(t0 + 0.13);
      }
    }

    if (kind === 'none') return;
    if (kind === 'rustle') {
      const { white } = this.getNoiseBuffers(ctx);
      const src = ctx.createBufferSource();
      src.buffer = white;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1850;
      bp.Q.value = 1.2;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.04, now + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0005, now + 0.28);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.sfxGain);
      src.start(now);
      src.stop(now + 0.3);
      return;
    }

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    if (kind === 'eagle') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(2150, now);
      osc.frequency.exponentialRampToValueAtTime(1250, now + 0.42);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.035, now + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0002, now + 0.48);
    } else if (kind === 'raven') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.linearRampToValueAtTime(340, now + 0.22);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.032, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0002, now + 0.26);
    } else if (kind === 'seagull') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1450, now);
      osc.frequency.exponentialRampToValueAtTime(980, now + 0.34);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.034, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0002, now + 0.38);
    } else if (kind === 'wolf') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(290, now);
      osc.frequency.linearRampToValueAtTime(440, now + 0.35);
      osc.frequency.exponentialRampToValueAtTime(245, now + 1.25);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.052, now + 0.18);
      gain.gain.exponentialRampToValueAtTime(0.0002, now + 1.32);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1850, now);
      osc.frequency.exponentialRampToValueAtTime(2450, now + 0.12);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.028, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0002, now + 0.22);
    }
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + (kind === 'wolf' ? 1.38 : 0.52));
  }

  public playChime(pitchMultiplier = 1) {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(523.25 * pitchMultiplier, now);
    osc.frequency.exponentialRampToValueAtTime(783.99 * pitchMultiplier, now + 0.32);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.6);
  }

  public playHorseVoiceCue(kind: 'nicker' | 'whinny' | 'snort' | 'drink' | 'groom') {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    if (kind === 'snort' || kind === 'groom') {
      const { white } = this.getNoiseBuffers(ctx);
      const src = ctx.createBufferSource();
      src.buffer = white;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(kind === 'snort' ? 920 : 2100, now);
      bp.frequency.exponentialRampToValueAtTime(kind === 'snort' ? 420 : 1200, now + 0.16);
      bp.Q.value = kind === 'snort' ? 2.2 : 1.4;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(kind === 'snort' ? 0.065 : 0.045, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0003, now + 0.18);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.sfxGain);
      src.start(now);
      src.stop(now + 0.2);
      return;
    }

    if (kind === 'drink') {
      const { pink } = this.getNoiseBuffers(ctx);
      const src = ctx.createBufferSource();
      src.buffer = pink;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(640, now);
      bp.Q.value = 3.0;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.055, now + 0.08);
      g.gain.exponentialRampToValueAtTime(0.0004, now + 0.34);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.sfxGain);
      src.start(now);
      src.stop(now + 0.36);
      return;
    }

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    if (kind === 'whinny') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(580, now);
      osc.frequency.exponentialRampToValueAtTime(840, now + 0.12);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.56);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.05, now + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0002, now + 0.6);
    } else {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.linearRampToValueAtTime(280, now + 0.08);
      osc.frequency.exponentialRampToValueAtTime(175, now + 0.28);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.045, now + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0002, now + 0.3);
    }
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1350;
    osc.connect(lp);
    lp.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.65);
  }

  public playHoofStep(intensity = 0.5, surface: HoofSurfaceType = 'grass', isSkid = false) {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    const pitch =
      surface === 'stone'
        ? 195
        : surface === 'ice'
        ? 220
        : surface === 'sand'
        ? 82
        : surface === 'snow'
        ? 92
        : surface === 'water'
        ? 145
        : 115;
    const cutoff =
      surface === 'stone'
        ? 580
        : surface === 'ice'
        ? 940
        : surface === 'water'
        ? 700
        : surface === 'sand'
        ? 210
        : surface === 'snow'
        ? 260
        : 290;

    osc.type = surface === 'stone' || surface === 'ice' ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(pitch + Math.random() * 24, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.09);

    filter.type = 'lowpass';
    filter.frequency.value = cutoff;

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.08 * intensity, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.12);

    // Textured surface noise grain + elongated braking skid layer
    if (surface !== 'grass' || isSkid) {
      const { white } = this.getNoiseBuffers(ctx);
      const texSrc = ctx.createBufferSource();
      texSrc.buffer = white;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      const dur = isSkid ? 0.16 : 0.08;
      const fCenter =
        surface === 'water'
          ? 1450
          : surface === 'ice'
          ? 1850
          : surface === 'snow'
          ? 860
          : surface === 'sand'
          ? 560
          : surface === 'stone'
          ? 1250
          : 780;
      bp.frequency.setValueAtTime(fCenter, now);
      if (surface === 'water' || isSkid) {
        bp.frequency.exponentialRampToValueAtTime(Math.max(260, fCenter * 0.45), now + dur);
      }
      bp.Q.value = surface === 'ice' ? 2.4 : 1.1;
      const tg = ctx.createGain();
      tg.gain.setValueAtTime(0.001, now);
      tg.gain.linearRampToValueAtTime((isSkid ? 0.065 : 0.036) * intensity, now + 0.015);
      tg.gain.exponentialRampToValueAtTime(0.0003, now + dur);
      texSrc.connect(bp);
      bp.connect(tg);
      tg.connect(this.sfxGain);
      texSrc.start(now);
      texSrc.stop(now + dur + 0.02);
    }
  }

  public destroy() {
    for (const o of this.droneOscs) {
      try {
        o.stop();
      } catch {
        // ignore
      }
    }
    for (const src of [this.windNode, this.rainNode, this.surfNode, this.gritNode, this.surfLfo]) {
      try {
        src?.stop();
      } catch {
        // ignore
      }
    }
    this.ctx?.close().catch(() => {});
    this.ctx = null;
  }
}
