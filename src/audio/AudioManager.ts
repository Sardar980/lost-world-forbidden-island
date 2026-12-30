import * as THREE from 'three';
import { AudioSettings, WeatherState } from '../core/types';
import { EventBus } from '../core/EventBus';

interface LoadedSound {
  buffer: AudioBuffer;
}

interface LoopingLayer {
  source: AudioBufferSourceNode;
  gain: GainNode;
}

export class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private wildlifeGain: GainNode | null = null;

  private buffers = new Map<string, LoadedSound>();
  private loops = new Map<string, LoopingLayer>();
  private sfxCooldowns = new Map<string, number>();
  private settings: AudioSettings;
  private unlocked = false;
  private loadingStarted = false;

  // All 16 verified real-world Wikimedia Commons audio files
  private readonly soundFiles: Record<string, string> = {
    rain_steady: './assets/audio/rain_steady.ogg',
    rain_storm: './assets/audio/rain_storm.ogg',
    thunder: './assets/audio/thunder.ogg',
    waterfall_birds: './assets/audio/waterfall_birds.wav',
    ocean_waves: './assets/audio/ocean_waves.wav',
    wind_ambience: './assets/audio/wind_ambience.ogg',
    cave_drips: './assets/audio/cave_drips.ogg',
    night_crickets: './assets/audio/night_crickets.ogg',
    rainforest_bird1: './assets/audio/rainforest_bird1.ogg',
    rainforest_bird2: './assets/audio/rainforest_bird2.ogg',
    owl_hoot: './assets/audio/owl_hoot.wav',
    parrot_call: './assets/audio/parrot_call.ogg',
    monkey_call: './assets/audio/monkey_call.ogg',
    elephant_call: './assets/audio/elephant_call.ogg',
    music_exploration: './assets/audio/music_exploration.mp3',
    music_danger: './assets/audio/music_danger.mp3',
  };

  constructor(settings: AudioSettings, bus: EventBus) {
    this.settings = { ...settings };

    bus.on('audio:footstep', ({ surface, sprint }) => this.playFootstep(surface, sprint));
    bus.on('audio:sfx', ({ kind }) => this.playSfx(kind));
  }

  async unlockAndStart(): Promise<void> {
    if (this.unlocked) {
      if (this.ctx?.state === 'suspended') {
        await this.ctx.resume().catch(() => {});
      }
      return;
    }

    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.ambientGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.wildlifeGain = this.ctx.createGain();

      this.musicGain.connect(this.masterGain);
      this.ambientGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.wildlifeGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.applySettings(this.settings);
      this.unlocked = true;

      if (!this.loadingStarted) {
        this.loadingStarted = true;
        this.loadAllAudioBuffers().catch(() => {});
      }
    } catch (err) {
      console.warn('[AudioManager] Web Audio init failed:', err);
    }
  }

  private async loadAllAudioBuffers(): Promise<void> {
    if (!this.ctx) return;
    const entries = Object.entries(this.soundFiles);
    await Promise.all(
      entries.map(async ([key, url]) => {
        try {
          const resp = await fetch(url);
          if (!resp.ok) return;
          const arr = await resp.arrayBuffer();
          const buf = await this.ctx!.decodeAudioData(arr.slice(0));
          this.buffers.set(key, { buffer: buf });
        } catch {
          // Graceful fallback if specific codec unsupported
        }
      })
    );

    // Continuous dynamic ambient & score beds (smoothly crossfaded each frame)
    this.startLoop('ocean_waves', this.ambientGain!);
    this.startLoop('waterfall_birds', this.ambientGain!);
    this.startLoop('wind_ambience', this.ambientGain!);
    this.startLoop('cave_drips', this.ambientGain!);
    this.startLoop('night_crickets', this.ambientGain!);
    this.startLoop('rain_steady', this.ambientGain!);
    this.startLoop('rain_storm', this.ambientGain!);
    this.startLoop('music_exploration', this.musicGain!);
    this.startLoop('music_danger', this.musicGain!);
  }

  private startLoop(key: string, targetBus: GainNode): void {
    if (!this.ctx || this.loops.has(key)) return;
    const loaded = this.buffers.get(key);
    if (!loaded) return;
    const src = this.ctx.createBufferSource();
    src.buffer = loaded.buffer;
    src.loop = true;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.0001;
    src.connect(gain);
    gain.connect(targetBus);
    src.start(0);
    this.loops.set(key, { source: src, gain });
  }

  applySettings(settings: AudioSettings): void {
    this.settings = { ...settings };
    if (!this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    const master = settings.muted ? 0 : settings.masterVolume;
    this.masterGain.gain.setTargetAtTime(master, t, 0.08);
    this.musicGain?.gain.setTargetAtTime(settings.musicVolume, t, 0.08);
    this.ambientGain?.gain.setTargetAtTime(settings.ambientVolume, t, 0.08);
    this.sfxGain?.gain.setTargetAtTime(settings.sfxVolume, t, 0.08);
    this.wildlifeGain?.gain.setTargetAtTime(settings.wildlifeVolume, t, 0.08);
  }

  private checkCooldown(key: string, minGapMs: number): boolean {
    const now = performance.now();
    const last = this.sfxCooldowns.get(key) ?? 0;
    if (now - last < minGapMs) return false;
    this.sfxCooldowns.set(key, now);
    return true;
  }

  /**
   * Distance-attenuated 3D wildlife vocalizations with anti-overlap cooldown.
   */
  playSpatialWildlifeCall(soundKey: string, sourcePos: THREE.Vector3, listenerPos: THREE.Vector3): void {
    if (!this.ctx || !this.wildlifeGain || this.settings.muted) return;
    if (!this.checkCooldown(`call_${soundKey}`, 2800)) return;
    const loaded = this.buffers.get(soundKey);
    if (!loaded) return;

    const dist = sourcePos.distanceTo(listenerPos);
    const maxDist = 115;
    if (dist > maxDist) return;
    const atten = Math.pow(1 - dist / maxDist, 1.75);

    const src = this.ctx.createBufferSource();
    src.buffer = loaded.buffer;
    src.playbackRate.value = 0.93 + Math.random() * 0.14;
    const gain = this.ctx.createGain();
    gain.gain.value = Math.max(0.02, atten * 0.52);

    const panner = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
    if (panner) {
      const dx = sourcePos.x - listenerPos.x;
      panner.pan.value = Math.max(-0.85, Math.min(0.85, dx / 45));
      src.connect(gain);
      gain.connect(panner);
      panner.connect(this.wildlifeGain);
    } else {
      src.connect(gain);
      gain.connect(this.wildlifeGain);
    }
    src.start(0);
  }

  /**
   * Natural surface-aware footstep foley with dual-band acoustic shaping.
   */
  playFootstep(surface: 'grass' | 'sand' | 'rock' | 'water' | 'wood', sprint: boolean): void {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    if (!this.checkCooldown('footstep', sprint ? 160 : 240)) return;

    const now = this.ctx.currentTime;
    const dur = surface === 'water' ? 0.22 : surface === 'sand' ? 0.12 : 0.095;
    const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const tNorm = i / data.length;
      const env = Math.sin(Math.min(1, tNorm * 6) * Math.PI * 0.5) * Math.exp(-tNorm * 4.2);
      data[i] = (Math.random() * 2 - 1) * env;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = surface === 'rock' || surface === 'wood' ? 'bandpass' : 'lowpass';
    filter.frequency.value =
      surface === 'rock'
        ? 860 + Math.random() * 140
        : surface === 'wood'
          ? 380 + Math.random() * 90
          : surface === 'water'
            ? 1520 + Math.random() * 220
            : surface === 'sand'
              ? 1650 + Math.random() * 180
              : 620 + Math.random() * 120;
    filter.Q.value = surface === 'wood' ? 2.4 : 1.1;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(sprint ? 0.24 : 0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(now);
  }

  /**
   * Realistic rowing oar splash & pull water sound layered from fluid filtered acoustics + real ocean buffer slice.
   */
  private playRowingSplash(): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    // Layer 1: Authentic fluid splash & oar plunge resonance
    const dur = 0.42;
    const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < ch.length; i++) {
      const t = i / ch.length;
      const env = Math.sin(Math.min(1, t * 5) * Math.PI * 0.5) * Math.exp(-t * 3.1);
      ch[i] = (Math.random() * 2 - 1) * env;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(980 + Math.random() * 180, now);
    bp.frequency.exponentialRampToValueAtTime(340, now + dur);
    bp.Q.value = 1.2;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxGain);
    src.start(now);

    // Layer 2: Real recorded ocean water texture slice for organic wet realism
    const ocean = this.buffers.get('ocean_waves');
    if (ocean) {
      const wSrc = this.ctx.createBufferSource();
      wSrc.buffer = ocean.buffer;
      const offset = Math.random() * Math.max(0.1, ocean.buffer.duration - 0.6);
      const wg = this.ctx.createGain();
      wg.gain.setValueAtTime(0.001, now);
      wg.gain.linearRampToValueAtTime(0.24, now + 0.06);
      wg.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
      wSrc.connect(wg);
      wg.connect(this.sfxGain);
      wSrc.start(now, offset, 0.5);
    }
  }

  private playWarmHarmonicChord(freqs: number[], duration: number, volume: number): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    freqs.forEach((f, idx) => {
      const osc = this.ctx!.createOscillator();
      const filter = this.ctx!.createBiquadFilter();
      const gain = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.09);
      filter.type = 'lowpass';
      filter.frequency.value = 1600;
      gain.gain.setValueAtTime(0.001, now + idx * 0.09);
      gain.gain.linearRampToValueAtTime(volume, now + idx * 0.09 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.09 + duration);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(now + idx * 0.09);
      osc.stop(now + idx * 0.09 + duration + 0.04);
    });
  }

  playSfx(
    kind:
      | 'pickup'
      | 'craft'
      | 'mission'
      | 'door'
      | 'puzzle'
      | 'splash'
      | 'thunder'
      | 'hurt'
      | 'ui_click'
      | 'oar_dip'
      | 'oar_pull'
      | 'boat_board'
      | 'boat_creak'
      | 'predator_growl'
  ): void {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    if (!this.checkCooldown(`sfx_${kind}`, kind === 'oar_dip' ? 220 : 140)) return;

    if (kind === 'thunder') {
      const loaded = this.buffers.get('thunder');
      if (loaded) {
        const src = this.ctx.createBufferSource();
        src.buffer = loaded.buffer;
        const g = this.ctx.createGain();
        g.gain.value = 0.72;
        src.connect(g);
        g.connect(this.ambientGain || this.sfxGain);
        src.start(0);
        return;
      }
    }

    if (kind === 'oar_dip' || kind === 'oar_pull' || kind === 'splash') {
      this.playRowingSplash();
      return;
    }

    const now = this.ctx.currentTime;

    if (kind === 'boat_creak' || kind === 'boat_board') {
      // Subtle organic wooden hull thud / timber creak
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(kind === 'boat_board' ? 125 : 175, now);
      osc.frequency.exponentialRampToValueAtTime(kind === 'boat_board' ? 68 : 112, now + 0.22);
      g.gain.setValueAtTime(kind === 'boat_board' ? 0.18 : 0.08, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.26);
      return;
    }

    if (kind === 'mission') {
      // Rich orchestral adventure brass/harp-feel major 9th swell
      this.playWarmHarmonicChord([293.66, 369.99, 440.0, 587.33], 0.85, 0.16);
      return;
    }

    if (kind === 'pickup' || kind === 'craft') {
      this.playWarmHarmonicChord(kind === 'craft' ? [329.63, 440.0, 523.25] : [392.0, 523.25], 0.34, 0.12);
      return;
    }

    if (kind === 'puzzle') {
      // Deep ancient stone chime resonance
      this.playWarmHarmonicChord([220.0, 329.63, 440.0], 0.62, 0.15);
      return;
    }

    if (kind === 'door' || kind === 'predator_growl' || kind === 'hurt') {
      // Deep filtered low-frequency rumble (stone door grind / predator growl / impact)
      const dur = kind === 'door' ? 0.65 : 0.32;
      const osc = this.ctx.createOscillator();
      const lpf = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(kind === 'hurt' ? 115 : 82, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + dur);
      lpf.type = 'lowpass';
      lpf.frequency.value = kind === 'predator_growl' ? 240 : 190;
      g.gain.setValueAtTime(0.22, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(lpf);
      lpf.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + dur + 0.04);
      return;
    }

    // Soft wooden UI click
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, now);
    g.gain.setValueAtTime(0.05, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  /**
   * Smoothly crossfades distance-based environmental soundscapes (ocean, waterfall, wind, caves, night crickets, weather) & dynamic music.
   */
  updateSoundscape(
    playerPos: THREE.Vector3,
    weather: WeatherState,
    nearestPredatorDist: number,
    isPlaying: boolean,
    timeOfDay = 12,
    windStrength = 0.35
  ): void {
    if (!this.ctx || !this.unlocked) return;
    const t = this.ctx.currentTime;

    // 1. Ocean Waves (strong along coast & offshore atolls)
    const distFromCenter = Math.hypot(playerPos.x, playerPos.z);
    const coastGain = Math.max(0.03, Math.min(0.65, (distFromCenter - 210) / 180));
    this.setLoopGain('ocean_waves', coastGain, t);

    // 2. Waterfall & Daytime Rainforest Birds
    const wfDist = Math.hypot(playerPos.x + 30, playerPos.z + 145);
    const isNight = timeOfDay < 5.5 || timeOfDay > 19.5;
    const wfGain = Math.max(isNight ? 0.06 : 0.16, Math.min(0.85, 1.0 - wfDist / 165));
    this.setLoopGain('waterfall_birds', wfGain, t);

    // 3. Mountain & Storm Wind Ambience
    const altBoost = Math.max(0, (playerPos.y - 24) / 40) * 0.45;
    const windGain = Math.min(0.75, 0.08 + windStrength * 0.42 + altBoost);
    this.setLoopGain('wind_ambience', windGain, t);

    // 4. Subterranean Cave Drips (near Crystal Echo Cavern & Waterfall Grotto)
    const caveDist = Math.min(
      Math.hypot(playerPos.x + 195, playerPos.z + 135),
      Math.hypot(playerPos.x + 30, playerPos.z + 158)
    );
    const caveGain = Math.max(0.0001, Math.min(0.72, 1 - caveDist / 58));
    this.setLoopGain('cave_drips', caveGain, t);

    // 5. Nighttime Jungle Crickets
    const cricketGain = isNight && distFromCenter < 380 ? 0.34 : 0.0001;
    this.setLoopGain('night_crickets', cricketGain, t);

    // 6. Weather Rain & Storm Layers
    const rainGain = weather === 'rain' ? 0.45 : weather === 'heavy_rain' ? 0.65 : weather === 'thunderstorm' ? 0.55 : 0.0001;
    const stormGain = weather === 'thunderstorm' ? 0.68 : weather === 'heavy_rain' ? 0.35 : 0.0001;
    this.setLoopGain('rain_steady', rainGain, t);
    this.setLoopGain('rain_storm', stormGain, t);

    // 7. Dynamic Exploration vs Danger Music Transitions
    const inDanger = isPlaying && nearestPredatorDist < 26;
    this.setLoopGain('music_exploration', inDanger ? 0.06 : 0.52, t);
    this.setLoopGain('music_danger', inDanger ? 0.56 : 0.0001, t);
  }

  private setLoopGain(key: string, value: number, time: number): void {
    const layer = this.loops.get(key);
    if (!layer) return;
    layer.gain.gain.setTargetAtTime(Math.max(0.0001, value), time, 0.45);
  }

  getLoadedAudioCount(): number {
    return this.buffers.size;
  }
}
