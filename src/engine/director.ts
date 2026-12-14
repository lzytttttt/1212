import type { DirectorAction } from '../data/schemas';
import type { DirectorState, GameState } from './types';
import {
  addExplosion,
  pushSfx,
  pushStrike,
  spawnFlare,
  spawnPapers,
  toast
} from './fx';

/** 声明式导演系统：14px 电影黑边、慢动作、1979 广播字幕、照明弹与炮击预警 */
export interface DirectorApi {
  spawnUnit(unitId: string, x?: number, count?: number): void;
  breakBarricade(side: 'left' | 'right'): void;
  speak(side: 'left' | 'right', text: string): void;
  warning(text: string): void;
  enrageBosses(): void;
}

export function createDirectorState(): DirectorState {
  return {
    cinema: {
      timer: 0,
      duration: 0,
      text: '',
      speaker: '',
      charCount: 0,
      letterbox: 0,
      letterboxTarget: 0,
      slowTimer: 0,
      slowScale: 1
    },
    cutIn: null,
    pending: [],
    triggered: new Set<string>()
  };
}

function execute(state: GameState, action: DirectorAction, api: DirectorApi): void {
  const cinema = state.director.cinema;
  switch (action.type) {
    case 'letterbox':
      cinema.letterboxTarget = action.active ? 14 : 0;
      break;
    case 'slowmo':
      cinema.slowTimer = action.duration;
      cinema.slowScale = action.scale;
      break;
    case 'subtitle':
      cinema.text = action.text;
      cinema.speaker = action.speaker;
      cinema.timer = action.duration;
      cinema.duration = action.duration;
      cinema.charCount = 0;
      cinema.letterboxTarget = 14;
      break;
    case 'portraitBubble':
      api.speak(action.side, action.text);
      break;
    case 'spawnFlare':
      spawnFlare(state, action.x, action.y ?? 170, action.color);
      break;
    case 'breakBarricade':
      api.breakBarricade(action.side);
      break;
    case 'artilleryWarning': {
      const y = action.y ?? 207;
      action.xs.forEach((x, i) => {
        pushStrike(
          state,
          x,
          y,
          action.delay + i * (action.stagger ?? 0),
          action.dmg,
          action.splash ?? 34,
          action.team,
          action.bigCrater ?? true
        );
      });
      break;
    }
    case 'spawnUnit':
      api.spawnUnit(action.unitId, action.x, action.count ?? 1);
      break;
    case 'shake':
      state.screenShake = Math.max(state.screenShake, action.intensity);
      break;
    case 'explosion':
      addExplosion(state, action.x, action.y, action.count ?? 16, '#cf8263');
      break;
    case 'cutIn': {
      const duration = action.duration ?? 1.25;
      state.director.cutIn = {
        side: action.side,
        portrait: action.portrait,
        title: action.title,
        text: action.text,
        timer: duration,
        maxTimer: duration,
        phone: action.phone ?? false
      };
      break;
    }
    case 'bossWarning':
      api.warning(action.text);
      pushSfx(state, 'warning');
      break;
    case 'bossEnrage':
      state.bossEnraged = true;
      api.enrageBosses();
      break;
    case 'ministerEscape':
      state.ministerX = 470;
      break;
    case 'toast':
      toast(state, action.text);
      break;
    case 'speak':
      api.speak(action.side, action.text);
      break;
    case 'papers':
      spawnPapers(state, action.x, action.y, action.count);
      break;
    case 'enemyFireSlow':
      state.enemyAttackMult = Math.min(state.enemyAttackMult, 0.85);
      state.enemyFireSlowTimer = Math.max(state.enemyFireSlowTimer, action.seconds);
      break;
  }
}

function shouldTrigger(state: GameState, event: GameState['stage']['scriptedEvents'][number]): boolean {
  const trigger = event.trigger;
  if (trigger.kind === 'time') return state.stageTime >= trigger.seconds;
  if (trigger.kind === 'enemyBaseHpRatio') {
    const ratio = state.enemyBase.hp / state.enemyBase.maxHp;
    if (ratio <= trigger.ratio) return true;
    return trigger.fallbackSeconds !== undefined && state.stageTime >= trigger.fallbackSeconds;
  }
  const boss = state.units.find((u) => u.def.id === trigger.bossId && u.hp > 0);
  if (!boss) return trigger.fallbackSeconds !== undefined && state.stageTime >= trigger.fallbackSeconds;
  return boss.hp / boss.maxHp <= trigger.ratio;
}

export function updateDirector(state: GameState, dt: number, api: DirectorApi): void {
  const cinema = state.director.cinema;

  // 黑边开合与字幕打字机
  const target = cinema.letterboxTarget;
  const speed = 55;
  if (cinema.letterbox < target) cinema.letterbox = Math.min(target, cinema.letterbox + dt * speed);
  else if (cinema.letterbox > target) cinema.letterbox = Math.max(target, cinema.letterbox - dt * speed);

  if (cinema.timer > 0) {
    cinema.timer = Math.max(0, cinema.timer - dt);
    cinema.charCount = Math.min(cinema.text.length, cinema.charCount + dt * 26);
    if (cinema.timer <= 0) cinema.letterboxTarget = 0;
  }
  if (cinema.slowTimer > 0) {
    cinema.slowTimer = Math.max(0, cinema.slowTimer - dt);
    if (cinema.slowTimer <= 0) cinema.slowScale = 1;
  }

  if (state.director.cutIn) {
    state.director.cutIn.timer -= dt;
    if (state.director.cutIn.timer <= 0) state.director.cutIn = null;
  }

  // 时间轴队列
  const queue = state.director.pending;
  for (let i = queue.length - 1; i >= 0; i--) {
    queue[i].at -= dt;
    if (queue[i].at <= 0) {
      const action = queue[i].action;
      queue.splice(i, 1);
      execute(state, action, api);
    }
  }

  // 触发器
  for (const event of state.stage.scriptedEvents) {
    if (state.director.triggered.has(event.id)) continue;
    if (!shouldTrigger(state, event)) continue;
    state.director.triggered.add(event.id);
    for (const step of event.timeline) {
      if (step.at <= 0) execute(state, step.action, api);
      else queue.push({ at: step.at, action: step.action });
    }
  }
}

export function resetDirector(state: GameState): void {
  state.director = createDirectorState();
}
