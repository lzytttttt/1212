import type { TelegramEventDef } from './schemas';

/**
 * 战中「急电抉择」事件库（docs/v0.1/03_GAMEPLAY_DEPTH_DESIGN.md §4）。
 * 顶部电报条不强制暂停战斗，10 秒内二选一；正负收益全部数据化。
 */

export const TELEGRAM_TIME_LIMIT = 10;

export const TELEGRAM_EVENTS: Record<string, TelegramEventDef> = {
  minister_missing: {
    id: 'minister_missing',
    title: '卢部长翻墙失踪',
    text: '国防部长卢载铉翻出国防部围墙，汉城全城通缉还是截留经费？',
    choices: [
      {
        key: 'A',
        label: '全城通缉广播',
        effects: [
          { enemyAttackSlow: { seconds: 10, mult: 0.8 }, paperBurst: true },
          { morale: 8 },
          { toast: '全城通缉广播！敌军攻速 -20%，持续 10 秒', sfx: 'phoneRing' }
        ]
      },
      {
        key: 'B',
        label: '截留国防部经费',
        effects: [
          { resource: 120, enemySpawnRate: 0.85 },
          { morale: -5 },
          { toast: '截留经费 +120 政治资金，但敌军增援加快 15%', sfx: 'cheer' }
        ]
      }
    ]
  },
  banquet_feast: {
    id: 'banquet_feast',
    title: '景福宫30团宴会厅加菜',
    text: '30警备团宴会厅请示：今夜是加菜犒劳，还是现场发表忠诚讲话？',
    choices: [
      {
        key: 'A',
        label: '拨款犒劳 (-70)',
        cost: 70,
        effects: [
          { baseHealRatio: 0.2, resetUnitCooldowns: true },
          { morale: 10 },
          { toast: '宴会厅加菜！阵地回血 20%，全兵种立即就绪', sfx: 'cheer' }
        ]
      },
      {
        key: 'B',
        label: '现场发表忠诚讲话',
        effects: [
          { loyalCheer: { seconds: 4, atkMult: 1.2, healRatio: 0.1 } },
          { morale: 5 },
          { toast: '现场发表忠诚讲话！全军士气与攻速小幅提升', sfx: 'cheer' }
        ]
      }
    ]
  },
  president_delay: {
    id: 'president_delay',
    title: '总统裁可拖延战',
    text: '崔圭夏总统迟迟不肯在裁可书上签字，是强硬施压还是先斩后奏？',
    choices: [
      {
        key: 'A',
        label: '强硬施压',
        effects: [
          { incomePenalty: { seconds: 6, mult: 0.5 }, delayedBudget: { seconds: 6, amount: 180 } },
          { morale: -6 },
          { toast: '强硬施压：资金恢复减半 6 秒，随后发放 +180 特别预算' }
        ]
      },
      {
        key: 'B',
        label: '先斩后奏',
        effects: [
          { airdrops: [{ unitId: 'airborne1', count: 2 }], bossEnrage: true },
          { morale: 2 },
          { toast: '先斩后奏：2 名空输旅空降，但敌方 Boss 立刻进入狂怒', sfx: 'warning' }
        ]
      }
    ]
  },
  defense_minister_missing: {
    id: 'defense_minister_missing',
    title: '卢部长翻墙失踪',
    text: '国防部长翻墙出逃，首都警备司令部是否发布全城通缉广播？',
    choices: [
      {
        key: 'A',
        label: '全城通缉广播',
        effects: [
          { enemyAttackSlow: { seconds: 10, mult: 0.8 }, paperBurst: true },
          { morale: 8 },
          { toast: '全城通缉广播！叛军攻速 -20%，持续 10 秒', sfx: 'phoneRing' }
        ]
      },
      {
        key: 'B',
        label: '截留国防部经费',
        effects: [
          { resource: 120, enemySpawnRate: 0.85 },
          { morale: -5 },
          { toast: '截留经费 +120 政治资金，但叛军增援加快 15%', sfx: 'cheer' }
        ]
      }
    ]
  },
  defense_banquet_feast: {
    id: 'defense_banquet_feast',
    title: '景福宫30团宴会厅加菜',
    text: '死守中的30警备团请示：宴会厅还剩最后一批罐头，如何处置？',
    choices: [
      {
        key: 'A',
        label: '拨款犒劳 (-70)',
        cost: 70,
        effects: [
          { baseHealRatio: 0.2, resetUnitCooldowns: true },
          { morale: 10 },
          { toast: '宴会厅加菜！阵地回血 20%，全兵种立即就绪', sfx: 'cheer' }
        ]
      },
      {
        key: 'B',
        label: '现场发表忠诚讲话',
        effects: [
          { loyalCheer: { seconds: 4, atkMult: 1.2, healRatio: 0.1 } },
          { morale: 5 },
          { toast: '现场发表忠诚讲话！全军士气与攻速小幅提升', sfx: 'cheer' }
        ]
      }
    ]
  },
  defense_president_delay: {
    id: 'defense_president_delay',
    title: '总统裁可拖延战',
    text: '总统的裁可书仍未签署，首都防线该如何争取时间？',
    choices: [
      {
        key: 'A',
        label: '强硬施压',
        effects: [
          { incomePenalty: { seconds: 6, mult: 0.5 }, delayedBudget: { seconds: 6, amount: 180 } },
          { morale: -6 },
          { toast: '强硬施压：资金恢复减半 6 秒，随后发放 +180 特别预算' }
        ]
      },
      {
        key: 'B',
        label: '先斩后奏',
        effects: [
          { airdrops: [{ unitId: 'def_swc', count: 2 }], bossEnrage: true },
          { morale: 2 },
          { toast: '先斩后奏：2 名忠义特战兵驰援，但叛军 Boss 立刻进入狂怒', sfx: 'warning' }
        ]
      }
    ]
  }
};
