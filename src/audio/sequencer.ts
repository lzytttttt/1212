import type { SoundSynth } from './synth';

/**
 * 多轨动态 8-bit BGM（v0.4 升级版）。
 * 战斗四轨：巡逻 / 交火 / Boss 急板 / 高军心昂扬轨；
 * 过场两轨：tension（冬夜密谋，BPM 88）/ epilogue（汉城破晓，BPM 76）。
 * 每轨拆分为 bass / lead / harmony / pad / drums 五层，按战场强度逐层叠加。
 */

export type TrackId = 'patrol' | 'battle' | 'boss' | 'fervor' | 'tension' | 'epilogue';

interface TrackPattern {
  label: string;
  bpm: number;
  /** 每步（八分音符）毫秒数 */
  interval: number;
  gain: number;
  bassType: OscillatorType;
  leadType: OscillatorType;
  bass: number[];
  lead: number[];
  harmony: number[];
  pad: number[];
  /** 位掩码：1 底鼓 / 2 军鼓 / 4 踩镲 / 8 电报滴答 */
  drums: number[];
}

function loop(pattern: number[], length: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < length; i++) out.push(pattern[i % pattern.length]);
  return out;
}

const MARCH_DRUM = [5, 4, 6, 4, 5, 4, 6, 4, 5, 4, 6, 4, 5, 4, 6, 12];
const BATTLE_DRUM = [5, 4, 3, 4, 5, 4, 6, 4, 5, 4, 3, 4, 7, 4, 6, 4];
const BOSS_DRUM = [7, 4, 3, 4, 7, 4, 6, 4, 7, 4, 3, 4, 7, 6, 7, 12];
const FERVOR_DRUM = [5, 4, 6, 4, 5, 4, 6, 4, 7, 4, 6, 4, 5, 4, 6, 14];

const TRACKS: Record<TrackId, TrackPattern> = {
  patrol: {
    label: '雪夜巡逻',
    bpm: 130,
    interval: 230,
    gain: 0.04,
    bassType: 'triangle',
    leadType: 'square',
    bass: [
      110, 0, 110, 130.8, 110, 0, 146.8, 130.8, 110, 0, 110, 98, 110, 130.8, 146.8, 123.5,
      110, 0, 110, 130.8, 110, 0, 164.8, 146.8, 130.8, 0, 123.5, 110, 98, 110, 82.4, 0
    ],
    lead: [
      0, 440, 0, 523.2, 0, 493.8, 440, 0, 0, 587.3, 0, 523.2, 493.8, 0, 440, 392,
      0, 440, 0, 523.2, 0, 659.3, 587.3, 0, 523.2, 0, 493.8, 440, 392, 0, 440, 0
    ],
    harmony: [
      220, 0, 0, 261.6, 0, 0, 293.7, 0, 220, 0, 0, 246.9, 0, 0, 261.6, 0,
      220, 0, 0, 261.6, 0, 0, 329.6, 0, 293.7, 0, 0, 246.9, 0, 0, 220, 0
    ],
    pad: [110, 0, 0, 0, 0, 0, 0, 0, 110, 0, 0, 0, 0, 0, 0, 0, 98, 0, 0, 0, 0, 0, 0, 0, 98, 0, 0, 0, 0, 0, 0, 0],
    drums: loop(MARCH_DRUM, 32)
  },
  battle: {
    label: '公路交火',
    bpm: 171,
    interval: 175,
    gain: 0.046,
    bassType: 'triangle',
    leadType: 'square',
    bass: [
      146.8, 146.8, 174.6, 146.8, 196, 174.6, 146.8, 130.8, 146.8, 146.8, 220, 196, 174.6, 164.8, 146.8, 110,
      146.8, 146.8, 174.6, 146.8, 196, 174.6, 220, 196, 174.6, 164.8, 146.8, 138.6, 130.8, 146.8, 110, 0
    ],
    lead: [
      0, 587.3, 0, 698.5, 0, 659.3, 587.3, 0, 0, 784, 0, 698.5, 659.3, 0, 587.3, 523.2,
      0, 587.3, 0, 698.5, 0, 880, 784, 0, 698.5, 0, 659.3, 587.3, 523.2, 0, 587.3, 0
    ],
    harmony: [
      0, 293.7, 0, 349.2, 0, 329.6, 0, 261.6, 0, 392, 0, 349.2, 0, 329.6, 0, 261.6,
      0, 293.7, 0, 349.2, 0, 440, 0, 392, 0, 349.2, 0, 329.6, 0, 261.6, 0, 220
    ],
    pad: [146.8, 0, 0, 0, 0, 0, 0, 0, 130.8, 0, 0, 0, 0, 0, 0, 0, 146.8, 0, 0, 0, 0, 0, 0, 0, 110, 0, 0, 0, 0, 0, 0, 0],
    drums: loop(BATTLE_DRUM, 32)
  },
  boss: {
    label: '最终对峙',
    bpm: 231,
    interval: 130,
    gain: 0.05,
    bassType: 'sawtooth',
    leadType: 'square',
    bass: [
      164.8, 164.8, 196, 164.8, 220, 196, 164.8, 146.8, 164.8, 164.8, 246.9, 220, 196, 185, 164.8, 123.5,
      164.8, 164.8, 196, 164.8, 233.1, 220, 196, 185, 174.6, 164.8, 155.6, 146.8, 138.6, 130.8, 123.5, 0
    ],
    lead: [
      0, 659.3, 784, 0, 880, 0, 784, 698.5, 0, 1046.5, 0, 880, 784, 0, 659.3, 587.3,
      0, 659.3, 784, 0, 932.3, 880, 784, 0, 880, 0, 784, 698.5, 659.3, 0, 587.3, 0
    ],
    harmony: [
      329.6, 0, 392, 0, 440, 0, 392, 0, 329.6, 0, 493.9, 0, 440, 0, 392, 0,
      329.6, 0, 392, 0, 466.2, 0, 440, 0, 392, 0, 349.2, 0, 329.6, 0, 261.6, 0
    ],
    pad: [82.4, 0, 0, 0, 0, 0, 0, 0, 82.4, 0, 0, 0, 0, 0, 0, 0, 82.4, 0, 0, 0, 0, 0, 0, 0, 73.4, 0, 0, 0, 0, 0, 0, 0],
    drums: loop(BOSS_DRUM, 32)
  },
  fervor: {
    label: '忠诚昂扬',
    bpm: 182,
    interval: 165,
    gain: 0.047,
    bassType: 'triangle',
    leadType: 'square',
    bass: [
      130.8, 130.8, 164.8, 130.8, 196, 164.8, 130.8, 123.5, 130.8, 146.8, 196, 174.6, 164.8, 146.8, 130.8, 98,
      130.8, 130.8, 164.8, 130.8, 196, 164.8, 220, 196, 174.6, 164.8, 146.8, 138.6, 130.8, 123.5, 98, 0
    ],
    lead: [
      523.2, 659.3, 784, 659.3, 880, 784, 659.3, 523.2, 587.3, 698.5, 880, 784, 659.3, 587.3, 523.2, 493.8,
      523.2, 659.3, 784, 659.3, 880, 1046.5, 880, 784, 880, 784, 698.5, 659.3, 587.3, 523.2, 493.8, 0
    ],
    harmony: [
      261.6, 0, 329.6, 0, 392, 0, 329.6, 0, 293.7, 0, 349.2, 0, 329.6, 0, 261.6, 0,
      261.6, 0, 329.6, 0, 392, 0, 440, 0, 392, 0, 349.2, 0, 293.7, 0, 261.6, 0
    ],
    pad: [130.8, 0, 0, 0, 0, 0, 0, 0, 146.8, 0, 0, 0, 0, 0, 0, 0, 130.8, 0, 0, 0, 0, 0, 0, 0, 123.5, 0, 0, 0, 0, 0, 0, 0],
    drums: loop(FERVOR_DRUM, 32)
  },
  tension: {
    label: '冬夜密谋',
    bpm: 88,
    interval: 341,
    gain: 0.036,
    bassType: 'triangle',
    leadType: 'triangle',
    bass: [
      110, 0, 0, 0, 103.8, 0, 0, 0, 110, 0, 0, 0, 98, 0, 0, 0,
      110, 0, 0, 0, 103.8, 0, 0, 0, 110, 0, 0, 0, 92.5, 0, 0, 0
    ],
    lead: [
      0, 0, 0, 659.3, 0, 0, 0, 0, 0, 0, 880, 0, 0, 0, 0, 739.9,
      0, 0, 0, 659.3, 0, 0, 523.2, 0, 0, 0, 880, 0, 0, 0, 0, 622.3
    ],
    harmony: loop([0, 0, 0, 0, 0, 0, 0, 0], 32),
    pad: [82.4, 0, 0, 0, 0, 0, 0, 0, 77.8, 0, 0, 0, 0, 0, 0, 0, 82.4, 0, 0, 0, 0, 0, 0, 0, 73.4, 0, 0, 0, 0, 0, 0, 0],
    drums: loop([0, 0, 0, 0, 0, 0, 8, 0, 0, 0, 0, 0, 0, 8, 0, 0], 32)
  },
  epilogue: {
    label: '汉城破晓',
    bpm: 76,
    interval: 395,
    gain: 0.04,
    bassType: 'triangle',
    leadType: 'square',
    bass: [
      146.8, 0, 0, 0, 0, 0, 0, 0, 130.8, 0, 0, 0, 0, 0, 0, 0,
      110, 0, 0, 0, 0, 0, 0, 0, 98, 0, 0, 0, 0, 0, 0, 0
    ],
    lead: [
      0, 440, 0, 523.2, 0, 0, 587.3, 0, 523.2, 0, 440, 0, 392, 0, 0, 0,
      0, 349.2, 0, 392, 0, 440, 0, 0, 523.2, 0, 440, 0, 392, 0, 293.7, 0
    ],
    harmony: [
      0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
      0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0
    ],
    pad: [146.8, 0, 0, 0, 0, 0, 0, 0, 130.8, 0, 0, 0, 0, 0, 0, 0, 110, 0, 0, 0, 0, 0, 0, 0, 98, 0, 0, 0, 0, 0, 0, 0],
    drums: loop([0, 0, 0, 0, 0, 0, 0, 0], 32)
  }
};

export const TRACK_IDS: readonly TrackId[] = ['patrol', 'battle', 'boss', 'fervor', 'tension', 'epilogue'];

export interface MusicState {
  intensity: number;
  bossAlive: boolean;
  bossPhase2: boolean;
  morale: number;
  /** 守城最后 20 秒 / 反攻窗口，节奏收紧 */
  urgent: boolean;
}

export class MusicSequencer {
  private timer: number | null = null;
  private step = 0;
  private track: TrackId = 'patrol';
  private override: TrackId | null = null;
  private active = false;
  private morale = 50;
  private intensity = 0;
  private urgent = false;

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

  isActive(): boolean {
    return this.active;
  }

  getTrack(): TrackId {
    return this.track;
  }

  getOverride(): TrackId | null {
    return this.override;
  }

  /** v0.4：过场期间锁定轨道；传 null 交还战斗自动强度控制 */
  setTrackOverride(track: TrackId | null): void {
    if (this.override === track) return;
    this.override = track;
    if (track) {
      if (this.track !== track) {
        this.track = track;
        this.step = 0;
      }
      if (this.timer !== null) this.restartTimer();
    }
  }

  private stepInterval(): number {
    const pattern = TRACKS[this.track];
    const battleTrack =
      this.track === 'patrol' || this.track === 'battle' || this.track === 'boss' || this.track === 'fervor';
    const tempoScale = this.urgent && battleTrack && this.override === null ? 0.85 : 1;
    return Math.round(pattern.interval * tempoScale);
  }

  private restartTimer(): void {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = window.setInterval(() => this.playStep(), this.stepInterval());
  }

  private playStep(): void {
    if (!this.active || !this.synth.isEnabled()) return;
    const pattern = TRACKS[this.track];
    const stepMs = this.stepInterval();
    const dur = stepMs / 1000;
    const i = this.step;
    const pick = (arr: number[]): number => (arr.length > 0 ? arr[i % arr.length] : 0);
    const isOverride = this.override !== null;
    const layered = isOverride || this.intensity >= 0.9 || this.morale >= 60 || this.urgent;

    const bass = pick(pattern.bass);
    if (bass > 0) {
      this.synth.playTone(bass, dur * (pattern.bassType === 'sawtooth' ? 0.72 : 0.95), pattern.bassType, pattern.gain);
    }

    const lead = pick(pattern.lead);
    if (lead > 0) {
      const leadOn =
        isOverride ||
        this.track === 'tension' ||
        this.track === 'epilogue' ||
        this.morale >= 45 ||
        this.intensity >= 1.0;
      if (leadOn) {
        this.synth.playTone(
          lead,
          dur * (pattern.leadType === 'square' ? 0.62 : 0.9),
          pattern.leadType,
          pattern.gain * 0.52
        );
      }
    }

    if (layered) {
      const harmony = pick(pattern.harmony);
      if (harmony > 0) {
        this.synth.playTone(harmony, dur * 0.58, 'triangle', pattern.gain * 0.34);
      }
    }

    const pad = pick(pattern.pad);
    if (pad > 0 && i % 8 === 0) {
      const padDur = Math.min(3.2, dur * 7.4);
      this.synth.playTone(pad, padDur, 'triangle', pattern.gain * 0.5);
      this.synth.playTone(pad * 1.5, padDur, 'sine', pattern.gain * 0.2);
    }

    const code = pick(pattern.drums);
    if (code > 0) {
      if (code & 1) this.synth.playTone(78, 0.07, 'triangle', pattern.gain * 2.0, 42);
      if (code & 2) this.synth.playNoise(0.05, pattern.gain * 1.1, 1900, 'bandpass');
      if (code & 4 && (layered || i % 2 === 0)) {
        this.synth.playNoise(0.018, pattern.gain * 0.42, 5200, 'highpass');
      }
      if (code & 8) this.synth.playTone(1450, 0.02, 'square', pattern.gain * 0.5, 1100);
    }

    this.step++;
  }

  private selectTrack(state: MusicState): TrackId {
    if (state.bossAlive && state.bossPhase2) return 'boss';
    if (state.urgent) return 'boss';
    if (state.bossAlive || state.intensity > 1.4) return 'battle';
    if (state.morale >= 75) return 'fervor';
    return 'patrol';
  }

  /** 每帧调用：按战场强度、军心与守城紧迫度自动切轨 */
  update(state: MusicState): void {
    this.intensity = state.intensity;
    this.morale = state.morale;
    const urgentChanged = this.urgent !== state.urgent;
    this.urgent = state.urgent;
    if (this.override !== null) return;
    const desired = this.selectTrack(state);
    const trackChanged = desired !== this.track;
    if (trackChanged || urgentChanged) {
      this.track = desired;
      if (trackChanged) this.step = 0;
      if (this.timer !== null) this.restartTimer();
    }
  }
}
