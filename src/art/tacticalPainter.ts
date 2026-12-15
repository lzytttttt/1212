import { ROAD_LANES, WORLD_W } from './constants';
import { getPalette } from './palettes';
import { pixelPen } from './pixelPen';
import { FEEL_TUNING, TACTICAL_TUNING } from '../data/tuning';
import type { DeployLane, LanePreference } from '../data/schemas';
import type { Projectile } from '../engine/types';

/** 战场隐形规则可视化（docs/v0.2/01-gameplay-fun-upgrade.md §一） */

export interface TacticalUnitModel {
  x: number;
  y: number;
  team: 'player' | 'enemy';
  hp: number;
  maxHp: number;
  isTank: boolean;
  isHero: boolean;
  retreating: boolean;
  flankMarkTimer: number;
  screened: boolean;
  covered: boolean;
}

export interface TacticalBarricadeModel {
  x: number;
  hp: number;
  maxHp: number;
  broken: boolean;
  repairCd: number;
}

export interface TacticalGroundState {
  tick: number;
  stance: 'charge' | 'fortify' | 'retreat';
  stanceTimer: number;
  coverZones: readonly { x: number; w: number }[];
  units: readonly TacticalUnitModel[];
  barricade: TacticalBarricadeModel | null;
  counterWindow: { active: boolean; timer: number } | null;
  captureOwner: 'neutral' | 'player' | 'enemy';
  deployLane: DeployLane;
  lanePulse: number;
  screenRange: number;
  tankScreenFlash: number;
  /** v0.3：当前关卡固守线 x（守城贴近路障） */
  fortifyLineX: number;
  /** v0.3：敌情预告车道标记 */
  waveIntel: { lane: LanePreference; timer: number; maxTimer: number; adaptive: boolean } | null;
  /** v0.3：反攻目标干扰车像素目标框 */
  jammer: { x: number; y: number; hp: number; maxHp: number } | null;
}

function withAlpha(color: string, alpha: number): string {
  const clamped = Math.max(0, Math.min(1, alpha));
  const hex = Math.round(clamped * 255)
    .toString(16)
    .padStart(2, '0');
  return `${color}${hex}`;
}

function laneRange(lane: Exclude<LanePreference, 'any'>): readonly [number, number] {
  return ROAD_LANES[lane];
}

function drawSandbag(
  R: (x: number, y: number, w: number, h: number, color: string) => void,
  x: number,
  y: number,
  snow: string,
  stone: string,
  alpha: number
): void {
  R(x - 1, y + 2, 8, 2, withAlpha('#202b33', alpha * 0.5));
  R(x, y, 7, 3, withAlpha('#26323c', alpha));
  R(x + 1, y, 5, 2, withAlpha(stone, alpha));
  R(x + 1, y, 5, 1, withAlpha(snow, alpha * 0.9));
  R(x + 2, y + 2, 1, 1, withAlpha('#6d6259', alpha));
}

/** L2 地面层：三车道导引、掩体沙袋、坦克掩护弧、固守线与守城路障 */
export function drawGroundTactics(
  ctx: CanvasRenderingContext2D,
  paletteIndex: number,
  state: TacticalGroundState
): void {
  const p = getPalette(paletteIndex);
  const { rect: R } = pixelPen(ctx);

  // 1. 三车道微弱导引：上道掩体 / 中道装甲 / 下道侧翼
  const guide: Array<{ y: number; color: string; dash: number }> = [
    { y: 193, color: p.snow, dash: 7 },
    { y: 202, color: p.stone, dash: 5 },
    { y: 212, color: p.mist, dash: 4 },
    { y: 219, color: p.stone, dash: 6 }
  ];
  for (const line of guide) {
    for (let x = 0; x < WORLD_W; x += line.dash) {
      R(x, line.y, 2, 1, withAlpha(line.color, 0.18));
    }
  }

  // 主动选道时左右边缘亮起三道战术指示灯
  if (state.deployLane !== 'auto') {
    const [top, bottom] = laneRange(state.deployLane);
    const pulse = 0.28 + state.lanePulse * 0.45;
    const color = state.deployLane === 'upper' ? p.snow : state.deployLane === 'center' ? p.stone : p.mist;
    R(0, top - 1, 26, bottom - top + 3, withAlpha(color, pulse * 0.18));
    R(0, top - 1, 2, bottom - top + 3, withAlpha(color, pulse));
    R(WORLD_W - 2, top - 1, 2, bottom - top + 3, withAlpha(color, pulse));
    R(WORLD_W - 26, top - 1, 26, bottom - top + 3, withAlpha(color, pulse * 0.18));
  }

  // 2. 掩体区边缘沙袋剪影
  for (const zone of state.coverZones) {
    if (zone.w < 14) continue;
    drawSandbag(R, zone.x + 1, 190, p.snow, p.stone, 0.62);
    drawSandbag(R, zone.x + zone.w - 8, 190, p.snow, p.stone, 0.62);
    drawSandbag(R, zone.x + Math.round(zone.w / 2) - 3, 201, p.snow, p.stone, 0.45);
  }

  // 3. 坦克移动掩护：26px（流派可扩展至 34px）虚线弧
  for (const unit of state.units) {
    if (!unit.isTank || unit.hp <= 0) continue;
    const radius = state.screenRange;
    const start = unit.team === 'player' ? Math.PI / 2 : -Math.PI / 2;
    const steps = Math.max(18, Math.round(radius));
    for (let i = 0; i <= steps; i++) {
      if (i % 3 === 0) continue;
      const angle = start + (i / steps) * Math.PI;
      const x = unit.x + Math.cos(angle) * radius;
      const y = unit.y - 2 + Math.sin(angle) * 8;
      R(
        x,
        y,
        1,
        1,
        withAlpha(
          TACTICAL_TUNING.tankScreenArcColor,
          state.tankScreenFlash > 0 ? 0.5 + Math.sin(state.tick * 0.35) * 0.2 : 0.23
        )
      );
    }
  }

  // 4. 路障固守：183.6px 琥珀虚线，2 秒淡入后低透明度常驻
  if (state.stance === 'fortify') {
    const fade = TACTICAL_TUNING.fortifyLineFadeSeconds;
    const alpha =
      state.stanceTimer < fade
        ? 0.25 + (state.stanceTimer / fade) * 0.55
        : TACTICAL_TUNING.fortifyLineIdleAlpha;
    const lineX = state.fortifyLineX;
    for (let y = 189; y <= 222; y += 3) {
      R(lineX, y, 1, 2, withAlpha(TACTICAL_TUNING.fortifyLineColor, alpha));
    }
    // 微型盾牌图标
    const sx = Math.round(lineX) + 3;
    R(sx, 186, 5, 2, withAlpha(TACTICAL_TUNING.fortifyLineColor, alpha + 0.2));
    R(sx + 1, 188, 3, 2, withAlpha(TACTICAL_TUNING.fortifyLineColor, alpha + 0.2));
    R(sx + 2, 190, 1, 1, withAlpha(TACTICAL_TUNING.fortifyLineColor, alpha + 0.2));
  }

  // 5. 二周目守城：反攻窗口中线脉冲
  if (state.counterWindow?.active) {
    const blink = Math.floor(state.tick / 8) % 2 === 0;
    for (let y = 188; y <= 222; y += 4) {
      R(WORLD_W / 2, y, 1, 2, withAlpha('#a3c9b3', blink ? 0.55 : 0.28));
    }
    for (const offset of [-4, 4]) {
      R(WORLD_W / 2 + offset, 190, 2, 1, '#a3c9b3');
      R(WORLD_W / 2 + offset, 218, 2, 1, '#a3c9b3');
    }
  }

  // 5b. v0.3 敌情预告：右缘对应车道脉冲括号/箭头
  if (state.waveIntel) {
    const pulse = Math.floor(state.tick / 7) % 2 === 0;
    const lane = state.waveIntel.lane;
    const lanes: Array<Exclude<LanePreference, 'any'>> =
      lane === 'any' ? ['upper', 'center', 'lower'] : [lane];
    for (const item of lanes) {
      const [top, bottom] = laneRange(item);
      const cy = Math.round((top + bottom) / 2) - 1;
      const baseColor = state.waveIntel.adaptive ? p.snow : TACTICAL_TUNING.flankMarkColor;
      R(WORLD_W - 4, top, 2, bottom - top + 1, withAlpha(baseColor, pulse ? 0.72 : 0.32));
      R(WORLD_W - 10, cy - 1, 5, 3, withAlpha(baseColor, pulse ? 0.9 : 0.5));
      R(WORLD_W - 16, cy, 4, 1, withAlpha(baseColor, pulse ? 0.75 : 0.35));
      if (state.waveIntel.adaptive) {
        R(WORLD_W - 13, cy - 4, 2, 2, p.snow);
      }
    }
  }

  // 5c. v0.3 反攻目标：通讯干扰车四角括号 + 顶部菱形标记
  if (state.jammer) {
    const jx = Math.round(state.jammer.x);
    const jy = Math.round(state.jammer.y);
    const blink = Math.floor(state.tick / 9) % 2 === 0;
    const color = withAlpha(TACTICAL_TUNING.flankMarkColor, blink ? 0.95 : 0.55);
    const left = jx - 17;
    const right = jx + 16;
    const topY = jy - 24;
    const bottomY = jy + 3;
    R(left, topY, 5, 1, color);
    R(left, topY, 1, 5, color);
    R(right - 4, topY, 5, 1, color);
    R(right, topY, 1, 5, color);
    R(left, bottomY, 5, 1, color);
    R(left, bottomY - 4, 1, 5, color);
    R(right - 4, bottomY, 5, 1, color);
    R(right, bottomY - 4, 1, 5, color);
    R(jx - 1, topY - 6, 3, 2, color);
    R(jx - 2, topY - 4, 5, 1, color);
    R(jx - 1, topY - 3, 3, 1, color);
  }

  // 6. 可抢修路障（路障本体横跨三车道，破损后散落）
  const barricade = state.barricade;
  if (barricade) {
    const bx = Math.round(barricade.x);
    if (barricade.broken) {
      R(bx - 7, 198, 9, 4, '#202b3378');
      R(bx - 7, 196, 8, 3, '#6b5e53');
      R(bx + 2, 207, 8, 3, '#5c5047');
      R(bx - 4, 215, 8, 3, '#6b5e53');
      R(bx - 6, 196, 5, 1, p.snow);
    } else {
      for (let row = 0; row < 4; row++) {
        const y = 194 + row * 6;
        R(bx - 8, y + 3, 17, 2, '#202b3378');
        R(bx - 8, y, 17, 5, '#26323c');
        R(bx - 7, y + 1, 15, 3, row % 2 === 0 ? '#8d7d6b' : '#7c7062');
        R(bx - 6, y + 1, 12, 1, p.snow);
        R(bx - 7, y + 2, 2, 1, '#b3a48b');
      }
      const ratio = Math.max(0, barricade.hp / Math.max(1, barricade.maxHp));
      R(bx - 9, 190, 19, 3, '#26323c');
      R(bx - 8, 191, 17, 1, '#394446');
      R(bx - 8, 191, Math.round(17 * ratio), 1, ratio > 0.35 ? '#a3c9b3' : '#d69787');
      if (barricade.repairCd <= 0 && ratio < 1) {
        R(bx + 7, 187, 2, 2, state.tick % 20 < 10 ? '#a3c9b3' : '#6b7f74');
      }
    }
  }
}

/** L4 单位状态层：掩体盾徽、步坦连接光点、后撤箭头与切后准星 */
export function drawUnitTactics(
  ctx: CanvasRenderingContext2D,
  paletteIndex: number,
  state: TacticalGroundState
): void {
  const p = getPalette(paletteIndex);
  const { rect: R, crosshair } = pixelPen(ctx);
  const blink = Math.floor(state.tick / 9) % 2 === 0;

  for (const unit of state.units) {
    if (unit.hp <= 0) continue;
    if (unit.covered) {
      const color = unit.team === 'player' ? TACTICAL_TUNING.coverBadgeColor : p.mist;
      const bx = Math.round(unit.x) - 1;
      const by = Math.round(unit.y) - (unit.isTank ? 25 : 27);
      R(bx - 1, by - 1, 5, 5, withAlpha('#26323c', 0.48));
      R(bx, by, 3, 1, withAlpha(color, blink ? 0.95 : 0.6));
      R(bx, by + 1, 3, 1, withAlpha(color, blink ? 0.8 : 0.5));
      R(bx + 1, by + 2, 1, 1, withAlpha(color, blink ? 0.95 : 0.6));
    }
    if (unit.screened) {
      R(Math.round(unit.x) - 3, Math.round(unit.y) + 1, 1, 1, '#a3c9b3');
      R(Math.round(unit.x) - 1, Math.round(unit.y) + 2, 1, 1, withAlpha('#a3c9b3', 0.65));
    }
    if (unit.retreating) {
      const ax = Math.round(unit.x) - 9;
      const ay = Math.round(unit.y) - 15;
      const color = withAlpha(TACTICAL_TUNING.retreatArrowColor, blink ? 0.95 : 0.45);
      R(ax, ay, 5, 1, color);
      R(ax, ay - 1, 1, 3, color);
      R(ax + 1, ay - 1, 1, 3, color);
      R(ax + 2, ay, 1, 1, color);
    }
    if (unit.flankMarkTimer > 0) {
      const pulse = unit.flankMarkTimer / TACTICAL_TUNING.flankMarkSeconds;
      crosshair(unit.x, unit.y + 1, withAlpha(TACTICAL_TUNING.flankMarkColor, 0.25 + pulse * 0.7), true);
    }
  }
}

/** L5 迫击炮落点预警：0.6 秒内由大缩小的像素红圈 */
export function drawProjectileWarnings(
  ctx: CanvasRenderingContext2D,
  projectiles: readonly Projectile[],
  tick: number
): void {
  const { rect: R, pixelEllipse } = pixelPen(ctx);
  for (const projectile of projectiles) {
    if (projectile.life > FEEL_TUNING.mortarWarnSeconds) continue;
    const progress = 1 - Math.max(0, projectile.life) / FEEL_TUNING.mortarWarnSeconds;
    const color = projectile.team === 'player' ? '#ffd891' : '#d69287';
    // v0.3：危险区横向半径 = 真实 splash，覆盖整条公路带；内圈收束表示落地倒计时
    const rx = Math.max(8, projectile.splash);
    const bandY = 206;
    const breathe = Math.floor((tick + Math.round(projectile.targetX)) / 7) % 2 === 0;
    pixelEllipse(
      projectile.targetX,
      bandY,
      rx,
      12,
      withAlpha(color, breathe ? 0.5 : 0.28),
      true
    );
    const inner = Math.max(2, rx * (1 - progress * 0.75));
    pixelEllipse(projectile.targetX, bandY, inner, Math.max(2, inner * 0.26), color, false);
    R(projectile.targetX - 1, bandY, 3, 1, color);
    R(projectile.targetX, bandY - 1, 1, 3, color);
  }
}
