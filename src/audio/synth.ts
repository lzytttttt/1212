import type { SfxName } from '../engine/types';

/**
 * Web Audio 8-bit 音效合成器（v0.4 升级版）。
 * 只依赖 Web Audio，不触碰 DOM；首次用户手势后由 main 调用 unlock()。
 * v0.4：主增益 + 压缩总线、短促起音包络防爆音、缓存噪声缓冲，
 * 新增过场演出音效（说话声纹 / 电话挂断 / 打字机 / 快门 / 警笛）。
 */
export class SoundSynth {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private enabled = true;
  private unlocked = false;

  isEnabled(): boolean {
    return this.enabled;
  }

  toggle(): boolean {
    this.enabled = !this.enabled;
    if (this.ctx) {
      if (this.enabled) this.ctx.resume().catch(() => undefined);
      else this.ctx.suspend().catch(() => undefined);
    }
    return this.enabled;
  }

  unlock(): void {
    if (
      typeof navigator !== 'undefined' &&
      navigator.userActivation &&
      !navigator.userActivation.hasBeenActive
    ) {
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
        const ctx = new Ctor();
        const master = ctx.createGain();
        master.gain.value = 0.92;
        // 轻量总线压缩：多轨 BGM 与密集语音脉冲不爆音
        if (typeof ctx.createDynamicsCompressor === 'function') {
          const comp = ctx.createDynamicsCompressor();
          comp.threshold.value = -15;
          comp.knee.value = 16;
          comp.ratio.value = 4;
          comp.attack.value = 0.004;
          comp.release.value = 0.16;
          master.connect(comp);
          comp.connect(ctx.destination);
        } else {
          master.connect(ctx.destination);
        }
        this.ctx = ctx;
        this.master = master;
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended' && navigator.userActivation?.hasBeenActive) {
      this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  private out(): AudioNode | null {
    const ctx = this.ensureCtx();
    if (!ctx) return null;
    return this.master ?? ctx.destination;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (!this.noiseBuffer) {
      const size = Math.floor(ctx.sampleRate * 1);
      const buffer = ctx.createBuffer(1, size, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < size; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buffer;
    }
    return this.noiseBuffer;
  }

  playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'square',
    gainVal = 0.07,
    slideTo?: number,
    whenOffset = 0
  ): void {
    const ctx = this.ensureCtx();
    const dest = this.out();
    if (!ctx || !dest) return;
    const t0 = ctx.currentTime + Math.max(0, whenOffset);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), t0);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(25, slideTo), t0 + duration);
    }
    const attack = Math.min(0.012, duration * 0.28);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(Math.max(0.0002, gainVal), t0 + attack);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  playNoise(
    duration: number,
    gainVal = 0.09,
    filterFreq = 1200,
    filterType: BiquadFilterType = 'lowpass',
    whenOffset = 0,
    filterTo?: number
  ): void {
    const ctx = this.ensureCtx();
    const dest = this.out();
    if (!ctx || !dest) return;
    const t0 = ctx.currentTime + Math.max(0, whenOffset);
    const source = ctx.createBufferSource();
    source.buffer = this.getNoiseBuffer(ctx);
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, t0);
    if (filterTo) filter.frequency.exponentialRampToValueAtTime(Math.max(60, filterTo), t0 + duration);
    filter.Q.value = filterType === 'bandpass' ? 1.4 : 0.7;
    const gain = ctx.createGain();
    const attack = Math.min(0.006, duration * 0.25);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(Math.max(0.0002, gainVal), t0 + attack);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    source.start(t0, Math.random() * 0.4);
    source.stop(t0 + duration + 0.02);
  }

  /** v0.4 角色说话声纹：18ms 极短柔和脉冲（docs/v0.4/01 §五） */
  playVoiceBlip(pitchHz: number): void {
    const base = Math.max(90, Math.min(520, pitchHz));
    this.playTone(base, 0.018, 'triangle', 0.03, base * 0.94);
    this.playTone(base * 2, 0.011, 'sine', 0.008);
  }

  playSfx(name: SfxName | string): void {
    switch (name) {
      case 'click':
        this.playTone(640, 0.035, 'square', 0.042, 900);
        break;
      case 'gunshot':
        this.playNoise(0.055, 0.05, 2800, 'highpass');
        this.playNoise(0.075, 0.036, 900, 'lowpass', 0.004);
        this.playTone(220, 0.045, 'sawtooth', 0.032, 65);
        break;
      case 'cannon':
        this.playNoise(0.32, 0.12, 520, 'lowpass', 0, 170);
        this.playTone(105, 0.28, 'triangle', 0.12, 28);
        this.playTone(190, 0.085, 'sawtooth', 0.042, 55);
        break;
      case 'flare':
        this.playTone(360, 0.42, 'triangle', 0.048, 1120);
        this.playNoise(0.26, 0.032, 2600, 'highpass', 0.04, 1400);
        break;
      case 'phoneRing': {
        // 1979 年老式双频转盘电话：两段 0.32s 高频颤铃
        for (let burst = 0; burst < 2; burst++) {
          const base = burst * 0.44;
          for (let i = 0; i < 9; i++) {
            const offset = base + i * 0.034;
            this.playTone(i % 2 === 0 ? 980 : 1210, 0.032, 'triangle', 0.042, undefined, offset);
            this.playTone(i % 2 === 0 ? 1210 : 980, 0.028, 'sine', 0.022, undefined, offset + 0.012);
          }
        }
        break;
      }
      case 'phoneHangup':
        // 重重摔下听筒：金属撞击 + 低频闷响 + 听筒回弹
        this.playNoise(0.09, 0.075, 1500, 'bandpass', 0, 500);
        this.playTone(160, 0.13, 'sawtooth', 0.07, 62);
        this.playNoise(0.05, 0.045, 2200, 'highpass', 0.075);
        this.playTone(95, 0.18, 'triangle', 0.06, 42, 0.11);
        break;
      case 'typewriter':
        // 电报机 / 打字机继电器三连敲击
        for (let i = 0; i < 3; i++) {
          const offset = i * 0.085;
          this.playNoise(0.022, 0.04, 3200, 'bandpass', offset);
          this.playTone(1320 - i * 120, 0.025, 'square', 0.026, 820, offset);
          this.playTone(210, 0.02, 'triangle', 0.018, 150, offset + 0.008);
        }
        break;
      case 'shutter':
        // 胶片快门 / 继电器“咔哒”
        this.playNoise(0.035, 0.055, 2400, 'bandpass', 0, 1200);
        this.playTone(190, 0.04, 'square', 0.035, 110);
        this.playNoise(0.045, 0.05, 1600, 'bandpass', 0.055, 900);
        this.playTone(130, 0.05, 'triangle', 0.032, 85, 0.055);
        break;
      case 'siren':
        // 远方警笛 / 空袭警报低频扫频
        this.playTone(230, 0.5, 'sawtooth', 0.032, 330, 0);
        this.playTone(330, 0.55, 'sawtooth', 0.028, 215, 0.5);
        this.playTone(115, 1.05, 'triangle', 0.03, 160, 0);
        break;
      case 'telegram':
        [820, 820, 1040, 1240].forEach((f, i) =>
          this.playTone(f, 0.055, 'square', 0.045, undefined, i * 0.075)
        );
        this.playNoise(0.03, 0.02, 2600, 'bandpass', 0);
        break;
      case 'cheer':
        [523.2, 659.3, 784, 1046.5].forEach((n, i) =>
          this.playTone(n, 0.14, 'square', 0.058, undefined, i * 0.07)
        );
        this.playTone(130.8, 0.34, 'triangle', 0.055);
        break;
      case 'subpoena':
        this.playTone(920, 0.26, 'sawtooth', 0.055, 170);
        this.playNoise(0.34, 0.15, 620, 'lowpass', 0.22, 180);
        this.playTone(88, 0.3, 'triangle', 0.12, 28, 0.22);
        break;
      case 'warning':
        for (let i = 0; i < 3; i++) {
          this.playTone(680, 0.18, 'sawtooth', 0.06, 430, i * 0.26);
          this.playTone(340, 0.18, 'square', 0.022, 215, i * 0.26);
        }
        break;
      case 'capture':
        this.playTone(587.3, 0.1, 'square', 0.05);
        this.playTone(880, 0.16, 'square', 0.058, undefined, 0.09);
        this.playTone(293.7, 0.24, 'triangle', 0.04);
        break;
      case 'radio':
        this.playNoise(0.06, 0.035, 2200, 'bandpass', 0, 1200);
        this.playTone(1180, 0.035, 'square', 0.042, undefined, 0.02);
        this.playTone(1520, 0.03, 'square', 0.032, undefined, 0.075);
        break;
      case 'tick':
        this.playTone(1120, 0.024, 'square', 0.028, 900);
        break;
      case 'block':
        this.playNoise(0.06, 0.036, 2800, 'highpass');
        this.playTone(185, 0.055, 'square', 0.026, 92);
        break;
      case 'repair':
        [220, 180, 260].forEach((f, i) => {
          const offset = i * 0.09;
          this.playNoise(0.038, 0.032, 1800, 'bandpass', offset);
          this.playTone(f, 0.07, 'square', 0.04, f * 0.68, offset);
        });
        break;
      case 'victory': {
        const melody = [523.2, 659.3, 784, 1046.5, 987.8, 1318.5];
        melody.forEach((n, i) =>
          this.playTone(n, 0.17, 'square', 0.062, undefined, i * 0.12)
        );
        [130.8, 164.8, 196, 261.6].forEach((n, i) =>
          this.playTone(n, 0.24, 'triangle', 0.06, undefined, i * 0.24)
        );
        this.playNoise(0.05, 0.03, 2400, 'highpass', 0.72);
        break;
      }
      case 'defeat': {
        [392, 349.2, 311.1, 261.6].forEach((n, i) =>
          this.playTone(n, 0.24, 'sawtooth', 0.06, undefined, i * 0.17)
        );
        this.playTone(98, 0.9, 'triangle', 0.065, 55);
        break;
      }
      default:
        break;
    }
  }
}
