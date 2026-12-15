import type { PolicyBranch, PolicyDef, StageDef, TelegramEventDef } from '../data/schemas';
import { COUP_ROSTER, DEFENSE_ROSTER, type Roster } from '../data/units';
import { COUP_STAGES, DEFENSE_STAGES } from '../data/stages';
import { ENDLESS_STAGE } from '../data/endless';
import { getDailyChallenge } from '../data/daily';
import { applyPolicy, createBonusState, nextPolicyOffers } from '../data/policies';
import { Battle } from '../engine/world';
import type { GameState } from '../engine/types';

/**
 * v0.3 无头平衡模拟（npm run sim）：
 * 不依赖 DOM/Canvas，直接用 Battle 固定步长驱动多策略，输出正传六关、守城四关、
 * 无尽与每日挑战样例数据，供人工调参。详见 docs/v0.3/01-gameplay-iteration-spec.md §6.2。
 */

interface Strategy {
  id: string;
  label: string;
  branch: PolicyBranch;
  coupPriority: string[];
  defensePriority: string[];
}

const STRATEGIES: Strategy[] = [
  {
    id: 'balanced',
    label: '均衡推进',
    branch: 'armor',
    coupPriority: ['g30_inf', 'div9_mortar', 'airborne1', 'patton', 'hero_jeep', 'kc_agent'],
    defensePriority: ['def_mp', 'def_mortar', 'def_apc', 'def_swc', 'def_jang', 'def_guard']
  },
  {
    id: 'infantry',
    label: '步兵盾阵',
    branch: 'media',
    coupPriority: ['g30_inf', 'kc_agent', 'airborne1', 'div9_mortar', 'patton', 'hero_jeep'],
    defensePriority: ['def_guard', 'def_mp', 'def_swc', 'def_mortar', 'def_apc', 'def_jang']
  },
  {
    id: 'armor',
    label: '装甲铁壁',
    branch: 'armor',
    coupPriority: ['patton', 'hero_jeep', 'g30_inf', 'div9_mortar', 'airborne1', 'kc_agent'],
    defensePriority: ['def_apc', 'def_jang', 'def_mp', 'def_mortar', 'def_swc', 'def_guard']
  },
  {
    id: 'raider',
    label: '特战切后',
    branch: 'raider',
    coupPriority: ['airborne1', 'div9_mortar', 'kc_agent', 'g30_inf', 'patton', 'hero_jeep'],
    defensePriority: ['def_swc', 'def_mortar', 'def_mp', 'def_apc', 'def_guard', 'def_jang']
  }
];

function pickPolicy(offers: readonly PolicyDef[], branch: PolicyBranch): PolicyDef | null {
  if (offers.length === 0) return null;
  return offers.find((policy) => policy.branch === branch) ?? offers[0];
}

function answerTelegram(state: GameState, battle: Battle): void {
  const telegram = state.telegram;
  if (!telegram) return;
  const preferred = chooseTelegramChoice(telegram.def, state.resource);
  if (!battle.answerTelegram(preferred)) {
    battle.answerTelegram(preferred === 'A' ? 'B' : 'A');
  }
}

function chooseTelegramChoice(def: TelegramEventDef, resource: number): 'A' | 'B' {
  const a = def.choices[0];
  const b = def.choices[1];
  // 优先选择军心收益更高的选项；资金不足时退而求其次
  const score = (choice: typeof a): number =>
    choice.effects.reduce((sum, effect) => sum + (effect.morale ?? 0), 0);
  const ordered: Array<'A' | 'B'> = score(b) > score(a) ? ['B', 'A'] : ['A', 'B'];
  for (const key of ordered) {
    const choice = key === 'A' ? a : b;
    if (resource >= (choice.cost ?? 0)) return key;
  }
  return 'A';
}

function act(battle: Battle, strategy: Strategy): void {
  const state = battle.state;
  if (!state.running || state.paused || state.phase !== 'battle') return;

  // 守城抢修：路障受损且不在压制中时优先修理
  if (
    state.barricade &&
    !state.barricade.broken &&
    state.barricade.hp < state.barricade.maxHp * 0.65 &&
    state.barricade.repairCd <= 0 &&
    state.barricade.lastHitTimer <= 0 &&
    state.resource > (state.stage.barricade?.repairCost ?? 80)
  ) {
    battle.repairBarricade();
  }

  // 施放技能：Q/W/E/R 有指挥点且冷却就绪即用
  for (const id of ['r', 'e', 'w', 'q'] as const) {
    if (battle.canCastSkill(id).ok) {
      battle.castSkill(id);
    }
  }

  // 回答急电
  if (state.telegram) answerTelegram(state, battle);

  // 出兵：按策略优先级尝试至多两个卡位
  const priorities =
    state.mode === 'defense' ? strategy.defensePriority : strategy.coupPriority;
  let deployed = 0;
  for (const unitId of priorities) {
    if (deployed >= 2) break;
    const outcome = battle.requestDeploy(unitId);
    if (outcome === 'deployed') deployed++;
    else if (outcome === 'queued') break;
  }
}

interface StageResult {
  won: boolean;
  timeSec: number;
  stageTimeSec: number;
  losses: number;
  kills: number;
  counterAttacks: number;
  outposts: number;
  peakMorale: number;
}

function simulateStage(
  stage: StageDef,
  mode: 'coup' | 'defense',
  roster: Roster,
  bonus: ReturnType<typeof createBonusState>,
  strategy: Strategy,
  totals: { time: number; losses: number; kills: number },
  policyEveryWavesMode = false
): StageResult {
  const battle = new Battle({
    stage,
    stageIndex: stage.order - 1,
    mode,
    roster,
    bonus,
    totalTime: totals.time,
    totalLosses: totals.losses,
    totalKills: totals.kills
  });
  battle.begin();
  const state = battle.state;
  const dt = 1 / 60;
  let elapsed = 0;
  let actTimer = 0;
  let peakMorale = state.morale;
  const limit = stage.mode === 'defend' ? (stage.surviveSeconds ?? 180) + 45 : 330;
  while (state.phase === 'battle' && elapsed < limit) {
    if (policyEveryWavesMode && state.endless?.policyPromptPending) {
      const offer = pickPolicy(nextPolicyOffers(bonus), strategy.branch);
      if (offer) applyPolicy(bonus, offer);
      state.endless.policyPromptPending = false;
    }
    actTimer += dt;
    if (actTimer >= 0.15) {
      actTimer = 0;
      act(battle, strategy);
    }
    battle.update(dt);
    elapsed += dt;
    if (state.morale > peakMorale) peakMorale = state.morale;
  }
  return {
    won: state.phase === 'victory',
    timeSec: state.time,
    stageTimeSec: state.stageTime,
    losses: state.stats.totalLosses,
    kills: state.stats.totalKills,
    counterAttacks: state.stats.counterAttacks,
    outposts: state.stats.outpostsDestroyed,
    peakMorale
  };
}

interface CampaignResult {
  strategy: Strategy;
  won: boolean;
  stagesCleared: number;
  totalTime: number;
  totalLosses: number;
  totalKills: number;
  stageLines: string[];
}

function simulateCampaign(strategy: Strategy): CampaignResult {
  const bonus = createBonusState();
  const totals = { time: 0, losses: 0, kills: 0 };
  const lines: string[] = [];
  let stagesCleared = 0;
  let won = true;
  for (const stage of COUP_STAGES) {
    const result = simulateStage(stage, 'coup', COUP_ROSTER, bonus, strategy, totals);
    lines.push(
      `  ${stage.id} ${result.won ? '胜' : '败'} 耗时 ${result.timeSec - totals.time}s 战损 ${
        result.losses - totals.losses
      }`
    );
    if (!result.won) {
      won = false;
      break;
    }
    stagesCleared++;
    totals.time = result.timeSec;
    totals.losses = result.losses;
    totals.kills = result.kills;
    if (stagesCleared < COUP_STAGES.length) {
      const offer = pickPolicy(nextPolicyOffers(bonus), strategy.branch);
      if (offer) applyPolicy(bonus, offer);
    }
  }
  return {
    strategy,
    won,
    stagesCleared,
    totalTime: totals.time,
    totalLosses: totals.losses,
    totalKills: totals.kills,
    stageLines: lines
  };
}

interface DefenseResult {
  strategy: Strategy;
  stagesCleared: number;
  counterAttacks: number;
  outposts: number;
  totalTime: number;
  totalLosses: number;
  lines: string[];
}

function simulateDefense(strategy: Strategy): DefenseResult {
  const bonus = createBonusState();
  const totals = { time: 0, losses: 0, kills: 0 };
  const lines: string[] = [];
  let stagesCleared = 0;
  let counterAttacks = 0;
  let outposts = 0;
  for (const stage of DEFENSE_STAGES) {
    const result = simulateStage(stage, 'defense', DEFENSE_ROSTER, bonus, strategy, totals);
    lines.push(
      `  ${stage.id} ${result.won ? '胜' : '败'} 耗时 ${result.timeSec - totals.time}s 战损 ${
        result.losses - totals.losses
      } 反攻 ${result.counterAttacks} 前哨 ${result.outposts}`
    );
    counterAttacks += result.counterAttacks;
    outposts += result.outposts;
    if (!result.won) break;
    stagesCleared++;
    totals.time = result.timeSec;
    totals.losses = result.losses;
    totals.kills = result.kills;
    if (stagesCleared < DEFENSE_STAGES.length) {
      const offer = pickPolicy(nextPolicyOffers(bonus), strategy.branch);
      if (offer) applyPolicy(bonus, offer);
    }
  }
  return {
    strategy,
    stagesCleared,
    counterAttacks,
    outposts,
    totalTime: totals.time,
    totalLosses: totals.losses,
    lines
  };
}

interface EndlessResult {
  strategy: Strategy;
  wave: number;
  timeSec: number;
  kills: number;
  picks: number;
  mutators: string[];
  survived: boolean;
}

function simulateEndless(strategy: Strategy, maxSeconds = 180): EndlessResult {
  const bonus = createBonusState();
  const battle = new Battle({
    stage: ENDLESS_STAGE,
    stageIndex: 0,
    mode: 'coup',
    roster: COUP_ROSTER,
    bonus,
    totalTime: 0,
    totalLosses: 0,
    totalKills: 0
  });
  battle.begin();
  const state = battle.state;
  const dt = 1 / 60;
  let elapsed = 0;
  let actTimer = 0;
  let picks = 0;
  while (state.phase === 'battle' && elapsed < maxSeconds) {
    if (state.endless?.policyPromptPending) {
      const offer = pickPolicy(nextPolicyOffers(bonus), strategy.branch);
      if (offer) {
        applyPolicy(bonus, offer);
      } else {
        // 政策卡池已满 → 寒夜补给（与 main.ts 保持一致）
        state.playerBase.hp = Math.min(
          state.playerBase.maxHp,
          state.playerBase.hp + Math.round(state.playerBase.maxHp * 0.06)
        );
        state.resource = Math.min(state.maxResource, state.resource + 60);
        battle.gainCommandPoint(2);
      }
      state.endless.policyPromptPending = false;
      picks++;
    }
    actTimer += dt;
    if (actTimer >= 0.15) {
      actTimer = 0;
      act(battle, strategy);
    }
    battle.update(dt);
    elapsed += dt;
  }
  return {
    strategy,
    wave: state.endless?.wave ?? 0,
    timeSec: state.time,
    kills: state.stats.totalKills,
    picks,
    mutators: [...(state.endless?.appliedMutators ?? [])],
    survived: state.phase === 'battle'
  };
}

function simulateDailySample(dateKey: string, strategy: Strategy): string {
  const daily = getDailyChallenge(dateKey);
  const bonus = createBonusState();
  const totals = { time: 0, losses: 0, kills: 0 };
  // 每日挑战单关，敌方基地血量按关卡配置
  const result = simulateStage(daily.stage, 'coup', COUP_ROSTER, bonus, strategy, totals);
  return `${dateKey} ${daily.stage.id} 变体 [${daily.modifierIds.join(', ')}] ${
    result.won ? '胜' : '败'
  } 耗时 ${result.timeSec.toFixed(1)}s 战损 ${result.losses} 歼敌 ${result.kills}`;
}

function fmtTime(sec: number): string {
  return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
}

function main(): void {
  console.log('=== 《1979：汉城冬夜》v0.3 无头平衡模拟 ===\n');
  console.log('【正传六关 · 各策略独立开局（含战后政策三选一）】');
  const coupResults: CampaignResult[] = [];
  for (const strategy of STRATEGIES) {
    const result = simulateCampaign(strategy);
    coupResults.push(result);
    console.log(
      `${strategy.label}(${strategy.id}) → ${result.won ? '通关' : '未通关'} ${result.stagesCleared}/${
        COUP_STAGES.length
      } 关 · 总耗时 ${fmtTime(result.totalTime)} · 累计战损 ${result.totalLosses} · 歼敌 ${
        result.totalKills
      }`
    );
    for (const line of result.stageLines) console.log(line);
  }

  console.log('\n【二周目守城四关】');
  const defenseResults: DefenseResult[] = [];
  for (const strategy of STRATEGIES) {
    const result = simulateDefense(strategy);
    defenseResults.push(result);
    console.log(
      `${strategy.label}(${strategy.id}) → ${result.stagesCleared}/${DEFENSE_STAGES.length} 关 · 反攻 ${
        result.counterAttacks
      } 次 · 拆前哨 ${result.outposts} 座 · 总耗时 ${fmtTime(result.totalTime)} · 战损 ${
        result.totalLosses
      }`
    );
    for (const line of result.lines) console.log(line);
  }

  console.log('\n【无尽 · 景福宫寒夜（模拟至阵亡或 420s 上限）】');
  const endlessResults: EndlessResult[] = [];
  for (const strategy of STRATEGIES) {
    const result = simulateEndless(strategy, 420);
    endlessResults.push(result);
    console.log(
      `${strategy.label}(${strategy.id}) → 第 ${result.wave} 波 · 耗时 ${result.timeSec.toFixed(
        1
      )}s · 歼敌 ${result.kills} · 政策 ${result.picks} 次 · 变体 [${
        result.mutators.join(', ') || '无'
      }]${result.survived ? ' · 仍存活' : ''}`
    );
  }

  console.log('\n【每日挑战样例】');
  console.log(simulateDailySample('2026-12-15', STRATEGIES[0]));
  console.log(simulateDailySample('2026-12-16', STRATEGIES[0]));

  // 护栏：任何策略在正传一关都赢不了 / 模拟崩溃时以非零退出
  const anyCoupClear = coupResults.some((r) => r.stagesCleared > 0);
  if (!anyCoupClear) {
    throw new Error('所有策略在正传均未通关任何关卡，请检查数值或脚本！');
  }
  const balanced = coupResults.find((r) => r.strategy.id === 'balanced');
  if (balanced && !balanced.won) {
    console.warn('\n[提示] 均衡策略未能通关正传六关，建议关注关卡难度曲线。');
  }
  console.log('\n模拟完成。');
}

main();
