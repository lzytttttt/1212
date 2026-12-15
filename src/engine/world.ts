import { ROAD_LANES, WORLD_H, WORLD_W } from '../art/constants';
import type {
  BonusState,
  CampaignMode,
  DeployLane,
  LanePreference,
  ModifierDef,
  PolicyDef,
  SkillDef,
  SkillId,
  StageDef,
  TelegramEffect,
  UnitDef
} from '../data/schemas';
import { TELEGRAM_EVENTS, TELEGRAM_TIME_LIMIT } from '../data/events';
import { getModifier } from '../data/modifiers';
import type { Roster } from '../data/units';
import {
  BASE_INCOME,
  COMMAND_TUNING,
  DEFENSE_TUNING,
  DEPLOY_TUNING,
  ENEMY_EMERGENCY_TUNING,
  FEEL_TUNING,
  MAX_RESOURCE,
  MORALE_TUNING,
  STARTING_RESOURCE,
  TACTICAL_TUNING
} from '../data/tuning';
import { createDirectorState, updateDirector, type DirectorApi } from './director';
import {
  chooseEnemyUnit,
  enemyPickFromUnit,
  updateAi,
  type EnemyPick,
  type EnemyScale
} from './aiController';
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

export type DeployOutcome = 'deployed' | 'queued' | 'cancelled' | 'rejected';
export type RepairOutcome = 'repaired' | 'cooldown' | 'full' | 'blocked' | 'poor' | 'unavailable';

export interface BattleOptions {
  stage: StageDef;
  stageIndex: number;
  mode: CampaignMode;
  roster: Roster;
  bonus: BonusState;
  totalTime: number;
  totalLosses: number;
  totalKills: number;
  /** 首关首次游玩时启用的非侵入式微引导 */
  showTutorial?: boolean;
  /** v0.3：首次进入守城/无尽时的守城微引导 */
  showDefenseTutorial?: boolean;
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

export function currentIncome(state: GameState): number {
  const base = BASE_INCOME * state.bonus.incomeMult * state.mods.incomeMult;
  const capture =
    state.captureOwner === 'player'
      ? state.stage.objective.incomeBonus * state.bonus.captureIncomeMult
      : 0;
  return (base + capture) * state.incomePenaltyMult;
}

/** v0.3：路障是否处于火力压制（最近受击 2.5 秒内无法抢修） */
export function isBarricadeUnderFire(state: GameState): boolean {
  return Boolean(state.barricade && state.barricade.lastHitTimer > 0);
}

export function surviveRemaining(state: GameState): number {
  return Math.max(0, (state.stage.surviveSeconds ?? 0) - state.holdReduction - state.stageTime);
}

/**
 * 出兵车道循环映射（v0.4.5）：
 * 自动时 ↑ 选上·掩体、↓ 选下·侧翼；其余沿「上 → 中 → 下 → 自动」向下循环，反向回退。
 */
export function nextDeployLane(current: DeployLane, direction: 1 | -1): DeployLane {
  const downOrder: DeployLane[] = ['upper', 'center', 'lower', 'auto'];
  if (current === 'auto') return direction === -1 ? 'upper' : 'lower';
  const index = downOrder.indexOf(current);
  return downOrder[(index + direction + downOrder.length) % downOrder.length];
}

/** v0.4.5：守城/无尽微引导文案（数据驱动分支：无尽不提示不存在的干扰车与前哨） */
export function defenseTutorialText(stage: StageDef): string | null {
  if (stage.endless) {
    return '寒夜无尽提示：部队默认【路障固守】停在防线；按 Z 转冲锋反推，按 F 在路障脱战 2.5 秒后抢修。寒夜没有终点，撑过每一波！';
  }
  if (stage.counterAttack) {
    return '守城提示：部队默认【路障固守】停在防线；按 Z 转冲锋反攻。反攻窗口击毁通讯干扰车 -15 秒，摧毁敌方前哨 -30 秒！';
  }
  if (stage.mode === 'defend') {
    return '守城提示：部队默认【路障固守】停在防线；按 Z 转冲锋反攻，按 F 在路障脱战 2.5 秒后抢修。';
  }
  return null;
}

function actualLane(def: UnitDef, isTank: boolean, override: DeployLane): Exclude<LanePreference, 'any'> {
  if (isTank) return 'center';
  if (override !== 'auto') return override;
  if (def.lane === 'any') {
    return (['upper', 'center', 'lower'] as const)[Math.floor(Math.random() * 3)];
  }
  return def.lane;
}

function laneYFor(lane: Exclude<LanePreference, 'any'>): number {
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
      totalKills: options.totalKills,
      counterAttacks: 0,
      outpostsDestroyed: 0
    };
    const defenseBarricade = stage.mode === 'defend' ? stage.barricade : undefined;
    const counterAttack = stage.mode === 'defend' ? stage.counterAttack : undefined;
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
      // v0.3：守城（含无尽）默认固守，正传默认冲锋
      stance: stage.mode === 'defend' ? 'fortify' : 'charge',
      stanceTimer: 0,
      resource: STARTING_RESOURCE,
      maxResource: MAX_RESOURCE,
      deployLane: 'auto',
      lanePulse: 0,
      queuedUnitId: null,
      queuePulse: 0,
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
      commandPoints: COMMAND_TUNING.initial,
      maxCommandPoints: COMMAND_TUNING.max,
      commandRegenTimer: 0,
      killPointCounter: 0,
      director: createDirectorState(),
      screenShake: 0,
      redFlash: 0,
      hitstop: 0,
      enemyFireSlowTimer: 0,
      enemyAttackMult: 1,
      incomePenaltyTimer: 0,
      incomePenaltyMult: 1,
      enemySpawnBoostTimer: 0,
      enemySpawnBoostMult: 1,
      enemySpawnTimer: 1.9,
      bossQuoteTimer: 4,
      ministerX: -40,
      heliX: 560,
      telegram: null,
      telegramTriggers: 0,
      telegramUsed: new Set<string>(),
      telegramTutorialActive: false,
      delayedPayouts: [],
      bossEnraged: false,
      enemyEmergencyTriggered: false,
      morale: MORALE_TUNING.initial,
      moraleCrisis: false,
      moraleCrisisTimer: 0,
      moraleCrisisCooldown: 0,
      moralePenaltyTimer: 0,
      barricade: defenseBarricade
        ? {
            hp: defenseBarricade.hp,
            maxHp: defenseBarricade.hp,
            broken: false,
            repairCd: 0,
            lastHitTimer: 0
          }
        : null,
      counterWindow: counterAttack
        ? {
            active: false,
            timer: 0,
            nextAt: counterAttack.firstAt,
            claimed: 0,
            jammerUid: null,
            jammerMaxHp: 0
          }
        : null,
      holdReduction: 0,
      outpostDestroyed: false,
      waveIntel: null,
      mods: {
        incomeMult: 1,
        enemySpeedMult: 1,
        enemyAttackMult: 1,
        enemyHpMult: 1,
        enemyDmgMult: 1,
        playerCdMult: 1,
        enemySpawnIntervalMult: 1
      },
      activeModifiers: [],
      endless: stage.endless
        ? {
            wave: 0,
            nextWaveTimer: stage.endless.firstWaveDelay,
            policyPromptPending: false,
            appliedMutators: [],
            pendingWave: null,
            pendingBoss: null
          }
        : null,
      tutorial: {
        enabled: options.showTutorial === true && mode === 'coup' && stage.order === 1,
        coverShown: false,
        tankShown: false,
        telegramShown: false,
        defenseEnabled: options.showDefenseTutorial === true,
        repairTipShown: false,
        windowTipShown: false
      },
      tutorialTankFlash: 0,
      stats,
      notices: [],
      sfxQueue: [],
      decalOps: [],
      intensity: 0
    };

    // v0.3：应用关卡变体（每日挑战等）
    for (const modifierId of stage.modifiers ?? []) {
      const def = getModifier(modifierId);
      if (def) this.applyModifierDef(def, false);
    }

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
    const state = this.state;
    state.running = true;
    speak(state, 'left', state.mode === 'coup' ? '沿着公路推进，拿下汉城！' : '死守阵地，绝不后退！');
    const quote = this.stage.bossQuotes[0];
    if (quote) speak(state, 'right', quote);
    if (state.activeModifiers.length > 0) {
      const names = state.activeModifiers
        .map((id) => getModifier(id)?.name ?? id)
        .join(' / ');
      toast(state, `关卡变体生效：${names}`);
    }
    if (state.tutorial.defenseEnabled) {
      const tutorial = defenseTutorialText(this.stage);
      if (tutorial) toast(state, tutorial);
    }
    if (this.stage.tacticalTip) {
      toast(state, `战前提示：${this.stage.tacticalTip}`);
    }
  }

  /** v0.3：应用一个变体效果（开局关卡变体或无尽中途变体） */
  private applyModifierDef(def: ModifierDef, announce: boolean): void {
    const state = this.state;
    const fx = def.effects;
    const m = state.mods;
    if (fx.incomeMult !== undefined) m.incomeMult *= fx.incomeMult;
    if (fx.enemySpeedMult !== undefined) m.enemySpeedMult *= fx.enemySpeedMult;
    if (fx.enemyAttackMult !== undefined) m.enemyAttackMult *= fx.enemyAttackMult;
    if (fx.enemyHpMult !== undefined) m.enemyHpMult *= fx.enemyHpMult;
    if (fx.enemyDmgMult !== undefined) m.enemyDmgMult *= fx.enemyDmgMult;
    if (fx.playerCdMult !== undefined) m.playerCdMult *= fx.playerCdMult;
    if (fx.enemySpawnIntervalMult !== undefined) {
      m.enemySpawnIntervalMult *= fx.enemySpawnIntervalMult;
    }
    if (fx.startResourceDelta !== undefined) {
      state.resource = Math.max(0, Math.min(state.maxResource, state.resource + fx.startResourceDelta));
    }
    if (fx.moraleStartDelta !== undefined) {
      this.changeMorale(fx.moraleStartDelta);
    }
    state.activeModifiers.push(def.id);
    if (announce) {
      toast(state, `【寒夜变体】${def.name}：${def.desc}`);
      pushSfx(state, 'warning');
    }
  }

  setStance(stance: GameState['stance']): void {
    if (this.state.stance === stance) return;
    this.state.stance = stance;
    this.state.stanceTimer = 0;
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

  /** v0.3：获得/消耗共享指挥点 */
  gainCommandPoint(amount: number, reason?: string): void {
    const state = this.state;
    if (amount <= 0) return;
    const before = state.commandPoints;
    state.commandPoints = Math.min(state.maxCommandPoints, state.commandPoints + amount);
    if (state.commandPoints > before && reason) {
      addFloatText(state, WORLD_W / 2, 132, `◆ 指挥点 +${state.commandPoints - before}（${reason}）`, '#f0c989', 'heal');
    }
  }

  /* ------------------------------------------------------------------ */
  /* v0.2 主动选道与出兵预输入队列                                        */
  /* ------------------------------------------------------------------ */

  setDeployLane(lane: DeployLane): DeployLane {
    this.state.deployLane = lane;
    this.state.lanePulse = 1;
    pushSfx(this.state, 'click');
    return lane;
  }

  cycleDeployLane(direction: 1 | -1): DeployLane {
    const next = nextDeployLane(this.state.deployLane, direction);
    return this.setDeployLane(next);
  }

  setDeployLaneByY(y: number): DeployLane {
    const lane: DeployLane = y < 202 ? 'upper' : y < 212 ? 'center' : 'lower';
    return this.setDeployLane(lane);
  }

  playerFieldCount(): number {
    return this.state.units.filter((u) => u.team === 'player' && u.hp > 0).length;
  }

  requestDeploy(unitId: string): DeployOutcome {
    const state = this.state;
    if (!state.running || state.paused || state.phase !== 'battle') {
      if (state.running && state.paused) toast(state, '战斗已暂停，请先恢复战斗再派遣单位。');
      return 'rejected';
    }
    const def = this.roster.playerUnits[unitId];
    if (!def) return 'rejected';

    if (state.queuedUnitId === unitId) {
      state.queuedUnitId = null;
      state.queuePulse = 0;
      toast(state, `已取消 ${def.name} 的预选。`);
      pushSfx(state, 'click');
      return 'cancelled';
    }

    if (def.maxActive !== undefined) {
      const active = state.units.filter((u) => u.team === 'player' && u.def.id === def.id).length;
      if (active >= def.maxActive) {
        toast(state, `${def.name} 场上只能存在 ${def.maxActive} 个！`);
        return 'rejected';
      }
    }

    const cost = unitCost(def, state.bonus);
    if (state.resource < cost) {
      toast(state, '政治资金不足！');
      return 'rejected';
    }

    const cd = state.unitCooldowns[unitId] ?? 0;
    const capacityFull = this.playerFieldCount() >= DEPLOY_TUNING.maxPlayerField;
    if (capacityFull || (cd > 0 && cd <= DEPLOY_TUNING.bufferSeconds)) {
      this.queueDeploy(unitId, capacityFull ? '公路战场已满员' : '冷却即将结束');
      return 'queued';
    }
    if (cd > 0) {
      toast(state, `${def.name} 尚在冷却（${cd.toFixed(1)}s）。`);
      return 'rejected';
    }
    if (!this.commitDeploy(def, false)) return 'rejected';
    return 'deployed';
  }

  private queueDeploy(unitId: string, reason: string): void {
    const state = this.state;
    const def = this.roster.playerUnits[unitId];
    if (!def) return;
    state.queuedUnitId = unitId;
    state.queuePulse = 1;
    toast(state, `${reason}：已预选 ${def.name}，空位/冷却就绪后自动出击。`);
    pushSfx(state, 'click');
  }

  /** 兼容 v0.1 调用：免费部署时绕过资金与冷却（技能/剧情） */
  deploy(unitId: string, free = false): boolean {
    const def = this.roster.playerUnits[unitId];
    if (!def) return false;
    if (free) {
      // v0.3：免费部署（技能/急电空降）同样遵守 16 人场上上限
      if (def.team === 'player' && this.playerFieldCount() >= DEPLOY_TUNING.maxPlayerField) {
        return false;
      }
      if (def.maxActive !== undefined) {
        const active = this.state.units.filter(
          (u) => u.team === 'player' && u.def.id === def.id
        ).length;
        if (active >= def.maxActive) return false;
      }
      const unit = this.spawnUnit(def);
      this.announceDeploy(def, unit);
      return true;
    }
    return this.requestDeploy(unitId) === 'deployed';
  }

  private commitDeploy(def: UnitDef, automatic: boolean): boolean {
    const state = this.state;
    if (this.playerFieldCount() >= DEPLOY_TUNING.maxPlayerField) return false;
    const cost = unitCost(def, state.bonus);
    if (state.resource < cost) return false;
    if ((state.unitCooldowns[def.id] ?? 0) > 0) return false;
    state.resource -= cost;
    const captureSpeed = state.captureOwner === 'player' ? 1 - this.stage.objective.cdSpeedBonus : 1;
    state.unitCooldowns[def.id] =
      (def.cooldown ?? 1) *
      state.bonus.cdMult *
      state.mods.playerCdMult *
      Math.max(0.5, captureSpeed);
    pushSfx(state, automatic ? 'radio' : 'click');
    const unit = this.spawnUnit(def);
    this.announceDeploy(def, unit);
    if (automatic) {
      toast(state, `无线电确认：${def.name} 已按预选自动出击！`);
    }
    return true;
  }

  private announceDeploy(def: UnitDef, unit: Unit): void {
    const state = this.state;
    if (def.maxActive === 1 && def.isHero) {
      pushSfx(state, 'cheer');
      speak(state, 'left', state.mode === 'coup' ? '本司令亲自督战，全军忠！诚！' : '粉碎叛军号，随我出击！');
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
    if (state.tutorial.enabled && !state.tutorial.tankShown && unit.isTank) {
      state.tutorial.tankShown = true;
      state.tutorialTankFlash = 3;
      const range = Math.round(TACTICAL_TUNING.tankScreenBasePx + state.bonus.tankScreenRange);
      toast(state, `坦克掩护：身后 ${range}px 内的友军受到伤害 -12%，步兵跟车 2 秒还有协同加成。`);
      pushSfx(state, 'radio');
    }
  }

  private updateQueue(): void {
    const state = this.state;
    const id = state.queuedUnitId;
    if (!id) return;
    const def = this.roster.playerUnits[id];
    if (!def) {
      state.queuedUnitId = null;
      return;
    }
    if (def.maxActive !== undefined) {
      const active = state.units.filter((u) => u.team === 'player' && u.def.id === def.id).length;
      if (active >= def.maxActive) {
        state.queuedUnitId = null;
        return;
      }
    }
    if (state.resource < unitCost(def, state.bonus)) return;
    if ((state.unitCooldowns[id] ?? 0) > 0) return;
    if (this.playerFieldCount() >= DEPLOY_TUNING.maxPlayerField) return;
    state.queuedUnitId = null;
    if (this.commitDeploy(def, true)) state.queuePulse = 0;
  }

  /* ------------------------------------------------------------------ */
  /* v0.2 二周目守城机制                                                  */
  /* ------------------------------------------------------------------ */

  repairBarricade(): RepairOutcome {
    const state = this.state;
    const config = this.stage.barricade;
    const barricade = state.barricade;
    if (!config || !barricade) return 'unavailable';
    if (!state.running || state.phase !== 'battle' || state.paused) {
      toast(state, '战斗暂停中，无法抢修路障。');
      return 'unavailable';
    }
    if (barricade.repairCd > 0) {
      toast(state, `抢修设备冷却中（${Math.ceil(barricade.repairCd)}s）。`);
      return 'cooldown';
    }
    if (!barricade.broken && barricade.hp >= barricade.maxHp) {
      toast(state, '公路路障完好无损，无需抢修。');
      return 'full';
    }
    // v0.3：路障最近 2.5 秒内受到攻击则处于火力压制，无法抢修
    if (barricade.lastHitTimer > 0) {
      toast(
        state,
        `路障正遭受火力压制（${Math.ceil(barricade.lastHitTimer)}s），稍后再抢修！`
      );
      return 'blocked';
    }
    const cost = Math.max(0, config.repairCost - state.bonus.repairDiscount);
    if (state.resource < cost) {
      toast(state, `抢修需要 ${cost} 政治资金！`);
      return 'poor';
    }
    state.resource -= cost;
    barricade.repairCd = DEFENSE_TUNING.repairCooldown;
    if (barricade.broken) {
      barricade.broken = false;
      barricade.hp = Math.round(barricade.maxHp * config.rebuildHpRatio);
      toast(state, `工兵重新立起路障（${Math.round(config.rebuildHpRatio * 100)}% 耐久）！`);
    } else {
      barricade.hp = Math.min(
        barricade.maxHp,
        barricade.hp + Math.round(barricade.maxHp * config.repairRatio)
      );
      toast(state, `路障抢修完成（+${Math.round(config.repairRatio * 100)}% 耐久）！`);
    }
    addFloatText(state, config.x, 190, '路障抢修！', '#a3c9b3', 'heal');
    pushSfx(state, 'repair');
    return 'repaired';
  }

  private claimCounterWindow(holdCutSeconds: number, label: string): void {
    const state = this.state;
    const window = state.counterWindow;
    if (!window) return;
    window.active = false;
    window.jammerUid = null;
    window.claimed++;
    if (this.stage.counterAttack) window.nextAt += this.stage.counterAttack.interval;
    state.stats.counterAttacks++;
    state.holdReduction += holdCutSeconds;
    this.changeMorale(10);
    state.screenShake = Math.max(state.screenShake, 6);
    addFloatText(state, WORLD_W * 0.5, 152, `${label}！坚守 -${holdCutSeconds}s`, '#fff4d1', 'crit');
    toast(state, `${label}！剩余坚守时间缩短 ${holdCutSeconds} 秒！`);
    pushSfx(state, 'cheer');
  }

  private updateDefense(step: number): void {
    const state = this.state;
    if (state.barricade) {
      if (state.barricade.repairCd > 0) {
        state.barricade.repairCd = Math.max(0, state.barricade.repairCd - step);
      }
      if (state.barricade.lastHitTimer > 0) {
        state.barricade.lastHitTimer = Math.max(0, state.barricade.lastHitTimer - step);
      }
      if (
        state.tutorial.defenseEnabled &&
        !state.tutorial.repairTipShown &&
        state.barricade.hp < state.barricade.maxHp
      ) {
        state.tutorial.repairTipShown = true;
        toast(state, '路障受损：按 F 消耗资金抢修；路障受击后 2.5 秒内会被火力压制，无法抢修。');
        pushSfx(state, 'radio');
      }
    }

    const config = this.stage.counterAttack;
    const window = state.counterWindow;
    if (!config || !window) return;
    if (window.active) {
      window.timer = Math.max(0, window.timer - step);
      if (window.jammerUid !== null) {
        const jammerAlive = state.units.some((u) => u.uid === window.jammerUid && u.hp > 0);
        if (!jammerAlive) {
          this.claimCounterWindow(config.holdCutSeconds, '击毁干扰车，反攻成功');
          return;
        }
        if (window.timer <= 0) {
          const idx = state.units.findIndex((u) => u.uid === window.jammerUid);
          if (idx >= 0) {
            const jammer = state.units[idx];
            addExplosion(state, jammer.x, jammer.y - 4, 10, '#d69789');
            state.units.splice(idx, 1);
          }
          window.active = false;
          window.jammerUid = null;
          window.nextAt += config.interval;
          toast(state, `反攻窗口已关闭，干扰车撤离。下一次窗口将在 ${Math.round(config.interval)} 秒后出现。`);
          pushSfx(state, 'tick');
        }
        return;
      }
      // 数据兼容回退：没有干扰车定义时沿用旧版占点判定
      const crossed = state.units.some(
        (u) => u.team === 'player' && u.hp > 0 && u.x > WORLD_W * 0.5
      );
      if (state.captureOwner === 'player' && crossed) {
        this.claimCounterWindow(config.holdCutSeconds, '反攻成功');
      } else if (window.timer <= 0) {
        window.active = false;
        window.nextAt += config.interval;
        toast(state, `反攻窗口已关闭，敌军恢复通讯。下一次窗口将在 ${Math.round(config.interval)} 秒后出现。`);
        pushSfx(state, 'tick');
      }
    } else if (state.stageTime >= window.nextAt) {
      window.active = true;
      window.timer = config.windowSeconds;
      const jammerId = config.jammerUnitId ?? DEFENSE_TUNING.counterJammerUnitId;
      const jammerDef = this.roster.enemyUnits[jammerId];
      if (jammerDef) {
        const jammerX = config.jammerX ?? DEFENSE_TUNING.counterJammerX;
        const jammerHp = config.jammerHp ?? DEFENSE_TUNING.counterJammerHp;
        const jammer = this.spawnUnit(jammerDef, jammerX);
        jammer.hp = jammerHp;
        jammer.maxHp = jammerHp;
        window.jammerUid = jammer.uid;
        window.jammerMaxHp = jammerHp;
        toast(
          state,
          `敌军通讯混乱！反攻窗口开启 ${config.windowSeconds} 秒：击毁敌方通讯干扰车可缩短坚守 ${config.holdCutSeconds} 秒！`
        );
        if (state.tutorial.defenseEnabled && !state.tutorial.windowTipShown) {
          state.tutorial.windowTipShown = true;
          toast(
            state,
            '反攻提示：干扰车出现在右侧公路。按 Z 转冲锋，或用 E/R 指挥技能集火干扰车；窗口期间敌军攻速 -15%、增援变慢。'
          );
        }
      } else {
        window.jammerUid = null;
        toast(
          state,
          `敌军通讯混乱！反攻窗口开启 ${config.windowSeconds} 秒：压过中线并守住中场要害可缩短坚守 ${config.holdCutSeconds} 秒！`
        );
      }
      pushSfx(state, 'warning');
    }
  }

  /** v0.3：守城敌方指挥前哨被摧毁 → 立即削减坚守时间（可作为提前结束的主动目标） */
  private updateDefenseOutpost(): void {
    const state = this.state;
    if (
      state.stage.mode !== 'defend' ||
      state.stage.endless ||
      state.outpostDestroyed ||
      state.enemyBase.hp > 0
    ) {
      return;
    }
    state.outpostDestroyed = true;
    state.holdReduction += DEFENSE_TUNING.outpostCutSeconds;
    state.stats.outpostsDestroyed++;
    state.screenShake = Math.max(state.screenShake, 9);
    state.redFlash = Math.max(state.redFlash, 0.3);
    addExplosion(state, WORLD_W - 28, 200, 24, '#cf8263');
    addFloatText(
      state,
      WORLD_W - 64,
      154,
      `摧毁敌方前哨！坚守 -${DEFENSE_TUNING.outpostCutSeconds}s`,
      '#fff4d1',
      'crit'
    );
    toast(
      state,
      `敌方前进指挥所被摧毁！剩余坚守时间缩短 ${DEFENSE_TUNING.outpostCutSeconds} 秒！`
    );
    pushSfx(state, 'cannon');
  }

  /** 防滚雪球：玩家士气/要害/流派优势叠加时，敌方在基地 25% 血线绝望反扑 */
  private updateEnemyEmergency(): void {
    const state = this.state;
    const config = ENEMY_EMERGENCY_TUNING;
    if (
      state.mode !== 'coup' ||
      state.stage.mode !== 'assault' ||
      state.enemyEmergencyTriggered ||
      state.enemyBase.hp / Math.max(1, state.enemyBase.maxHp) > config.atRatio
    ) {
      return;
    }
    const snowballing =
      state.morale >= MORALE_TUNING.highThreshold ||
      state.captureOwner === 'player' ||
      state.bonus.synergyBonus > 0 ||
      state.bonus.flankDmgMult > 1;
    if (!snowballing) return;
    state.enemyEmergencyTriggered = true;
    state.screenShake = Math.max(state.screenShake, 8);
    state.redFlash = Math.max(state.redFlash, 0.35);
    config.strikeXs.forEach((x, index) => {
      pushStrike(
        state,
        x,
        config.strikeY,
        config.strikeDelay + index * config.strikeStep,
        config.strikeDamage,
        config.strikeSplash,
        'enemy',
        true
      );
    });
    for (const unitId of config.spawnUnitIds) this.spawnEnemy(unitId);
    toast(state, '敌军被逼到绝境，发动最后的炮火反扑！顶住这一轮，汉城就是我们的！');
    pushSfx(state, 'warning');
  }

  /* ------------------------------------------------------------------ */
  /* 指挥官技能                                                          */
  /* ------------------------------------------------------------------ */

  /** 技能是否可施放（供 UI/瞄准模式提示） */
  canCastSkill(id: SkillId): { ok: boolean; reason?: string } {
    const state = this.state;
    if (!state.running || state.paused || state.phase !== 'battle') {
      return { ok: false, reason: 'inactive' };
    }
    if (state.skillCooldowns[id] > 0) return { ok: false, reason: 'cooldown' };
    const def = this.skills.find((skill) => skill.id === id);
    if (!def) return { ok: false, reason: 'missing' };
    const cost = COMMAND_TUNING.costs[id];
    if (state.commandPoints < cost) return { ok: false, reason: 'command' };
    return { ok: true };
  }

  castSkill(id: SkillId, targetX?: number): boolean {
    const state = this.state;
    if (!state.running || state.paused || state.phase !== 'battle') return false;
    if (state.skillCooldowns[id] > 0) return false;
    const def = this.skills.find((skill) => skill.id === id);
    if (!def) return false;
    const cost = COMMAND_TUNING.costs[id];
    if (state.commandPoints < cost) {
      toast(state, `指挥点不足：${def.name} 需要 ${cost} 点（当前 ${state.commandPoints}）`);
      pushSfx(state, 'block');
      return false;
    }
    state.commandPoints -= cost;
    state.skillCooldowns[id] = skillCooldown(def, state.bonus);
    this.playCutIn(def);
    if (def.shout) speak(state, 'left', def.shout);
    this.changeMorale(MORALE_TUNING.skillCastGain);
    this.resolveMoraleCrisis('指挥官技能稳住了阵脚');

    if (def.effect === 'phoneStun') {
      const params = def.params;
      state.buffs.phoneWave = params.waveSeconds;
      state.resource = Math.min(state.maxResource, state.resource + params.money + state.bonus.qMoneyBonus);
      pushSfx(state, 'phoneRing');
      for (const u of state.units) {
        if (u.team !== 'enemy' || u.hp <= 0) continue;
        const stun = u.isBoss ? params.stun * params.bossStunRatio : params.stun + state.bonus.qStunBonus;
        u.stunTimer = Math.max(u.stunTimer, stun);
        addFloatText(state, u.x, u.y - 22, '电话：接电话懵逼', '#99c7ad');
      }
      return true;
    }

    if (def.effect === 'loyalCheer') {
      const params = def.params;
      pushSfx(state, 'cheer');
      state.buffs.loyalTimer = params.duration;
      state.buffs.loyalAtk = params.atkMult * state.bonus.skillPowerMult;
      state.buffs.banner = params.banner;
      for (const u of state.units) {
        if (u.team !== 'player' || u.hp <= 0) continue;
        u.hp = Math.min(u.maxHp, u.hp + Math.round(u.maxHp * params.healRatio * state.bonus.skillPowerMult));
        if (!u.isTank && !u.parachuting) u.saluteTimer = params.salute;
        addFloatText(state, u.x, u.y - 22, '忠！诚！', '#fff4d1');
      }
      if (state.barricade && !state.barricade.broken && state.barricade.hp < state.barricade.maxHp) {
        state.barricade.hp = Math.min(
          state.barricade.maxHp,
          state.barricade.hp + Math.round(state.barricade.maxHp * 0.12 * state.bonus.skillPowerMult)
        );
        toast(state, '忠！诚！工兵借势加固路障 12% 耐久。');
      }
      this.changeMorale(MORALE_TUNING.cheerGain);
      return true;
    }

    if (def.effect === 'subpoena') {
      const params = def.params;
      const damage = Math.round(params.damage * state.bonus.skillPowerMult);
      pushSfx(state, 'subpoena');
      const targeted = targetX !== undefined && Number.isFinite(targetX);
      let tx: number;
      let ty = 206;
      if (targeted) {
        tx = Math.max(40, Math.min(WORLD_W - 40, targetX));
      } else {
        const enemies = state.units.filter((u) => u.team === 'enemy' && u.hp > 0);
        enemies.sort((a, b) => (b.maxHp - a.maxHp) * 0.5 + (a.x - b.x));
        const target = enemies[0] ?? null;
        tx = target ? target.x : WORLD_W * 0.6;
        ty = target ? target.y : 207;
      }
      state.buffs.spotlightX = tx;
      state.buffs.spotlightTimer = params.spotlight;
      state.screenShake = 10;
      state.hitstop = 0.035;
      addExplosion(state, tx, ty - 6, 20, '#cf8263');
      stampCrater(state, tx, ty, true);
      spawnPapers(state, tx, ty - 20, 8);
      addFloatText(state, tx, ty - 34, `传票：${def.name}！`, '#fff4d1');
      for (const u of state.units) {
        if (u.team !== 'enemy' || u.hp <= 0) continue;
        if (Math.abs(u.x - tx) > params.radius) continue;
        u.hp -= damage;
        u.hitFlash = 0.28;
        u.slowTimer = Math.max(u.slowTimer, params.enemySlow);
        u.x = Math.min(WORLD_W - 42, u.x + (u.isBoss ? params.bossKnockback : params.knockback));
        addFloatText(state, u.x, u.y - 16, `-${damage}`, '#d69789', 'crit');
      }
      return true;
    }

    const params = def.params;
    pushSfx(state, 'cheer');
    state.buffs.convoy = params.convoy;
    toast(state, `${def.name}！精锐出击并发动斜向炮火覆盖！`);
    let deployed = 0;
    for (const unitId of params.units) {
      if (this.deploy(unitId, true)) deployed++;
    }
    if (deployed === 0) toast(state, '公路战场已满员，增援未能展开！');
    const strikes = params.strikes;
    const span = (strikes.count - 1) * strikes.stepX;
    let centerX: number;
    if (targetX !== undefined && Number.isFinite(targetX)) {
      centerX = targetX;
    } else {
      let frontline = 28;
      for (const u of state.units) {
        if (u.team === 'player' && u.hp > 0 && !u.parachuting) {
          frontline = Math.max(frontline, u.x);
        }
      }
      centerX = frontline + (this.stage.mode === 'defend' ? 60 : 70);
    }
    const startX = Math.max(36, Math.min(WORLD_W - 36 - span, centerX - span / 2));
    for (let i = 0; i < strikes.count; i++) {
      const tx = startX + i * strikes.stepX;
      const ty = Math.min(218, strikes.y + i * Math.max(1, Math.round(strikes.laneJitter / 2)));
      pushStrike(
        state,
        tx,
        ty,
        strikes.delay + i * strikes.delayStep,
        Math.round(strikes.dmg * state.bonus.skillPowerMult),
        strikes.splash,
        'player',
        true
      );
    }
    return true;
  }

  answerTelegram(choice: 'A' | 'B', options?: { silentToast?: boolean }): boolean {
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
    for (const effect of choiceDef.effects) {
      this.applyTelegramEffect(effect, options?.silentToast === true);
    }
    state.telegramUsed.add(telegram.def.id);
    state.telegram = null;
    state.telegramTutorialActive = false;
    this.gainCommandPoint(COMMAND_TUNING.telegramGain);
    return true;
  }

  /* ------------------------------------------------------------------ */
  /* 固定步长主循环                                                       */
  /* ------------------------------------------------------------------ */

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
    state.stanceTimer += step;
    state.tutorialTankFlash = Math.max(0, state.tutorialTankFlash - step);
    state.lanePulse = Math.max(0, state.lanePulse - step * 2);
    state.queuePulse = Math.max(0, state.queuePulse - step);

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
    if (state.enemySpawnBoostTimer > 0) {
      state.enemySpawnBoostTimer = Math.max(0, state.enemySpawnBoostTimer - step);
      if (state.enemySpawnBoostTimer <= 0) state.enemySpawnBoostMult = 1;
    }

    // v0.3：指挥点自然回复
    state.commandRegenTimer += step;
    if (state.commandRegenTimer >= COMMAND_TUNING.passiveSeconds) {
      state.commandRegenTimer -= COMMAND_TUNING.passiveSeconds;
      this.gainCommandPoint(1);
    }

    this.updateQueue();
    this.updateMorale(step);
    this.updateDefense(step);
    this.updateDefenseOutpost();
    this.updateEnemyEmergency();

    // 急电倒计时（最后 3 秒滴答；媒体 T2 可自动代选）
    // v0.4：按真实时间扣减，不受 2x 倍速加速（暂停仍由上方守卫控制）
    if (state.telegram) {
      state.telegram.timer -= realDt;
      const second = Math.ceil(state.telegram.timer);
      if (second !== state.telegram.lastTickSecond) {
        state.telegram.lastTickSecond = second;
        if (second > 0 && second <= 3) pushSfx(state, 'tick');
      }
      if (state.telegram.timer <= 0) {
        let autoResolved = false;
        if (state.bonus.telegramAutoResolve) {
          const def = state.telegram.def;
          const score = (choice: (typeof def.choices)[number]): number =>
            choice.effects.reduce((sum, effect) => sum + (effect.morale ?? 0), 0);
          const ordered = [...def.choices].sort((a, b) => score(b) - score(a));
          for (const choice of ordered) {
            const effectText = choice.effects.find((effect) => effect.toast)?.toast;
            if (
              state.resource >= (choice.cost ?? 0) &&
              this.answerTelegram(choice.key, { silentToast: true })
            ) {
              toast(
                state,
                `急电逾期：参谋部按军心优先自动代选 [${choice.key}] ${choice.label}${
                  effectText ? ` —— ${effectText}` : ''
                }`
              );
              pushSfx(state, 'radio');
              autoResolved = true;
              break;
            }
          }
        }
        if (!autoResolved) {
          state.telegram = null;
          state.telegramTutorialActive = false;
          toast(state, '急电逾期未复，参谋部自行处置。');
        }
      }
    }

    // 急电触发：45 秒或敌方基地 60%；95 秒或 35%
    if (!state.telegram && state.telegramTriggers < 2) {
      const first = state.telegramTriggers === 0;
      const timeReady = state.stageTime >= (first ? 45 : 95);
      const ratio = state.enemyBase.hp / state.enemyBase.maxHp;
      const hpReady =
        state.stage.mode === 'assault' && !state.stage.endless && ratio <= (first ? 0.6 : 0.35);
      if (timeReady || hpReady) {
        state.telegramTriggers++;
        this.openTelegram();
      }
    }

    // 政治资金
    state.resource = Math.min(state.maxResource, state.resource + currentIncome(state) * step);

    updateAi(state, step, {
      spawnEnemy: (unitId, scale) => {
        this.spawnEnemy(unitId, scale);
      },
      speak: (side, text) => speak(state, side, text),
      toast: (text) => toast(state, text),
      pickEnemy: (pool): EnemyPick => {
        const choice = chooseEnemyUnit(state, pool, this.roster.enemyUnits);
        return enemyPickFromUnit(state, choice.unitId, this.roster.enemyUnits, choice.adaptive);
      },
      getEnemyInfo: (unitId) => {
        const def = this.roster.enemyUnits[unitId];
        return def ? { name: def.name, lane: def.lane } : null;
      },
      applyModifier: (modifierId) => {
        const def = getModifier(modifierId);
        if (def) this.applyModifierDef(def, true);
      }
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

  /* ------------------------------------------------------------------ */
  /* 士气与守城辅助                                                       */
  /* ------------------------------------------------------------------ */

  private changeMorale(delta: number): void {
    const state = this.state;
    const floor = Math.max(MORALE_TUNING.min, state.bonus.moraleFloor);
    state.morale = Math.max(floor, Math.min(MORALE_TUNING.max, state.morale + delta));
  }

  private resolveMoraleCrisis(reason: string): void {
    const state = this.state;
    if (!state.moraleCrisis) return;
    state.moraleCrisis = false;
    state.moraleCrisisTimer = 0;
    state.moraleCrisisCooldown = MORALE_TUNING.crisisCooldown;
    state.moralePenaltyTimer = 0;
    this.changeMorale(MORALE_TUNING.crisisResolveGain);
    toast(state, `军心稳住：${reason}，摇摆部队重新归队！`);
    addFloatText(state, WORLD_W / 2, 150, '军心稳住！', '#a3c9b3', 'heal');
    pushSfx(state, 'cheer');
  }

  private updateMorale(step: number): void {
    const state = this.state;
    state.moraleCrisisCooldown = Math.max(0, state.moraleCrisisCooldown - step);
    state.moralePenaltyTimer = Math.max(0, state.moralePenaltyTimer - step);

    const drift = MORALE_TUNING.driftPerSecond * step;
    if (state.morale > 50) this.changeMorale(-drift);
    else if (state.morale < 50) this.changeMorale(drift);

    if (state.moraleCrisis) {
      state.moraleCrisisTimer = Math.max(0, state.moraleCrisisTimer - step);
      if (state.captureOwner === 'player') {
        this.resolveMoraleCrisis('夺回中场要害');
      } else if (state.moraleCrisisTimer <= 0) {
        state.moraleCrisis = false;
        state.moraleCrisisCooldown = MORALE_TUNING.crisisCooldown;
        state.moralePenaltyTimer = MORALE_TUNING.crisisPenaltySeconds;
        state.redFlash = Math.max(state.redFlash, 0.3);
        toast(state, '军心动摇！后排单位攻速下降 20%（12 秒），快用技能或夺回中场要害！');
        pushSfx(state, 'warning');
      }
    } else if (state.morale <= MORALE_TUNING.lowThreshold && state.moraleCrisisCooldown <= 0) {
      state.moraleCrisis = true;
      state.moraleCrisisTimer = MORALE_TUNING.crisisSeconds;
      toast(state, '电台士气跌破 25！15 秒内夺回中场要害或发动指挥官技能，否则后排单位将动摇！');
      pushSfx(state, 'warning');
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
    const limit = TELEGRAM_TIME_LIMIT + state.bonus.telegramTimeBonus;
    state.telegram = { def, timer: limit, lastTickSecond: Math.ceil(limit) };
    if (state.tutorial.enabled && !state.tutorial.telegramShown) {
      state.tutorial.telegramShown = true;
      state.telegramTutorialActive = true;
      toast(state, `急电不暂停战斗：${limit} 秒内按 A / B 抉择，收益与代价一起到账。`);
    }
    pushSfx(state, 'telegram');
  }

  private applyTelegramEffect(effect: TelegramEffect, silentToast = false): void {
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
    if (effect.commandPoints !== undefined) {
      this.gainCommandPoint(effect.commandPoints);
    }
    if (effect.resetUnitCooldowns) {
      for (const key of Object.keys(state.unitCooldowns)) state.unitCooldowns[key] = 0;
    }
    if (effect.enemyAttackSlow) {
      state.enemyAttackMult = Math.min(state.enemyAttackMult, effect.enemyAttackSlow.mult);
      state.enemyFireSlowTimer = Math.max(state.enemyFireSlowTimer, effect.enemyAttackSlow.seconds);
    }
    if (effect.enemySpawnBoost) {
      state.enemySpawnBoostTimer = Math.max(
        state.enemySpawnBoostTimer,
        effect.enemySpawnBoost.seconds
      );
      state.enemySpawnBoostMult = Math.max(
        0.55,
        Math.min(2, effect.enemySpawnBoost.mult)
      );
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
        for (let i = 0; i < drop.count; i++) {
          if (!this.deploy(drop.unitId, true)) {
            toast(state, '公路战场已满员，空降增援未能展开！');
            break;
          }
        }
      }
    }
    let bossPendingNote = false;
    if (effect.bossEnrage) {
      const hasBoss = state.units.some((u) => u.team === 'enemy' && u.isBoss && u.hp > 0);
      this.directorApi.enrageBosses();
      bossPendingNote = !hasBoss;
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
    if (effect.morale !== undefined) {
      const gain =
        effect.morale > 0 ? effect.morale + state.bonus.telegramMoraleBonus : effect.morale;
      this.changeMorale(gain);
      addFloatText(
        state,
        WORLD_W / 2,
        138,
        `${gain >= 0 ? '+' : ''}${gain} 军心`,
        gain >= 0 ? '#a3c9b3' : '#d69789',
        gain >= 0 ? 'heal' : 'emphasis'
      );
    }
    if (effect.toast && !silentToast) toast(state, effect.toast);
    if (bossPendingNote) {
      toast(state, '当前场上没有敌方 Boss：下一名 Boss 登场时将直接狂怒！');
    }
    if (effect.sfx) pushSfx(state, effect.sfx);
  }

  /* ------------------------------------------------------------------ */
  /* 单位与战斗                                                          */
  /* ------------------------------------------------------------------ */

  private spawnUnit(def: UnitDef, xOverride?: number, scale?: EnemyScale): Unit {
    const state = this.state;
    const isTank = def.isTank === true;
    const isMortar = def.isMortar === true || def.traits?.mortarArc === true;
    const airdrop = def.traits?.airdrop === true;
    const override: DeployLane = def.team === 'player' ? state.deployLane : 'auto';
    const lane = actualLane(def, isTank, override);
    const targetY = laneYFor(lane);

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
    } else {
      hp = Math.round(hp * state.mods.enemyHpMult * (scale?.hpMult ?? 1));
    }
    let dmg = def.stats.dmg;
    if (def.team === 'player' && (def.role === 'artillery' || def.role === 'assault')) {
      dmg = Math.round(dmg * state.bonus.eliteDmgMult);
    } else if (def.team === 'enemy') {
      dmg = Math.max(1, Math.round(dmg * state.mods.enemyDmgMult * (scale?.dmgMult ?? 1)));
    }
    const speed =
      def.stats.speed *
      (def.team === 'enemy' ? state.bonus.enemySlowMult * state.mods.enemySpeedMult : 1);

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
      isJammer: def.isJammer === true,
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
      reward: def.reward ?? 12,
      screenTime: 0,
      retreating: false,
      retreatHealTimer: 0,
      flankMarkTimer: 0
    };

    state.units.push(unit);
    if (unit.isBoss) {
      state.screenShake = 10;
      addFloatText(state, unit.x - 16, unit.y - 30, `${def.name} 出击！`, '#d69789');
      if (state.bossEnraged) enrageUnit(state, unit);
    }
    return unit;
  }

  private spawnEnemy(unitId: string, scale?: EnemyScale): Unit | null {
    const def = this.roster.enemyUnits[unitId];
    if (!def) return null;
    if (def.isJammer) return this.spawnUnit(def, undefined, scale);
    if (
      this.state.units.filter((u) => u.team === 'enemy' && u.hp > 0).length >=
      DEPLOY_TUNING.maxEnemyField
    ) {
      return null;
    }
    return this.spawnUnit(def, undefined, scale);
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
    const moraleBoost =
      state.morale >= MORALE_TUNING.highThreshold ? MORALE_TUNING.highCaptureMult : 1;
    if (pNear > eNear) {
      const prev = state.captureOwner;
      state.captureVal = Math.min(
        100,
        state.captureVal +
          (16 + pNear * 4) * state.bonus.captureSpeedMult * moraleBoost * step
      );
      if (state.captureVal >= 100 && prev !== 'player') {
        state.captureOwner = 'player';
        state.hitstop = Math.max(state.hitstop, FEEL_TUNING.hitstopCapture);
        state.screenShake = Math.max(state.screenShake, 5);
        this.changeMorale(MORALE_TUNING.captureGain);
        this.resolveMoraleCrisis('夺回中场要害');
        this.gainCommandPoint(COMMAND_TUNING.captureGain);
        pushSfx(state, 'capture');
        addFloatText(state, capX, 150, `${this.stage.objective.name} 已接管`, '#99c7ad');
        toast(state, `${this.stage.objective.name} 已接管，政治资金 +${this.stage.objective.incomeBonus}/s！`);
      }
    } else if (eNear > pNear) {
      const prev = state.captureOwner;
      state.captureVal = Math.max(-100, state.captureVal - (16 + eNear * 4) * step);
      if (state.captureVal <= -100 && prev !== 'enemy') {
        state.captureOwner = 'enemy';
        state.hitstop = Math.max(state.hitstop, FEEL_TUNING.hitstopCapture);
        state.screenShake = Math.max(state.screenShake, 4);
        this.changeMorale(-MORALE_TUNING.captureLostPenalty);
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
        state.screenShake = Math.max(state.screenShake, FEEL_TUNING.mortarShake);
        for (const o of state.units) {
          if (o.team === p.team || o.parachuting || o.hp <= 0) continue;
          if (Math.abs(o.x - p.x) <= p.splash) {
            o.hp -= p.dmg;
            o.hitFlash = 0.18;
            addFloatText(state, o.x, o.y - 16, `-${p.dmg}`, '#f4a572', 'emphasis');
          }
        }
        if (p.team === 'player' && Math.abs(WORLD_W - 28 - p.x) <= p.splash + 12) {
          state.enemyBase.hp = Math.max(0, state.enemyBase.hp - p.dmg);
        }
        if (p.team === 'enemy' && Math.abs(28 - p.x) <= p.splash + 12) {
          state.playerBase.hp = Math.max(0, state.playerBase.hp - p.dmg);
        }
        this.damageBarricadeFromBlast(p);
        state.projectiles.splice(i, 1);
      }
    }
  }

  private damageBarricadeFromBlast(blast: { team: string; x: number; dmg: number; splash: number }): void {
    const state = this.state;
    const config = this.stage.barricade;
    const barricade = state.barricade;
    if (!config || !barricade || barricade.broken || blast.team !== 'enemy') return;
    if (Math.abs(blast.x - config.x) > blast.splash + 10) return;
    barricade.hp = Math.max(0, barricade.hp - Math.round(blast.dmg * 0.8));
    barricade.lastHitTimer = DEFENSE_TUNING.repairUnderFireSeconds;
    if (barricade.hp <= 0) {
      barricade.broken = true;
      addExplosion(state, config.x, 198, 20, '#cf8263');
      toast(state, '公路路障被炮火摧毁！敌军长驱直入！');
      pushSfx(state, 'cannon');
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
      state.hitstop = Math.max(state.hitstop, FEEL_TUNING.hitstopArtillery);
      addExplosion(state, strike.x, strike.y - 4, 16, '#cf8263');
      stampCrater(state, strike.x, strike.y, strike.bigCrater);
      for (const o of state.units) {
        if (o.team === strike.team || o.parachuting || o.hp <= 0) continue;
        if (Math.abs(o.x - strike.x) > strike.splash) continue;
        o.hp -= strike.dmg;
        o.hitFlash = 0.22;
        addFloatText(state, o.x, o.y - 16, `-${strike.dmg}`, '#f4a572', 'crit');
      }
      if (strike.team === 'player' && Math.abs(WORLD_W - 28 - strike.x) <= strike.splash + 12) {
        state.enemyBase.hp = Math.max(0, state.enemyBase.hp - strike.dmg);
      }
      if (strike.team === 'enemy' && Math.abs(28 - strike.x) <= strike.splash + 12) {
        state.playerBase.hp = Math.max(0, state.playerBase.hp - strike.dmg);
      }
      this.damageBarricadeFromBlast(strike);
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
      if (u.isTank || u.isBoss) state.hitstop = Math.max(state.hitstop, FEEL_TUNING.hitstopBoss);
      if (u.isTank) {
        stampCrater(state, u.x, u.y, true);
        state.wrecks.push({ x: u.x, y: u.y, big: u.isJang });
        if (state.wrecks.length > 4) state.wrecks.shift();
      }
      if (u.team === 'player') {
        state.stats.playerLosses++;
        state.stats.totalLosses++;
        this.changeMorale(-MORALE_TUNING.lossPenalty);
        if (u.isHero) {
          state.buffs.moraleTimer = 6;
          state.buffs.moraleAtk = 0.8;
          this.changeMorale(-MORALE_TUNING.heroLostPenalty);
          toast(state, '指挥车被击毁！全军士气低落，攻速下降 20%（6 秒）');
          pushSfx(state, 'warning');
          addFloatText(state, u.x, u.y - 28, '指挥车阵亡！', '#d69789');
        }
      } else {
        state.stats.enemyKills++;
        state.stats.totalKills++;
        state.resource = Math.min(state.maxResource, state.resource + u.reward);
        this.changeMorale(u.isBoss ? MORALE_TUNING.bossKillGain : MORALE_TUNING.killGain);
        if (state.bonus.flankKillCdReduce > 0 && (u.role === 'artillery' || u.role === 'command' || u.isBoss)) {
          const reduce = state.bonus.flankKillCdReduce;
          for (const key of Object.keys(state.unitCooldowns)) {
            state.unitCooldowns[key] = Math.max(0, state.unitCooldowns[key] - reduce);
          }
          addFloatText(state, u.x, u.y - 24, `夜刃：冷却 -${reduce.toFixed(1)}s`, '#a3c9b3', 'heal');
        }
        if (u.isBoss) {
          pushSfx(state, 'cheer');
          addFloatText(state, u.x, u.y - 28, u.isJang ? '粉碎叛军号被击毁！' : '敌将已被制伏！', '#fff4d1', 'crit');
          this.gainCommandPoint(COMMAND_TUNING.bossKillGain);
        } else {
          state.killPointCounter++;
          if (state.killPointCounter >= COMMAND_TUNING.killsPerPoint) {
            state.killPointCounter = 0;
            this.gainCommandPoint(1);
          }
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
      state.telegramTutorialActive = false;
      pushSfx(state, 'defeat');
      return;
    }
    if (state.stage.mode === 'defend') {
      if (!state.stage.endless && surviveRemaining(state) <= 0 && state.playerBase.hp > 0) {
        state.phase = 'victory';
        state.running = false;
        state.telegram = null;
        state.telegramTutorialActive = false;
        pushSfx(state, 'victory');
      }
      return;
    }
    if (state.enemyBase.hp <= 0) {
      state.phase = 'victory';
      state.running = false;
      state.telegram = null;
      state.telegramTutorialActive = false;
      pushSfx(state, 'victory');
    }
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
