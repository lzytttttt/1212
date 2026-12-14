import type { PortraitId } from '../art/portraitPainter';
import type { CampaignMode } from '../data/schemas';

/** LocalStorage 战役进度、历史评级与角色像素图鉴（Milestone 4） */

export type RankId = 'S' | 'A' | 'B' | 'C';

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
    tutorialSeen: false
  };
}

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptySave();
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const base = createEmptySave();
    return {
      ...base,
      ...parsed,
      version: 1,
      clearedStages: Array.isArray(parsed.clearedStages) ? parsed.clearedStages : [],
      codex: Array.isArray(parsed.codex) ? (parsed.codex as PortraitId[]) : [],
      bestRank: parsed.bestRank ?? {},
      bestTime: parsed.bestTime ?? {},
      tutorialSeen: parsed.tutorialSeen === true,
      reverseUnlocked: parsed.reverseUnlocked === true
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
    if (timeSec < 760 && losses <= 110) return 'S';
    if (losses > 200) return 'B';
    return 'A';
  }
  if (timeSec < 640 && losses <= 60) return 'S';
  if (losses > 110) return 'B';
  return 'A';
}

export function rankLabel(mode: CampaignMode, rank: RankId): string {
  return RANK_LABEL[mode][rank];
}

export function rankWeight(rank: string): number {
  const id = rank.charAt(0) as RankId;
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

export function recordStageClear(current: SaveData, record: ClearRecord): SaveData {
  const next: SaveData = {
    ...current,
    clearedStages: [...new Set([...current.clearedStages, record.stageId])],
    bestRank: { ...current.bestRank },
    bestTime: { ...current.bestTime },
    codex: [...new Set([...current.codex, ...record.portraits])],
    totalKills: current.totalKills + record.kills,
    totalLosses: current.totalLosses + record.losses,
    tutorialSeen: current.tutorialSeen || record.stageId === 'coup-01'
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
    const allCoup = ['coup-01', 'coup-02', 'coup-03', 'coup-04'].every((id) =>
      next.clearedStages.includes(id)
    );
    if (allCoup) next.reverseUnlocked = true;
  }
  persistSave(next);
  return next;
}

export function recordStageProgress(current: SaveData, stageId: string): SaveData {
  if (current.clearedStages.includes(stageId)) return current;
  const next: SaveData = {
    ...current,
    clearedStages: [...current.clearedStages, stageId],
    tutorialSeen: current.tutorialSeen || stageId === 'coup-01'
  };
  persistSave(next);
  return next;
}
