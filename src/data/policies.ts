import type { BonusState, PolicyBranch, PolicyDef } from './schemas';

/**
 * v0.3 战后政策树：装甲铁壁 / 特战突袭 / 舆论情报三条流派，每条两层。
 * 每关战后三选一（首轮三流派同时出现），每条流派 TIER 2 均包含改变规则的质变效果；
 * 所有效果通过 BonusState 数据生效，引擎不硬编码卡牌逻辑。
 */

export const POLICY_BRANCHES: readonly PolicyBranch[] = ['armor', 'raider', 'media'];

export const POLICY_BRANCH_LABEL: Record<PolicyBranch, string> = {
  armor: '装甲铁壁线',
  raider: '特战突袭线',
  media: '舆论情报线'
};

export const POLICY_BRANCH_SHORT: Record<PolicyBranch, string> = {
  armor: '装甲铁壁',
  raider: '特战突袭',
  media: '舆论情报'
};

export const POLICY_POOL: readonly PolicyDef[] = [
  {
    id: 'patton_steel',
    branch: 'armor',
    tier: 1,
    title: '装甲铁壁·履带幕墙',
    desc: '巴顿坦克生命 +25%，坦克移动掩护范围 26 → 34px，全车道后方友军均可获得掩护。',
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
    desc: '固守线化为野战工事：固守时线后友军视为处于掩体（减伤 20%，迫击炮无视，不叠加上道掩体）。固守额外减伤 8%、射程 +5%；步坦协同 +12% 并让坦克回血 +6/s；指挥光环 +25%、吉普造价 -40、增援冷却 -4s。',
    apply: (b) => {
      b.fortifyFieldCover = true;
      b.fortifyDamageBonus += 0.08;
      b.fortifyRangeBonus += 0.05;
      b.synergyBonus += 0.12;
      b.tankRegen += 6;
      b.heroAuraBonus += 0.25;
      b.heroCostReduce += 40;
      b.rCdReduce += 4;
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
    desc: '切后排伤害再 +30%；击杀敌方炮兵/指挥/Boss 时全兵种冷却立即缩短 1.5 秒；技能冷却 -20%、威力 +25%；全兵种冷却 -15%，炮兵/突击伤害 +20%。',
    apply: (b) => {
      b.flankDmgMult += 0.3;
      b.flankKillCdReduce += 1.5;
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
    desc: '军心下限锁定 35；急电正面军心 +10、时限 +5 秒，逾期时参谋部会按军心收益优先自动代选；「喂？司令官吗」冷却 -4 秒、资金 +45、眩晕 +0.5 秒；敌军移速 -10%。',
    apply: (b) => {
      b.moraleFloor = Math.max(35, b.moraleFloor);
      b.telegramMoraleBonus += 10;
      b.telegramTimeBonus += 5;
      b.telegramAutoResolve = true;
      b.qCdReduce += 4;
      b.qMoneyBonus += 45;
      b.qStunBonus += 0.5;
      b.enemySlowMult *= 0.9;
      b.captureSpeedMult += 0.15;
    }
  }
];

export function branchLabel(branch: PolicyBranch): string {
  return POLICY_BRANCH_LABEL[branch];
}

/**
 * v0.3 战后政策三选一：
 * 返回当前所有可升级流派的下一层卡牌（最多 3 张），最近流派优先，其余按固定顺序。
 * 首轮 lastBranch 为空 → 装甲 / 特战 / 舆论三张全部出现。
 */
export function nextPolicyOffers(bonus: BonusState): PolicyDef[] {
  const byBranch = new Map<PolicyBranch, PolicyDef>();
  for (const branch of POLICY_BRANCHES) {
    const tier = bonus.branchTiers[branch] + 1;
    const next = POLICY_POOL.find((policy) => policy.branch === branch && policy.tier === tier);
    if (next) byBranch.set(branch, next);
  }
  const ordered: PolicyDef[] = [];
  if (bonus.lastBranch && byBranch.has(bonus.lastBranch)) {
    ordered.push(byBranch.get(bonus.lastBranch)!);
    byBranch.delete(bonus.lastBranch);
  }
  for (const branch of POLICY_BRANCHES) {
    const policy = byBranch.get(branch);
    if (policy) ordered.push(policy);
  }
  return ordered.slice(0, 3);
}

export function applyPolicy(bonus: BonusState, policy: PolicyDef): void {
  policy.apply(bonus);
  bonus.branchTiers[policy.branch] = Math.max(bonus.branchTiers[policy.branch], policy.tier);
  bonus.lastBranch = policy.branch;
}

/** HUD 构筑条文案：装甲铁壁 Ⅱ · 特战突袭 Ⅰ */
export function policySummary(bonus: BonusState): string {
  const parts = POLICY_BRANCHES.filter((branch) => bonus.branchTiers[branch] > 0).map((branch) => {
    const tier = bonus.branchTiers[branch];
    const numeral = tier >= 3 ? 'Ⅲ' : tier === 2 ? 'Ⅱ' : 'Ⅰ';
    return `${POLICY_BRANCH_SHORT[branch]} ${numeral}`;
  });
  return parts.length > 0 ? parts.join(' · ') : '尚未选择政策';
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
    fortifyFieldCover: false,
    flankKillCdReduce: 0,
    telegramTimeBonus: 0,
    telegramAutoResolve: false,
    branchTiers: { armor: 0, raider: 0, media: 0 },
    lastBranch: null
  };
}
