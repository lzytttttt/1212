import type { CampaignMode } from './schemas';
import { dailyCriteriaText, rankLabel, type RankId } from '../engine/saveSystem';

/** 《汉城号外》结算数据契约与纯函数构造器（v0.4.5：供 main 与单测共用单一事实源） */

export type NewspaperMode = CampaignMode | 'endless' | 'daily';

export interface NewspaperResult {
  won: boolean;
  mode: NewspaperMode;
  timeSec: number;
  kills: number;
  losses: number;
  /** 无尽 / 每日失败没有字母评级 */
  rank: RankId | null;
  sceneIndex: number;
  reverseJustUnlocked: boolean;
  /** 二周目反攻窗口成功次数 */
  counterAttacks?: number;
  /** v0.3：摧毁敌方前进指挥所次数 */
  outpostsDestroyed?: number;
  /** v0.3：评级阈值说明 */
  rankCriteria?: string;
  /** v0.3：分项战报 / 里程碑 */
  performanceNotes?: string[];
  /** v0.3：历史最佳 / 新纪录说明 */
  bestNote?: string;
  /** v0.3：生效的关卡变体名称 */
  modifiers?: string[];
  /** v0.3：无尽模式结果（单一事实源，正文/评级/复盘的波数均从这里读取） */
  endless?: { wave: number; bestWave: number; newRecord: boolean };
  /** v0.3：每日挑战结果 */
  daily?: { dateKey: string; bestRank: string | null; newRecord: boolean };
}

export interface NewspaperButtons {
  showRetry: boolean;
  retryLabel: string;
  playAgainLabel: string;
}

export function fmtNewsTime(sec: number): string {
  return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(
    Math.floor(sec % 60)
  ).padStart(2, '0')}`;
}

export interface EndlessNewspaperInput {
  wave: number;
  timeSec: number;
  kills: number;
  losses: number;
  sceneIndex: number;
  best: { wave: number; timeSec: number; kills: number };
  newRecord: boolean;
  mutatorIds: readonly string[];
  mutatorNames: readonly string[];
}

export function buildEndlessNewspaperResult(input: EndlessNewspaperInput): NewspaperResult {
  const wave = Math.max(0, Math.floor(input.wave));
  const bestWave = Math.max(0, Math.floor(input.best.wave));
  const notes = [
    `坚守波数：第 ${wave} 波`,
    `历史最佳：第 ${bestWave} 波 · ${fmtNewsTime(input.best.timeSec)} · 歼敌 ${input.best.kills}`,
    input.mutatorIds.length > 0
      ? `经历寒夜变体：${input.mutatorNames.join(' / ')}`
      : '尚未触发寒夜变体'
  ];
  return {
    won: false,
    mode: 'endless',
    timeSec: input.timeSec,
    kills: input.kills,
    losses: input.losses,
    rank: null,
    sceneIndex: input.sceneIndex,
    reverseJustUnlocked: false,
    performanceNotes: notes,
    bestNote: input.newRecord ? '★ 新纪录：寒夜最佳波数已刷新！' : undefined,
    endless: { wave, bestWave, newRecord: input.newRecord }
  };
}

export interface DailyNewspaperInput {
  won: boolean;
  timeSec: number;
  kills: number;
  losses: number;
  rank: RankId | null;
  sceneIndex: number;
  modifierNames: readonly string[];
  best: { rank: string; timeSec: number } | null;
  newRecord: boolean;
  dateKey: string;
}

export function buildDailyNewspaperResult(input: DailyNewspaperInput): NewspaperResult {
  const effectiveRank = input.won ? input.rank : null;
  const note = input.won
    ? `本局耗时 ${fmtNewsTime(input.timeSec)} · 战损 ${input.losses} · 歼敌 ${input.kills}`
    : '挑战失败，今日最佳记录未被覆盖';
  const best = input.best;
  return {
    won: input.won,
    mode: 'daily',
    timeSec: input.timeSec,
    kills: input.kills,
    losses: input.losses,
    rank: effectiveRank,
    sceneIndex: input.sceneIndex,
    reverseJustUnlocked: false,
    rankCriteria: dailyCriteriaText(),
    modifiers: [...input.modifierNames],
    performanceNotes: [note],
    bestNote: best
      ? `今日最佳：${best.rank} · ${fmtNewsTime(best.timeSec)}${
          input.newRecord ? '（新纪录）' : ''
        }`
      : '今日尚无通关记录',
    daily: { dateKey: input.dateKey, bestRank: best?.rank ?? null, newRecord: input.newRecord }
  };
}

/** 复盘明细统一生成：结构化变体与旧文本行去重，保证同名变体只出现一次 */
export function buildNewspaperBreakdownLines(result: NewspaperResult): string[] {
  const lines: string[] = [];
  const seen = new Set<string>();
  const push = (line: string): void => {
    if (!line || seen.has(line)) return;
    seen.add(line);
    lines.push(line);
  };
  const notes = result.performanceNotes ?? [];
  const hasModifierNote = notes.some((note) => note.startsWith('生效变体：'));
  for (const note of notes) push(note);
  if (!hasModifierNote && result.modifiers && result.modifiers.length > 0) {
    push(`生效变体：${result.modifiers.join(' / ')}`);
  }
  if (result.rankCriteria) push(`评级依据：${result.rankCriteria}`);
  return lines;
}

export function deriveNewspaperButtons(result: NewspaperResult): NewspaperButtons {
  const showRetry = !((result.won && result.mode !== 'daily') || result.mode === 'endless');
  const retryLabel = result.mode === 'daily' ? '再战今日挑战' : '重玩本关';
  let playAgainLabel = '重返 1979';
  if (result.mode === 'defense') playAgainLabel = '重守汉城';
  else if (result.mode === 'endless') playAgainLabel = '再守一夜';
  else if (result.mode === 'daily') playAgainLabel = '返回标题';
  return { showRetry, retryLabel, playAgainLabel };
}

/** 每日挑战失败统一显示「挑战失败」；胜利显示评级文案 */
export function newspaperStatRank(result: NewspaperResult): string {
  if (result.mode === 'endless') {
    return `第 ${result.endless?.wave ?? 0} 波`;
  }
  if (result.mode === 'daily') {
    return result.won && result.rank ? rankLabel('coup', result.rank) : '挑战失败';
  }
  return result.rank ? rankLabel(result.mode, result.rank) : '—';
}

/** 无尽号外正文：波数/最佳纪录/新纪录全部来自同一个 result.endless 数据源 */
export function endlessNewspaperSummary(result: NewspaperResult): string {
  const wave = result.endless?.wave ?? 0;
  const bestWave = result.endless?.bestWave ?? 0;
  const record = result.endless?.newRecord
    ? ` 本报确认：今夜坚守至第 ${wave} 波，创下新的寒夜纪录！`
    : ` 历史最佳：第 ${bestWave} 波。`;
  return `本报讯：暴雪封住了汉城最后一盏路灯，首都守军残部一波接一波涌向光化门。保安司阵地坚守到第 ${wave} 波后终于被突破，雪地上只剩下履带印、弹坑和散落的政策传单。${record}`;
}
