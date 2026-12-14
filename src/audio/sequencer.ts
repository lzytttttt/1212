import type { SoundSynth } from './synth';

/** 三轨动态 8-bit BGM：常规巡逻 / 前线激烈交火 / Boss 红温急板自动切轨 */

export type TrackId = 'patrol' | 'battle' | 'boss';

interface TrackPattern {
  interval: number;
  bass: number[];
  lead: number[];
  gain: number;
}

const TRACKS: Record<TrackId, TrackPattern> = {
  patrol: {
    interval: 230,
    bass: [110, 110, 130.8, 110, 146.8, 130.8, 110, 98, 110, 110, 164.8, 146.8, 130.8, 123.5, 110, 82.4],
    lead: [0, 440, 0, 523.2, 0, 493.8, 440, 0, 0, 587.3, 0, 523.2, 493.8, 0, 440, 392],
    gain: 0.042
  },
  battle: {
    interval: 175,
    bass: [146.8, 146.8, 174.6, 146.8, 196, 174.6, 146.8, 130.8, 146.8, 146.8, 220, 196, 174.6, 164.8, 146.8, 110],
    lead: [0, 587.3, 0, 698.5, 0, 659.3, 587.3, 0, 0, 784, 0, 698.5, 659.3, 0, 587.3, 523.2],
    gain: 0.048
  },
  boss: {
    interval: 130,
    bass: [164.8, 164.8, 196, 164.8, 220, 196, 164.8, 146.8, 164.8, 164.8, 246.9, 220, 196, 185, 164.8, 123.5],
    lead: [0, 659.3, 784, 0, 880, 0, 784, 698.5, 0, 1046, 0, 880, 784, 0, 659.3, 587.3],
    gain: 0.052
  }
};

export class MusicSequencer {
  private timer: number | null = null;
  private step = 0;
  private track: TrackId = 'patrol';
  private active = false;

  constructor(private readonly synth: SoundSynth) {}

  start(): void {
    if (this.timer !== null) return;
    this.restartTimer();
  }

  stop(): void {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
  }

  setActive(active: boolean): void {
    this.active = active;
    if (!active) this.stop();
    else this.start();
  }

  getTrack(): TrackId {
    return this.track;
  }

  private restartTimer(): void {
    if (this.timer !== null) window.clearInterval(this.timer);
    const pattern = TRACKS[this.track];
    this.timer = window.setInterval(() => {
      if (!this.active || !this.synth.isEnabled()) return;
      const p = TRACKS[this.track];
      const bass = p.bass[this.step % p.bass.length];
      const lead = p.lead[this.step % p.lead.length];
      this.synth.playTone(bass, 0.14, 'triangle', p.gain);
      if (lead > 0 && this.step % 2 === 1) this.synth.playTone(lead, 0.11, 'square', p.gain * 0.48);
      if (this.step % 4 === 0) this.synth.playNoise(0.04, 0.022, 900);
      this.step++;
    }, pattern.interval);
  }

  private selectTrack(intensity: number, bossAlive: boolean, bossPhase2: boolean): TrackId {
    if (bossAlive && bossPhase2) return 'boss';
    if (bossAlive || intensity > 1.4) return 'battle';
    return 'patrol';
  }

  /** 每帧调用：按战场强度自动切轨，红温 Boss 强制急板 */
  update(intensity: number, bossAlive: boolean, bossPhase2: boolean): void {
    const desired = this.selectTrack(intensity, bossAlive, bossPhase2);
    if (desired !== this.track) {
      this.track = desired;
      this.step = 0;
      if (this.timer !== null) this.restartTimer();
    }
  }
}
