import type { PortraitId } from '../art/portraitPainter';
import type { CampaignMode } from '../data/schemas';
import { COUP_STAGES } from '../data/stages';

/** LocalStorage 战役进度、历史评级、角色像素图鉴与 v0.3 无尽/每日记录 */

export type RankId = 'S' | 'A' | 'B' | 'C';
export type CutsceneMode = 'all' | 'unseen' | 'off';

export interface EndlessBest {
  wave: number;
  timeSec: number;
  kills: number;
}

export interface DailyBest {
  rank: string;
  timeSec: number;
}

export interface SaveData {
  version: 1;
  clearedStages: string[];
  bestRank: Record<string, string>;
  codex: PortraitId[];
  reverseUnlocked: boolean;
  totalKills: number;
  totalLosses: number;
  bestTime: Record<string, number>;
  /** v0.2 首关首次游玩微引导是否已展示 */
  tutorialSeen: boolean;
  /** v0.3 守城微引导是否已展示（不再被无尽模式污染） */
  defenseTutorialSeen: boolean;
  /** v0.4.5 无尽模式独立微引导是否已展示 */
  endlessTutorialSeen: boolean;
  /** v0.3 无尽模式最佳记录 */
  endlessBest: EndlessBest | null;
  /** v0.3 每日挑战最佳记录（按 YYYY-MM-DD） */
  dailyBest: Record<string, DailyBest>;
  /** v0.4 已观看过的过场 ID（unseen 模式下自动略过） */
  seenCutscenes: string[];
  /** v0.4 剧情演出模式：完整 / 仅首次 / 关闭（默认 unseen） */
  cutsceneMode: CutsceneMode;
}

const STORAGE_KEY = 'seoul-1979-rts.save.v1';

const RANK_LABEL: Record<CampaignMode, Record<RankId, string>> = {
  coup: {
    S: 'S级 · 大统领的诞生',
    A: 'A级 · 忠诚的胜利',
    B: 'B级 · 惨胜汉城夜',
    C: 'C级 · 功亏一篑'
  },
  defense: {
    S: 'S级 · 汉城守夜人',
    A: 'A级 · 首都的死守',
    B: 'B级 · 血染汉江',
    C: 'C级 · 防线崩溃'
  }
};

const RANK_WEIGHT: Record<RankId, number> = { C: 0, B: 1, A: 2, S: 3 };

export const COUP_S_RANK_TIME = 1140;
export const COUP_S_RANK_LOSSES = 150;
export const COUP_B_RANK_LOSSES = 280;
export const DEFENSE_S_RANK_TIME = 640;
export const DEFENSE_S_RANK_LOSSES = 60;
export const DEFENSE_B_RANK_LOSSES = 110;
export const DAILY_S_RANK_TIME = 190;
export const DAILY_S_RANK_LOSSES = 25;
export const DAILY_B_RANK_LOSSES = 50;

function createEmptySave(): SaveData {
  return {
    version: 1,
    clearedStages: [],
    bestRank: {},
    codex: [],
    reverseUnlocked: false,
    totalKills: 0,
    totalLosses: 0,
    bestTime: {},
    tutorialSeen: false,
    defenseTutorialSeen: false,
    endlessTutorialSeen: false,
    endlessBest: null,
    dailyBest: {},
    seenCutscenes: [],
    cutsceneMode: 'unseen'
  };
}

function normalizeCutsceneMode(value: unknown): CutsceneMode {
  return value === 'all' || value === 'unseen' || value === 'off' ? value : 'unseen';
}

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptySave();
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const base = createEmptySave();
    const endless =
      parsed.endlessBest &&
      typeof parsed.endlessBest.wave === 'number' &&
      typeof parsed.endlessBest.timeSec === 'number' &&
      typeof parsed.endlessBest.kills === 'number'
        ? {
            wave: parsed.endlessBest.wave,
            timeSec: parsed.endlessBest.timeSec,
            kills: parsed.endlessBest.kills
          }
        : null;
    return {
      ...base,
      ...parsed,
      version: 1,
      clearedStages: Array.isArray(parsed.clearedStages) ? parsed.clearedStages : [],
      codex: Array.isArray(parsed.codex) ? (parsed.codex as PortraitId[]) : [],
      bestRank: parsed.bestRank ?? {},
      bestTime: parsed.bestTime ?? {},
      tutorialSeen: parsed.tutorialSeen === true,
      defenseTutorialSeen: parsed.defenseTutorialSeen === true,
      endlessTutorialSeen: parsed.endlessTutorialSeen === true,
      endlessBest: endless,
      dailyBest: parsed.dailyBest && typeof parsed.dailyBest === 'object' ? parsed.dailyBest : {},
      seenCutscenes: Array.isArray(parsed.seenCutscenes)
        ? [...new Set(parsed.seenCutscenes.filter((id): id is string => typeof id === 'string'))]
        : [],
      cutsceneMode: normalizeCutsceneMode(parsed.cutsceneMode)
    };
  } catch {
    return createEmptySave();
  }
}

export function persistSave(data: SaveData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // 隐私模式下 LocalStorage 可能不可写，静默降级
  }
}

export function computeRank(mode: CampaignMode, timeSec: number, losses: number): RankId {
  if (mode === 'coup') {
    if (timeSec < COUP_S_RANK_TIME && losses <= COUP_S_RANK_LOSSES) return 'S';
    if (losses > COUP_B_RANK_LOSSES) return 'B';
    return 'A';
  }
  if (timeSec < DEFENSE_S_RANK_TIME && losses <= DEFENSE_S_RANK_LOSSES) return 'S';
  if (losses > DEFENSE_B_RANK_LOSSES) return 'B';
  return 'A';
}

/** v0.3：每日挑战单关评级 */
export function computeDailyRank(timeSec: number, losses: number): RankId {
  if (timeSec < DAILY_S_RANK_TIME && losses <= DAILY_S_RANK_LOSSES) return 'S';
  if (losses > DAILY_B_RANK_LOSSES) return 'B';
  return 'A';
}

export function rankCriteriaText(mode: CampaignMode): string {
  if (mode === 'coup') {
    return `S：总耗时 < ${Math.floor(COUP_S_RANK_TIME / 60)}:${String(COUP_S_RANK_TIME % 60).padStart(2, '0')} 且累计战损 ≤ ${COUP_S_RANK_LOSSES}；战损 > ${COUP_B_RANK_LOSSES} 降为 B；失败 C`;
  }
  return `S：总耗时 < ${Math.floor(DEFENSE_S_RANK_TIME / 60)}:${String(DEFENSE_S_RANK_TIME % 60).padStart(2, '0')} 且累计战损 ≤ ${DEFENSE_S_RANK_LOSSES}；战损 > ${DEFENSE_B_RANK_LOSSES} 降为 B；失败 C`;
}

export function dailyCriteriaText(): string {
  return `S：耗时 < ${DAILY_S_RANK_TIME}s 且战损 ≤ ${DAILY_S_RANK_LOSSES}；战损 > ${DAILY_B_RANK_LOSSES} 降为 B；失败显示「挑战失败」`;
}

export function rankLabel(mode: CampaignMode, rank: RankId): string {
  return RANK_LABEL[mode][rank];
}

export function rankWeight(rank: string): number {
  // 每日挑战“最佳评级”可能带前缀文案（如 “S级 · 大统领的诞生”）
  const id = rank.trim().charAt(0) as RankId;
  return RANK_WEIGHT[id] ?? -1;
}

export interface ClearRecord {
  mode: CampaignMode;
  stageId: string;
  stageIndex: number;
  rank: RankId;
  timeSec: number;
  kills: number;
  losses: number;
  portraits: PortraitId[];
}

function isDefenseStageId(stageId: string): boolean {
  return stageId.startsWith('defense-') || stageId === 'endless-gyeongbok';
}

export function recordStageClear(current: SaveData, record: ClearRecord): SaveData {
  const next: SaveData = {
    ...current,
    clearedStages: [...new Set([...current.clearedStages, record.stageId])],
    bestRank: { ...current.bestRank },
    bestTime: { ...current.bestTime },
    codex: [...new Set([...current.codex, ...record.portraits])],
    totalKills: current.totalKills + record.kills,
    totalLosses: current.totalLosses + record.losses,
    tutorialSeen: current.tutorialSeen || record.stageId === 'coup-01',
    defenseTutorialSeen:
      current.defenseTutorialSeen || isDefenseStageId(record.stageId) || record.mode === 'defense'
  };

  const key = `${record.mode}:final`;
  const previous = next.bestRank[key];
  if (!previous || rankWeight(record.rank) > rankWeight(previous)) {
    next.bestRank[key] = rankLabel(record.mode, record.rank);
  }
  const timeKey = `${record.mode}:time`;
  if (!next.bestTime[timeKey] || record.timeSec < next.bestTime[timeKey]) {
    next.bestTime[timeKey] = record.timeSec;
  }
  if (record.mode === 'coup') {
    const allCoup = COUP_STAGES.every((stage) => next.clearedStages.includes(stage.id));
    if (allCoup) next.reverseUnlocked = true;
  }
  persistSave(next);
  return next;
}

export function recordStageProgress(
  current: SaveData,
  stageId: string,
  portraits: readonly PortraitId[] = []
): SaveData {
  const tutorialTouched = stageId === 'coup-01';
  const defenseTouched = isDefenseStageId(stageId) && stageId !== 'endless-gyeongbok';
  const codex = [...new Set([...current.codex, ...portraits])];
  const codexChanged = codex.length !== current.codex.length;
  if (
    current.clearedStages.includes(stageId) &&
    (!tutorialTouched || current.tutorialSeen) &&
    (!defenseTouched || current.defenseTutorialSeen) &&
    !codexChanged
  ) {
    return current;
  }
  const next: SaveData = {
    ...current,
    clearedStages: [...new Set([...current.clearedStages, stageId])],
    codex,
    tutorialSeen: current.tutorialSeen || tutorialTouched,
    defenseTutorialSeen: current.defenseTutorialSeen || defenseTouched
  };
  persistSave(next);
  return next;
}

export function markDefenseTutorialSeen(current: SaveData): SaveData {
  if (current.defenseTutorialSeen) return current;
  const next: SaveData = { ...current, defenseTutorialSeen: true };
  persistSave(next);
  return next;
}

export function markEndlessTutorialSeen(current: SaveData): SaveData {
  if (current.endlessTutorialSeen) return current;
  const next: SaveData = { ...current, endlessTutorialSeen: true };
  persistSave(next);
  return next;
}

/* ------------------------------------------------------------------ */
/* v0.4 过场观看记录 / 三档剧情模式                                     */
/* ------------------------------------------------------------------ */

export function markCutsceneSeen(current: SaveData, cutsceneId: string): SaveData {
  if (!cutsceneId || current.seenCutscenes.includes(cutsceneId)) return current;
  const next: SaveData = {
    ...current,
    seenCutscenes: [...current.seenCutscenes, cutsceneId]
  };
  persistSave(next);
  return next;
}

export function setCutsceneMode(current: SaveData, mode: CutsceneMode): SaveData {
  if (current.cutsceneMode === mode) return current;
  const next: SaveData = { ...current, cutsceneMode: normalizeCutsceneMode(mode) };
  persistSave(next);
  return next;
}

/** 默认 'unseen'：首次自动播放，已看过的重打自动跳过 */
export function shouldPlayCutscene(save: SaveData, cutsceneId: string): boolean {
  if (save.cutsceneMode === 'off') return false;
  if (save.cutsceneMode === 'all') return true;
  return !save.seenCutscenes.includes(cutsceneId);
}

export interface EndlessResult {
  wave: number;
  timeSec: number;
  kills: number;
}

export function recordEndlessResult(
  current: SaveData,
  result: EndlessResult
): { save: SaveData; newRecord: boolean; best: EndlessBest } {
  const previous = current.endlessBest;
  const better =
    !previous ||
    result.wave > previous.wave ||
    (result.wave === previous.wave && result.timeSec > previous.timeSec);
  const best: EndlessBest = better
    ? { wave: result.wave, timeSec: result.timeSec, kills: result.kills }
    : { ...previous! };
  const next: SaveData = {
    ...current,
    endlessTutorialSeen: true,
    endlessBest: best
  };
  persistSave(next);
  return { save: next, newRecord: better, best };
}

export interface DailyResult {
  rank: RankId;
  timeSec: number;
  kills: number;
}

export function recordDailyResult(
  current: SaveData,
  dateKey: string,
  result: DailyResult
): { save: SaveData; newRecord: boolean; best: DailyBest } {
  const previous = current.dailyBest[dateKey];
  const better =
    !previous ||
    rankWeight(result.rank) > rankWeight(previous.rank) ||
    (rankWeight(result.rank) === rankWeight(previous.rank) &&
      result.timeSec < previous.timeSec);
  const best: DailyBest = better
    ? { rank: rankLabel('coup', result.rank), timeSec: result.timeSec }
    : { ...previous };
  const next: SaveData = {
    ...current,
    dailyBest: { ...current.dailyBest, [dateKey]: best }
  };
  persistSave(next);
  return { save: next, newRecord: better, best };
}
