import * as THREE from 'three';
import { AudioSettings, DEFAULT_AUDIO_SETTINGS, MaterialKind, RoomAudioCue, RoomThemeConfig } from './types';

export type SfxKey =
  | 'whoosh_bat'
  | 'whoosh_hammer'
  | 'hit_wood'
  | 'shatter_wood'
  | 'hit_metal'
  | 'shatter_metal'
  | 'hit_glass'
  | 'shatter_glass'
  | 'hit_electronic'
  | 'shatter_electronic'
  | 'slowmo_drop'
  | 'door_unlock'
  | 'door_open'
  | 'spooky_sting'
  | 'spooky_poof'
  | 'weapon_swap'
  | 'horror_footsteps'
  | 'ghost_whisper'
  | 'zombie_groan'
  | 'horror_phone_ring'
  | 'ambient_drip'
  | 'ambient_creak'
  | 'horror_distant_bang'
  | 'horror_scratch'
  | 'horror_breath'
  | 'horror_pa_static'
  | 'observer_presence'
  | 'lore_pickup';

const SFX_LIST: SfxKey[] = [
  'whoosh_bat',
  'whoosh_hammer',
  'hit_wood',
  'shatter_wood',
  'hit_metal',
  'shatter_metal',
  'hit_glass',
  'shatter_glass',
  'hit_electronic',
  'shatter_electronic',
  'slowmo_drop',
  'door_unlock',
  'door_open',
  'spooky_sting',
  'spooky_poof',
  'weapon_swap',
  'horror_footsteps',
  'ghost_whisper',
  'zombie_groan',
  'horror_phone_ring',
  'ambient_drip',
  'ambient_creak',
  'horror_distant_bang',
  'horror_scratch',
  'horror_breath',
  'horror_pa_static',
  'observer_presence',
  'lore_pickup',
];

export interface SpatialPlayOptions {
  volume?: number;
  pitchJitter?: number;
  occluded?: boolean;
  refDistance?: number;
  maxDistance?: number;
  rolloff?: number;
}

export class AudioSystem {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private spatial3dGain: GainNode | null = null;

  private humGain: GainNode | null = null;
  private droneGain: GainNode | null = null;
  private droneOsc1: OscillatorNode | null = null;
  private droneOsc2: OscillatorNode | null = null;
  private ventGain: GainNode | null = null;
  private ambienceStarted = false;

  private buffers = new Map<SfxKey, AudioBuffer>();
  private bgmSmash: HTMLAudioElement | null = null;
  private bgmSpooky: HTMLAudioElement | null = null;
  private activeBgm: 'smash' | 'spooky' | 'silent' | null = null;
  private unlocked = false;
  private muted = false;
  private loadingStarted = false;

  private settings: AudioSettings = { ...DEFAULT_AUDIO_SETTINGS };

  private silenceTimer = 0;
  private silenceFactor = 1.0;
  private gazeHushActive = false;
  private gazeHushFactor = 1.0;
  private room100SilentMode = false;
  private currentAmbienceStyle: RoomThemeConfig['ambienceStyle'] = 'fluorescent';
  private currentRoomCue: RoomAudioCue = 'distant_hum';
  private recentRoomCues: RoomAudioCue[] = [];
  private currentLevel = 1;
  private microAmbienceTimer = 3.5;
  private roomCueTimer = 7.0;
  private entityTension = 0;

  public isMuted(): boolean {
    return this.muted;
  }

  public getSettings(): AudioSettings {
    return { ...this.settings };
  }

  public applySettings(partial: Partial<AudioSettings>): void {
    this.settings = { ...this.settings, ...partial };
    this.syncGainBuses();
  }

  public unlock(): void {
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) {
        this.ctx = new AC();
        this.compressor = this.ctx.createDynamicsCompressor();
        this.compressor.threshold.value = -10;
        this.compressor.knee.value = 18;
        this.compressor.ratio.value = 6;
        this.compressor.attack.value = 0.005;
        this.compressor.release.value = 0.14;
        this.compressor.connect(this.ctx.destination);

        this.masterGain = this.ctx.createGain();
        this.masterGain.connect(this.compressor);

        this.musicGain = this.ctx.createGain();
        this.musicGain.connect(this.masterGain);

        this.ambientGain = this.ctx.createGain();
        this.ambientGain.connect(this.masterGain);

        this.sfxGain = this.ctx.createGain();
        this.sfxGain.connect(this.masterGain);

        this.spatial3dGain = this.ctx.createGain();
        this.spatial3dGain.connect(this.masterGain);

        this.syncGainBuses();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    this.unlocked = true;

    if (!this.ambienceStarted && this.ctx && this.ambientGain && this.musicGain) {
      this.startLayeredAmbience();
    }

    if (!this.loadingStarted) {
      this.loadingStarted = true;
      void this.preloadSfx();
    }

    if (!this.bgmSmash) {
      this.bgmSmash = new Audio('assets/audio/bgm_smash.mp3');
      this.bgmSmash.loop = true;
    }
    if (!this.bgmSpooky) {
      this.bgmSpooky = new Audio('assets/audio/bgm_spooky.mp3');
      this.bgmSpooky.loop = true;
    }

    if (this.activeBgm) {
      this.applyBgmState();
    }
  }

  public setGazeHush(active: boolean): void {
    this.gazeHushActive = active;
  }

  public setRoom100Silent(silent: boolean): void {
    this.room100SilentMode = silent;
    if (silent) {
      this.setBgmMode('silent');
    }
    this.syncGainBuses();
  }

  private syncGainBuses(): void {
    const now = this.ctx?.currentTime ?? 0;
    const master = this.muted ? 0 : this.settings.master;
    const sil = this.silenceFactor * this.gazeHushFactor * (this.room100SilentMode ? 0.04 : 1.0);

    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(master, now, 0.04);
    }
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(this.settings.music * sil, now, 0.12);
    }
    if (this.ambientGain && this.ctx) {
      this.ambientGain.gain.setTargetAtTime(this.settings.ambient * sil, now, 0.12);
    }
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(this.settings.effects, now, 0.03);
    }
    if (this.spatial3dGain && this.ctx) {
      this.spatial3dGain.gain.setTargetAtTime(this.settings.spatial3d, now, 0.04);
    }
    this.applyBgmState();
  }

  private startLayeredAmbience(): void {
    if (!this.ctx || !this.ambientGain || !this.musicGain || this.ambienceStarted) return;
    try {
      this.ambienceStarted = true;

      const humGain = this.ctx.createGain();
      humGain.gain.value = 0.034;
      const humFilter = this.ctx.createBiquadFilter();
      humFilter.type = 'lowpass';
      humFilter.frequency.value = 260;

      const osc60 = this.ctx.createOscillator();
      osc60.type = 'sawtooth';
      osc60.frequency.value = 60;
      const osc120 = this.ctx.createOscillator();
      osc120.type = 'triangle';
      osc120.frequency.value = 120.3;

      const g60 = this.ctx.createGain();
      g60.gain.value = 0.55;
      const g120 = this.ctx.createGain();
      g120.gain.value = 0.35;

      osc60.connect(g60);
      osc120.connect(g120);
      g60.connect(humFilter);
      g120.connect(humFilter);
      humFilter.connect(humGain);
      humGain.connect(this.ambientGain);
      osc60.start();
      osc120.start();
      this.humGain = humGain;

      const bufSize = this.ctx.sampleRate * 2;
      const noiseBuf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufSize; i++) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.02 * white) / 1.02;
        data[i] = lastOut * 3.2;
      }
      const noiseSrc = this.ctx.createBufferSource();
      noiseSrc.buffer = noiseBuf;
      noiseSrc.loop = true;

      const ventFilter = this.ctx.createBiquadFilter();
      ventFilter.type = 'bandpass';
      ventFilter.frequency.value = 155;
      ventFilter.Q.value = 1.2;

      const ventGain = this.ctx.createGain();
      ventGain.gain.value = 0.09;
      noiseSrc.connect(ventFilter);
      ventFilter.connect(ventGain);
      ventGain.connect(this.ambientGain);
      noiseSrc.start();
      this.ventGain = ventGain;

      const droneGain = this.ctx.createGain();
      droneGain.gain.value = 0.028;
      const droneFilter = this.ctx.createBiquadFilter();
      droneFilter.type = 'lowpass';
      droneFilter.frequency.value = 180;

      const d1 = this.ctx.createOscillator();
      d1.type = 'sine';
      d1.frequency.value = 46;
      const d2 = this.ctx.createOscillator();
      d2.type = 'triangle';
      d2.frequency.value = 69.2;

      d1.connect(droneFilter);
      d2.connect(droneFilter);
      droneFilter.connect(droneGain);
      droneGain.connect(this.musicGain);
      d1.start();
      d2.start();
      this.droneOsc1 = d1;
      this.droneOsc2 = d2;
      this.droneGain = droneGain;
    } catch {
      // Headless audio safety fallback
    }
  }

  public setSectorAtmosphere(
    theme: RoomThemeConfig,
    roomCue: RoomAudioCue = 'distant_hum',
    level = this.currentLevel,
  ): void {
    this.currentAmbienceStyle = theme.ambienceStyle;
    this.currentRoomCue = roomCue;
    this.currentLevel = level;
    if (level >= 11 && level < 100 && roomCue !== 'distant_hum' && !this.recentRoomCues.includes(roomCue)) {
      this.recentRoomCues.push(roomCue);
      if (this.recentRoomCues.length > 8) this.recentRoomCues.shift();
    }
    this.roomCueTimer = 4.5 + Math.random() * 4.0;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    try {
      if (this.droneOsc1 && this.droneOsc2) {
        this.droneOsc1.frequency.setTargetAtTime(theme.droneBaseHz, now, 0.8);
        this.droneOsc2.frequency.setTargetAtTime(theme.droneBaseHz * 1.498, now, 0.8);
      }
      if (this.humGain) {
        const humLevel =
          theme.ambienceStyle === 'fluorescent' || theme.ambienceStyle === 'hospital' || theme.ambienceStyle === 'office'
            ? 0.042
            : theme.ambienceStyle === 'deep'
              ? 0.018
              : 0.028;
        this.humGain.gain.setTargetAtTime(humLevel, now, 0.6);
      }
      if (this.ventGain) {
        const ventLevel =
          theme.ambienceStyle === 'industrial' || theme.ambienceStyle === 'lab' || theme.ambienceStyle === 'flooded'
            ? 0.13
            : 0.075;
        this.ventGain.gain.setTargetAtTime(ventLevel, now, 0.6);
      }
    } catch {
      // Ignore
    }
  }

  public updateListener(pos: THREE.Vector3, forward: THREE.Vector3, up: THREE.Vector3): void {
    if (!this.ctx || !this.unlocked) return;
    const l = this.ctx.listener;
    try {
      if (l.positionX) {
        const now = this.ctx.currentTime;
        l.positionX.setValueAtTime(pos.x, now);
        l.positionY.setValueAtTime(pos.y, now);
        l.positionZ.setValueAtTime(pos.z, now);
        l.forwardX.setValueAtTime(forward.x, now);
        l.forwardY.setValueAtTime(forward.y, now);
        l.forwardZ.setValueAtTime(forward.z, now);
        l.upX.setValueAtTime(up.x, now);
        l.upY.setValueAtTime(up.y, now);
        l.upZ.setValueAtTime(up.z, now);
      } else {
        l.setPosition(pos.x, pos.y, pos.z);
        l.setOrientation(forward.x, forward.y, forward.z, up.x, up.y, up.z);
      }
    } catch {
      // Ignore
    }
  }

  public update(dt: number, playerPos: THREE.Vector3, entityProximity01: number, isPlaying: boolean): void {
    this.entityTension += (entityProximity01 - this.entityTension) * Math.min(1, dt * 2.5);

    const targetHush = this.gazeHushActive ? 0.08 : 1.0;
    if (Math.abs(this.gazeHushFactor - targetHush) > 0.005) {
      this.gazeHushFactor += (targetHush - this.gazeHushFactor) * Math.min(1, dt * 5.0);
      this.syncGainBuses();
    }

    if (this.silenceTimer > 0) {
      this.silenceTimer = Math.max(0, this.silenceTimer - dt);
      const target = this.silenceTimer > 0.6 ? 0.02 : 1.0;
      this.silenceFactor += (target - this.silenceFactor) * Math.min(1, dt * (this.silenceTimer > 0.6 ? 12 : 1.8));
      this.syncGainBuses();
    } else if (this.silenceFactor < 0.99) {
      this.silenceFactor = Math.min(1.0, this.silenceFactor + dt * 0.7);
      this.syncGainBuses();
    }

    if (this.droneGain && this.ctx) {
      const targetDrone = this.room100SilentMode ? 0.004 : 0.024 + this.entityTension * 0.055;
      this.droneGain.gain.setTargetAtTime(targetDrone, this.ctx.currentTime, 0.25);
    }

    if (!isPlaying || this.muted || !this.unlocked || this.silenceTimer > 0 || this.room100SilentMode) return;

    // Room-specific environmental storytelling soundscape cue
    this.roomCueTimer -= dt;
    if (this.roomCueTimer <= 0) {
      this.roomCueTimer = 8.5 + Math.random() * 7.5;
      const ang = Math.random() * Math.PI * 2;
      const pos = new THREE.Vector3(
        playerPos.x + Math.cos(ang) * 4.5,
        1.4,
        playerPos.z + Math.sin(ang) * 4.5,
      );
      const pastCues = this.recentRoomCues.filter((c) => c !== this.currentRoomCue);
      const useMemoryCue = this.currentLevel >= 25 && pastCues.length > 0 && Math.random() < 0.28;
      const cueToPlay = useMemoryCue
        ? pastCues[Math.floor(Math.random() * pastCues.length)]
        : this.currentRoomCue;
      this.playRoomCue(cueToPlay, pos);
    }

    this.microAmbienceTimer -= dt;
    if (this.microAmbienceTimer <= 0) {
      this.microAmbienceTimer = 4.5 + Math.random() * 6.5;
      const angle = Math.random() * Math.PI * 2;
      const dist = 4.5 + Math.random() * 6.5;
      const soundPos = new THREE.Vector3(
        playerPos.x + Math.cos(angle) * dist,
        1.2 + Math.random() * 1.4,
        playerPos.z + Math.sin(angle) * dist,
      );

      if (this.currentAmbienceStyle === 'flooded') {
        this.playSpatial('ambient_drip', soundPos, { volume: 0.42, pitchJitter: 0.18 });
      } else if (this.currentAmbienceStyle === 'industrial' || this.currentAmbienceStyle === 'lab') {
        this.playSpatial('ambient_creak', soundPos, { volume: 0.36, pitchJitter: 0.14, occluded: true });
      } else if (Math.random() < 0.45) {
        this.playSpatial(Math.random() < 0.5 ? 'ambient_creak' : 'ambient_drip', soundPos, {
          volume: 0.28,
          pitchJitter: 0.15,
          occluded: true,
        });
      }
    }
  }

  /** Plays the unsettling blackout audio sequence: sub-drone, breathing, distant footsteps, spatial whispers */
  public playBlackoutSequence(playerPos: THREE.Vector3): void {
    this.triggerDynamicSilence(6.5);
    if (this.muted || !this.unlocked || !this.ctx || !this.sfxGain) return;
    try {
      const now = this.ctx.currentTime;
      const subOsc = this.ctx.createOscillator();
      const subGain = this.ctx.createGain();
      subOsc.type = 'sine';
      subOsc.frequency.setValueAtTime(38, now);
      subOsc.frequency.linearRampToValueAtTime(29, now + 5.2);
      subGain.gain.setValueAtTime(0.01, now);
      subGain.gain.linearRampToValueAtTime(0.32, now + 0.8);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 5.6);
      subOsc.connect(subGain);
      subGain.connect(this.sfxGain);
      subOsc.start(now);
      subOsc.stop(now + 5.8);
    } catch {
      // Ignore
    }

    const p = playerPos.clone();
    setTimeout(() => {
      this.playSpatial('horror_breath', new THREE.Vector3(p.x - 1.4, 1.5, p.z - 0.8), { volume: 0.72 });
    }, 650);
    setTimeout(() => {
      this.playSpatial('horror_footsteps', new THREE.Vector3(p.x + 3.2, 1.2, p.z - 2.4), {
        volume: 0.58,
        occluded: true,
      });
    }, 1550);
    setTimeout(() => {
      this.playSpatial('ghost_whisper', new THREE.Vector3(p.x + 1.1, 1.6, p.z - 0.6), { volume: 0.66 });
    }, 2500);
  }

  /** Room 100 Memory Trial audio reaction */
  public playMemoryTrialReact(correct: boolean): void {
    if (this.muted || !this.unlocked || !this.ctx || !this.sfxGain) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      if (correct) {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.exponentialRampToValueAtTime(440, now + 0.55);
        gain.gain.setValueAtTime(0.22, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 1.1);
      } else {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(74, now);
        osc.frequency.exponentialRampToValueAtTime(26, now + 1.2);
        gain.gain.setValueAtTime(0.32, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 1.4);
      }
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 1.45);
    } catch {
      // Ignore
    }
  }

  public triggerDynamicSilence(duration = 4.2, distantPos?: THREE.Vector3): void {
    this.silenceTimer = Math.max(this.silenceTimer, duration);
    this.silenceFactor = 0.02;
    this.syncGainBuses();

    if (distantPos) {
      setTimeout(() => {
        if (!this.muted && this.unlocked) {
          this.playSpatial('horror_distant_bang', distantPos, {
            volume: 0.62,
            occluded: true,
            refDistance: 2.2,
          });
        }
      }, Math.floor(duration * 450));
    }
  }

  public pulseFluorescentBuzz(intensity = 1): void {
    if (this.muted || !this.ctx || !this.humGain || this.silenceTimer > 0) return;
    try {
      const now = this.ctx.currentTime;
      const peak = Math.min(0.095, 0.036 + 0.042 * intensity);
      this.humGain.gain.cancelScheduledValues(now);
      this.humGain.gain.setTargetAtTime(peak, now, 0.015);
      this.humGain.gain.setTargetAtTime(0.034, now + 0.08, 0.09);
    } catch {
      // Ignore
    }
  }

  // =========================================================================
  // NEW PUZZLE, PUNISHMENT & ENVIRONMENTAL STORYTELLING SYNTH AUDIO
  // =========================================================================

  /** Mechanical confirmation lock click + rising harmonic tone when a sequence step succeeds */
  public playSequenceCorrect(stepIndex: number, totalSteps: number): void {
    if (this.muted || !this.unlocked || !this.ctx || !this.sfxGain) return;
    try {
      const now = this.ctx.currentTime;
      const baseHz = 280 + (stepIndex / Math.max(1, totalSteps)) * 220;

      // Crisp mechanical tumbler click
      const clickOsc = this.ctx.createOscillator();
      const clickGain = this.ctx.createGain();
      clickOsc.type = 'square';
      clickOsc.frequency.setValueAtTime(920, now);
      clickOsc.frequency.exponentialRampToValueAtTime(140, now + 0.045);
      clickGain.gain.setValueAtTime(0.24, now);
      clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      clickOsc.connect(clickGain);
      clickGain.connect(this.sfxGain);
      clickOsc.start(now);
      clickOsc.stop(now + 0.06);

      // Resonant confirmation chime
      const toneOsc = this.ctx.createOscillator();
      const toneGain = this.ctx.createGain();
      toneOsc.type = 'triangle';
      toneOsc.frequency.setValueAtTime(baseHz, now + 0.04);
      toneOsc.frequency.exponentialRampToValueAtTime(baseHz * 1.25, now + 0.28);
      toneGain.gain.setValueAtTime(0.22, now + 0.04);
      toneGain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      toneOsc.connect(toneGain);
      toneGain.connect(this.sfxGain);
      toneOsc.start(now + 0.04);
      toneOsc.stop(now + 0.38);
    } catch {
      // Ignore
    }
  }

  /** Wrong sequence: sharp electrical click + low mechanical rumble + distant warning horn */
  public playSequenceError(): void {
    if (this.muted || !this.unlocked || !this.ctx || !this.sfxGain) return;
    try {
      const now = this.ctx.currentTime;

      // 1. Sharp electrical click
      const click = this.ctx.createOscillator();
      const cGain = this.ctx.createGain();
      click.type = 'sawtooth';
      click.frequency.setValueAtTime(1600, now);
      click.frequency.exponentialRampToValueAtTime(120, now + 0.04);
      cGain.gain.setValueAtTime(0.32, now);
      cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      click.connect(cGain);
      cGain.connect(this.sfxGain);
      click.start(now);
      click.stop(now + 0.06);

      // 2. Low mechanical rumble + dissonant warning horn
      const rumble = this.ctx.createOscillator();
      const horn = this.ctx.createOscillator();
      const rGain = this.ctx.createGain();
      const lpf = this.ctx.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.value = 340;

      rumble.type = 'sawtooth';
      rumble.frequency.setValueAtTime(58, now + 0.08);
      rumble.frequency.linearRampToValueAtTime(34, now + 1.8);

      horn.type = 'triangle';
      horn.frequency.setValueAtTime(112, now + 0.12);
      horn.frequency.linearRampToValueAtTime(88, now + 1.8);

      rGain.gain.setValueAtTime(0.01, now + 0.08);
      rGain.gain.linearRampToValueAtTime(0.38, now + 0.25);
      rGain.gain.exponentialRampToValueAtTime(0.001, now + 1.9);

      rumble.connect(lpf);
      horn.connect(lpf);
      lpf.connect(rGain);
      rGain.connect(this.sfxGain);
      rumble.start(now + 0.08);
      horn.start(now + 0.12);
      rumble.stop(now + 1.95);
      horn.stop(now + 1.95);
    } catch {
      // Ignore
    }
  }

  /** Heavy structural groaning, metal sliding, and concrete cracking during Rubik's Cube rotation */
  public playRubiksGroan(intensity: number, worldPos: THREE.Vector3): void {
    if (this.muted || !this.unlocked || !this.ctx || !this.spatial3dGain) return;
    try {
      const now = this.ctx.currentTime;
      const panner = this.ctx.createPanner();
      panner.panningModel = this.settings.headphoneMode ? 'HRTF' : 'equalpower';
      panner.refDistance = 2.0;
      panner.maxDistance = 24;
      if (panner.positionX) {
        panner.positionX.setValueAtTime(worldPos.x, now);
        panner.positionY.setValueAtTime(worldPos.y, now);
        panner.positionZ.setValueAtTime(worldPos.z, now);
      }

      // Deep metallic groan
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      const f0 = 42 + Math.random() * 28;
      osc.frequency.setValueAtTime(f0, now);
      osc.frequency.exponentialRampToValueAtTime(f0 * 0.58, now + 0.95);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 180 + intensity * 240;
      filter.Q.value = 3.2;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.01, now);
      gain.gain.linearRampToValueAtTime(0.32 * intensity, now + 0.15);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.0);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(panner);
      panner.connect(this.spatial3dGain);
      osc.start(now);
      osc.stop(now + 1.05);

      // Pair with existing creak/bang wav for layered concrete/metal texture
      this.playSpatial(Math.random() < 0.5 ? 'ambient_creak' : 'horror_distant_bang', worldPos, {
        volume: 0.45 + intensity * 0.4,
        pitchJitter: 0.25,
      });
    } catch {
      // Ignore
    }
  }

  /** Sudden audio cutoff + deep spatial distortion implosion on death */
  public playDeathCutoff(): void {
    this.triggerDynamicSilence(2.2);
    if (this.muted || !this.unlocked || !this.ctx || !this.sfxGain) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(96, now);
      osc.frequency.exponentialRampToValueAtTime(22, now + 1.1);
      gain.gain.setValueAtTime(0.55, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.2);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 1.25);
    } catch {
      // Ignore
    }
  }

  /** Deep electrical ballast power-down sweep for Idle Stage 2 */
  public playElectricalShutdown(): void {
    if (this.muted || !this.unlocked || !this.ctx || !this.sfxGain) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(28, now + 0.85);
      gain.gain.setValueAtTime(0.28, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
      const lpf = this.ctx.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.value = 420;
      osc.connect(lpf);
      lpf.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.95);
    } catch {
      // Ignore
    }
  }

  /** Swirling low-frequency pull distortion for Idle Stage 3 */
  public playWallPullDistortion(): void {
    if (this.muted || !this.unlocked || !this.ctx || !this.sfxGain) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(64, now);
      osc.frequency.linearRampToValueAtTime(145, now + 1.6);
      osc.frequency.exponentialRampToValueAtTime(36, now + 2.6);

      const lpf = this.ctx.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.setValueAtTime(220, now);
      lpf.frequency.linearRampToValueAtTime(920, now + 1.6);
      lpf.frequency.linearRampToValueAtTime(160, now + 2.6);

      gain.gain.setValueAtTime(0.02, now);
      gain.gain.linearRampToValueAtTime(0.38, now + 1.2);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 2.7);

      osc.connect(lpf);
      lpf.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 2.75);
    } catch {
      // Ignore
    }
  }

  /** Room-specific environmental soundscape cue */
  public playRoomCue(cue: RoomAudioCue, worldPos: THREE.Vector3): void {
    if (this.muted || !this.unlocked || !this.ctx || !this.spatial3dGain) return;
    switch (cue) {
      case 'phone_ring':
        this.playSpatial('horror_phone_ring', worldPos, { volume: 0.42, occluded: true });
        return;
      case 'water_drip':
        this.playSpatial('ambient_drip', worldPos, { volume: 0.45, pitchJitter: 0.16 });
        return;
      case 'pipe_groan':
        this.playSpatial('ambient_creak', worldPos, { volume: 0.44, occluded: true });
        return;
      case 'radio_static':
        this.playSpatial('horror_pa_static', worldPos, { volume: 0.34, occluded: true });
        return;
      case 'fridge_knock':
      case 'music_box':
      case 'heart_monitor':
      case 'clock_tick':
      case 'typewriter': {
        try {
          const now = this.ctx.currentTime;
          const panner = this.ctx.createPanner();
          panner.panningModel = this.settings.headphoneMode ? 'HRTF' : 'equalpower';
          panner.distanceModel = 'inverse';
          panner.refDistance = 1.8;
          panner.maxDistance = 24;
          panner.rolloffFactor = 1.35;
          if (panner.positionX) {
            panner.positionX.setValueAtTime(worldPos.x, now);
            panner.positionY.setValueAtTime(worldPos.y, now);
            panner.positionZ.setValueAtTime(worldPos.z, now);
          } else {
            panner.setPosition(worldPos.x, worldPos.y, worldPos.z);
          }
          const lpf = this.ctx.createBiquadFilter();
          lpf.type = 'lowpass';
          lpf.frequency.value = cue === 'music_box' ? 1450 : 920;
          lpf.connect(panner);
          panner.connect(this.spatial3dGain);

          const triggerTone = (
            type: OscillatorType,
            freqStart: number,
            freqEnd: number,
            startOffset: number,
            dur: number,
            peak: number,
          ) => {
            if (!this.ctx) return;
            const osc = this.ctx.createOscillator();
            const g = this.ctx.createGain();
            osc.type = type;
            const t0 = now + startOffset;
            osc.frequency.setValueAtTime(freqStart, t0);
            if (freqEnd !== freqStart) {
              osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + dur);
            }
            g.gain.setValueAtTime(0.0001, t0);
            g.gain.linearRampToValueAtTime(peak, t0 + Math.min(0.008, dur * 0.2));
            g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
            osc.connect(g);
            g.connect(lpf);
            osc.start(t0);
            osc.stop(t0 + dur + 0.02);
          };

          if (cue === 'music_box') {
            const notes = [523.25, 659.25, 587.33, 493.88, 440.0];
            for (let n = 0; n < 3; n++) {
              const f = notes[(Math.floor(Math.random() * notes.length) + n) % notes.length];
              triggerTone('sine', f, f * 0.996, n * 0.42, 0.72, 0.085);
              triggerTone('triangle', f * 2.008, f * 2.0, n * 0.42, 0.44, 0.022);
            }
          } else if (cue === 'heart_monitor') {
            triggerTone('sine', 790, 785, 0, 0.13, 0.065);
            triggerTone('sine', 790, 785, 0.88, 0.13, 0.055);
          } else if (cue === 'fridge_knock') {
            // Hollow muted double-knock from inside metal casing
            triggerTone('triangle', 128, 48, 0, 0.11, 0.22);
            triggerTone('sine', 240, 95, 0, 0.06, 0.07);
            triggerTone('triangle', 116, 44, 0.16, 0.12, 0.26);
          } else if (cue === 'clock_tick') {
            // Warm wooden tick-tock cadence instead of sharp square click
            triggerTone('triangle', 760, 260, 0, 0.045, 0.075);
            triggerTone('triangle', 610, 210, 0.5, 0.045, 0.06);
          } else {
            // Muted typewriter key burst
            const taps = 2 + Math.floor(Math.random() * 3);
            for (let t = 0; t < taps; t++) {
              const dt = t * (0.09 + Math.random() * 0.05);
              triggerTone('triangle', 980 + Math.random() * 240, 280, dt, 0.032, 0.055);
            }
          }
        } catch {
          // Ignore
        }
        return;
      }
      case 'distant_hum':
      default:
        this.pulseFluorescentBuzz(0.5);
        return;
    }
  }

  private async preloadSfx(): Promise<void> {
    if (!this.ctx) return;
    await Promise.all(
      SFX_LIST.map(async (key) => {
        try {
          const resp = await fetch(`assets/audio/${key}.wav`);
          if (!resp.ok) return;
          const arr = await resp.arrayBuffer();
          if (this.ctx) {
            const decoded = await this.ctx.decodeAudioData(arr);
            this.buffers.set(key, decoded);
          }
        } catch {
          // Ignore individual decode failures in headless environments
        }
      }),
    );
  }

  public setBgmMode(mode: 'smash' | 'spooky' | 'silent'): void {
    this.activeBgm = mode;
    if (!this.unlocked) return;
    this.applyBgmState();
  }

  private applyBgmState(): void {
    const volBase = this.settings.master * this.settings.music * this.silenceFactor * this.gazeHushFactor;
    const playSmash = !this.muted && this.activeBgm === 'smash' && !this.room100SilentMode;
    const playSpooky = !this.muted && this.activeBgm === 'spooky' && !this.room100SilentMode;

    if (this.bgmSmash) {
      if (!playSmash) {
        this.bgmSmash.pause();
      } else {
        const v = Math.max(0, Math.min(1, 0.28 * volBase));
        this.bgmSmash.volume = v;
        if (this.bgmSmash.paused && v > 0.005) {
          void this.bgmSmash.play().catch(() => {});
        }
      }
    }

    if (this.bgmSpooky) {
      if (!playSpooky) {
        this.bgmSpooky.pause();
      } else {
        const v = Math.max(0, Math.min(1, 0.22 * volBase));
        this.bgmSpooky.volume = v;
        if (this.bgmSpooky.paused && v > 0.005) {
          void this.bgmSpooky.play().catch(() => {});
        }
      }
    }
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    this.syncGainBuses();
    return this.muted;
  }

  public play(key: SfxKey, volume = 0.85, pitchJitter = 0.08): void {
    if (this.muted || !this.unlocked || !this.ctx || !this.sfxGain) return;
    const buf = this.buffers.get(key);
    if (!buf) return;
    try {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = 1 + (Math.random() * 2 - 1) * pitchJitter;
      const gain = this.ctx.createGain();
      gain.gain.value = volume;
      src.connect(gain);
      gain.connect(this.sfxGain);
      src.start(0);
    } catch {
      // Safe fallback
    }
  }

  public playSpatial(key: SfxKey, worldPos: THREE.Vector3, opts: SpatialPlayOptions = {}): void {
    if (this.muted || !this.unlocked || !this.ctx || !this.spatial3dGain) return;
    const buf = this.buffers.get(key);
    if (!buf) return;
    try {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const jitter = opts.pitchJitter ?? 0.08;
      src.playbackRate.value = 1 + (Math.random() * 2 - 1) * jitter;

      const panner = this.ctx.createPanner();
      panner.panningModel = this.settings.headphoneMode ? 'HRTF' : 'equalpower';
      panner.distanceModel = 'inverse';
      panner.refDistance = opts.refDistance ?? 1.8;
      panner.maxDistance = opts.maxDistance ?? 26;
      panner.rolloffFactor = opts.rolloff ?? 1.3;
      if (panner.positionX) {
        const now = this.ctx.currentTime;
        panner.positionX.setValueAtTime(worldPos.x, now);
        panner.positionY.setValueAtTime(worldPos.y, now);
        panner.positionZ.setValueAtTime(worldPos.z, now);
      } else {
        panner.setPosition(worldPos.x, worldPos.y, worldPos.z);
      }

      const gain = this.ctx.createGain();
      gain.gain.value = opts.volume ?? 0.85;

      if (opts.occluded) {
        const lpf = this.ctx.createBiquadFilter();
        lpf.type = 'lowpass';
        lpf.frequency.value = 640;
        src.connect(lpf);
        lpf.connect(panner);
      } else {
        src.connect(panner);
      }

      panner.connect(gain);
      gain.connect(this.spatial3dGain);
      src.start(0);
    } catch {
      this.play(key, opts.volume ?? 0.75, opts.pitchJitter ?? 0.08);
    }
  }

  private playImpactSubLayer(heavy: boolean, material: MaterialKind): void {
    if (this.muted || !this.unlocked || !this.ctx || !this.sfxGain) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      if (heavy) {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(material === 'metal' ? 92 : 68, now);
        osc.frequency.exponentialRampToValueAtTime(26, now + 0.22);
        gain.gain.setValueAtTime(0.42, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      } else {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(material === 'glass' ? 520 : 185, now);
        osc.frequency.exponentialRampToValueAtTime(64, now + 0.08);
        gain.gain.setValueAtTime(0.18, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      }
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + (heavy ? 0.26 : 0.1));
    } catch {
      // Ignore
    }
  }

  public playPlayerFootstep(wetFloor: boolean, sprinting: boolean): void {
    if (this.muted || !this.unlocked || !this.ctx || !this.sfxGain) return;
    try {
      const now = this.ctx.currentTime;
      const dur = 0.09;
      const len = Math.floor(this.ctx.sampleRate * dur);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        data[i] = (Math.random() * 2 - 1) * Math.exp(-t * (wetFloor ? 12 : 18));
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = wetFloor ? 'bandpass' : 'lowpass';
      filter.frequency.value = wetFloor ? 1450 + Math.random() * 350 : 280 + Math.random() * 90;
      const gain = this.ctx.createGain();
      gain.gain.value = (sprinting ? 0.22 : 0.13) * (wetFloor ? 1.25 : 1.0);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain);
      src.start(now);
    } catch {
      // Ignore
    }
  }

  public playImpact(
    material: MaterialKind,
    shattered: boolean,
    heavy: boolean,
    worldPos?: THREE.Vector3,
  ): void {
    const prefix = shattered ? 'shatter' : 'hit';
    const key = `${prefix}_${material}` as SfxKey;
    const vol = shattered ? (heavy ? 1.0 : 0.88) : heavy ? 0.86 : 0.72;
    const pitchJitter = 0.14;
    if (worldPos) {
      this.playSpatial(key, worldPos, { volume: vol, pitchJitter, refDistance: 2.5 });
    } else {
      this.play(key, vol, pitchJitter);
    }
    this.playImpactSubLayer(heavy, material);
  }
}
