import { ROAD_LANES, WORLD_H, WORLD_W } from '../art/constants';
import type {
  BonusState,
  CampaignMode,
  LanePreference,
  PolicyDef,
  SkillDef,
  SkillId,
  StageDef,
  TelegramEffect,
  UnitDef
} from '../data/schemas';
import { TELEGRAM_EVENTS, TELEGRAM_TIME_LIMIT } from '../data/events';
import type { Roster } from '../data/units';
import { createDirectorState, updateDirector, type DirectorApi } from './director';
import { updateAi } from './aiController';
import { enrageUnit, updateCombat } from './combat';
import {
  addExplosion,
  addFloatText,
  pushSfx,
  pushStrike,
  speak,
  spawnPapers,
  stampCrater,
  toast
} from './fx';
import type { GameState, RunStats, SimNotice, Unit } from './types';

const MAX_PLAYER_FIELD_UNITS = 16;
const MAX_ENEMY_FIELD_UNITS = 18;

export interface BattleOptions {
  stage: StageDef;
  stageIndex: number;
  mode: CampaignMode;
  roster: Roster;
  bonus: BonusState;
  totalTime: number;
  totalLosses: number;
  totalKills: number;
}

export function unitCost(def: UnitDef, bonus: BonusState): number {
  let cost = def.cost ?? 0;
  if (def.isHero || def.maxActive === 1) cost = Math.max(120, cost - bonus.heroCostReduce);
  if (def.traits?.airdrop) cost = Math.max(35, cost - bonus.airborneCostReduce);
  return cost;
}

export function skillCooldown(def: SkillDef, bonus: BonusState): number {
  let cd = def.cooldown;
  if (def.id === 'q') cd -= bonus.qCdReduce;
  if (def.id === 'r') cd -= bonus.rCdReduce;
  return Math.max(def.cooldown * 0.4, cd * bonus.skillCdMult);
}

function laneYFor(def: UnitDef, isTank: boolean): number {
  const lane: LanePreference = isTank
    ? 'center'
    : def.lane === 'any'
      ? (['upper', 'center', 'lower'] as const)[Math.floor(Math.random() * 3)]
      : def.lane;
  const [min, max] = ROAD_LANES[lane];
  return min + Math.random() * (max - min);
}

export class Battle {
  readonly state: GameState;
  readonly roster: Roster;
  readonly stage: StageDef;
  readonly skills: readonly SkillDef[];
  private uidSeq = 0;

  constructor(options: BattleOptions) {
    const { stage, roster, bonus, mode } = options;
    this.roster = roster;
    this.stage = stage;
    this.skills = roster.skills;
    const stats: RunStats = {
      playerLosses: 0,
      enemyKills: 0,
      totalLosses: options.totalLosses,
      totalKills: options.totalKills
    };
    this.state = {
      mode,
      stage,
      stageIndex: options.stageIndex,
      tick: 0,
      running: false,
      paused: false,
      phase: 'battle',
      time: options.totalTime,
      stageTime: 0,
      speedMult: 1,
      stance: 'charge',
      resource: 155,
      maxResource: 600,
      playerBase: { name: stage.playerBaseName, hp: stage.playerBaseHp, maxHp: stage.playerBaseHp },
      enemyBase: { name: stage.enemyBase.name, hp: stage.enemyBase.hp, maxHp: stage.enemyBase.hp },
      leftBarricadeBroken: false,
      rightBarricadeBroken: false,
      captureVal: 0,
      captureOwner: 'neutral',
      units: [],
      projectiles: [],
      particles: [],
      shells: [],
      wrecks: [],
      floatTexts: [],
      flares: [],
      papers: [],
      strikes: [],
      weather: [],
      unitCooldowns: Object.fromEntries(roster.playerOrder.map((id) => [id, 0])),
      skillCooldowns: { q: 0, w: 0, e: 0, r: 0 },
      buffs: {
        phoneWave: 0,
        loyalTimer: 0,
        loyalAtk: 1,
        banner: 0,
        moraleTimer: 0,
        moraleAtk: 1,
        spotlightX: -1,
        spotlightTimer: 0,
        convoy: 0
      },
      bonus,
      director: createDirectorState(),
      screenShake: 0,
      redFlash: 0,
      hitstop: 0,
      enemyFireSlowTimer: 0,
      enemyAttackMult: 1,
      incomePenaltyTimer: 0,
      incomePenaltyMult: 1,
      enemySpawnRate: 1,
      enemySpawnTimer: 1.9,
      bossQuoteTimer: 4,
      ministerX: -40,
      heliX: 560,
      telegram: null,
      telegramTriggers: 0,
      telegramUsed: new Set<string>(),
      delayedPayouts: [],
      bossEnraged: false,
      stats,
      notices: [],
      sfxQueue: [],
      decalOps: [],
      intensity: 0
    };

    for (let i = 0; i < 80; i++) {
      this.state.weather.push({
        x: Math.random() * WORLD_W,
        y: Math.random() * WORLD_H,
        vx: -6 - Math.random() * 14,
        vy: 14 + Math.random() * 26,
        size: Math.random() > 0.7 ? 2 : 1
      });
    }

    for (const start of stage.startingUnits ?? []) {
      const def = roster.playerUnits[start.unitId];
      if (def) this.spawnUnit(def, start.x);
    }
  }

  /** 剧情对话结束后调用 */
  begin(): void {
    this.state.running = true;
    speak(this.state, 'left', this.state.mode === 'coup' ? '沿着公路推进，拿下汉城！' : '死守阵地，绝不后退！');
    const quote = this.stage.bossQuotes[0];
    if (quote) speak(this.state, 'right', quote);
  }

  setStance(stance: GameState['stance']): void {
    this.state.stance = stance;
    pushSfx(this.state, 'click');
  }

  toggleSpeed(): number {
    this.state.speedMult = this.state.speedMult === 1 ? 2 : 1;
    pushSfx(this.state, 'click');
    return this.state.speedMult;
  }

  togglePause(): boolean {
    if (!this.state.running) return this.state.paused;
    this.state.paused = !this.state.paused;
    pushSfx(this.state, 'click');
    return this.state.paused;
  }

  applyPolicy(policy: PolicyDef): void {
    policy.apply(this.state.bonus);
  }

  deploy(unitId: string, free = false): boolean {
    const state = this.state;
    if (!free && (!state.running || state.paused || state.phase !== 'battle')) return false;
    const def = this.roster.playerUnits[unitId];
    if (!def) return false;
    if (
      !free &&
      state.units.filter((u) => u.team === 'player' && u.hp > 0).length >= MAX_PLAYER_FIELD_UNITS
    ) {
      toast(state, `公路战场容纳已达上限（${MAX_PLAYER_FIELD_UNITS}），先让前线消化！`);
      return false;
    }

    if (def.maxActive !== undefined) {
      const active = state.units.filter((u) => u.team === 'player' && u.def.id === def.id).length;
      if (active >= def.maxActive) {
        toast(state, `${def.name} 场上只能存在 ${def.maxActive} 个！`);
        return false;
      }
    }

    const cost = unitCost(def, state.bonus);
    if (!free) {
      if ((state.unitCooldowns[unitId] ?? 0) > 0) return false;
      if (state.resource < cost) {
        toast(state, '政治资金不足！');
        return false;
      }
      state.resource -= cost;
      const captureSpeed =
        state.captureOwner === 'player' ? 1 - this.stage.objective.cdSpeedBonus : 1;
      state.unitCooldowns[unitId] =
        (def.cooldown ?? 1) * state.bonus.cdMult * Math.max(0.5, captureSpeed);
      pushSfx(state, 'click');
    }

    const unit = this.spawnUnit(def);
    if (def.maxActive === 1 && def.isHero) {
      pushSfx(state, 'cheer');
      speak(state, 'left', this.state.mode === 'coup' ? '本司令亲自督战，全军忠！诚！' : '粉碎叛军号，随我出击！');
      addFloatText(state, unit.x, unit.y - 26, '★ 指挥车登场 ★', '#ffe5b4');
    } else if (Math.random() < 0.55 && def.shouts && def.shouts.length > 0) {
      addFloatText(
        state,
        unit.x,
        unit.parachuting ? 48 : unit.y - 20,
        def.shouts[Math.floor(Math.random() * def.shouts.length)],
        '#ffd191'
      );
    }
    return true;
  }

  castSkill(id: SkillId): boolean {
    const state = this.state;
    if (!state.running || state.paused || state.phase !== 'battle') return false;
    if (state.skillCooldowns[id] > 0) return false;
    const def = this.skills.find((skill) => skill.id === id);
    if (!def) return false;
    state.skillCooldowns[id] = skillCooldown(def, state.bonus);
    this.playCutIn(def);
    if (def.shout) speak(state, 'left', def.shout);

    if (def.effect === 'phoneStun') {
      const params = def.params;
      state.buffs.phoneWave = params.waveSeconds;
      state.resource = Math.min(state.maxResource, state.resource + params.money + state.bonus.qMoneyBonus);
      pushSfx(state, 'phoneRing');
      for (const u of state.units) {
        if (u.team !== 'enemy' || u.hp <= 0) continue;
        u.stunTimer = Math.max(u.stunTimer, u.isBoss ? params.stun * params.bossStunRatio : params.stun);
        addFloatText(state, u.x, u.y - 22, '电话：接电话懵逼', '#99c7ad');
      }
      return true;
    }

    if (def.effect === 'loyalCheer') {
      const params = def.params;
      pushSfx(state, 'cheer');
      state.buffs.loyalTimer = params.duration;
      state.buffs.loyalAtk = params.atkMult;
      state.buffs.banner = params.banner;
      for (const u of state.units) {
        if (u.team !== 'player' || u.hp <= 0) continue;
        u.hp = Math.min(u.maxHp, u.hp + Math.round(u.maxHp * params.healRatio));
        if (!u.isTank && !u.parachuting) u.saluteTimer = params.salute;
        addFloatText(state, u.x, u.y - 22, '忠！诚！', '#fff4d1');
      }
      return true;
    }

    if (def.effect === 'subpoena') {
      const params = def.params;
      pushSfx(state, 'subpoena');
      const enemies = state.units.filter((u) => u.team === 'enemy' && u.hp > 0);
      enemies.sort((a, b) => (b.maxHp - a.maxHp) * 0.5 + (a.x - b.x));
      const target = enemies[0] ?? null;
      const tx = target ? target.x : WORLD_W * 0.6;
      const ty = target ? target.y : 207;
      state.buffs.spotlightX = tx;
      state.buffs.spotlightTimer = params.spotlight;
      state.screenShake = 10;
      state.hitstop = 0.035;
      addExplosion(state, tx, ty - 6, 20, '#cf8263');
      stampCrater(state, tx, ty, true);
      spawnPapers(state, tx, ty - 20, 8);
      addFloatText(state, tx, ty - 34, '传票：西冰库传票！', '#fff4d1');
      for (const u of state.units) {
        if (u.team !== 'enemy' || u.hp <= 0) continue;
        if (Math.abs(u.x - tx) > params.radius) continue;
        u.hp -= params.damage;
        u.hitFlash = 0.28;
        u.slowTimer = Math.max(u.slowTimer, params.enemySlow);
        u.x = Math.min(WORLD_W - 42, u.x + (u.isBoss ? params.bossKnockback : params.knockback));
        addFloatText(state, u.x, u.y - 16, `-${params.damage}`, '#d69789');
      }
      return true;
    }

    const params = def.params;
    pushSfx(state, 'cheer');
    state.buffs.convoy = params.convoy;
    toast(state, '白马越界增援！精锐出击并发动斜向炮火覆盖！');
    for (const unitId of params.units) this.deploy(unitId, true);
    const strikes = params.strikes;
    for (let i = 0; i < strikes.count; i++) {
      const tx = WORLD_W * strikes.startRatio + i * strikes.stepX;
      const ty = Math.min(218, strikes.y + i * Math.max(1, Math.round(strikes.laneJitter / 2)));
      pushStrike(state, tx, ty, strikes.delay + i * strikes.delayStep, strikes.dmg, strikes.splash, 'player', true);
    }
    return true;
  }

  answerTelegram(choice: 'A' | 'B'): boolean {
    const state = this.state;
    const telegram = state.telegram;
    if (!telegram) return false;
    const choiceDef = telegram.def.choices.find((c) => c.key === choice);
    if (!choiceDef) return false;
    const cost = choiceDef.cost ?? 0;
    if (state.resource < cost) {
      toast(state, `政治资金不足 ${cost}！`);
      return false;
    }
    state.resource -= cost;
    for (const effect of choiceDef.effects) this.applyTelegramEffect(effect);
    state.telegramUsed.add(telegram.def.id);
    state.telegram = null;
    return true;
  }

  update(realDt: number): void {
    const state = this.state;
    state.tick++;
    if (!state.running || state.paused || state.phase !== 'battle') return;

    updateDirector(state, realDt, this.directorApi);

    if (state.hitstop > 0) {
      state.hitstop = Math.max(0, state.hitstop - realDt);
      return;
    }

    const cinema = state.director.cinema;
    const slow = cinema.slowTimer > 0 ? cinema.slowScale : 1;
    const step = realDt * state.speedMult * slow;
    state.time += step;
    state.stageTime += step;

    // 冷却与 Buff 计时
    for (const key of Object.keys(state.unitCooldowns)) {
      if (state.unitCooldowns[key] > 0) {
        state.unitCooldowns[key] = Math.max(0, state.unitCooldowns[key] - step);
      }
    }
    for (const key of ['q', 'w', 'e', 'r'] as SkillId[]) {
      if (state.skillCooldowns[key] > 0) {
        state.skillCooldowns[key] = Math.max(0, state.skillCooldowns[key] - step);
      }
    }
    const buffs = state.buffs;
    buffs.phoneWave = Math.max(0, buffs.phoneWave - step);
    buffs.loyalTimer = Math.max(0, buffs.loyalTimer - step);
    buffs.banner = Math.max(0, buffs.banner - step);
    buffs.moraleTimer = Math.max(0, buffs.moraleTimer - step);
    buffs.spotlightTimer = Math.max(0, buffs.spotlightTimer - step);
    buffs.convoy = Math.max(0, buffs.convoy - step);

    state.screenShake = Math.max(0, state.screenShake - step * 24);
    state.redFlash = Math.max(0, state.redFlash - step * 2);
    state.enemyFireSlowTimer = Math.max(0, state.enemyFireSlowTimer - step);
    if (state.enemyFireSlowTimer <= 0) state.enemyAttackMult = 1;
    state.incomePenaltyTimer = Math.max(0, state.incomePenaltyTimer - step);
    if (state.incomePenaltyTimer <= 0) state.incomePenaltyMult = 1;

    // 急电倒计时
    if (state.telegram) {
      state.telegram.timer -= step;
      if (state.telegram.timer <= 0) {
        state.telegram = null;
        toast(state, '急电逾期未复，参谋部自行处置。');
      }
    }

    // 急电触发：45 秒或敌方基地 60%；95 秒或 35%
    if (!state.telegram && state.telegramTriggers < 2) {
      const first = state.telegramTriggers === 0;
      const timeReady = state.stageTime >= (first ? 45 : 95);
      const ratio = state.enemyBase.hp / state.enemyBase.maxHp;
      const hpReady = state.stage.mode === 'assault' && ratio <= (first ? 0.6 : 0.35);
      if (timeReady || hpReady) {
        state.telegramTriggers++;
        this.openTelegram();
      }
    }

    // 政治资金
    const penalty = state.incomePenaltyMult;
    const baseInc = 14 * state.bonus.incomeMult * penalty;
    const capBonus = (state.captureOwner === 'player' ? this.stage.objective.incomeBonus : 0) * penalty;
    state.resource = Math.min(state.maxResource, state.resource + (baseInc + capBonus) * step);

    updateAi(state, step, {
      spawnEnemy: (unitId) => this.spawnEnemy(unitId),
      speak: (side, text) => speak(state, side, text),
      toast: (text) => toast(state, text)
    });

    this.updateCapture(step);
    updateCombat(state, step);
    this.updateProjectiles(step);
    this.updateStrikes(step);
    this.updateParticles(step);
    this.cleanupDead();

    // 残骸冒烟 / 敌方基地起火
    for (const wreck of state.wrecks) {
      if (state.tick % 14 === 0) {
        state.particles.push({
          x: wreck.x + (Math.random() * 6 - 3),
          y: wreck.y - 6,
          vx: -4,
          vy: -14,
          color: '#3b424c',
          size: 2,
          life: 0.55
        });
      }
    }
    if (state.enemyBase.hp < state.enemyBase.maxHp * 0.5 && state.tick % 6 === 0) {
      state.particles.push({
        x: WORLD_W - 24 + Math.random() * 14,
        y: 182,
        vx: -6,
        vy: -22,
        color: '#cf8263',
        size: 2,
        life: 0.45
      });
    }

    for (let i = state.delayedPayouts.length - 1; i >= 0; i--) {
      const payout = state.delayedPayouts[i];
      payout.timer -= step;
      if (payout.timer <= 0) {
        state.resource = Math.min(state.maxResource, state.resource + payout.amount);
        toast(state, `特别预算 +${payout.amount} 政治资金到账！`);
        pushSfx(state, 'cheer');
        state.delayedPayouts.splice(i, 1);
      }
    }

    state.intensity = Math.max(0, state.intensity - step * 0.6);

    this.checkOutcome();
  }

  private get directorApi(): DirectorApi {
    return {
      spawnUnit: (unitId, x, count = 1) => {
        for (let i = 0; i < count; i++) {
          const enemy = this.roster.enemyUnits[unitId];
          if (enemy) {
            this.spawnUnit(enemy, x === undefined ? undefined : x + i * 10);
            continue;
          }
          const player = this.roster.playerUnits[unitId];
          if (player) this.spawnUnit(player, x === undefined ? undefined : x + i * 10);
        }
      },
      breakBarricade: (side) => {
        if (side === 'right') this.state.rightBarricadeBroken = true;
        else this.state.leftBarricadeBroken = true;
      },
      speak: (side, text) => speak(this.state, side, text),
      warning: (text) => this.state.notices.push({ kind: 'warning', text }),
      enrageBosses: () => {
        this.state.bossEnraged = true;
        for (const u of this.state.units) {
          if (u.team === 'enemy' && u.isBoss && u.hp > 0) enrageUnit(this.state, u);
        }
      }
    };
  }

  private playCutIn(def: SkillDef): void {
    if (!def.cutIn) return;
    const duration = def.cutIn.duration ?? 1.25;
    this.state.director.cutIn = {
      side: def.cutIn.side,
      portrait: def.cutIn.portrait,
      title: def.cutIn.title,
      text: def.cutIn.text,
      timer: duration,
      maxTimer: duration,
      phone: def.cutIn.phone ?? false
    };
  }

  private spawnUnit(def: UnitDef, xOverride?: number): Unit {
    const state = this.state;
    const isTank = def.isTank === true;
    const isMortar = def.isMortar === true || def.traits?.mortarArc === true;
    const airdrop = def.traits?.airdrop === true;
    const targetY = laneYFor(def, isTank);
    const lane: LanePreference = isTank ? 'center' : def.lane;

    let x = xOverride;
    if (x === undefined) {
      if (def.team === 'player') {
        x = airdrop ? 190 + Math.random() * 80 : 40 + Math.random() * 8;
      } else {
        x = airdrop ? WORLD_W - 270 + Math.random() * 80 : WORLD_W - 44 + (Math.random() * 6 - 3);
      }
    }

    let hp = def.stats.hp;
    if (def.team === 'player') {
      if (def.traits?.airdrop || def.role === 'assault') hp = Math.round(hp * state.bonus.airborneHpMult);
      if (isTank && def.role === 'armor') hp = Math.round(hp * state.bonus.tankHpMult);
    }
    let dmg = def.stats.dmg;
    if (def.team === 'player' && (def.role === 'artillery' || def.role === 'assault')) {
      dmg = Math.round(dmg * state.bonus.eliteDmgMult);
    }
    const speed = def.stats.speed * (def.team === 'enemy' ? state.bonus.enemySlowMult : 1);

    const unit: Unit = {
      uid: ++this.uidSeq,
      team: def.team,
      def,
      spriteKey: def.spriteKey,
      x,
      y: airdrop ? 22 : targetY,
      targetY,
      lane,
      hp,
      maxHp: hp,
      dmg,
      range: def.stats.range,
      speed,
      fireRate: def.stats.fireRate,
      fireTimer: 0,
      splash: def.stats.splash,
      armorClass: def.stats.armorClass,
      role: def.role,
      isTank,
      isMortar,
      isHero: def.isHero === true,
      isBoss: def.isBoss === true,
      isJang: def.isJang === true,
      phase2: false,
      enraged: false,
      slowOnHit: def.traits?.slowOnHit ?? 0,
      coverReduction: def.traits?.coverReduction ?? 0,
      ignoresCover: def.traits?.ignoresCover === true || def.traits?.mortarArc === true,
      aura: def.traits?.aura ?? null,
      animTimer: 0,
      animFrame: 0,
      fireFlash: 0,
      hitFlash: 0,
      stunTimer: 0,
      slowTimer: 0,
      saluteTimer: 0,
      recoilTimer: 0,
      muzzleSmoke: 0,
      parachuting: airdrop,
      lastTrackX: x,
      reward: def.reward ?? 12
    };

    state.units.push(unit);
    if (unit.isBoss) {
      state.screenShake = 10;
      addFloatText(state, unit.x - 16, unit.y - 30, `${def.name} 出击！`, '#d69789');
      if (state.bossEnraged) enrageUnit(state, unit);
    }
    return unit;
  }

  private spawnEnemy(unitId: string): Unit | null {
    if (
      this.state.units.filter((u) => u.team === 'enemy' && u.hp > 0).length >= MAX_ENEMY_FIELD_UNITS
    ) {
      return null;
    }
    const def = this.roster.enemyUnits[unitId];
    if (!def) return null;
    return this.spawnUnit(def);
  }

  private updateCapture(step: number): void {
    const state = this.state;
    const capX = WORLD_W * 0.5;
    let pNear = 0;
    let eNear = 0;
    for (const u of state.units) {
      if (u.parachuting || u.hp <= 0) continue;
      if (Math.abs(u.x - capX) < 42) {
        if (u.team === 'player') pNear++;
        else eNear++;
      }
    }
    if (pNear > eNear) {
      const prev = state.captureOwner;
      state.captureVal = Math.min(
        100,
        state.captureVal + (16 + pNear * 4) * state.bonus.captureSpeedMult * step
      );
      if (state.captureVal >= 100 && prev !== 'player') {
        state.captureOwner = 'player';
        pushSfx(state, 'capture');
        addFloatText(state, capX, 150, `${this.stage.objective.name} 已接管`, '#99c7ad');
        toast(state, `${this.stage.objective.name} 已接管，政治资金 +${this.stage.objective.incomeBonus}/s！`);
      }
    } else if (eNear > pNear) {
      const prev = state.captureOwner;
      state.captureVal = Math.max(-100, state.captureVal - (16 + eNear * 4) * step);
      if (state.captureVal <= -100 && prev !== 'enemy') {
        state.captureOwner = 'enemy';
        addFloatText(state, capX, 150, `${this.stage.objective.name} 失守!`, '#d69789');
      }
    }
  }

  private updateProjectiles(step: number): void {
    const state = this.state;
    for (let i = state.projectiles.length - 1; i >= 0; i--) {
      const p = state.projectiles[i];
      p.x += p.vx * step;
      p.y += p.vy * step;
      p.vy += p.gravity * step;
      p.life -= step;
      if (Math.random() < 0.7) {
        state.particles.push({
          x: p.x,
          y: p.y,
          vx: 0,
          vy: -4,
          color: '#cf8263',
          size: 2,
          life: 0.22
        });
      }
      if (p.life <= 0 || p.y >= p.targetY) {
        pushSfx(state, 'cannon');
        addExplosion(state, p.x, p.targetY - 4, 12, '#cf8263');
        stampCrater(state, p.x, p.targetY, p.bigCrater);
        for (const o of state.units) {
          if (o.team === p.team || o.parachuting || o.hp <= 0) continue;
          if (Math.abs(o.x - p.x) <= p.splash) {
            o.hp -= p.dmg;
            o.hitFlash = 0.18;
            addFloatText(state, o.x, o.y - 16, `-${p.dmg}`, '#d69789');
          }
        }
        if (p.team === 'player' && Math.abs(WORLD_W - 28 - p.x) <= p.splash + 12) {
          state.enemyBase.hp = Math.max(0, state.enemyBase.hp - p.dmg);
        }
        if (p.team === 'enemy' && Math.abs(28 - p.x) <= p.splash + 12) {
          state.playerBase.hp = Math.max(0, state.playerBase.hp - p.dmg);
        }
        state.projectiles.splice(i, 1);
      }
    }
  }

  private updateStrikes(step: number): void {
    const state = this.state;
    for (let i = state.strikes.length - 1; i >= 0; i--) {
      const strike = state.strikes[i];
      strike.timer -= step;
      if (strike.timer > 0) continue;
      pushSfx(state, 'cannon');
      state.screenShake = Math.max(state.screenShake, 7);
      addExplosion(state, strike.x, strike.y - 4, 16, '#cf8263');
      stampCrater(state, strike.x, strike.y, strike.bigCrater);
      for (const o of state.units) {
        if (o.team === strike.team || o.parachuting || o.hp <= 0) continue;
        if (Math.abs(o.x - strike.x) > strike.splash) continue;
        o.hp -= strike.dmg;
        o.hitFlash = 0.22;
        addFloatText(state, o.x, o.y - 16, `-${strike.dmg}`, '#d69789');
      }
      if (strike.team === 'player' && Math.abs(WORLD_W - 28 - strike.x) <= strike.splash + 12) {
        state.enemyBase.hp = Math.max(0, state.enemyBase.hp - strike.dmg);
      }
      if (strike.team === 'enemy' && Math.abs(28 - strike.x) <= strike.splash + 12) {
        state.playerBase.hp = Math.max(0, state.playerBase.hp - strike.dmg);
      }
      state.strikes.splice(i, 1);
    }
  }

  private updateParticles(step: number): void {
    const state = this.state;

    for (let i = state.flares.length - 1; i >= 0; i--) {
      const flare = state.flares[i];
      flare.life -= step;
      if (flare.phase === 'rise') {
        flare.y += flare.vy * step;
        flare.vy += 65 * step;
        if (flare.vy >= 0) {
          flare.phase = 'drift';
          flare.vy = 10;
        }
      } else {
        flare.y += flare.vy * step;
        flare.x += Math.sin(state.tick * 0.08 + i) * 6 * step;
      }
      if (flare.life <= 0 || flare.y > 184) state.flares.splice(i, 1);
    }

    for (let i = state.papers.length - 1; i >= 0; i--) {
      const paper = state.papers[i];
      paper.life -= step;
      paper.x += (paper.vx + Math.sin(state.tick * 0.1 + paper.phase) * 14) * step;
      paper.y += paper.vy * step;
      paper.vy = Math.min(22, paper.vy + 28 * step);
      if (paper.life <= 0 || paper.y > 218) state.papers.splice(i, 1);
    }

    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.x += p.vx * step;
      p.y += p.vy * step;
      p.vy += 85 * step;
      p.life -= step;
      if (p.life <= 0) state.particles.splice(i, 1);
    }

    for (let i = state.shells.length - 1; i >= 0; i--) {
      const shell = state.shells[i];
      shell.x += shell.vx * step;
      shell.y += shell.vy * step;
      shell.vy += 120 * step;
      shell.life -= step;
      if (shell.y >= shell.floorY) {
        state.decalOps.push({ type: 'shell', x: shell.x, y: shell.floorY });
        state.shells.splice(i, 1);
      } else if (shell.life <= 0) {
        state.shells.splice(i, 1);
      }
    }

    for (let i = state.floatTexts.length - 1; i >= 0; i--) {
      const text = state.floatTexts[i];
      text.y -= 16 * step;
      text.life -= step;
      if (text.life <= 0) state.floatTexts.splice(i, 1);
    }

    for (const flake of state.weather) {
      flake.x += flake.vx * step;
      flake.y += flake.vy * step;
      if (flake.y > WORLD_H) {
        flake.y = -2;
        flake.x = Math.random() * WORLD_W;
      }
      if (flake.x < 0) flake.x = WORLD_W;
    }
  }

  private cleanupDead(): void {
    const state = this.state;
    for (let i = state.units.length - 1; i >= 0; i--) {
      const u = state.units[i];
      if (u.hp > 0) continue;
      addExplosion(state, u.x, u.y - 6, u.isTank ? 22 : 8, u.isTank ? '#a4574f' : '#d69789');
      if (u.isTank || u.isBoss) state.hitstop = 0.03;
      if (u.isTank) {
        stampCrater(state, u.x, u.y, true);
        state.wrecks.push({ x: u.x, y: u.y, big: u.isJang });
        if (state.wrecks.length > 4) state.wrecks.shift();
      }
      if (u.team === 'player') {
        state.stats.playerLosses++;
        state.stats.totalLosses++;
        if (u.isHero) {
          state.buffs.moraleTimer = 6;
          state.buffs.moraleAtk = 0.8;
          toast(state, '指挥车被击毁！全军士气低落，攻速下降 20%（6 秒）');
          pushSfx(state, 'warning');
          addFloatText(state, u.x, u.y - 28, '指挥车阵亡！', '#d69789');
        }
      } else {
        state.stats.enemyKills++;
        state.stats.totalKills++;
        state.resource = Math.min(state.maxResource, state.resource + u.reward);
        if (u.isBoss) {
          pushSfx(state, 'cheer');
          addFloatText(state, u.x, u.y - 28, u.isJang ? '粉碎叛军号被击毁！' : '敌将已被制伏！', '#fff4d1');
        }
      }
      state.units.splice(i, 1);
    }
  }

  private checkOutcome(): void {
    const state = this.state;
    if (state.phase !== 'battle') return;
    if (state.playerBase.hp <= 0) {
      state.phase = 'defeat';
      state.running = false;
      state.telegram = null;
      pushSfx(state, 'defeat');
      return;
    }
    if (state.stage.mode === 'defend') {
      if (state.stageTime >= (state.stage.surviveSeconds ?? 120) && state.playerBase.hp > 0) {
        state.phase = 'victory';
        state.running = false;
        state.telegram = null;
        pushSfx(state, 'victory');
      }
      return;
    }
    if (state.enemyBase.hp <= 0) {
      state.phase = 'victory';
      state.running = false;
      state.telegram = null;
      pushSfx(state, 'victory');
    }
  }

  private openTelegram(): void {
    const state = this.state;
    if (state.telegram) return;
    const unused = this.stage.telegramPool.filter((id) => !state.telegramUsed.has(id));
    const pool = unused.length > 0 ? unused : this.stage.telegramPool;
    const id = pool[Math.floor(Math.random() * pool.length)];
    const def = TELEGRAM_EVENTS[id];
    if (!def) return;
    state.telegram = { def, timer: TELEGRAM_TIME_LIMIT };
    pushSfx(state, 'telegram');
  }

  private applyTelegramEffect(effect: TelegramEffect): void {
    const state = this.state;
    if (effect.resource !== undefined) {
      state.resource = Math.min(state.maxResource, state.resource + effect.resource);
    }
    if (effect.baseHealRatio !== undefined) {
      state.playerBase.hp = Math.min(
        state.playerBase.maxHp,
        state.playerBase.hp + Math.round(state.playerBase.maxHp * effect.baseHealRatio)
      );
    }
    if (effect.resetUnitCooldowns) {
      for (const key of Object.keys(state.unitCooldowns)) state.unitCooldowns[key] = 0;
    }
    if (effect.enemyAttackSlow) {
      state.enemyAttackMult = Math.min(state.enemyAttackMult, effect.enemyAttackSlow.mult);
      state.enemyFireSlowTimer = Math.max(state.enemyFireSlowTimer, effect.enemyAttackSlow.seconds);
    }
    if (effect.enemySpawnRate !== undefined) {
      state.enemySpawnRate = Math.max(0.55, Math.min(2, state.enemySpawnRate * effect.enemySpawnRate));
    }
    if (effect.incomePenalty) {
      state.incomePenaltyTimer = Math.max(state.incomePenaltyTimer, effect.incomePenalty.seconds);
      state.incomePenaltyMult = effect.incomePenalty.mult;
    }
    if (effect.delayedBudget) {
      state.delayedPayouts.push({ timer: effect.delayedBudget.seconds, amount: effect.delayedBudget.amount });
    }
    if (effect.airdrops) {
      for (const drop of effect.airdrops) {
        for (let i = 0; i < drop.count; i++) this.deploy(drop.unitId, true);
      }
    }
    if (effect.bossEnrage) {
      this.directorApi.enrageBosses();
    }
    if (effect.loyalCheer) {
      state.buffs.loyalTimer = effect.loyalCheer.seconds;
      state.buffs.loyalAtk = effect.loyalCheer.atkMult;
      state.buffs.banner = 1.2;
      for (const u of state.units) {
        if (u.team !== 'player' || u.hp <= 0) continue;
        u.hp = Math.min(u.maxHp, u.hp + Math.round(u.maxHp * effect.loyalCheer.healRatio));
        if (!u.isTank) u.saluteTimer = 0.5;
      }
    }
    if (effect.paperBurst) {
      state.ministerX = 470;
      spawnPapers(state, 450, 172, 14);
    }
    if (effect.toast) toast(state, effect.toast);
    if (effect.sfx) pushSfx(state, effect.sfx);
  }

  /** HUD 侧消费提示队列 */
  drainNotices(): SimNotice[] {
    return this.state.notices.splice(0, this.state.notices.length);
  }

  drainSfx(): string[] {
    return this.state.sfxQueue.splice(0, this.state.sfxQueue.length);
  }

  /** 渲染层消费战痕指令 */
  drainDecals(): GameState['decalOps'] {
    return this.state.decalOps.splice(0, this.state.decalOps.length);
  }
}

export function createBattle(options: BattleOptions): Battle {
  return new Battle(options);
}
