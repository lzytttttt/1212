import type { FloatTextKind, GameState, SfxName } from './types';
import type { SimNotice } from './types';

/** 仿真实效工具：只写入只读状态，交给渲染层与 HUD 消费，不触碰 Canvas / DOM */

export function pushSfx(state: GameState, name: SfxName): void {
  state.sfxQueue.push(name);
}

export function pushNotice(state: GameState, notice: SimNotice): void {
  state.notices.push(notice);
}

export function toast(state: GameState, text: string): void {
  pushNotice(state, { kind: 'toast', text });
}

export function speak(state: GameState, side: 'left' | 'right', text: string): void {
  pushNotice(state, { kind: 'speak', side, text });
}

export function addFloatText(
  state: GameState,
  x: number,
  y: number,
  text: string,
  color = '#ffd191',
  kind: FloatTextKind = 'normal'
): void {
  if (state.floatTexts.length > 42) return;
  state.floatTexts.push({ x, y, text, color, kind, life: 1.05, maxLife: 1.05 });
}

export function addExplosion(
  state: GameState,
  x: number,
  y: number,
  count = 14,
  color = '#cf8263'
): void {
  for (let i = 0; i < count; i++) {
    const ang = Math.random() * Math.PI * 2;
    const spd = 16 + Math.random() * 52;
    state.particles.push({
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 14,
      color: i % 3 === 0 ? '#ffe5b4' : color,
      size: Math.random() > 0.45 ? 3 : 2,
      life: 0.32 + Math.random() * 0.36
    });
  }
}

export function addShellCasing(state: GameState, x: number, y: number, dir: number): void {
  if (state.shells.length > 45) return;
  state.shells.push({
    x,
    y: y - 9,
    floorY: y,
    vx: -dir * (10 + Math.random() * 16),
    vy: -20 - Math.random() * 18,
    life: 0.7
  });
}

export function spawnFlare(state: GameState, x: number, y: number, color = '#ffd191'): void {
  pushSfx(state, 'flare');
  state.flares.push({ x, y, vy: -75, phase: 'rise', color, life: 5.2 });
}

export function spawnPapers(state: GameState, x: number, y: number, count = 10): void {
  for (let i = 0; i < count; i++) {
    state.papers.push({
      x: x + (Math.random() * 12 - 6),
      y: y - 10 + (Math.random() * 8 - 4),
      vx: -18 + Math.random() * 36,
      vy: -14 - Math.random() * 16,
      phase: Math.random() * 6,
      life: 2.2 + Math.random() * 1.2
    });
  }
}

export function pushStrike(
  state: GameState,
  x: number,
  y: number,
  delay: number,
  dmg: number,
  splash: number,
  team: 'player' | 'enemy',
  bigCrater = true
): void {
  state.strikes.push({ x, y, timer: delay, maxTimer: delay, dmg, splash, team, bigCrater });
}

export function stampTrack(state: GameState, x: number, y: number, big: boolean): void {
  const ry = Math.round(y);
  if (ry < 188 || ry > 224) return;
  state.decalOps.push({ type: 'track', x: Math.round(x), y: ry, big });
}

export function stampCrater(state: GameState, x: number, y: number, big = false): void {
  state.decalOps.push({
    type: 'crater',
    x: Math.round(x),
    y: Math.max(191, Math.min(220, Math.round(y))),
    big
  });
}

export function stampShell(state: GameState, x: number, y: number): void {
  state.decalOps.push({
    type: 'shell',
    x: Math.round(x),
    y: Math.max(190, Math.min(222, Math.round(y)))
  });
}
