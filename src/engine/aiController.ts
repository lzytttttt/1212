import type { EndlessDef, LanePreference, UnitDef } from '../data/schemas';
import type { GameState } from './types';
import { spawnPapers } from './fx';
import { ADAPTIVE_AI_TUNING, DEFENSE_TUNING } from '../data/tuning';

/**
 * 敌军波次编排、敌情预告、适应针对与 BOSS 台词轮播（v0.3）。
 * 波次表完全来自 StageDef.waves / StageDef.endless，引擎不写死关卡编号。
 */
export interface EnemyScale {
  hpMult?: number;
  dmgMult?: number;
}

export interface EnemyPick {
  unitId: string;
  name: string;
  lane: LanePreference;
  adaptive: boolean;
}

export interface AiApi {
  spawnEnemy(unitId: string, scale?: EnemyScale): void;
  speak(side: 'left' | 'right', text: string): void;
  toast(text: string): void;
  pickEnemy(pool: string[]): EnemyPick;
  getEnemyInfo(unitId: string): { name: string; lane: LanePreference } | null;
  applyModifier(modifierId: string): void;
}

export interface PlayerBias {
  upper: number;
  center: number;
  lower: number;
  total: number;
  tanks: number;
  upperHeavy: boolean;
  centerArmored: boolean;
  lowerHeavy: boolean;
}

/** 统计玩家存活单位的车道分布与坦克数量（供适应 AI 与测试使用） */
export function detectPlayerBias(state: GameState): PlayerBias {
  let upper = 0;
  let center = 0;
  let lower = 0;
  let tanks = 0;
  for (const u of state.units) {
    if (u.team !== 'player' || u.hp <= 0 || u.parachuting) continue;
    if (u.lane === 'upper') upper++;
    else if (u.lane === 'lower') lower++;
    else center++;
    if (u.isTank) tanks++;
  }
  const total = upper + center + lower;
  return {
    upper,
    center,
    lower,
    total,
    tanks,
    upperHeavy: total >= ADAPTIVE_AI_TUNING.minPlayerUnits && upper / total >= ADAPTIVE_AI_TUNING.laneShare && upper >= 3,
    centerArmored:
      total >= ADAPTIVE_AI_TUNING.minPlayerUnits &&
      tanks >= 1 &&
      center / total >= ADAPTIVE_AI_TUNING.tankCenterShare,
    lowerHeavy: total >= ADAPTIVE_AI_TUNING.minPlayerUnits && lower / total >= ADAPTIVE_AI_TUNING.laneShare && lower >= 3
  };
}

function findCounterUnit(
  state: GameState,
  bias: PlayerBias,
  enemyUnits: Record<string, UnitDef>
): UnitDef | null {
  if (state.stageTime < ADAPTIVE_AI_TUNING.minStageTime) return null;
  const all = Object.values(enemyUnits).filter((def) => !def.isBoss);
  if (bias.upperHeavy) {
    const artillery = all.find((def) => def.role === 'artillery');
    if (artillery) return artillery;
  }
  if (bias.centerArmored) {
    const assault = all.find((def) => def.role === 'assault' && def.lane === 'lower');
    if (assault) return assault;
  }
  if (bias.lowerHeavy) {
    const shield =
      all.find((def) => def.role === 'shield' && def.lane === 'upper') ??
      all.find((def) => def.role === 'shield') ??
      all.find((def) => def.role === 'infantry');
    if (shield) return shield;
  }
  return null;
}

/**
 * v0.3 适应选择：优先判断上道堆积 → 中道装甲 → 下道堆积，命中后按 chance 概率选择克制兵种。
 * 纯函数式（rand 可注入），便于无头测试。
 */
export function chooseEnemyUnit(
  state: GameState,
  pool: readonly string[],
  enemyUnits: Record<string, UnitDef>,
  rand: () => number = Math.random
): { unitId: string; adaptive: boolean } {
  const valid = pool.filter((id) => Boolean(enemyUnits[id]));
  if (valid.length === 0) {
    const fallback = Object.keys(enemyUnits)[0] ?? 'guard';
    return { unitId: fallback, adaptive: false };
  }
  const bias = detectPlayerBias(state);
  const counter = findCounterUnit(state, bias, enemyUnits);
  if (counter && rand() < ADAPTIVE_AI_TUNING.chance) {
    return { unitId: counter.id, adaptive: true };
  }
  const index = Math.min(valid.length - 1, Math.floor(rand() * valid.length));
  return { unitId: valid[index], adaptive: false };
}

export function enemyPickFromUnit(
  _state: GameState,
  unitId: string,
  enemyUnits: Record<string, UnitDef>,
  adaptive: boolean
): EnemyPick {
  const def = enemyUnits[unitId] ?? Object.values(enemyUnits)[0];
  return {
    unitId: def?.id ?? unitId,
    name: def?.name ?? unitId,
    lane: def?.lane ?? 'any',
    adaptive
  };
}

function updateStandardWaves(state: GameState, dt: number, api: AiApi): void {
  const waves = state.stage.waves;
  let wave = waves[0];
  for (const candidate of waves) {
    if (state.stageTime >= candidate.fromSec) wave = candidate;
  }
  if (!wave) return;

  const lead = ADAPTIVE_AI_TUNING.leadSeconds;
  if (!state.waveIntel && state.enemySpawnTimer <= lead) {
    const pick = api.pickEnemy(wave.pool);
    state.waveIntel = {
      unitId: pick.unitId,
      name: pick.name,
      lane: pick.lane,
      adaptive: pick.adaptive,
      timer: Math.max(0, state.enemySpawnTimer),
      maxTimer: lead
    };
  }
  if (state.waveIntel) {
    state.waveIntel.timer = Math.max(0, state.enemySpawnTimer);
  }

  state.enemySpawnTimer -= dt;
  if (state.enemySpawnTimer <= 0) {
    const pick = state.waveIntel ?? api.pickEnemy(wave.pool);
    api.spawnEnemy(pick.unitId);
    state.waveIntel = null;
    const jitter = 0.85 + Math.random() * 0.35;
    const windowSlowdown = state.counterWindow?.active ? DEFENSE_TUNING.windowEnemySpawnMult : 1;
    state.enemySpawnTimer =
      wave.interval *
      jitter *
      state.mods.enemySpawnIntervalMult *
      state.enemySpawnBoostMult *
      windowSlowdown;
  }
}

function endlessPoolForWave(def: EndlessDef, wave: number): readonly string[] {
  let pool = def.tiers[0]?.pool ?? [];
  for (const tier of def.tiers) {
    if (wave >= tier.fromWave) pool = tier.pool;
  }
  return pool;
}

function planEndlessWave(
  def: EndlessDef,
  wave: number
): { units: string[]; bossId: string | null } {
  const pool = endlessPoolForWave(def, wave);
  if (wave % def.bossEveryWaves === 0 && def.bossIds.length > 0) {
    const index = (Math.floor(wave / def.bossEveryWaves) - 1) % def.bossIds.length;
    const escortPool = pool.length > 0 ? pool : ['guard'];
    const escort = escortPool[Math.floor(Math.random() * escortPool.length)];
    return { units: [escort], bossId: def.bossIds[index] };
  }
  const count = Math.min(
    def.maxCount,
    def.baseCount + Math.floor((wave - 1) / Math.max(1, def.countEveryWaves))
  );
  const safePool = pool.length > 0 ? pool : ['guard'];
  const units: string[] = [];
  for (let i = 0; i < count; i++) {
    units.push(safePool[Math.floor(Math.random() * safePool.length)]);
  }
  return { units, bossId: null };
}

function updateEndlessWaves(state: GameState, dt: number, api: AiApi, def: EndlessDef): void {
  const endless = state.endless;
  if (!endless) return;
  if (endless.policyPromptPending) return;

  const lead = ADAPTIVE_AI_TUNING.leadSeconds;
  if (!state.waveIntel && !endless.pendingWave && endless.nextWaveTimer <= lead) {
    const planned = planEndlessWave(def, endless.wave + 1);
    endless.pendingWave = planned.units;
    endless.pendingBoss = planned.bossId;
  }
  if (!state.waveIntel && endless.pendingWave && endless.nextWaveTimer <= lead) {
    const previewId = endless.pendingBoss ?? endless.pendingWave[0];
    const info = api.getEnemyInfo(previewId);
    if (info) {
      state.waveIntel = {
        unitId: previewId,
        name: info.name,
        lane: info.lane,
        adaptive: false,
        timer: Math.max(0, endless.nextWaveTimer),
        maxTimer: lead
      };
    }
  }
  if (state.waveIntel) {
    state.waveIntel.timer = Math.max(0, endless.nextWaveTimer);
  }

  endless.nextWaveTimer -= dt;
  if (endless.nextWaveTimer > 0) return;

  const wave = endless.wave + 1;
  if (!endless.pendingWave) {
    const planned = planEndlessWave(def, wave);
    endless.pendingWave = planned.units;
    endless.pendingBoss = planned.bossId;
  }
  const lateWaves = Math.max(0, wave - def.lateGrowthFromWave);
  const hpMult =
    1 + wave * def.hpGrowthPerWave + lateWaves * def.lateHpGrowthPerWave;
  const dmgMult =
    1 + wave * def.dmgGrowthPerWave + lateWaves * def.lateDmgGrowthPerWave;
  for (const unitId of endless.pendingWave) {
    api.spawnEnemy(unitId, { hpMult, dmgMult });
  }
  if (endless.pendingBoss) {
    const bossName = api.getEnemyInfo(endless.pendingBoss)?.name ?? endless.pendingBoss;
    api.spawnEnemy(endless.pendingBoss, { hpMult: hpMult * 0.85, dmgMult });
    api.toast(`第 ${wave} 波：${bossName} 登场！`);
  }
  endless.wave = wave;
  endless.pendingWave = null;
  endless.pendingBoss = null;
  state.waveIntel = null;

  for (const mutator of def.mutators) {
    if (mutator.atWave === wave && !endless.appliedMutators.includes(mutator.modifierId)) {
      endless.appliedMutators.push(mutator.modifierId);
      api.applyModifier(mutator.modifierId);
    }
  }
  if (wave % def.policyEveryWaves === 0) {
    endless.policyPromptPending = true;
  }
  endless.nextWaveTimer =
    Math.max(def.minInterval, def.waveInterval - (wave - 1) * def.intervalDecay) *
    Math.max(0.5, state.mods.enemySpawnIntervalMult);
}

export function updateAi(state: GameState, dt: number, api: AiApi): void {
  if (state.stage.endless && state.endless) {
    updateEndlessWaves(state, dt, api, state.stage.endless);
  } else {
    updateStandardWaves(state, dt, api);
  }

  // BOSS 台词轮播
  const boss = state.units.find((u) => u.isBoss && u.team === 'enemy' && u.hp > 0);
  if (boss) {
    state.bossQuoteTimer -= dt;
    if (state.bossQuoteTimer <= 0) {
      state.bossQuoteTimer = 7;
      const quotes = state.stage.bossQuotes;
      if (quotes.length > 0) {
        api.speak('right', quotes[Math.floor(Math.random() * quotes.length)]);
      }
    }
  }

  // 卢载铉翻墙逃跑：沿人行道奔跑并抛洒机密文件
  if (state.ministerX > -20) {
    state.ministerX -= 54 * dt;
    if (state.tick % 9 === 0) spawnPapers(state, state.ministerX, 174, 1);
    if (state.ministerX < -20) state.ministerX = -40;
  }

  // 第四关武装直升机巡逻
  if (state.stage.paletteIndex === 3) {
    state.heliX -= 22 * dt;
    if (state.heliX < -40) state.heliX = 580;
  }
}
