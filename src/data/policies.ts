import type { BonusState, PolicyBranch, PolicyDef } from './schemas';

/**
 * v0.2 战后政策树：装甲铁壁 / 特战突袭 / 舆论情报三条流派，每条两层。
 * 每关提供「继续深耕 / 转投另一流派」二选一；三关内任何流派都能走满两层。
 * 所有效果通过 BonusState 数据生效，引擎不硬编码卡牌逻辑。
 */

export const POLICY_BRANCHES: readonly PolicyBranch[] = ['armor', 'raider', 'media'];

export const POLICY_BRANCH_LABEL: Record<PolicyBranch, string> = {
  armor: '装甲铁壁线',
  raider: '特战突袭线',
  media: '舆论情报线'
};

export const POLICY_POOL: readonly PolicyDef[] = [
  {
    id: 'patton_steel',
    branch: 'armor',
    tier: 1,
    title: '装甲铁壁·履带幕墙',
    desc: '巴顿坦克生命 +25%，坦克移动掩护范围 26 → 34px，步兵跟车更耐打。',
    apply: (b) => {
      b.tankHpMult += 0.25;
      b.tankScreenRange += 8;
    }
  },
  {
    id: 'armor_bulwark',
    branch: 'armor',
    tier: 2,
    title: '装甲铁壁·步坦铁幕',
    desc: '固守额外减伤 8%、射程 +5%；步坦协同 +12% 并让坦克回血 +6/s；指挥光环 +25%、吉普造价 -40。',
    apply: (b) => {
      b.fortifyDamageBonus += 0.08;
      b.fortifyRangeBonus += 0.05;
      b.synergyBonus += 0.12;
      b.tankRegen += 6;
      b.heroAuraBonus += 0.25;
      b.heroCostReduce += 40;
      b.cdMult *= 0.95;
    }
  },
  {
    id: 'park_airborne',
    branch: 'raider',
    tier: 1,
    title: '特战突袭·空输突击',
    desc: '空输/突击兵种造价 -15、生命 +30%，下车道切后排伤害 +15%。',
    apply: (b) => {
      b.airborneCostReduce += 15;
      b.airborneHpMult += 0.3;
      b.flankDmgMult += 0.15;
    }
  },
  {
    id: 'raider_night',
    branch: 'raider',
    tier: 2,
    title: '特战突袭·汉城夜刃',
    desc: '切后排伤害再 +30%；技能冷却 -20%、威力 +25%；全兵种冷却 -15%，炮兵/突击伤害 +20%。',
    apply: (b) => {
      b.flankDmgMult += 0.3;
      b.skillCdMult *= 0.8;
      b.skillPowerMult += 0.25;
      b.cdMult *= 0.85;
      b.eliteDmgMult += 0.2;
      b.captureSpeedMult += 0.2;
    }
  },
  {
    id: 'banquet_fund',
    branch: 'media',
    tier: 1,
    title: '舆论情报·宴会厅筹款',
    desc: '基础政治资金 +25%，中场要害资金产出 +30%，守城路障抢修费 -15。',
    apply: (b) => {
      b.incomeMult += 0.25;
      b.captureIncomeMult += 0.3;
      b.repairDiscount += 15;
    }
  },
  {
    id: 'minister_missing',
    branch: 'media',
    tier: 2,
    title: '舆论情报·失踪部长通稿',
    desc: '军心下限锁定 35；急电正面军心 +10；「喂？司令官吗」冷却 -4 秒、资金 +45；敌军移速 -10%。',
    apply: (b) => {
      b.moraleFloor = Math.max(35, b.moraleFloor);
      b.telegramMoraleBonus += 10;
      b.qCdReduce += 4;
      b.qMoneyBonus += 45;
      b.enemySlowMult *= 0.9;
      b.captureSpeedMult += 0.15;
    }
  }
];

export function branchLabel(branch: PolicyBranch): string {
  return POLICY_BRANCH_LABEL[branch];
}

/**
 * 战后政策「继续深耕 / 转线」二选一：
 * 一张是最近流派（或已投入流派）的下一层，另一张轮换另一条流派。
 * 每条流派两层，三关内任何流派都能走到 TIER 2。
 */
export function nextPolicyOffers(bonus: BonusState): PolicyDef[] {
  const candidates = POLICY_BRANCHES.flatMap((branch) => {
    const tier = bonus.branchTiers[branch] + 1;
    const next = POLICY_POOL.find((policy) => policy.branch === branch && policy.tier === tier);
    return next ? [{ branch, policy: next }] : [];
  });
  if (candidates.length === 0) return [];
  const picks = POLICY_BRANCHES.reduce((sum, branch) => sum + bonus.branchTiers[branch], 0);
  const invested = candidates
    .filter((candidate) => bonus.branchTiers[candidate.branch] > 0)
    .sort((a, b) => bonus.branchTiers[b.branch] - bonus.branchTiers[a.branch]);
  const primary =
    candidates.find((candidate) => candidate.branch === bonus.lastBranch) ??
    invested[0] ??
    candidates[0];
  const others = candidates.filter((candidate) => candidate.branch !== primary.branch);
  const secondary = others.length > 0 ? others[picks % others.length] : null;
  return secondary ? [primary.policy, secondary.policy] : [primary.policy];
}

export function applyPolicy(bonus: BonusState, policy: PolicyDef): void {
  policy.apply(bonus);
  bonus.branchTiers[policy.branch] = Math.max(bonus.branchTiers[policy.branch], policy.tier);
  bonus.lastBranch = policy.branch;
}

export function createBonusState(): BonusState {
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
    rCdReduce: 0,
    tankScreenRange: 0,
    fortifyDamageBonus: 0,
    fortifyRangeBonus: 0,
    synergyBonus: 0,
    tankRegen: 0,
    flankDmgMult: 1,
    skillPowerMult: 1,
    telegramMoraleBonus: 0,
    captureIncomeMult: 1,
    moraleFloor: 0,
    repairDiscount: 0,
    branchTiers: { armor: 0, raider: 0, media: 0 },
    lastBranch: null
  };
}
