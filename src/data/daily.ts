import type { StageDef } from './schemas';
import { COUP_STAGES } from './stages';
import { MODIFIERS } from './modifiers';

/**
 * v0.3 每日挑战：按 YYYY-MM-DD 日期字符串确定性生成「一关 + 两个关卡变体」。
 * 纯函数，不读写存档/DOM，可被测试与平衡模拟复用。
 */

export interface DailyChallenge {
  dateKey: string;
  stage: StageDef;
  modifierIds: string[];
}

export function dailyDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** 简单稳定的 32 位 FNV-1a 哈希（带盐） */
function hashString(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function getDailyChallenge(dateKey: string): DailyChallenge {
  const stages = COUP_STAGES;
  const stageList = stages.length > 0 ? stages : [];
  const stageHash = hashString(`stage:${dateKey}`);
  const baseStage = stageList[stageHash % stageList.length];
  const modCount = MODIFIERS.length;
  const first = hashString(`modA:${dateKey}`) % modCount;
  const secondOffset = 1 + (hashString(`modB:${dateKey}`) % Math.max(1, modCount - 1));
  const second = (first + secondOffset) % modCount;
  const modifierIds = [MODIFIERS[first].id, MODIFIERS[second].id];
  const stage: StageDef = {
    ...baseStage,
    id: `daily-${dateKey}`,
    title: `每日挑战 · ${baseStage.title}`,
    modifiers: modifierIds
  };
  return { dateKey, stage, modifierIds };
}
