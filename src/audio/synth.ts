import type { SfxName } from '../engine/types';

/**
 * Web Audio 8-bit 音效合成器（Milestone 4）。
 * 只依赖 Web Audio，不触碰 DOM；首次用户手势后由 main 调用 unlock()。
 */
export class SoundSynth {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private unlocked = false;

  isEnabled(): boolean {
    return this.enabled;
  }

  toggle(): boolean {
    this.enabled = !this.enabled;
    return this.enabled;
  }

  unlock(): void {
    if (typeof navigator !== 'undefined' && navigator.userActivation && !navigator.userActivation.hasBeenActive) {
      return;
    }
    this.unlocked = true;
    this.ensureCtx();
  }

  private ensureCtx(): AudioContext | null {
    if (!this.enabled || !this.unlocked) return null;
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      try {
        this.ctx = new Ctor();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => undefined);
      return null;
    }
    return this.ctx;
  }

  playTone(freq: number, duration: number, type: OscillatorType = 'square', gainVal = 0.07, slideTo?: number): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(25, slideTo), ctx.currentTime + duration);
    gain.gain.setValueAtTime(gainVal, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  }

  playNoise(duration: number, gainVal = 0.09, filterFreq = 1200): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterFreq, ctx.currentTime);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainVal, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start();
  }

  playSfx(name: SfxName | string): void {
    switch (name) {
      case 'click':
        this.playTone(640, 0.045, 'square', 0.05, 900);
        break;
      case 'gunshot':
        this.playNoise(0.05, 0.045, 2000);
        this.playTone(240, 0.04, 'sawtooth', 0.035, 75);
        break;
      case 'cannon':
        this.playNoise(0.24, 0.13, 500);
        this.playTone(115, 0.22, 'triangle', 0.11, 30);
        break;
      case 'flare':
        this.playTone(420, 0.35, 'triangle', 0.05, 980);
        this.playNoise(0.18, 0.04, 2400);
        break;
      case 'phoneRing':
        for (let i = 0; i < 4; i++) {
          setTimeout(() => {
            this.playTone(880, 0.08, 'square', 0.055);
            this.playTone(1120, 0.08, 'square', 0.045);
          }, i * 115);
        }
        break;
      case 'telegram':
        [820, 820, 1040].forEach((f, i) =>
          setTimeout(() => this.playTone(f, 0.06, 'square', 0.05), i * 80)
        );
        break;
      case 'cheer':
        [523, 659, 784, 1046].forEach((n, i) =>
          setTimeout(() => this.playTone(n, 0.12, 'square', 0.065), i * 70)
        );
        break;
      case 'subpoena':
        this.playTone(900, 0.25, 'sawtooth', 0.06, 180);
        setTimeout(() => {
          this.playNoise(0.32, 0.15, 600);
          this.playTone(85, 0.28, 'triangle', 0.12, 28);
        }, 220);
        break;
      case 'warning':
        for (let i = 0; i < 3; i++) {
          setTimeout(() => this.playTone(660, 0.18, 'sawtooth', 0.07, 440), i * 260);
        }
        break;
      case 'capture':
        this.playTone(587, 0.1, 'square', 0.055);
        setTimeout(() => this.playTone(880, 0.16, 'square', 0.065), 100);
        break;
      case 'radio':
        this.playTone(1200, 0.03, 'square', 0.045);
        setTimeout(() => this.playTone(1500, 0.025, 'square', 0.035), 38);
        break;
      case 'tick':
        this.playTone(1000, 0.025, 'square', 0.03);
        break;
      case 'block':
        this.playNoise(0.055, 0.035, 2200);
        this.playTone(190, 0.05, 'square', 0.025, 95);
        break;
      case 'repair':
        [220, 180, 260].forEach((f, i) =>
          setTimeout(() => {
            this.playNoise(0.035, 0.03, 1600);
            this.playTone(f, 0.06, 'square', 0.04, f * 0.7);
          }, i * 90)
        );
        break;
      case 'victory':
        [523, 659, 784, 784, 659, 1046].forEach((n, i) =>
          setTimeout(() => this.playTone(n, 0.16, 'square', 0.07), i * 120)
        );
        break;
      case 'defeat':
        [392, 349, 311, 261].forEach((n, i) =>
          setTimeout(() => this.playTone(n, 0.22, 'sawtooth', 0.07), i * 160)
        );
        break;
      default:
        break;
    }
  }
}
