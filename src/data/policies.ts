import type { PolicyDef } from './schemas';

/**
 * 战间强化卡池（docs/v0.1/03_GAMEPLAY_DEPTH_DESIGN.md）。
 * 每次通关后三选一，全部通过 BonusState 数据生效，引擎不硬编码卡牌逻辑。
 */
export const POLICY_POOL: readonly PolicyDef[] = [
  {
    id: 'bald_glare',
    title: '全斗焕光头致盲光环',
    desc: '指挥吉普造价 -40，光环范围扩大 35%，周围友军额外 +20% 攻击力。',
    apply: (b) => {
      b.heroCostReduce += 40;
      b.heroAuraBonus += 0.2;
    }
  },
  {
    id: 'heo_intel',
    title: '许和平信息战',
    desc: '指挥官技能冷却缩短 20%，中场战略要害占领速度提升 35%。',
    apply: (b) => {
      b.skillCdMult *= 0.8;
      b.captureSpeedMult += 0.35;
    }
  },
  {
    id: 'park_airborne',
    title: '朴熙道空输突击',
    desc: '空输/突击兵种造价 -15，生命值 +30%。',
    apply: (b) => {
      b.airborneCostReduce += 15;
      b.airborneHpMult += 0.3;
    }
  },
  {
    id: 'cut_phone',
    title: '切断陆军本部电话线',
    desc: '「喂？司令官吗」冷却 -4 秒，眩晕 +1.5 秒，额外 +45 政治资金。',
    apply: (b) => {
      b.qCdReduce += 4;
      b.qStunBonus += 1.5;
      b.qMoneyBonus += 45;
    }
  },
  {
    id: 'banquet_fund',
    title: '景福宫宴会厅筹款',
    desc: '基础政治资金恢复 +35%，全兵种部署冷却缩短 18%。',
    apply: (b) => {
      b.incomeMult += 0.35;
      b.cdMult *= 0.82;
    }
  },
  {
    id: 'minister_missing',
    title: '国防部长失踪混乱',
    desc: '敌军移速 -12%，我方炮兵与突击兵伤害 +25%。',
    apply: (b) => {
      b.enemySlowMult *= 0.88;
      b.eliteDmgMult += 0.25;
    }
  },
  {
    id: 'patton_steel',
    title: '汉江大桥重装强化',
    desc: '重装坦克生命值 +35%，终极技能冷却 -7 秒。',
    apply: (b) => {
      b.tankHpMult += 0.35;
      b.rCdReduce += 7;
    }
  }
];

export function createBonusState(): import('./schemas').BonusState {
  return {
    heroCostReduce: 0,
    heroAuraBonus: 0,
    skillCdMult: 1,
    captureSpeedMult: 1,
    airborneCostReduce: 0,
    airborneHpMult: 1,
    qCdReduce: 0,
    qStunBonus: 0,
    qMoneyBonus: 0,
    incomeMult: 1,
    cdMult: 1,
    enemySlowMult: 1,
    eliteDmgMult: 1,
    tankHpMult: 1,
    rCdReduce: 0
  };
}
