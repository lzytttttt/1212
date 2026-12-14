import type { GameState, Unit } from './types';
import {
  addExplosion,
  addFloatText,
  addShellCasing,
  pushSfx,
  stampCrater,
  stampTrack
} from './fx';
import { WORLD_W } from '../art/constants';

/** 公路主战场战斗解算（docs/v0.1/03_GAMEPLAY_DEPTH_DESIGN.md） */

export const ENEMY_BASE_X = WORLD_W - 28;
export const PLAYER_BASE_X = 28;
export const FORTIFY_RANGE_MULT = 1.1;
export const FORTIFY_DAMAGE_MULT = 0.85;
export const COVER_DAMAGE_MULT = 0.8;
export const TANK_SCREEN_MULT = 0.88;
export const FLANK_HOLD_LINE = WORLD_W * 0.34;

export function heroFor(state: GameState, team: 'player' | 'enemy'): Unit | null {
  return state.units.find((u) => u.isHero && u.team === team && u.hp > 0) ?? null;
}

function auraRange(state: GameState, u: Unit): number {
  const base = u.aura?.range ?? 0;
  return u.team === 'player' ? base * (1 + state.bonus.heroAuraBonus) : base;
}

export function inCover(state: GameState, u: Unit): boolean {
  if (u.lane !== 'upper') return false;
  return state.stage.coverZones.some((z) => u.x >= z.x && u.x <= z.x + z.w);
}

export function hasTankScreen(state: GameState, u: Unit): boolean {
  if (u.isTank) return false;
  return state.units.some(
    (o) =>
      o.team === u.team &&
      o.isTank &&
      o.hp > 0 &&
      o !== u &&
      o.x > u.x &&
      o.x - u.x <= 26 &&
      Math.abs(o.y - u.y) <= 6
  );
}

/** 软克制 + 掩体 + 盾阵 + 姿态的综合伤害倍率 */
export function damageMultiplier(
  state: GameState,
  attacker: Unit,
  target: Unit,
  ignoreCover = false
): number {
  let mult = attacker.def.counters?.[target.role] ?? 1;
  const mortar = attacker.isMortar || attacker.def.traits?.ignoresCover === true;

  if (!mortar && !attacker.isTank && target.coverReduction > 0) {
    mult *= 1 - target.coverReduction;
  }
  if (!mortar && !ignoreCover && inCover(state, target)) {
    mult *= COVER_DAMAGE_MULT;
  }
  if (target.team === 'player' && state.stance === 'fortify') {
    mult *= FORTIFY_DAMAGE_MULT;
  }
  if (!mortar && hasTankScreen(state, target)) {
    mult *= TANK_SCREEN_MULT;
  }
  return mult;
}

export function effectiveRange(state: GameState, u: Unit): number {
  const fortify = u.team === 'player' && state.stance === 'fortify' ? FORTIFY_RANGE_MULT : 1;
  return u.range * fortify;
}

/** 敌方二阶段（红温）通用处理，数据来自 UnitDef.traits */
export function enrageUnit(state: GameState, u: Unit): void {
  if (u.enraged || (!u.isBoss && !u.def.traits?.enrageAt)) return;
  u.enraged = true;
  u.phase2 = true;
  const traits = u.def.traits;
  u.dmg = Math.round(u.dmg * (traits?.enrageDmgMult ?? 1.3));
  u.fireRate *= traits?.enrageFireRateMult ?? 0.8;
  if (u.isBoss) {
    state.screenShake = Math.max(state.screenShake, 12);
    state.redFlash = Math.max(state.redFlash, 0.85);
  } else {
    state.redFlash = Math.max(state.redFlash, 0.4);
  }
}

function pickTarget(state: GameState, u: Unit, range: number): Unit | null {
  let best: Unit | null = null;
  let bestScore = Infinity;
  for (const o of state.units) {
    if (o.team === u.team || o.hp <= 0 || o.parachuting) continue;
    const d = Math.abs(o.x - u.x);
    if (d > range) continue;
    // 下车道机动兵种优先切后排炮兵 / 指挥单位
    const flank = u.lane === 'lower' && (o.role === 'artillery' || o.role === 'command');
    const score = flank ? d * 0.55 : d;
    if (score < bestScore) {
      bestScore = score;
      best = o;
    }
  }
  return best;
}

function attackSpeed(state: GameState, u: Unit): number {
  let mult = 1;
  if (u.team === 'player') {
    if (state.buffs.loyalTimer > 0) mult *= state.buffs.loyalAtk;
    if (state.buffs.moraleTimer > 0) mult *= state.buffs.moraleAtk;
    const hero = heroFor(state, 'player');
    if (hero && hero !== u && Math.abs(hero.x - u.x) <= auraRange(state, hero)) {
      mult *= (hero.aura?.atkMult ?? 1.22) + state.bonus.heroAuraBonus;
    }
  } else {
    mult *= state.enemyAttackMult;
  }
  // 搜查官压制：被减速的目标攻速同样下降
  if (u.slowTimer > 0) mult *= 0.78;
  return mult;
}

function fire(state: GameState, u: Unit, target: Unit | null, dt: number): void {
  void dt;
  const enemyBaseX = u.team === 'player' ? ENEMY_BASE_X : PLAYER_BASE_X;
  const tx = target ? target.x : enemyBaseX;
  const ty = target ? target.y : 207;
  const dmg = u.dmg;

  u.fireFlash = 0.12;
  u.recoilTimer = 0.12;
  if (u.isTank || u.isMortar) u.muzzleSmoke = 3;
  state.intensity = Math.min(8, state.intensity + 1);

  const dir = u.team === 'player' ? 1 : -1;

  if (u.isMortar) {
    pushSfx(state, 'cannon');
    state.projectiles.push({
      team: u.team,
      x: u.x,
      y: u.y - 12,
      vx: (tx - u.x) / 0.65,
      vy: -95,
      targetY: ty,
      gravity: 290,
      dmg,
      splash: u.splash,
      life: 0.65,
      bigCrater: false
    });
    return;
  }

  if (u.isTank) pushSfx(state, 'cannon');
  else {
    addShellCasing(state, u.x, u.y, dir);
    if (Math.random() < 0.35) pushSfx(state, 'gunshot');
  }

  if (target) {
    if (u.splash > 0) {
      addExplosion(state, target.x, target.y - 6, 9, '#cf8263');
      stampCrater(state, target.x, target.y, u.isJang);
      for (const o of state.units) {
        if (o.team === u.team || o.parachuting || o.hp <= 0) continue;
        if (Math.abs(o.x - target.x) > u.splash) continue;
        const amount = Math.max(1, Math.round(dmg * damageMultiplier(state, u, o)));
        o.hp -= amount;
        o.hitFlash = 0.14;
        if (Math.random() < 0.2) addFloatText(state, o.x, o.y - 16, `-${amount}`, '#d69789');
      }
    } else {
      const amount = Math.max(1, Math.round(dmg * damageMultiplier(state, u, target)));
      target.hp -= amount;
      target.hitFlash = 0.12;
      if (u.slowOnHit > 0) target.slowTimer = u.slowOnHit;
      if (Math.random() < 0.24) addFloatText(state, target.x, target.y - 16, `-${amount}`, '#d69789');
    }
  } else {
    addExplosion(state, enemyBaseX, 203, 5, '#f0c989');
    if (u.team === 'player') state.enemyBase.hp = Math.max(0, state.enemyBase.hp - dmg);
    else state.playerBase.hp = Math.max(0, state.playerBase.hp - dmg);
  }
}

function moveUnit(state: GameState, u: Unit, dt: number): void {
  const dir = u.team === 'player' ? 1 : -1;
  const retreating =
    u.team === 'player' && state.stance === 'retreat' && (u.hp < u.maxHp * 0.55 || u.isHero);

  if (retreating) {
    // 掩护后撤：重伤单位与指挥车缓慢撤回基地回血，满血前排断后
    if (u.x > PLAYER_BASE_X + 18) {
      u.x -= u.speed * 0.45 * dt;
      u.animTimer += dt;
      if (u.animTimer >= 0.18) {
        u.animTimer = 0;
        u.animFrame++;
      }
    } else {
      u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.018 * dt);
    }
    return;
  }

  let move = true;
  if (u.team === 'player' && state.stance === 'fortify' && u.x >= FLANK_HOLD_LINE) move = false;
  if (!move) return;

  let speedMult = u.slowTimer > 0 ? 0.55 : 1;
  if (u.team === 'player') {
    const hero = heroFor(state, 'player');
    if (hero && hero !== u && Math.abs(hero.x - u.x) <= auraRange(state, hero)) {
      speedMult *= hero.def.traits?.aura?.spdMult ?? 1.1;
    }
  }
  u.x += dir * u.speed * speedMult * dt;
  u.x = Math.max(18, Math.min(WORLD_W - 18, u.x));
  u.animTimer += dt;
  if (u.animTimer >= 0.18) {
    u.animTimer = 0;
    u.animFrame++;
  }
  if (u.isTank && Math.abs(u.x - u.lastTrackX) >= 4) {
    u.lastTrackX = u.x;
    stampTrack(state, u.x, u.y, u.isJang || u.isTank);
  }
}

export function updateCombat(state: GameState, dt: number): void {
  const step = dt;

  for (const u of state.units) {
    if (u.fireFlash > 0) u.fireFlash -= step;
    if (u.hitFlash > 0) u.hitFlash -= step;
    if (u.fireTimer > 0) u.fireTimer -= step;
    if (u.recoilTimer > 0) u.recoilTimer -= step;
    if (u.muzzleSmoke > 0 && state.tick % 3 === 0) u.muzzleSmoke--;
    if (u.saluteTimer > 0) {
      u.saluteTimer -= step;
      continue;
    }
    if (u.stunTimer > 0) {
      u.stunTimer -= step;
      continue;
    }
    if (u.slowTimer > 0) u.slowTimer -= step;

    if (u.parachuting) {
      u.y += 92 * step;
      if (u.y >= u.targetY) {
        u.y = u.targetY;
        u.parachuting = false;
        addExplosion(state, u.x, u.y, 6, '#f0eddc');
      }
      continue;
    }

    const enrageAt = u.def.traits?.enrageAt;
    if (enrageAt && !u.phase2 && u.hp > 0 && u.hp <= u.maxHp * enrageAt) {
      enrageUnit(state, u);
      addFloatText(state, u.x, u.y - 30, '红温暴走！', '#d69789');
    }

    const range = effectiveRange(state, u);
    const target = pickTarget(state, u, range);
    const enemyBaseX = u.team === 'player' ? ENEMY_BASE_X : PLAYER_BASE_X;
    const baseInRange = Math.abs(enemyBaseX - u.x) <= range;

    if (target || baseInRange) {
      if (u.fireTimer <= 0) {
        u.fireTimer = u.fireRate / Math.max(0.3, attackSpeed(state, u));
        fire(state, u, target, step);
      }
    } else {
      moveUnit(state, u, step);
    }
  }
}
