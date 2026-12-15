import { WORLD_H, WORLD_W } from '../art/constants';
import { voicePitchFor } from '../data/voice';
import type {
  CutsceneCamera,
  CutsceneFxKind,
  CutscenePose,
  CutsceneScript,
  CutsceneSfx,
  CutsceneStep,
  CutsceneBgm,
  Team
} from '../data/schemas';

/**
 * v0.4 独立过场引擎（docs/v0.4/01-cutscene-engine-architecture.md）。
 * 严格纯逻辑：不接触 DOM 或 Canvas，仅以 60Hz 固定步长更新只读快照。
 */

export const CUTSCENE_LETTERBOX = 16;
export const CUTSCENE_ZOOM_MIN = 1;
export const CUTSCENE_ZOOM_MAX = 1.45;
export const CUTSCENE_OUTRO_SECONDS = 0.35;
export const TYPEWRITER_TITLE_RATE = 32;
export const TYPEWRITER_DIALOGUE_RATE = 24;
export const DIALOGUE_AUTO_HOLD_SECONDS = 3.2;

type SingleStep = Exclude<CutsceneStep, { type: 'parallel' }>;

export interface CutsceneActorSnapshot {
  id: string;
  spriteKey: string;
  side: Team;
  x: number;
  y: number;
  facing: 1 | -1;
  pose: CutscenePose;
  hidden: boolean;
}

export interface CutsceneTitleCardSnapshot {
  timestamp: string;
  location: string;
  subtitle: string;
  typedTimestamp: string;
  typedLocation: string;
  typedSubtitle: string;
  cursorOn: boolean;
  alpha: number;
}

export interface CutsceneCaptionSnapshot {
  speaker?: string;
  portrait?: string;
  text: string;
  visibleText: string;
  done: boolean;
  alpha: number;
}

export interface CutscenePhoneDuelSnapshot {
  leftPortrait: string;
  rightPortrait: string;
  activeSide: 'left' | 'right';
  speaker: string;
  tag: string;
  text: string;
  visibleText: string;
  done: boolean;
  promptVisible: boolean;
  alpha: number;
}

export interface CutsceneFlareSnapshot {
  x: number;
  y: number;
  color: string;
  life: number;
}

export interface CutsceneSearchlightSnapshot {
  x: number;
  strength: number;
}

export type CutsceneAudioEvent =
  | { type: 'audio'; bgm?: CutsceneBgm; sfx?: CutsceneSfx }
  | { type: 'fx'; kind: CutsceneFxKind; x?: number; y?: number; intensity?: number }
  | { type: 'voice'; pitchHz: number };

export interface CutsceneSnapshot {
  scriptId: string;
  timing: CutsceneScript['timing'];
  paletteIndex: number;
  tick: number;
  time: number;
  stepIndex: number;
  finished: boolean;
  skipping: boolean;
  camera: CutsceneCamera;
  letterboxHeight: number;
  fadeAlpha: number;
  fadeColor: '#000000' | '#ffffff';
  actors: CutsceneActorSnapshot[];
  titleCard: CutsceneTitleCardSnapshot | null;
  caption: CutsceneCaptionSnapshot | null;
  phoneDuel: CutscenePhoneDuelSnapshot | null;
  shake: number;
  flare: CutsceneFlareSnapshot | null;
  gunshotFlash: number;
  snowGust: number;
  searchlight: CutsceneSearchlightSnapshot | null;
}

interface RuntimeStep {
  step: SingleStep;
  elapsed: number;
  duration: number;
  done: boolean;
  fromX?: number;
  fromY?: number;
  fromZoom?: number;
  fromAlpha?: number;
  fromColor?: '#000000' | '#ffffff';
  explicitPose?: CutscenePose;
  lastVisible: number;
  voicedTotal: number;
  voicePitch: number;
}

interface ActorRuntime {
  id: string;
  spriteKey: string;
  side: Team;
  x: number;
  y: number;
  facing: 1 | -1;
  pose: CutscenePose;
  hidden: boolean;
}

const clamp = (v: number, min: number, max: number): number => Math.max(min, Math.min(max, v));
const lerp = (a: number, b: number, p: number): number => a + (b - a) * p;

function easeValue(ease: 'linear' | 'easeOut' | 'easeInOut' | undefined, p: number): number {
  const t = clamp(p, 0, 1);
  if (ease === 'easeOut') return 1 - Math.pow(1 - t, 3);
  if (ease === 'easeInOut') {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }
  return t;
}

/** Zoom-Clamped 相机：保证可见矩形永远在 [0,540] × [0,230] 内，零黑边 */
export function clampCamera(camera: CutsceneCamera): CutsceneCamera {
  const zoom = clamp(camera.zoom, CUTSCENE_ZOOM_MIN, CUTSCENE_ZOOM_MAX);
  const halfW = (WORLD_W / zoom) * 0.5;
  const halfH = (WORLD_H / zoom) * 0.5;
  return {
    x: clamp(camera.x, halfW, WORLD_W - halfW),
    y: clamp(camera.y, halfH, WORLD_H - halfH),
    zoom
  };
}

/** 供渲染与测试使用：相机实际可见世界矩形 */
export function cameraVisibleRect(camera: CutsceneCamera): {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
} {
  const c = clampCamera(camera);
  const w = WORLD_W / c.zoom;
  const h = WORLD_H / c.zoom;
  return { x0: c.x - w / 2, y0: c.y - h / 2, x1: c.x + w / 2, y1: c.y + h / 2 };
}

function isVoiceChar(ch: string): boolean {
  return !/[，。！？、；：,.!?;:（）()《》【】…—·"'“”‘’\s]/u.test(ch);
}

function countVoiceChars(text: string): number {
  let count = 0;
  for (const ch of text) if (isVoiceChar(ch)) count++;
  return count;
}

function typingSeconds(text: string, rate: number): number {
  return Math.max(0.35, text.length / rate);
}

function dialogueDuration(text: string, waitForClick: boolean, minDuration?: number): number {
  const typeDur = typingSeconds(text, TYPEWRITER_DIALOGUE_RATE);
  const hold = waitForClick ? DIALOGUE_AUTO_HOLD_SECONDS : 1.2;
  return Math.max(minDuration ?? 0, typeDur + hold);
}

function singleSteps(step: CutsceneStep): SingleStep[] {
  if (step.type !== 'parallel') return [step];
  return step.steps.flatMap((child) => singleSteps(child));
}

export class CutscenePlayer {
  private readonly script: CutsceneScript;
  private stepIndex = 0;
  private active: RuntimeStep[] = [];
  private actors = new Map<string, ActorRuntime>();
  private camera: CutsceneCamera = { x: WORLD_W / 2, y: WORLD_H / 2, zoom: 1 };
  private fadeAlpha = 1;
  private fadeColor: '#000000' | '#ffffff' = '#000000';
  private letterboxHeight = 0;
  private time = 0;
  private tick = 0;
  private finishedFlag = false;
  private skipping = false;
  private outroActive = false;
  private outroTimer = 0;
  private shake = 0;
  private flare: CutsceneFlareSnapshot | null = null;
  private gunshotFlash = 0;
  private snowGust = 0;
  private searchlight: CutsceneSearchlightSnapshot | null = null;
  private events: CutsceneAudioEvent[] = [];

  constructor(script: CutsceneScript) {
    this.script = script;
    this.loadNextBatch();
  }

  get finished(): boolean {
    return this.finishedFlag;
  }

  get skippingNow(): boolean {
    return this.skipping;
  }

  get scriptId(): string {
    return this.script.id;
  }

  drainEvents(): CutsceneAudioEvent[] {
    const drained = this.events;
    this.events = [];
    return drained;
  }

  private emit(event: CutsceneAudioEvent): void {
    this.events.push(event);
  }

  private voz(pitchHz: number): void {
    this.emit({ type: 'voice', pitchHz });
  }

  private loadNextBatch(): void {
    while (!this.finishedFlag && this.active.length === 0) {
      if (this.outroActive) return;
      if (this.stepIndex >= this.script.steps.length) {
        this.outroActive = true;
        this.outroTimer = 0;
        return;
      }
      const top = this.script.steps[this.stepIndex++];
      for (const step of singleSteps(top)) {
        const rt = this.prepareStep(step);
        if (rt) this.active.push(rt);
      }
    }
  }

  private prepareStep(step: SingleStep): RuntimeStep | null {
    const base: RuntimeStep = {
      step,
      elapsed: 0,
      duration: 0,
      done: false,
      lastVisible: 0,
      voicedTotal: 0,
      voicePitch: 220
    };

    switch (step.type) {
      case 'titleCard': {
        this.emit({ type: 'audio', sfx: 'typewriter' });
        if (step.duration <= 0) return null;
        base.duration = step.duration;
        return base;
      }
      case 'fade': {
        const targetColor = step.color ?? this.fadeColor;
        const fromAlpha = this.fadeAlpha;
        if (step.duration <= 0) {
          this.fadeAlpha = clamp(step.toAlpha, 0, 1);
          this.fadeColor = targetColor;
          return null;
        }
        base.duration = step.duration;
        base.fromAlpha = fromAlpha;
        base.fromColor = this.fadeColor;
        this.fadeColor = targetColor;
        return base;
      }
      case 'camera': {
        const target = this.resolveCameraTarget(step);
        if (step.duration <= 0) {
          this.camera = target;
          return null;
        }
        const from = clampCamera(this.camera);
        base.duration = step.duration;
        base.fromX = from.x;
        base.fromY = from.y;
        base.fromZoom = from.zoom;
        return base;
      }
      case 'spawnActor': {
        if (!step.actor.hidden) {
          this.actors.set(step.actor.id, {
            id: step.actor.id,
            spriteKey: step.actor.spriteKey,
            side: step.actor.side,
            x: step.actor.x,
            y: step.actor.y,
            facing: step.actor.facing,
            pose: step.actor.pose ?? 'idle',
            hidden: false
          });
        }
        return null;
      }
      case 'moveActor': {
        const actor = this.actors.get(step.id);
        if (!actor || step.duration <= 0) {
          if (actor) {
            actor.x = step.toX;
            if (step.toY !== undefined) actor.y = step.toY;
            if (step.pose) actor.pose = step.pose;
          }
          return null;
        }
        base.duration = step.duration;
        base.fromX = actor.x;
        base.fromY = actor.y;
        base.explicitPose = step.pose;
        actor.pose = step.pose ?? 'walk';
        return base;
      }
      case 'actorPose': {
        const actor = this.actors.get(step.id);
        if (actor) {
          actor.pose = step.pose;
          if (step.facing) actor.facing = step.facing;
        }
        return null;
      }
      case 'caption': {
        base.duration = dialogueDuration(step.text, Boolean(step.waitForClick), step.minDuration);
        base.voicePitch = voicePitchFor(step.portrait, step.speaker);
        return base;
      }
      case 'phoneDuel': {
        const wait = step.waitForClick !== false;
        base.duration = dialogueDuration(step.text, wait);
        const portrait = step.activeSide === 'left' ? step.leftPortrait : step.rightPortrait;
        base.voicePitch = voicePitchFor(portrait, step.speaker);
        return base;
      }
      case 'fx': {
        const intensity = step.intensity ?? 1;
        this.emit({ type: 'fx', kind: step.kind, x: step.x, y: step.y, intensity });
        if (step.kind === 'shake') {
          this.shake = Math.max(this.shake, intensity);
        } else if (step.kind === 'gunshotFlash') {
          this.gunshotFlash = Math.max(this.gunshotFlash, intensity);
        } else if (step.kind === 'snowGust') {
          this.snowGust = Math.max(this.snowGust, intensity);
        } else if (step.kind === 'flare') {
          this.flare = {
            x: step.x ?? WORLD_W / 2,
            y: step.y ?? 40,
            color: '#ffd891',
            life: 1
          };
        } else if (step.kind === 'searchlight') {
          this.searchlight = { x: step.x ?? WORLD_W / 2, strength: intensity };
        }
        return null;
      }
      case 'audio': {
        this.emit({ type: 'audio', bgm: step.bgm, sfx: step.sfx });
        return null;
      }
      case 'wait': {
        if (step.duration <= 0) return null;
        base.duration = step.duration;
        return base;
      }
    }
  }

  /** 推进固定步长（通常 1/60s） */
  update(dt: number): void {
    if (this.finishedFlag) return;
    this.time += dt;
    this.tick++;

    // 粒子 / 震屏 / 闪光衰减
    this.shake = Math.max(0, this.shake - dt * 18);
    this.gunshotFlash = Math.max(0, this.gunshotFlash - dt * 2.8);
    this.snowGust = Math.max(0, this.snowGust - dt * 0.12);
    if (this.flare) {
      this.flare.life -= dt * 0.36;
      if (this.flare.life <= 0) this.flare = null;
    }
    if (this.searchlight) {
      this.searchlight.strength -= dt * 0.14;
      if (this.searchlight.strength <= 0) this.searchlight = null;
    }

    if (this.outroActive) {
      this.outroTimer += dt;
      const p = Math.min(1, this.outroTimer / CUTSCENE_OUTRO_SECONDS);
      this.letterboxHeight = CUTSCENE_LETTERBOX * (1 - p);
      if (p >= 1) {
        this.letterboxHeight = 0;
        this.finishedFlag = true;
      }
      return;
    }

    this.letterboxHeight = Math.min(CUTSCENE_LETTERBOX, this.letterboxHeight + dt * 48);

    let anyDone = false;
    for (const rt of this.active) {
      if (rt.done) continue;
      rt.elapsed += dt;
      this.advanceRuntime(rt, dt);
      if (rt.done) anyDone = true;
    }

    if (anyDone) {
      this.active = this.active.filter((rt) => !rt.done);
      if (this.active.length === 0) this.loadNextBatch();
    }
  }

  /** v0.4.5：解析相机步骤目标；声明 focusActors 时取可见演员包围盒中心并随走位实时更新 */
  private resolveCameraTarget(step: Extract<SingleStep, { type: 'camera' }>): CutsceneCamera {
    let x = step.x;
    let y = step.y;
    if (step.focusActors && step.focusActors.length > 0) {
      const focused: ActorRuntime[] = [];
      for (const id of step.focusActors) {
        const actor = this.actors.get(id);
        if (actor && !actor.hidden) focused.push(actor);
      }
      if (focused.length > 0) {
        let minX = Infinity;
        let maxX = -Infinity;
        let minY = Infinity;
        let maxY = -Infinity;
        for (const actor of focused) {
          minX = Math.min(minX, actor.x);
          maxX = Math.max(maxX, actor.x);
          minY = Math.min(minY, actor.y);
          maxY = Math.max(maxY, actor.y);
        }
        // 演员坐标是落脚点，焦点略向上移到躯干中心，保证人物构图居中
        x = (minX + maxX) * 0.5 + (step.focusOffsetX ?? 0);
        y = (minY + maxY) * 0.5 - 6 + (step.focusOffsetY ?? 0);
      }
    }
    return clampCamera({ x, y, zoom: step.zoom });
  }

  private advanceRuntime(rt: RuntimeStep, _dt: number): void {
    const step = rt.step;
    const p = rt.duration > 0 ? clamp(rt.elapsed / rt.duration, 0, 1) : 1;

    switch (step.type) {
      case 'fade': {
        this.fadeAlpha = clamp(lerp(rt.fromAlpha ?? 0, step.toAlpha, p), 0, 1);
        if (p >= 1) {
          this.fadeAlpha = clamp(step.toAlpha, 0, 1);
          if (rt.fromColor) this.fadeColor = step.color ?? this.fadeColor;
          rt.done = true;
        }
        break;
      }
      case 'camera': {
        const target = this.resolveCameraTarget(step);
        if (step.focusActors && step.focusActors.length > 0) {
          // 人物聚焦镜头：先用短促缓动追上人物，随后逐帧跟拍演员重心（而非固定世界中心）
          const followSeconds = Math.min(rt.duration, 0.6);
          const k = easeValue(
            step.ease ?? 'easeOut',
            followSeconds > 0 ? clamp(rt.elapsed / followSeconds, 0, 1) : 1
          );
          this.camera = clampCamera({
            x: lerp(rt.fromX ?? target.x, target.x, k),
            y: lerp(rt.fromY ?? target.y, target.y, k),
            zoom: lerp(rt.fromZoom ?? target.zoom, target.zoom, k)
          });
        } else {
          const k = easeValue(step.ease, p);
          const raw = {
            x: lerp(rt.fromX ?? this.camera.x, step.x, k),
            y: lerp(rt.fromY ?? this.camera.y, step.y, k),
            zoom: lerp(rt.fromZoom ?? this.camera.zoom, step.zoom, k)
          };
          this.camera = raw;
        }
        if (p >= 1) {
          this.camera = target;
          rt.done = true;
        }
        break;
      }
      case 'moveActor': {
        const actor = this.actors.get(step.id);
        if (actor) {
          const k = easeValue('easeInOut', p);
          actor.x = lerp(rt.fromX ?? actor.x, step.toX, k);
          actor.y = lerp(rt.fromY ?? actor.y, step.toY ?? rt.fromY ?? actor.y, k);
          if (p >= 1) {
            actor.x = step.toX;
            if (step.toY !== undefined) actor.y = step.toY;
            actor.pose = rt.explicitPose ?? 'idle';
          }
        }
        if (p >= 1) rt.done = true;
        break;
      }
      case 'titleCard': {
        if (p >= 1) rt.done = true;
        break;
      }
      case 'caption':
      case 'phoneDuel': {
        const text = step.text;
        const next = Math.min(text.length, Math.floor(rt.elapsed * TYPEWRITER_DIALOGUE_RATE));
        if (next > rt.lastVisible) {
          for (let i = rt.lastVisible; i < next; i++) {
            if (isVoiceChar(text[i])) {
              rt.voicedTotal++;
              if (rt.voicedTotal % 2 === 0) this.voz(rt.voicePitch);
            }
          }
          rt.lastVisible = next;
        }
        if (p >= 1) {
          rt.lastVisible = text.length;
          rt.done = true;
        }
        break;
      }
      case 'wait': {
        if (p >= 1) rt.done = true;
        break;
      }
      default:
        rt.done = true;
        break;
    }
  }

  /** Space / Enter / 点击：未打完则补全文字；已打完则推进下一步；无文本步骤（标题卡/走位/镜头）快进到完成 */
  advance(): void {
    if (this.finishedFlag || this.outroActive) return;
    const rt = this.active.find(
      (item) => !item.done && (item.step.type === 'caption' || item.step.type === 'phoneDuel')
    );
    if (!rt) {
      this.fastForwardActiveSteps();
      return;
    }
    const step = rt.step;
    if (step.type !== 'caption' && step.type !== 'phoneDuel') return;
    const text = step.text;

    if (rt.lastVisible < text.length) {
      rt.lastVisible = text.length;
      rt.voicedTotal = countVoiceChars(text);
      const typingTime = typingSeconds(text, TYPEWRITER_DIALOGUE_RATE);
      rt.elapsed = Math.max(rt.elapsed, typingTime);
      if (rt.elapsed >= rt.duration) {
        rt.done = true;
        this.active = this.active.filter((item) => item !== rt);
        if (this.active.length === 0) this.loadNextBatch();
      }
      return;
    }

    rt.done = true;
    this.active = this.active.filter((item) => item !== rt);
    if (this.active.length === 0) this.loadNextBatch();
  }

  private fastForwardActiveSteps(): void {
    let changed = false;
    for (const item of this.active) {
      if (item.done) continue;
      if (item.step.type === 'caption' || item.step.type === 'phoneDuel') continue;
      item.elapsed = item.duration;
      this.advanceRuntime(item, 0);
      changed = true;
    }
    if (!changed) return;
    this.active = this.active.filter((item) => !item.done);
    if (this.active.length === 0) this.loadNextBatch();
  }

  /** Esc / 跳过按钮：立即结束并清空残余事件队列 */
  skip(): void {
    if (this.finishedFlag) return;
    this.finishedFlag = true;
    this.skipping = true;
    this.fadeAlpha = 1;
    this.fadeColor = '#000000';
    this.letterboxHeight = 0;
    this.active = [];
    this.events = [];
    this.shake = 0;
    this.flare = null;
    this.gunshotFlash = 0;
    this.searchlight = null;
    this.outroActive = false;
  }

  getSnapshot(): CutsceneSnapshot {
    const clamped = clampCamera(this.camera);
    const actors: CutsceneActorSnapshot[] = [...this.actors.values()]
      .map((actor) => ({
        id: actor.id,
        spriteKey: actor.spriteKey,
        side: actor.side,
        x: actor.x,
        y: actor.y,
        facing: actor.facing,
        pose: actor.pose,
        hidden: actor.hidden
      }))
      .sort((a, b) => a.y - b.y);

    return {
      scriptId: this.script.id,
      timing: this.script.timing,
      paletteIndex: this.script.paletteIndex,
      tick: this.tick,
      time: this.time,
      stepIndex: this.stepIndex,
      finished: this.finishedFlag,
      skipping: this.skipping,
      camera: clamped,
      letterboxHeight: this.letterboxHeight,
      fadeAlpha: this.fadeAlpha,
      fadeColor: this.fadeColor,
      actors,
      titleCard: this.snapshotTitleCard(),
      caption: this.snapshotCaption(),
      phoneDuel: this.snapshotPhoneDuel(),
      shake: this.shake,
      flare: this.flare ? { ...this.flare } : null,
      gunshotFlash: this.gunshotFlash,
      snowGust: this.snowGust,
      searchlight: this.searchlight ? { ...this.searchlight } : null
    };
  }

  private activeOfType<T extends SingleStep['type']>(
    type: T
  ): RuntimeStep | null {
    return this.active.find((rt) => !rt.done && rt.step.type === type) ?? null;
  }

  private snapshotTitleCard(): CutsceneTitleCardSnapshot | null {
    const rt = this.activeOfType('titleCard');
    if (!rt || rt.step.type !== 'titleCard') return null;
    const step = rt.step;
    let budget = Math.floor(rt.elapsed * TYPEWRITER_TITLE_RATE);
    const tsTake = Math.min(step.timestamp.length, budget);
    const typedTimestamp = step.timestamp.slice(0, tsTake);
    budget -= tsTake;
    const locTake = Math.min(step.location.length, budget);
    const typedLocation = step.location.slice(0, locTake);
    budget -= locTake;
    const sub = step.subtitle ?? '';
    const typedSubtitle = sub.slice(0, Math.min(sub.length, Math.max(0, budget)));
    const alpha = clamp(
      Math.min(rt.elapsed / 0.18, (rt.duration - rt.elapsed) / 0.22),
      0,
      1
    );
    return {
      timestamp: step.timestamp,
      location: step.location,
      subtitle: sub,
      typedTimestamp,
      typedLocation,
      typedSubtitle,
      cursorOn: Math.floor(this.time * 2.5) % 2 === 0,
      alpha
    };
  }

  private snapshotCaption(): CutsceneCaptionSnapshot | null {
    const rt = this.activeOfType('caption');
    if (!rt || rt.step.type !== 'caption') return null;
    const step = rt.step;
    return {
      speaker: step.speaker,
      portrait: step.portrait,
      text: step.text,
      visibleText: step.text.slice(0, rt.lastVisible),
      done: rt.lastVisible >= step.text.length,
      alpha: 1
    };
  }

  private snapshotPhoneDuel(): CutscenePhoneDuelSnapshot | null {
    const rt = this.activeOfType('phoneDuel');
    if (!rt || rt.step.type !== 'phoneDuel') return null;
    const step = rt.step;
    const done = rt.lastVisible >= step.text.length;
    return {
      leftPortrait: step.leftPortrait,
      rightPortrait: step.rightPortrait,
      activeSide: step.activeSide,
      speaker: step.speaker,
      tag: step.tag,
      text: step.text,
      visibleText: step.text.slice(0, rt.lastVisible),
      done,
      promptVisible: done,
      alpha: 1
    };
  }
}
