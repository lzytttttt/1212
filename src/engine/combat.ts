import type { BarricadeState, GameState, Unit } from './types';
import {
  addExplosion,
  addFloatText,
  addShellCasing,
  pushSfx,
  stampCrater,
  stampTrack,
  toast
} from './fx';
import { WORLD_W } from '../art/constants';
import {
  DEFENSE_TUNING,
  FEEL_TUNING,
  MORALE_TUNING,
  SYNERGY_TUNING,
  TACTICAL_TUNING
} from '../data/tuning';

/** 公路主战场战斗解算（docs/v0.1/03_GAMEPLAY_DEPTH_DESIGN.md + docs/v0.2/01） */

export const ENEMY_BASE_X = WORLD_W - 28;
export const PLAYER_BASE_X = 28;
export const FORTIFY_RANGE_MULT = 1.1;
export const FORTIFY_DAMAGE_MULT = 0.85;
export const COVER_DAMAGE_MULT = 0.8;
export const TANK_SCREEN_MULT = 0.88;
export const FLANK_HOLD_LINE = TACTICAL_TUNING.fortifyLineX;

export interface DamageContext {
  mult: number;
  counter: number;
  covered: boolean;
  tankScreen: boolean;
  fortified: boolean;
  shielded: boolean;
  mortar: boolean;
  ignoredCover: boolean;
  flank: boolean;
}

export function heroFor(state: GameState, team: 'player' | 'enemy'): Unit | null {
  return state.units.find((u) => u.isHero && u.team === team && u.hp > 0) ?? null;
}

function auraRange(state: GameState, u: Unit): number {
  const base = u.aura?.range ?? 0;
  return u.team === 'player' ? base * (1 + state.bonus.heroAuraBonus) : base;
}

export function tankScreenRange(state: GameState): number {
  return TACTICAL_TUNING.tankScreenBasePx + state.bonus.tankScreenRange;
}

/** v0.3：守城固守线贴近路障（barricade.x - 6），保证守军射程能覆盖攻障敌军；正传仍为 183.6 */
export function fortifyHoldX(state: GameState): number {
  if (state.stage.mode === 'defend' && state.stage.barricade) {
    return state.stage.barricade.x - 6;
  }
  return TACTICAL_TUNING.fortifyLineX;
}

export function inCover(state: GameState, u: Unit): boolean {
  if (u.lane !== 'upper') return false;
  return state.stage.coverZones.some((z) => u.x >= z.x && u.x <= z.x + z.w);
}

/** v0.3：坦克掩护只看前后 x 距离，不再依赖随机 y；同一函数供战斗、协同与渲染共用 */
export function tankScreensUnit(tank: Unit, other: Unit, range: number): boolean {
  if (tank === other || !tank.isTank || tank.hp <= 0) return false;
  if (other.isTank || other.team !== tank.team || other.hp <= 0) return false;
  const gap = Math.abs(tank.x - other.x);
  if (gap <= 0 || gap > range) return false;
  return tank.team === 'player' ? tank.x > other.x : tank.x < other.x;
}

export function hasTankScreen(state: GameState, u: Unit): boolean {
  if (u.isTank) return false;
  const range = tankScreenRange(state);
  return state.units.some((o) => tankScreensUnit(o, u, range));
}

/** v0.3：装甲 T2「步坦铁幕」——固守时固守线及后方友军视为处于掩体 */
export function hasFortifyFieldCover(state: GameState, u: Unit): boolean {
  return (
    u.team === 'player' &&
    state.stance === 'fortify' &&
    state.bonus.fortifyFieldCover &&
    u.x <= fortifyHoldX(state) + 4
  );
}

/** 软克制 + 掩体 + 盾阵 + 姿态 + 坦克掩护 + 切后排的综合伤害上下文 */
export function damageContext(
  state: GameState,
  attacker: Unit,
  target: Unit,
  ignoreCover = false
): DamageContext {
  const counter = attacker.def.counters?.[target.role] ?? 1;
  let mult = counter;
  const mortar = attacker.isMortar || attacker.def.traits?.ignoresCover === true;
  let shielded = false;
  let covered = false;
  let tankScreen = false;
  let fortified = false;
  let ignoredCover = false;
  let flank = false;

  if (!mortar && !attacker.isTank && target.coverReduction > 0) {
    mult *= 1 - target.coverReduction;
    shielded = true;
  }
  if (!mortar && !ignoreCover && inCover(state, target)) {
    mult *= COVER_DAMAGE_MULT;
    covered = true;
  }
  if (
    !mortar &&
    !ignoreCover &&
    !covered &&
    target.team === 'player' &&
    hasFortifyFieldCover(state, target)
  ) {
    mult *= COVER_DAMAGE_MULT;
    covered = true;
  }
  if (mortar && (inCover(state, target) || hasFortifyFieldCover(state, target))) ignoredCover = true;
  if (target.team === 'player' && state.stance === 'fortify') {
    mult *= Math.max(0.5, FORTIFY_DAMAGE_MULT - state.bonus.fortifyDamageBonus);
    fortified = true;
  }
  if (!mortar && !ignoreCover && hasTankScreen(state, target)) {
    mult *= TANK_SCREEN_MULT;
    tankScreen = true;
  }
  if (
    attacker.team === 'player' &&
    attacker.lane === 'lower' &&
    (target.role === 'artillery' || target.role === 'command') &&
    state.bonus.flankDmgMult > 1
  ) {
    mult *= state.bonus.flankDmgMult * TACTICAL_TUNING.flankDamageMult;
    flank = true;
  }

  return { mult, counter, covered, tankScreen, fortified, shielded, mortar, ignoredCover, flank };
}

export function damageMultiplier(
  state: GameState,
  attacker: Unit,
  target: Unit,
  ignoreCover = false
): number {
  return damageContext(state, attacker, target, ignoreCover).mult;
}

export function effectiveRange(state: GameState, u: Unit): number {
  const fortify =
    u.team === 'player' && state.stance === 'fortify'
      ? FORTIFY_RANGE_MULT + state.bonus.fortifyRangeBonus
      : 1;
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
      if (flank && o.flankMarkTimer <= 0) {
        o.flankMarkTimer = TACTICAL_TUNING.flankMarkSeconds;
      }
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
    // 步坦协同：步兵在坦克身后 2 秒后射速额外 +10%
    if (
      !u.isTank &&
      u.role !== 'artillery' &&
      u.screenTime >= SYNERGY_TUNING.infantryTankSeconds
    ) {
      mult *= SYNERGY_TUNING.infantryTankRateMult + state.bonus.synergyBonus;
    }
    // 炮兵校射：占领中场要害后装填时间 -15%
    if (u.role === 'artillery' && state.captureOwner === 'player') {
      mult *= 1 / SYNERGY_TUNING.artilleryCalibrationReloadMult;
    }
    // 军心动摇：后排单位攻速下降
    if (
      state.moralePenaltyTimer > 0 &&
      (u.role === 'artillery' || u.role === 'suppression' || u.role === 'command')
    ) {
      mult *= MORALE_TUNING.crisisPenaltyAtkMult;
    }
  } else {
    mult *= state.enemyAttackMult * state.mods.enemyAttackMult;
    if (state.counterWindow?.active) mult *= DEFENSE_TUNING.windowEnemyAttackMult;
  }
  // 搜查官压制：被减速的目标攻速同样下降
  if (u.slowTimer > 0) mult *= 0.78;
  return mult;
}

function addBlockSparks(state: GameState, x: number, y: number): void {
  for (let i = 0; i < 3; i++) {
    state.particles.push({
      x,
      y: y - 6,
      vx: (Math.random() - 0.5) * 46,
      vy: -12 - Math.random() * 22,
      color: i === 0 ? '#f2eddc' : '#a9b8b5',
      size: 1,
      life: 0.18 + Math.random() * 0.16
    });
  }
}

function reportDamage(
  state: GameState,
  target: Unit,
  amount: number,
  ctx: DamageContext
): void {
  const mitigated = ctx.covered || ctx.tankScreen || ctx.fortified || ctx.shielded;
  if (mitigated) {
    addBlockSparks(state, target.x, target.y);
    if (Math.random() < 0.7) {
      addFloatText(
        state,
        target.x,
        target.y - 16,
        `-${amount} 格挡`,
        '#a9b8b5',
        'mitigated'
      );
    }
    if (Math.random() < 0.4) pushSfx(state, 'block');
    return;
  }
  if (ctx.ignoredCover || ctx.counter >= 1.3 || ctx.flank) {
    addFloatText(
      state,
      target.x,
      target.y - 18,
      ctx.ignoredCover ? `-${amount} 破掩体` : `-${amount}`,
      '#f4a572',
      'crit'
    );
    return;
  }
  if (ctx.counter > 1.05 && Math.random() < 0.6) {
    addFloatText(state, target.x, target.y - 17, `-${amount}`, '#ffd891', 'emphasis');
    return;
  }
  if (Math.random() < 0.24) {
    addFloatText(state, target.x, target.y - 16, `-${amount}`, '#d69789', 'normal');
  }
}

function fire(
  state: GameState,
  u: Unit,
  target: Unit | null,
  barricadeTarget: BarricadeState | null
): void {
  const enemyBaseX = u.team === 'player' ? ENEMY_BASE_X : PLAYER_BASE_X;
  const tx = target ? target.x : barricadeTarget ? barricadeTargetHpX(state) : enemyBaseX;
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
      targetX: tx,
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
        const ctx = damageContext(state, u, o);
        const amount = Math.max(1, Math.round(dmg * ctx.mult));
        o.hp -= amount;
        o.hitFlash = 0.14;
        reportDamage(state, o, amount, ctx);
      }
    } else {
      const ctx = damageContext(state, u, target);
      const amount = Math.max(1, Math.round(dmg * ctx.mult));
      target.hp -= amount;
      target.hitFlash = 0.12;
      if (u.slowOnHit > 0) target.slowTimer = u.slowOnHit;
      reportDamage(state, target, amount, ctx);
    }
    return;
  }

  if (barricadeTarget && !barricadeTarget.broken) {
    barricadeTarget.hp = Math.max(0, barricadeTarget.hp - dmg);
    barricadeTarget.lastHitTimer = DEFENSE_TUNING.repairUnderFireSeconds;
    addBlockSparks(state, barricadeTargetX(state), 198);
    if (Math.random() < 0.3) addFloatText(state, barricadeTargetX(state), 190, `-${dmg}`, '#d69789');
    if (barricadeTarget.hp <= 0) {
      barricadeTarget.broken = true;
      addExplosion(state, barricadeTargetX(state), CURB_HIT_Y, 22, '#cf8263');
      state.screenShake = Math.max(state.screenShake, 6);
      state.hitstop = Math.max(state.hitstop, FEEL_TUNING.hitstopArtillery);
      toast(state, '公路路障被摧毁！敌军长驱直入！');
      pushSfx(state, 'cannon');
    }
    return;
  }

  addExplosion(state, enemyBaseX, 203, 5, '#f0c989');
  if (u.team === 'player') state.enemyBase.hp = Math.max(0, state.enemyBase.hp - dmg);
  else state.playerBase.hp = Math.max(0, state.playerBase.hp - dmg);
}

const CURB_HIT_Y = 198;

function barricadeTargetX(state: GameState): number {
  return state.stage.barricade?.x ?? WORLD_W * 0.5;
}

function barricadeTargetHpX(state: GameState): number {
  return barricadeTargetX(state);
}

function moveUnit(state: GameState, u: Unit, dt: number): void {
  const dir = u.team === 'player' ? 1 : -1;
  const retreating =
    u.team === 'player' && state.stance === 'retreat' && (u.hp < u.maxHp * 0.55 || u.isHero);

  if (retreating) {
    u.retreating = true;
    // 掩护后撤：重伤单位与指挥车缓慢撤回基地回血，满血前排断后
    if (u.x > PLAYER_BASE_X + 18) {
      u.x -= u.speed * 0.45 * dt;
      u.animTimer += dt;
      if (u.animTimer >= 0.18) {
        u.animTimer = 0;
        u.animFrame++;
      }
    } else {
      const heal = u.maxHp * TACTICAL_TUNING.retreatHealPerSecond * dt;
      u.hp = Math.min(u.maxHp, u.hp + heal);
      u.retreatHealTimer -= dt;
      if (u.retreatHealTimer <= 0) {
        u.retreatHealTimer = TACTICAL_TUNING.retreatHealInterval;
        addFloatText(
          state,
          u.x,
          u.y - 20,
          `+${Math.max(1, Math.round(u.maxHp * TACTICAL_TUNING.retreatHealPerSecond * TACTICAL_TUNING.retreatHealInterval))}`,
          '#a3c9b3',
          'heal'
        );
      }
    }
    return;
  }
  u.retreating = false;

  let move = true;
  if (u.team === 'player' && state.stance === 'fortify' && u.x >= fortifyHoldX(state)) move = false;
  if (!move) return;

  let speedMult = u.slowTimer > 0 ? 0.55 : 1;
  if (u.team === 'player') {
    if (state.morale >= MORALE_TUNING.highThreshold) speedMult *= MORALE_TUNING.highSpeedMult;
    const hero = heroFor(state, 'player');
    if (hero && hero !== u && Math.abs(hero.x - u.x) <= auraRange(state, hero)) {
      speedMult *= hero.def.traits?.aura?.spdMult ?? 1.1;
    }
  }
  const step = dir * u.speed * speedMult * dt;
  let nextX = u.x + step;
  if (u.team === 'enemy' && state.barricade && !state.barricade.broken) {
    const line = state.stage.barricade ? state.stage.barricade.x + 12 : -Infinity;
    nextX = Math.max(nextX, line);
  }
  u.x = Math.max(18, Math.min(WORLD_W - 18, nextX));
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

function updateSynergy(state: GameState, dt: number): void {
  for (const u of state.units) {
    if (u.hp <= 0 || u.parachuting) continue;
    if (u.team !== 'player' || u.isTank || u.role === 'artillery' || u.retreating) {
      u.screenTime = 0;
      continue;
    }
    u.screenTime = hasTankScreen(state, u) ? u.screenTime + dt : 0;
  }

  for (const tank of state.units) {
    if (tank.team !== 'player' || !tank.isTank || tank.hp <= 0 || tank.hp >= tank.maxHp) continue;
    const range = tankScreenRange(state);
    const screened = state.units.some(
      (u) =>
        u.team === 'player' &&
        !u.isTank &&
        u.role !== 'artillery' &&
        tankScreensUnit(tank, u, range)
    );
    if (!screened) continue;
    const regen = (SYNERGY_TUNING.tankRegenPerSecond + state.bonus.tankRegen) * dt;
    tank.hp = Math.min(tank.maxHp, tank.hp + regen);
    if (state.tick % 120 === 0) {
      addFloatText(state, tank.x, tank.y - 30, `+${Math.round(regen * 120)}`, '#a3c9b3', 'heal');
    }
  }
}

export function updateCombat(state: GameState, dt: number): void {
  const step = dt;

  for (const u of state.units) {
    if (u.flankMarkTimer > 0) u.flankMarkTimer = Math.max(0, u.flankMarkTimer - step);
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

    // v0.3：后撤姿态下重伤单位/英雄优先脱离交火；抵达基地后可回血并自卫射击
    const wantsRetreat =
      u.team === 'player' && state.stance === 'retreat' && (u.hp < u.maxHp * 0.55 || u.isHero);
    if (wantsRetreat) {
      moveUnit(state, u, step);
      if (u.x <= PLAYER_BASE_X + 18) {
        const range = effectiveRange(state, u);
        const target = pickTarget(state, u, range);
        if (target && u.fireTimer <= 0) {
          u.fireTimer = u.fireRate / Math.max(0.3, attackSpeed(state, u));
          fire(state, u, target, null);
        }
      }
      continue;
    }

    const range = effectiveRange(state, u);
    const target = pickTarget(state, u, range);
    const enemyBaseX = u.team === 'player' ? ENEMY_BASE_X : PLAYER_BASE_X;
    const baseInRange = Math.abs(enemyBaseX - u.x) <= range;
    // v0.3：攻障敌军需逼近到路障附近（不再在最大射程外提前停步），让守军固守线可以还击
    const barricade =
      u.team === 'enemy' &&
      state.barricade &&
      !state.barricade.broken &&
      Math.abs(u.x - barricadeTargetX(state)) <= Math.max(24, u.range * 0.8)
        ? state.barricade
        : null;

    if (target || baseInRange || barricade) {
      if (u.fireTimer <= 0) {
        u.fireTimer = u.fireRate / Math.max(0.3, attackSpeed(state, u));
        fire(state, u, target, barricade);
      }
    } else {
      moveUnit(state, u, step);
    }
  }

  updateSynergy(state, step);

  if (
    state.tutorial.enabled &&
    !state.tutorial.coverShown &&
    state.units.some((u) => u.team === 'player' && u.hp > 0 && inCover(state, u))
  ) {
    state.tutorial.coverShown = true;
    toast(state, '上道掩体：受到伤害 -20%，但迫击炮无视掩体。');
  }
}
