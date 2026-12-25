import { DropKind, WeaponSpecialEffect } from '../types';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private volume = 0.85;

  public init(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);
      this.buildNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(mute ? 0 : this.volume, this.ctx.currentTime);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setValueAtTime(this.volume, this.ctx.currentTime);
    }
  }

  public getVolume(): number {
    return this.volume;
  }

  private get out(): AudioNode | null {
    return this.masterGain || this.ctx?.destination || null;
  }

  private buildNoiseBuffer(): void {
    if (!this.ctx) return;
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 1.5;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  private ready(): AudioContext | null {
    if (this.muted || this.volume <= 0.01) return null;
    if (!this.ctx) this.init();
    if (!this.ctx || this.ctx.state === 'suspended') return null;
    return this.ctx;
  }

  public playShot(damage: number, effect: WeaponSpecialEffect, projectiles: number): void {
    this.playCoreShot('forged', damage, effect, projectiles);
  }

  public playCoreShot(
    profile: 'pistol' | 'shotgun' | 'smg' | 'rifle' | 'forged',
    damage: number,
    effect: WeaponSpecialEffect,
    projectiles: number
  ): void {
    const ctx = this.ready();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const isShotgun = profile === 'shotgun' || projectiles > 2;
    const isRifle = profile === 'rifle';
    const isSmg = profile === 'smg';
    const powerRatio = Math.min(1, Math.max(0, (damage - 14) / 65));

    const duration = isShotgun
      ? 0.22
      : isRifle
        ? 0.16
        : isSmg
          ? 0.065
          : 0.095 + powerRatio * 0.07;

    // Noise crack transient
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = isShotgun ? 'lowpass' : isRifle ? 'bandpass' : 'lowpass';
    const startFreq = isShotgun ? 1900 : isRifle ? 3400 : isSmg ? 3100 : 2500 - powerRatio * 700;
    const endFreq = isShotgun ? 140 : isRifle ? 620 : isSmg ? 460 : 210;
    filter.frequency.setValueAtTime(startFreq, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(80, endFreq), now + duration);

    const gain = ctx.createGain();
    const vol = isShotgun ? 0.28 : isRifle ? 0.24 : isSmg ? 0.13 : 0.18;
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.out!);
    noise.start(now);
    noise.stop(now + duration);

    // Sub punch oscillator
    const osc = ctx.createOscillator();
    osc.type = effect === 'chain_lightning' ? 'sawtooth' : isRifle ? 'square' : 'triangle';
    const basePitch = isShotgun
      ? 110
      : isRifle
        ? 230
        : isSmg
          ? 260
          : effect === 'chain_lightning'
            ? 320
            : 175 - powerRatio * 45;
    osc.frequency.setValueAtTime(basePitch, now);
    osc.frequency.exponentialRampToValueAtTime(isShotgun ? 34 : 46, now + duration * 0.85);

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(isShotgun ? 0.22 : isSmg ? 0.1 : 0.15, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + duration * 0.85);

    osc.connect(oscGain);
    oscGain.connect(this.out!);
    osc.start(now);
    osc.stop(now + duration * 0.85);

    // Shotgun pump-rack mechanical click 170ms after blast
    if (profile === 'shotgun') {
      const rack = ctx.createOscillator();
      rack.type = 'triangle';
      rack.frequency.setValueAtTime(620, now + 0.17);
      rack.frequency.exponentialRampToValueAtTime(280, now + 0.22);
      const rGain = ctx.createGain();
      rGain.gain.setValueAtTime(0.06, now + 0.17);
      rGain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
      rack.connect(rGain);
      rGain.connect(this.out!);
      rack.start(now + 0.17);
      rack.stop(now + 0.24);
    }

    if (effect === 'chain_lightning') {
      const zap = ctx.createOscillator();
      zap.type = 'square';
      zap.frequency.setValueAtTime(1450, now);
      zap.frequency.exponentialRampToValueAtTime(420, now + 0.09);
      const zGain = ctx.createGain();
      zGain.gain.setValueAtTime(0.05, now);
      zGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      zap.connect(zGain);
      zGain.connect(this.out!);
      zap.start(now);
      zap.stop(now + 0.09);
    } else if (effect === 'cryo_slow') {
      const chime = ctx.createOscillator();
      chime.type = 'sine';
      chime.frequency.setValueAtTime(1920, now);
      chime.frequency.exponentialRampToValueAtTime(980, now + 0.1);
      const cGain = ctx.createGain();
      cGain.gain.setValueAtTime(0.05, now);
      cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      chime.connect(cGain);
      cGain.connect(this.out!);
      chime.start(now);
      chime.stop(now + 0.1);
    }
  }

  public playBossSlam(): void {
    const ctx = this.ready();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(95, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.45);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.26, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    osc.connect(gain);
    gain.connect(this.out!);
    osc.start(now);
    osc.stop(now + 0.5);

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(480, now);
    filter.frequency.exponentialRampToValueAtTime(85, now + 0.4);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.2, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.out!);
    noise.start(now);
    noise.stop(now + 0.44);
  }

  public playEmptyClick(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(950, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.025);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.028);

    osc.connect(gain);
    gain.connect(this.out!);
    osc.start(now);
    osc.stop(now + 0.03);
  }

  public playReloadStart(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(360, now);
    osc.frequency.exponentialRampToValueAtTime(210, now + 0.06);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);

    osc.connect(gain);
    gain.connect(this.out!);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  public playReloadComplete(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;

    const notes = [520, 780];
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.055;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.08, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.09);

      osc.connect(gain);
      gain.connect(this.out!);
      osc.start(start);
      osc.stop(start + 0.095);
    });
  }

  public playZombieHit(isKill = false): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isKill ? 165 : 135, now);
    osc.frequency.exponentialRampToValueAtTime(46, now + 0.065);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(isKill ? 0.14 : 0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);

    osc.connect(gain);
    gain.connect(this.out!);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  public playPlayerDamage(): void {
    const ctx = this.ready();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.18);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(420, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.out!);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  public playBruteSpawn(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(74, now);
    osc.frequency.linearRampToValueAtTime(52, now + 0.25);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.65);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(220, now);
    filter.frequency.linearRampToValueAtTime(110, now + 0.65);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.68);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.out!);
    osc.start(now);
    osc.stop(now + 0.7);
  }

  public playFlareThrow(): void {
    const ctx = this.ready();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900, now);
    filter.frequency.exponentialRampToValueAtTime(2600, now + 0.22);
    filter.Q.value = 1.6;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.out!);
    noise.start(now);
    noise.stop(now + 0.25);
  }

  public playDash(): void {
    const ctx = this.ready();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(320, now);
    filter.frequency.exponentialRampToValueAtTime(1100, now + 0.08);
    filter.frequency.exponentialRampToValueAtTime(280, now + 0.18);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.13, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.out!);
    noise.start(now);
    noise.stop(now + 0.2);
  }

  public playPickup(kind: DropKind): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;

    const freq =
      kind === 'medkit' ? 660 : kind === 'scrap' ? 580 : kind === 'flare' ? 740 : 480;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.35, now + 0.08);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

    osc.connect(gain);
    gain.connect(this.out!);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playRadioSquelch(): void {
    const ctx = this.ready();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1850, now);
    filter.Q.value = 3.2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.out!);
    noise.start(now);
    noise.stop(now + 0.085);

    const chirp = ctx.createOscillator();
    chirp.type = 'sine';
    chirp.frequency.setValueAtTime(1240, now + 0.03);
    chirp.frequency.setValueAtTime(980, now + 0.06);

    const cGain = ctx.createGain();
    cGain.gain.setValueAtTime(0.04, now + 0.03);
    cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);

    chirp.connect(cGain);
    cGain.connect(this.out!);
    chirp.start(now + 0.03);
    chirp.stop(now + 0.105);
  }

  public playCoinPickup(): void {
    const ctx = this.ready();
    if (!ctx || !this.out) return;
    const now = ctx.currentTime;

    const notes = [980, 1460];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.045;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.085, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      osc.connect(gain);
      gain.connect(this.out!);
      osc.start(t);
      osc.stop(t + 0.12);
    });
  }

  public playUnlockChime(): void {
    const ctx = this.ready();
    if (!ctx || !this.out) return;
    const now = ctx.currentTime;

    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.065;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.09, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(gain);
      gain.connect(this.out!);
      osc.start(t);
      osc.stop(t + 0.2);
    });
  }
}

export const soundEngine = new SoundEngine();

const MENU_CHORDS: number[][] = [
  // Dm9: D3, F3, A3, C4, E4
  [146.83, 174.61, 220.0, 261.63, 329.63],
  // BbMaj7: Bb2, F3, A3, D4, F4
  [116.54, 174.61, 220.0, 293.66, 349.23],
];

class MenuMusicController {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private enabled = true;
  private volume = 0.45;
  private wantsPlaying = false;
  private unlocked = false;

  private trackStatus: 'unprobed' | 'probing' | 'mp3' | 'procedural' = 'unprobed';
  private mp3Buffer: AudioBuffer | null = null;
  private mp3Source: AudioBufferSourceNode | null = null;

  private proceduralStarted = false;
  private droneOsc1: OscillatorNode | null = null;
  private droneOsc2: OscillatorNode | null = null;
  private droneLfo: OscillatorNode | null = null;
  private droneFilter: BiquadFilterNode | null = null;
  private droneGain: GainNode | null = null;
  private padBus: GainNode | null = null;
  private padFilter: BiquadFilterNode | null = null;
  private delayNode: DelayNode | null = null;
  private delayFeedback: GainNode | null = null;
  private noiseSource: AudioBufferSourceNode | null = null;
  private noiseGain: GainNode | null = null;
  private activePadVoices: Array<{ osc: OscillatorNode; gain: GainNode }> = [];
  private chordTimer = 0;
  private chordIndex = 0;
  private suspendTimer = 0;

  private ensureContext(): AudioContext | null {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0;
      this.masterGain.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  private getTargetGain(): number {
    if (!this.enabled || !this.wantsPlaying) return 0;
    return Math.max(0, Math.min(1, this.volume)) * 0.65;
  }

  private async probeCustomTrack(): Promise<void> {
    if (this.trackStatus !== 'unprobed') return;
    this.trackStatus = 'probing';
    try {
      const res = await fetch('/audio/menu-theme.mp3');
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (!res.ok || contentType.includes('text/html')) {
        this.trackStatus = 'procedural';
        return;
      }
      const arr = await res.arrayBuffer();
      const ctx = this.ensureContext();
      if (!ctx || arr.byteLength < 1024) {
        this.trackStatus = 'procedural';
        return;
      }
      const decoded = await ctx.decodeAudioData(arr);
      this.mp3Buffer = decoded;
      this.trackStatus = 'mp3';

      if (this.wantsPlaying && this.enabled && ctx.state === 'running') {
        this.teardownProcedural();
        this.startMp3Loop();
      }
    } catch {
      this.trackStatus = 'procedural';
    }
  }

  private startMp3Loop(): void {
    if (!this.ctx || !this.masterGain || !this.mp3Buffer || this.mp3Source) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.mp3Buffer;
    src.loop = true;
    src.connect(this.masterGain);
    src.start(0);
    this.mp3Source = src;
  }

  private stopMp3Loop(): void {
    if (this.mp3Source) {
      try {
        this.mp3Source.stop();
        this.mp3Source.disconnect();
      } catch {
        // ignore stop errors
      }
      this.mp3Source = null;
    }
  }

  private buildAmbientNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 3;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.03 * white) / 1.03;
      data[i] = lastOut * 2.2;
    }
    return buffer;
  }

  private triggerPadChord(chord: number[], fadeSec = 3.2): void {
    const ctx = this.ctx;
    const bus = this.padBus;
    if (!ctx || !bus) return;
    const now = ctx.currentTime;

    // Smoothly fade out previous chord voices
    const oldVoices = this.activePadVoices;
    this.activePadVoices = [];
    for (const v of oldVoices) {
      try {
        v.gain.gain.cancelScheduledValues(now);
        v.gain.gain.setValueAtTime(v.gain.gain.value, now);
        v.gain.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
        v.osc.stop(now + fadeSec + 0.15);
      } catch {
        // ignore already stopped nodes
      }
    }

    // Spawn new chord voices with slow attack
    const voiceLevel = 0.075 / Math.max(1, chord.length * 0.55);
    chord.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.detune.setValueAtTime((idx - 2) * 3.5, now);

      const vGain = ctx.createGain();
      vGain.gain.setValueAtTime(0.0001, now);
      vGain.gain.linearRampToValueAtTime(voiceLevel, now + fadeSec);

      osc.connect(vGain);
      vGain.connect(bus);
      osc.start(now);

      this.activePadVoices.push({ osc, gain: vGain });
    });
  }

  private startChordScheduler(): void {
    window.clearInterval(this.chordTimer);
    if (!this.proceduralStarted || !this.ctx || this.ctx.state !== 'running') return;
    this.chordTimer = window.setInterval(() => {
      if (!this.wantsPlaying || !this.enabled || !this.ctx || this.ctx.state !== 'running') return;
      this.chordIndex = (this.chordIndex + 1) % MENU_CHORDS.length;
      this.triggerPadChord(MENU_CHORDS[this.chordIndex], 3.4);
    }, 8000);
  }

  private startProceduralLoop(): void {
    const ctx = this.ctx;
    const out = this.masterGain;
    if (!ctx || !out || this.proceduralStarted) return;

    const now = ctx.currentTime;
    this.proceduralStarted = true;

    // 1. Sub-bass drone (D1 = 36.71 Hz + A1 = 55 Hz) with slow LFO filter modulation
    this.droneFilter = ctx.createBiquadFilter();
    this.droneFilter.type = 'lowpass';
    this.droneFilter.frequency.setValueAtTime(125, now);
    this.droneFilter.Q.value = 1.4;

    this.droneGain = ctx.createGain();
    this.droneGain.gain.setValueAtTime(0.22, now);

    this.droneOsc1 = ctx.createOscillator();
    this.droneOsc1.type = 'sine';
    this.droneOsc1.frequency.setValueAtTime(36.71, now);

    this.droneOsc2 = ctx.createOscillator();
    this.droneOsc2.type = 'triangle';
    this.droneOsc2.frequency.setValueAtTime(55.0, now);

    const osc2SubGain = ctx.createGain();
    osc2SubGain.gain.setValueAtTime(0.45, now);

    this.droneLfo = ctx.createOscillator();
    this.droneLfo.type = 'sine';
    this.droneLfo.frequency.setValueAtTime(0.07, now);
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.setValueAtTime(42, now);

    this.droneLfo.connect(lfoDepth);
    lfoDepth.connect(this.droneFilter.frequency);

    this.droneOsc1.connect(this.droneFilter);
    this.droneOsc2.connect(osc2SubGain);
    osc2SubGain.connect(this.droneFilter);
    this.droneFilter.connect(this.droneGain);
    this.droneGain.connect(out);

    this.droneOsc1.start(now);
    this.droneOsc2.start(now);
    this.droneLfo.start(now);

    // 2. Haunting dark minor-key pad bus -> warm low-pass -> subtle delay echo
    this.padBus = ctx.createGain();
    this.padBus.gain.setValueAtTime(0.75, now);

    this.padFilter = ctx.createBiquadFilter();
    this.padFilter.type = 'lowpass';
    this.padFilter.frequency.setValueAtTime(640, now);
    this.padFilter.Q.value = 0.7;

    this.delayNode = ctx.createDelay(1.0);
    this.delayNode.delayTime.setValueAtTime(0.42, now);

    this.delayFeedback = ctx.createGain();
    this.delayFeedback.gain.setValueAtTime(0.32, now);

    const delayTone = ctx.createBiquadFilter();
    delayTone.type = 'lowpass';
    delayTone.frequency.setValueAtTime(980, now);

    this.padBus.connect(this.padFilter);
    this.padFilter.connect(out);
    this.padFilter.connect(this.delayNode);
    this.delayNode.connect(delayTone);
    delayTone.connect(this.delayFeedback);
    this.delayFeedback.connect(this.delayNode);
    delayTone.connect(out);

    // 3. Faint muffled night rain / distant Watchtower radio static texture
    this.noiseSource = ctx.createBufferSource();
    this.noiseSource.buffer = this.buildAmbientNoiseBuffer(ctx);
    this.noiseSource.loop = true;

    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.setValueAtTime(460, now);
    rainFilter.Q.value = 0.65;

    this.noiseGain = ctx.createGain();
    this.noiseGain.gain.setValueAtTime(0.055, now);

    this.noiseSource.connect(rainFilter);
    rainFilter.connect(this.noiseGain);
    this.noiseGain.connect(out);
    this.noiseSource.start(now);

    this.triggerPadChord(MENU_CHORDS[this.chordIndex], 2.2);
    this.startChordScheduler();
  }

  private teardownProcedural(): void {
    window.clearInterval(this.chordTimer);
    this.chordTimer = 0;

    for (const v of this.activePadVoices) {
      try {
        v.osc.stop();
        v.osc.disconnect();
      } catch {
        // ignore
      }
    }
    this.activePadVoices = [];

    const nodes = [this.droneOsc1, this.droneOsc2, this.droneLfo, this.noiseSource];
    for (const n of nodes) {
      if (n) {
        try {
          n.stop();
          n.disconnect();
        } catch {
          // ignore
        }
      }
    }

    this.droneOsc1 = null;
    this.droneOsc2 = null;
    this.droneLfo = null;
    this.noiseSource = null;
    this.droneFilter = null;
    this.droneGain = null;
    this.padBus = null;
    this.padFilter = null;
    this.delayNode = null;
    this.delayFeedback = null;
    this.noiseGain = null;
    this.proceduralStarted = false;
  }

  private ensureSourcePlaying(): void {
    if (this.trackStatus === 'unprobed') {
      void this.probeCustomTrack();
    }
    if (this.trackStatus === 'mp3' && this.mp3Buffer) {
      this.teardownProcedural();
      this.startMp3Loop();
    } else {
      this.stopMp3Loop();
      this.startProceduralLoop();
      this.startChordScheduler();
    }
  }

  private rampMasterGain(target: number, durationSec: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const current = this.masterGain.gain.value;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(current, now);
    this.masterGain.gain.linearRampToValueAtTime(
      Math.max(0, Math.min(1, target)),
      now + Math.max(0.02, durationSec)
    );
  }

  public isUnlocked(): boolean {
    return this.unlocked && this.ctx?.state === 'running';
  }

  public async unlockFromUserGesture(fadeSec = 1.5): Promise<boolean> {
    const ctx = this.ensureContext();
    if (!ctx) return false;

    try {
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
    } catch {
      return false;
    }

    this.unlocked = ctx.state === 'running';
    if (this.unlocked && this.wantsPlaying && this.enabled) {
      window.clearTimeout(this.suspendTimer);
      this.ensureSourcePlaying();
      this.rampMasterGain(this.getTargetGain(), fadeSec);
    }
    return this.unlocked;
  }

  public fadeIn(fadeSec = 1.5): void {
    this.wantsPlaying = true;
    window.clearTimeout(this.suspendTimer);
    if (!this.enabled) return;

    const ctx = this.ctx;
    if (!ctx) {
      // Wait for user gesture unlock or try creating if already allowed
      if (this.trackStatus === 'unprobed') {
        void this.probeCustomTrack();
      }
      return;
    }

    if (ctx.state === 'suspended') {
      ctx
        .resume()
        .then(() => {
          if (this.wantsPlaying && this.enabled && ctx.state === 'running') {
            this.unlocked = true;
            this.ensureSourcePlaying();
            this.rampMasterGain(this.getTargetGain(), fadeSec);
          }
        })
        .catch(() => {});
      return;
    }

    this.unlocked = true;
    this.ensureSourcePlaying();
    this.rampMasterGain(this.getTargetGain(), fadeSec);
  }

  public fadeOutAndSuspend(fadeSec = 1.2): void {
    this.wantsPlaying = false;
    window.clearTimeout(this.suspendTimer);
    window.clearInterval(this.chordTimer);
    this.chordTimer = 0;

    if (!this.ctx || !this.masterGain) return;
    this.rampMasterGain(0, fadeSec);

    this.suspendTimer = window.setTimeout(() => {
      if (!this.wantsPlaying && this.ctx && this.ctx.state === 'running') {
        this.ctx.suspend().catch(() => {});
      }
    }, Math.round(fadeSec * 1000) + 80);
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    window.clearTimeout(this.suspendTimer);

    if (enabled) {
      if (this.wantsPlaying) {
        if (!this.ctx) {
          void this.unlockFromUserGesture(0.9);
        } else {
          this.fadeIn(0.9);
        }
      }
      return;
    }

    window.clearInterval(this.chordTimer);
    this.chordTimer = 0;
    if (this.ctx && this.masterGain) {
      this.rampMasterGain(0, 0.35);
      this.suspendTimer = window.setTimeout(() => {
        if (!this.enabled && this.ctx && this.ctx.state === 'running') {
          this.ctx.suspend().catch(() => {});
        }
      }, 420);
    }
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.ctx && this.masterGain && this.enabled && this.wantsPlaying && this.ctx.state === 'running') {
      this.rampMasterGain(this.getTargetGain(), 0.08);
    }
  }
}

export const menuMusic = new MenuMusicController();
