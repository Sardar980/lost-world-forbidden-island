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
  private settings: AudioSettings;
  private unlocked = false;
  private loadingStarted = false;

  private readonly soundFiles: Record<string, string> = {
    rain_steady: './assets/audio/rain_steady.ogg',
    rain_storm: './assets/audio/rain_storm.ogg',
    thunder: './assets/audio/thunder.ogg',
    waterfall_birds: './assets/audio/waterfall_birds.wav',
    ocean_waves: './assets/audio/ocean_waves.wav',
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

  /**
   * Unlocks Web Audio on the first user click/touch/key gesture and loads genuine recorded audio buffers.
   */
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
          // Some browsers/codecs may skip specific formats gracefully
        }
      })
    );

    // Start continuous ambient & music loops at 0 gain (smoothly crossfaded each frame)
    this.startLoop('ocean_waves', this.ambientGain!);
    this.startLoop('waterfall_birds', this.ambientGain!);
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

  /**
   * Distance-attenuated wildlife call played in 3D space relative to player position.
   */
  playSpatialWildlifeCall(soundKey: string, sourcePos: THREE.Vector3, listenerPos: THREE.Vector3): void {
    if (!this.ctx || !this.wildlifeGain || this.settings.muted) return;
    const loaded = this.buffers.get(soundKey);
    if (!loaded) return;

    const dist = sourcePos.distanceTo(listenerPos);
    const maxDist = 110;
    if (dist > maxDist) return;
    const atten = Math.pow(1 - dist / maxDist, 1.8);

    const src = this.ctx.createBufferSource();
    src.buffer = loaded.buffer;
    src.playbackRate.value = 0.94 + Math.random() * 0.12;
    const gain = this.ctx.createGain();
    gain.gain.value = Math.max(0.02, atten * 0.55);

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
   * Natural filtered noise foley for ground-surface-specific footsteps (grass, sand, rock, water, wood).
   */
  playFootstep(surface: 'grass' | 'sand' | 'rock' | 'water' | 'wood', sprint: boolean): void {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const dur = surface === 'water' ? 0.16 : 0.085;
    const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const env = Math.exp(-i / (data.length * 0.35));
      data[i] = (Math.random() * 2 - 1) * env;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = surface === 'rock' || surface === 'wood' ? 'bandpass' : 'lowpass';
    filter.frequency.value =
      surface === 'rock'
        ? 950
        : surface === 'wood'
          ? 520
          : surface === 'water'
            ? 1450
            : surface === 'sand'
              ? 1800
              : 680;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(sprint ? 0.24 : 0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(now);
  }

  playSfx(kind: 'pickup' | 'craft' | 'mission' | 'door' | 'puzzle' | 'splash' | 'thunder' | 'hurt' | 'ui_click'): void {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;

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

    // Subtle organic chime/percussive cue for UI, discovery, and interaction feedback
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    if (kind === 'mission') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(392, now);
      osc.frequency.setValueAtTime(523.25, now + 0.14);
      osc.frequency.setValueAtTime(659.25, now + 0.28);
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.75);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.78);
    } else if (kind === 'pickup' || kind === 'puzzle' || kind === 'craft') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(kind === 'puzzle' ? 293.66 : 523.25, now);
      osc.frequency.exponentialRampToValueAtTime(kind === 'puzzle' ? 440 : 783.99, now + 0.18);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.32);
    } else if (kind === 'door' || kind === 'hurt') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(kind === 'hurt' ? 140 : 95, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.26);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.32);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(460, now);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.07);
    }
  }

  /**
   * Smoothly crossfades distance-based environmental soundscapes & exploration/danger soundtracks.
   */
  updateSoundscape(
    playerPos: THREE.Vector3,
    weather: WeatherState,
    nearestPredatorDist: number,
    isPlaying: boolean
  ): void {
    if (!this.ctx || !this.unlocked) return;
    const t = this.ctx.currentTime;

    // 1. Ocean Waves (strong near coastline, fades inland)
    const distFromCenter = Math.hypot(playerPos.x, playerPos.z);
    const coastGain = Math.max(0.04, Math.min(0.65, (distFromCenter - 210) / 180));
    this.setLoopGain('ocean_waves', coastGain, t);

    // 2. Waterfall & Jungle Birds (strong near Thunder Falls (-30, -145) and rainforest)
    const wfDist = Math.hypot(playerPos.x + 30, playerPos.z + 145);
    const wfGain = Math.max(0.18, Math.min(0.85, 1.0 - wfDist / 165));
    this.setLoopGain('waterfall_birds', wfGain, t);

    // 3. Weather Rain & Storm Layers
    const rainGain = weather === 'rain' ? 0.45 : weather === 'heavy_rain' ? 0.65 : weather === 'thunderstorm' ? 0.55 : 0.0001;
    const stormGain = weather === 'thunderstorm' ? 0.68 : weather === 'heavy_rain' ? 0.35 : 0.0001;
    this.setLoopGain('rain_steady', rainGain, t);
    this.setLoopGain('rain_storm', stormGain, t);

    // 4. Exploration vs Predator Danger Music
    const inDanger = isPlaying && nearestPredatorDist < 26;
    this.setLoopGain('music_exploration', inDanger ? 0.08 : 0.55, t);
    this.setLoopGain('music_danger', inDanger ? 0.58 : 0.0001, t);
  }

  private setLoopGain(key: string, value: number, time: number): void {
    const layer = this.loops.get(key);
    if (!layer) return;
    layer.gain.gain.setTargetAtTime(Math.max(0.0001, value), time, 0.4);
  }

  getLoadedAudioCount(): number {
    return this.buffers.size;
  }
}
