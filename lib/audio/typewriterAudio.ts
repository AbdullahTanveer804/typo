/**
 * TYPO — Procedural Web Audio API Typewriter Sound Engine
 *
 * Uses layered Web Audio API synthesis (zero external audio dependencies):
 * - Crisp mechanical key strikes with transient hammer click, metallic resonance, and platen thud
 * - Subtle per-key random pitch/gain/filter variation so repeated strikes feel alive
 * - Key release spring click, deeper spacebar clunk, classic margin bell ding
 * - Mechanical carriage return zip + line-feed ratchet click
 * - Filtered-noise paper feed, rustle, and fold foley
 * - Crisp ink-stamp tick for checklist toggles
 * - Soft algorithmic ConvolverNode room reverb (ready for per-theme acoustics in Milestone 3)
 */

import { resolveTheme, type ThemeId } from '@/lib/themes/themeConfig';

const MUTE_STORAGE_KEY = 'typo:muted';

export type RoomAcousticsPreset = ThemeId;

export class TypewriterAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private dryGain: GainNode | null = null;
  private wetGain: GainNode | null = null;
  private convolver: ConvolverNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private acousticsPreset: RoomAcousticsPreset = 'wwii';

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        this.muted = window.localStorage.getItem(MUTE_STORAGE_KEY) === '1';
      } catch {
        this.muted = false;
      }
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(nextMuted: boolean): void {
    this.muted = nextMuted;
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(MUTE_STORAGE_KEY, nextMuted ? '1' : '0');
      } catch {
        // Ignore storage errors
      }
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(nextMuted ? 0 : 0.85, this.ctx.currentTime, 0.015);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.85;

      const dry = ctx.createGain();
      dry.gain.value = 0.86;

      const wet = ctx.createGain();
      wet.gain.value = 0.2;

      const convolver = ctx.createConvolver();
      convolver.buffer = this.createImpulseResponse(ctx, this.acousticsPreset);

      dry.connect(master);
      convolver.connect(wet);
      wet.connect(master);
      master.connect(ctx.destination);

      this.ctx = ctx;
      this.masterGain = master;
      this.dryGain = dry;
      this.wetGain = wet;
      this.convolver = convolver;
      this.noiseBuffer = this.createNoiseBuffer(ctx, 1.2);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  }

  public setRoomAcoustics(preset: RoomAcousticsPreset): void {
    this.acousticsPreset = preset;
    if (this.ctx && this.convolver && this.wetGain && this.dryGain) {
      const theme = resolveTheme(preset);
      this.convolver.buffer = this.createImpulseResponse(this.ctx, preset);
      this.wetGain.gain.setTargetAtTime(theme.wetGain, this.ctx.currentTime, 0.08);
      this.dryGain.gain.setTargetAtTime(theme.dryGain, this.ctx.currentTime, 0.08);
    }
  }

  private getReadyCtx(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) this.unlock();
    if (!this.ctx || !this.dryGain || !this.convolver || !this.noiseBuffer) return null;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private connectOutput(node: AudioNode, wetSend = 0.24): void {
    if (!this.dryGain || !this.convolver) return;
    node.connect(this.dryGain);
    if (wetSend > 0) {
      const ctx = this.ctx!;
      const send = ctx.createGain();
      send.gain.value = wetSend;
      node.connect(send);
      send.connect(this.convolver);
    }
  }

  private createNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private createImpulseResponse(
    ctx: AudioContext,
    preset: RoomAcousticsPreset,
  ): AudioBuffer {
    const theme = resolveTheme(preset);
    const duration = theme.reverbDuration;
    const decay = theme.reverbDecay;
    const length = Math.floor(ctx.sampleRate * duration);
    const ir = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = ir.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const env = Math.pow(1 - i / length, decay);
        data[i] = (Math.random() * 2 - 1) * env * 0.45;
      }
    }
    return ir;
  }

  public playKeyStrike(char = 'a'): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const charJitter = ((char.charCodeAt(0) || 65) % 9 - 4) * 0.018;
    const rand = (Math.random() - 0.5) * 0.12;
    const pitchScale = 1 + charJitter + rand;

    // 1. Crisp hammer impact transient (filtered white noise burst)
    const snap = ctx.createBufferSource();
    snap.buffer = this.noiseBuffer;
    const snapFilter = ctx.createBiquadFilter();
    snapFilter.type = 'bandpass';
    snapFilter.frequency.setValueAtTime(2400 * pitchScale, now);
    snapFilter.Q.value = 1.6;
    const snapGain = ctx.createGain();
    snapGain.gain.setValueAtTime(0.001, now);
    snapGain.gain.linearRampToValueAtTime(0.55 + Math.random() * 0.18, now + 0.0018);
    snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.028);
    snap.connect(snapFilter).connect(snapGain);
    this.connectOutput(snapGain, 0.25);
    snap.start(now, Math.random() * 0.4, 0.04);

    // 2. Paper + rubber platen thud
    const thud = ctx.createOscillator();
    thud.type = 'triangle';
    thud.frequency.setValueAtTime(165 * pitchScale, now);
    thud.frequency.exponentialRampToValueAtTime(58, now + 0.048);
    const thudGain = ctx.createGain();
    thudGain.gain.setValueAtTime(0.28, now);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    thud.connect(thudGain);
    this.connectOutput(thudGain, 0.18);
    thud.start(now);
    thud.stop(now + 0.06);

    // 3. Tiny metallic chassis ping
    const ping = ctx.createOscillator();
    ping.type = 'sine';
    ping.frequency.setValueAtTime((1120 + Math.random() * 260) * pitchScale, now);
    const pingGain = ctx.createGain();
    pingGain.gain.setValueAtTime(0.045, now);
    pingGain.gain.exponentialRampToValueAtTime(0.001, now + 0.036);
    ping.connect(pingGain);
    this.connectOutput(pingGain, 0.35);
    ping.start(now);
    ping.stop(now + 0.04);
  }

  public playKeyRelease(): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 3400 + Math.random() * 900;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.08, now + 0.0015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.014);

    src.connect(filter).connect(gain);
    this.connectOutput(gain, 0.12);
    src.start(now, Math.random() * 0.5, 0.02);
  }

  public playSpacebar(): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const pitch = 0.94 + Math.random() * 0.12;

    // Deeper hollow bar clunk
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(125 * pitch, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.072);
    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(0.32, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(oscGain);
    this.connectOutput(oscGain, 0.2);
    osc.start(now);
    osc.stop(now + 0.085);

    const rattle = ctx.createBufferSource();
    rattle.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 880 * pitch;
    filter.Q.value = 1.1;
    const rGain = ctx.createGain();
    rGain.gain.setValueAtTime(0.24, now);
    rGain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    rattle.connect(filter).connect(rGain);
    this.connectOutput(rGain, 0.22);
    rattle.start(now, Math.random() * 0.4, 0.06);
  }

  public playMarginBell(): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const partials: Array<[number, number, number]> = [
      [2240, 0.16, 1.15],
      [4570, 0.07, 0.65],
      [6890, 0.03, 0.35],
    ];

    for (const [freq, amp, dur] of partials) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(amp, now + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);
      osc.connect(gain);
      this.connectOutput(gain, 0.55);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    }
  }

  public playCarriageReturn(): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;

    // 1. Metallic carriage rail zip
    const zip = ctx.createBufferSource();
    zip.buffer = this.noiseBuffer;
    const zipFilter = ctx.createBiquadFilter();
    zipFilter.type = 'bandpass';
    zipFilter.frequency.setValueAtTime(1600, now);
    zipFilter.frequency.exponentialRampToValueAtTime(2800, now + 0.14);
    zipFilter.frequency.exponentialRampToValueAtTime(900, now + 0.24);
    zipFilter.Q.value = 3.2;

    const zipGain = ctx.createGain();
    zipGain.gain.setValueAtTime(0.001, now);
    zipGain.gain.linearRampToValueAtTime(0.24, now + 0.03);
    zipGain.gain.linearRampToValueAtTime(0.18, now + 0.18);
    zipGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);

    zip.connect(zipFilter).connect(zipGain);
    this.connectOutput(zipGain, 0.32);
    zip.start(now, 0.05, 0.28);

    // 2. End-stop metallic clunk
    const stopOsc = ctx.createOscillator();
    stopOsc.type = 'triangle';
    stopOsc.frequency.setValueAtTime(140, now + 0.22);
    stopOsc.frequency.exponentialRampToValueAtTime(52, now + 0.28);
    const stopGain = ctx.createGain();
    stopGain.gain.setValueAtTime(0.001, now + 0.21);
    stopGain.gain.linearRampToValueAtTime(0.26, now + 0.22);
    stopGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    stopOsc.connect(stopGain);
    this.connectOutput(stopGain, 0.28);
    stopOsc.start(now + 0.21);
    stopOsc.stop(now + 0.31);

    // 3. Line-feed ratchet clicks
    for (const offset of [0.05, 0.095]) {
      const click = ctx.createBufferSource();
      click.buffer = this.noiseBuffer;
      const f = ctx.createBiquadFilter();
      f.type = 'highpass';
      f.frequency.value = 2600;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.14, now + offset);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.018);
      click.connect(f).connect(g);
      this.connectOutput(g, 0.2);
      click.start(now + offset, Math.random() * 0.4, 0.02);
    }
  }

  public playPaperFeed(duration = 0.55): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1150, now);
    filter.frequency.linearRampToValueAtTime(1650, now + duration * 0.5);
    filter.frequency.linearRampToValueAtTime(980, now + duration);
    filter.Q.value = 0.9;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.08);
    gain.gain.linearRampToValueAtTime(0.12, now + duration - 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter).connect(gain);
    this.connectOutput(gain, 0.22);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  public playPaperRustle(): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(2900, now + 0.22);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    src.connect(filter).connect(gain);
    this.connectOutput(gain, 0.26);
    src.start(now, Math.random() * 0.3, 0.28);
  }

  public playPaperFold(): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2100, now);
    filter.frequency.exponentialRampToValueAtTime(750, now + 0.16);
    filter.Q.value = 1.4;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    src.connect(filter).connect(gain);
    this.connectOutput(gain, 0.2);
    src.start(now, Math.random() * 0.3, 0.2);
  }

  public playStampTick(checked: boolean): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(checked ? 260 : 190, now);
    osc.frequency.exponentialRampToValueAtTime(checked ? 95 : 72, now + 0.045);
    const oGain = ctx.createGain();
    oGain.gain.setValueAtTime(0.26, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(oGain);
    this.connectOutput(oGain, 0.22);
    osc.start(now);
    osc.stop(now + 0.06);

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = checked ? 1950 : 1350;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.18, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.028);
    src.connect(filter).connect(nGain);
    this.connectOutput(nGain, 0.2);
    src.start(now, Math.random() * 0.4, 0.035);
  }
}

let singleton: TypewriterAudioEngine | null = null;

export function getTypewriterAudio(): TypewriterAudioEngine {
  if (!singleton) {
    singleton = new TypewriterAudioEngine();
  }
  return singleton;
}
