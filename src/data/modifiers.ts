import type { ModifierDef } from './schemas';

/**
 * v0.3 关卡变体 / 无尽环境变体库（docs/v0.3/01-gameplay-iteration-spec.md §3.3）。
 * 所有效果均为引擎可消费的纯数据，可在普通关卡、每日挑战与无尽模式复用。
 */

export const MODIFIERS: readonly ModifierDef[] = [
  {
    id: 'blizzard',
    name: '特大暴雪',
    desc: '全兵种部署冷却 +15%，基础资金 -10%。',
    effects: { playerCdMult: 1.15, incomeMult: 0.9 }
  },
  {
    id: 'radio_jam',
    name: '电台干扰',
    desc: '敌军攻速 +10%，军心初始 -8。',
    effects: { enemyAttackMult: 1.1, moraleStartDelta: -8 }
  },
  {
    id: 'white_helm',
    name: '白盔增援',
    desc: '敌军生命 +15%，基础资金 +10%。',
    effects: { enemyHpMult: 1.15, incomeMult: 1.1 }
  },
  {
    id: 'iron_convoy',
    name: '装甲急行军',
    desc: '敌军移速 +15%，增援间隔 -10%。',
    effects: { enemySpeedMult: 1.15, enemySpawnIntervalMult: 0.9 }
  },
  {
    id: 'blackout',
    name: '夜战停电',
    desc: '开局资金 +80，敌军伤害 +8%。',
    effects: { startResourceDelta: 80, enemyDmgMult: 1.08 }
  }
];

const MODIFIER_MAP: Record<string, ModifierDef> = Object.fromEntries(
  MODIFIERS.map((modifier) => [modifier.id, modifier])
);

export function getModifier(id: string): ModifierDef | undefined {
  return MODIFIER_MAP[id];
}

export function modifierNames(ids: readonly string[]): string[] {
  return ids.map((id) => getModifier(id)?.name ?? id);
}

export function modifierSummary(ids: readonly string[]): string {
  if (ids.length === 0) return '';
  return modifierNames(ids).join(' / ');
}
