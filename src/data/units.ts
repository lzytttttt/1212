import type { CampaignMode, SkillDef, UnitDef } from './schemas';
import { COUP_SKILLS, DEFENSE_SKILLS } from './skills';

/**
 * 兵种配置表（docs/v0.1/03_GAMEPLAY_DEPTH_DESIGN.md）。
 * 移动速度整体压低 28%、生命值整体上调 40%，单关拉锯控制在 2.5~4 分钟。
 * 正传：保安司视角；二周目：首都警备司令部视角。
 */

export const PLAYER_UNIT_ORDER = ['kc_agent', 'g30_inf', 'airborne1', 'div9_mortar', 'patton', 'hero_jeep'] as const;

export const PLAYER_UNITS: Record<string, UnitDef> = {
  kc_agent: {
    id: 'kc_agent',
    name: '保安司搜查官',
    team: 'player',
    cost: 30,
    cooldown: 2.2,
    lane: 'lower',
    role: 'suppression',
    stats: { hp: 126, dmg: 11, range: 54, speed: 19, fireRate: 0.82, splash: 0, armorClass: 'light' },
    traits: { slowOnHit: 1.6 },
    counters: { assault: 1.2, infantry: 1.1, artillery: 1.05, armor: 0.55, boss: 0.7 },
    spriteKey: 'kc_agent',
    shouts: ['请回西冰库喝茶！', '传票带好，跟我走！'],
    description: '低费压制，命中减速敌方突击兵'
  },
  g30_inf: {
    id: 'g30_inf',
    name: '30警备团步兵',
    team: 'player',
    cost: 45,
    cooldown: 2.8,
    lane: 'upper',
    role: 'shield',
    stats: { hp: 266, dmg: 12, range: 42, speed: 15, fireRate: 0.95, splash: 0, armorClass: 'shield' },
    traits: { coverReduction: 0.22 },
    counters: { infantry: 1.25, suppression: 1.15, assault: 1.0, artillery: 0.8, armor: 0.45, boss: 0.65 },
    spriteKey: 'g30_inf',
    shouts: ['忠！诚！', '防爆盾顶上！'],
    description: '防爆盾抗线，怕迫击炮'
  },
  airborne1: {
    id: 'airborne1',
    name: '第1空输特战旅',
    team: 'player',
    cost: 70,
    cooldown: 4.0,
    lane: 'lower',
    role: 'assault',
    stats: { hp: 217, dmg: 15, range: 58, speed: 23, fireRate: 0.48, splash: 0, armorClass: 'light' },
    traits: { airdrop: true },
    counters: { artillery: 1.4, suppression: 1.2, infantry: 1.0, shield: 0.9, armor: 0.7, boss: 0.8 },
    spriteKey: 'airborne1',
    shouts: ['空输伞降突击！', '黑贝雷，上！'],
    description: '伞降切后排，专打炮兵'
  },
  div9_mortar: {
    id: 'div9_mortar',
    name: '9师团白马炮兵',
    team: 'player',
    cost: 95,
    cooldown: 5.2,
    lane: 'upper',
    role: 'artillery',
    stats: { hp: 203, dmg: 38, range: 132, speed: 12, fireRate: 2.1, splash: 32, armorClass: 'light' },
    traits: { mortarArc: true, ignoresCover: true },
    counters: { shield: 1.35, infantry: 1.2, suppression: 1.05, artillery: 1.0, armor: 0.75, boss: 0.9 },
    spriteKey: 'div9_mortar',
    shouts: ['白马炮火覆盖！', '坐标已校准！'],
    description: '抛物线炮击无视掩体，留弹坑'
  },
  patton: {
    id: 'patton',
    name: 'M48A3巴顿坦克',
    team: 'player',
    cost: 165,
    cooldown: 9.0,
    lane: 'center',
    role: 'armor',
    stats: { hp: 882, dmg: 58, range: 104, speed: 10, fireRate: 2.05, splash: 28, armorClass: 'heavy' },
    traits: { leavesTrackDecal: true, leavesWreckDecal: true },
    counters: { infantry: 1.35, shield: 1.2, artillery: 1.45, suppression: 1.2, armor: 0.9, boss: 1.0 },
    isTank: true,
    spriteKey: 'patton',
    shouts: ['巴顿碾压！', '履带压上去！'],
    description: '重甲推进，免疫轻武器击退'
  },
  hero_jeep: {
    id: 'hero_jeep',
    name: '全斗焕指挥吉普',
    team: 'player',
    cost: 220,
    cooldown: 18.0,
    maxActive: 1,
    lane: 'center',
    role: 'command',
    stats: { hp: 1008, dmg: 22, range: 96, speed: 13, fireRate: 0.45, splash: 0, armorClass: 'heavy' },
    traits: { aura: { range: 92, atkMult: 1.22, spdMult: 1.1 }, leavesTrackDecal: true },
    counters: { infantry: 1.2, suppression: 1.1 },
    isHero: true,
    spriteKey: 'hero_jeep',
    shouts: ['全军听我号令！', '本司令亲自督战！'],
    description: '限 1 辆，提供攻速/士气光环'
  }
};

export const ENEMY_UNITS: Record<string, UnitDef> = {
  guard: {
    id: 'guard',
    name: '官邸卫兵',
    team: 'enemy',
    lane: 'any',
    role: 'infantry',
    stats: { hp: 134, dmg: 10, range: 48, speed: 15, fireRate: 1.0, splash: 0, armorClass: 'light' },
    counters: { suppression: 1.15, artillery: 0.8 },
    spriteKey: 'guard',
    reward: 12
  },
  mp_white: {
    id: 'mp_white',
    name: '陆本白盔宪兵',
    team: 'enemy',
    lane: 'upper',
    role: 'shield',
    stats: { hp: 235, dmg: 14, range: 60, speed: 14, fireRate: 0.88, splash: 0, armorClass: 'shield' },
    traits: { coverReduction: 0.2 },
    counters: { infantry: 1.15, suppression: 1.1, armor: 0.5, artillery: 0.8 },
    spriteKey: 'mp_white',
    reward: 16
  },
  swc_elite: {
    id: 'swc_elite',
    name: '忠义特战兵',
    team: 'enemy',
    lane: 'lower',
    role: 'assault',
    stats: { hp: 301, dmg: 16, range: 66, speed: 18, fireRate: 0.6, splash: 0, armorClass: 'light' },
    counters: { artillery: 1.5, suppression: 1.25, shield: 1.1, armor: 1.2, boss: 0.8 },
    spriteKey: 'swc_elite',
    reward: 24
  },
  enemy_apc: {
    id: 'enemy_apc',
    name: '警备装甲车',
    team: 'enemy',
    lane: 'center',
    role: 'armor',
    stats: { hp: 644, dmg: 36, range: 92, speed: 10, fireRate: 1.9, splash: 24, armorClass: 'heavy' },
    counters: { infantry: 1.35, shield: 1.25, suppression: 1.2, artillery: 1.1, armor: 1.0 },
    isTank: true,
    traits: { leavesTrackDecal: true, leavesWreckDecal: true },
    spriteKey: 'enemy_apc',
    reward: 42
  },
  enemy_mortar: {
    id: 'enemy_mortar',
    name: '守军迫击炮',
    team: 'enemy',
    lane: 'upper',
    role: 'artillery',
    stats: { hp: 205, dmg: 34, range: 128, speed: 12, fireRate: 2.2, splash: 28, armorClass: 'light' },
    traits: { mortarArc: true, ignoresCover: true },
    counters: { shield: 1.35, infantry: 1.2, armor: 0.75, boss: 0.9 },
    spriteKey: 'div9_mortar',
    reward: 28
  },
  boss_jeong: {
    id: 'boss_jeong',
    name: '郑昇和总长',
    team: 'enemy',
    lane: 'center',
    role: 'boss',
    stats: { hp: 825, dmg: 26, range: 74, speed: 13, fireRate: 0.75, splash: 0, armorClass: 'boss' },
    counters: { suppression: 1.1, artillery: 1.15 },
    isBoss: true,
    spriteKey: 'boss_jeong',
    reward: 100
  },
  boss_kim_jg: {
    id: 'boss_kim_jg',
    name: '宪兵监金晋基',
    team: 'enemy',
    lane: 'center',
    role: 'boss',
    stats: { hp: 1100, dmg: 30, range: 78, speed: 14, fireRate: 0.68, splash: 0, armorClass: 'boss' },
    counters: { shield: 1.2, assault: 1.1 },
    isBoss: true,
    spriteKey: 'boss_kim_jg',
    reward: 120
  },
  boss_jbj: {
    id: 'boss_jbj',
    name: '特战司令郑柄宙',
    team: 'enemy',
    lane: 'center',
    role: 'boss',
    stats: { hp: 1125, dmg: 32, range: 76, speed: 14, fireRate: 0.72, splash: 0, armorClass: 'boss' },
    counters: { infantry: 1.2, shield: 1.15 },
    isBoss: true,
    spriteKey: 'boss_jbj',
    reward: 110
  },
  boss_kim_or: {
    id: 'boss_kim_or',
    name: '少校金五郎',
    team: 'enemy',
    lane: 'center',
    role: 'boss',
    stats: { hp: 875, dmg: 22, range: 86, speed: 18, fireRate: 0.36, splash: 0, armorClass: 'boss' },
    counters: { assault: 1.2, suppression: 1.2 },
    isBoss: true,
    spriteKey: 'boss_kim_or',
    reward: 110
  },
  boss_jang: {
    id: 'boss_jang',
    name: '张泰玩·粉碎叛军号',
    team: 'enemy',
    lane: 'center',
    role: 'boss',
    stats: { hp: 2100, dmg: 56, range: 112, speed: 11, fireRate: 1.8, splash: 30, armorClass: 'boss' },
    traits: { leavesTrackDecal: true, leavesWreckDecal: true, enrageAt: 0.5, enrageDmgMult: 1.35, enrageFireRateMult: 0.76 },
    counters: { shield: 1.35, assault: 1.25, artillery: 1.3, infantry: 1.2 },
    isTank: true,
    isBoss: true,
    isJang: true,
    spriteKey: 'boss_jang',
    reward: 220
  },
  boss_bridge: {
    id: 'boss_bridge',
    name: '汉江守备队·装甲指挥车',
    team: 'enemy',
    lane: 'center',
    role: 'boss',
    stats: { hp: 1500, dmg: 40, range: 98, speed: 12, fireRate: 1.7, splash: 28, armorClass: 'boss' },
    traits: { leavesTrackDecal: true, leavesWreckDecal: true, enrageAt: 0.5, enrageDmgMult: 1.3, enrageFireRateMult: 0.8 },
    counters: { shield: 1.25, assault: 1.2, infantry: 1.2 },
    isTank: true,
    isBoss: true,
    spriteKey: 'enemy_apc',
    reward: 160
  },
  boss_jang_final: {
    id: 'boss_jang_final',
    name: '张泰玩·中央厅决战',
    team: 'enemy',
    lane: 'center',
    role: 'boss',
    stats: { hp: 2600, dmg: 62, range: 118, speed: 11, fireRate: 1.7, splash: 32, armorClass: 'boss' },
    traits: { leavesTrackDecal: true, leavesWreckDecal: true, enrageAt: 0.4, enrageDmgMult: 1.4, enrageFireRateMult: 0.72 },
    counters: { shield: 1.35, assault: 1.25, artillery: 1.3, infantry: 1.2 },
    isTank: true,
    isBoss: true,
    isJang: true,
    spriteKey: 'boss_jang',
    reward: 260
  }
};

/* ------------------------------------------------------------------ */
/* 二周目：首都警备司令部视角                                           */
/* ------------------------------------------------------------------ */

export const DEFENDER_UNIT_ORDER = ['def_guard', 'def_mp', 'def_swc', 'def_mortar', 'def_apc', 'def_jang'] as const;

export const DEFENDER_UNITS: Record<string, UnitDef> = {
  def_guard: {
    id: 'def_guard',
    name: '首都警备团哨兵',
    team: 'player',
    cost: 30,
    cooldown: 2.2,
    lane: 'upper',
    role: 'infantry',
    stats: { hp: 150, dmg: 11, range: 48, speed: 15, fireRate: 0.95, splash: 0, armorClass: 'light' },
    counters: { suppression: 1.15, assault: 0.95 },
    spriteKey: 'guard',
    shouts: ['誓死守卫首都！'],
    description: '低费哨兵，稳住上车道'
  },
  def_mp: {
    id: 'def_mp',
    name: '白盔宪兵队',
    team: 'player',
    cost: 45,
    cooldown: 2.8,
    lane: 'upper',
    role: 'shield',
    stats: { hp: 250, dmg: 14, range: 60, speed: 14, fireRate: 0.9, splash: 0, armorClass: 'shield' },
    traits: { coverReduction: 0.2 },
    counters: { infantry: 1.15, suppression: 1.1, artillery: 0.8, armor: 0.5 },
    spriteKey: 'mp_white',
    shouts: ['白盔不退！'],
    description: '盾阵卡住中场'
  },
  def_swc: {
    id: 'def_swc',
    name: '忠义特战兵',
    team: 'player',
    cost: 70,
    cooldown: 4.0,
    lane: 'lower',
    role: 'assault',
    stats: { hp: 310, dmg: 16, range: 64, speed: 18, fireRate: 0.6, splash: 0, armorClass: 'light' },
    counters: { artillery: 1.5, suppression: 1.25, armor: 1.2, shield: 1.1 },
    spriteKey: 'swc_elite',
    shouts: ['忠义特战兵，绝不投降！'],
    description: '下路穿插，专杀炮兵与轻甲'
  },
  def_mortar: {
    id: 'def_mortar',
    name: '首都守备炮兵',
    team: 'player',
    cost: 95,
    cooldown: 5.2,
    lane: 'upper',
    role: 'artillery',
    stats: { hp: 200, dmg: 36, range: 130, speed: 12, fireRate: 2.1, splash: 30, armorClass: 'light' },
    traits: { mortarArc: true, ignoresCover: true },
    counters: { shield: 1.35, infantry: 1.2, armor: 0.75, boss: 0.9 },
    spriteKey: 'div9_mortar',
    shouts: ['坐标已校准，放！'],
    description: '抛物线炮击，专破盾阵'
  },
  def_apc: {
    id: 'def_apc',
    name: '警备装甲车',
    team: 'player',
    cost: 165,
    cooldown: 9.0,
    lane: 'center',
    role: 'armor',
    stats: { hp: 640, dmg: 36, range: 92, speed: 10, fireRate: 1.9, splash: 24, armorClass: 'heavy' },
    traits: { leavesTrackDecal: true, leavesWreckDecal: true },
    counters: { infantry: 1.35, shield: 1.25, suppression: 1.2, artillery: 1.1 },
    isTank: true,
    spriteKey: 'enemy_apc',
    shouts: ['装甲车顶上！'],
    description: '中道重甲，为步兵提供移动掩体'
  },
  def_jang: {
    id: 'def_jang',
    name: '张泰玩·粉碎叛军号',
    team: 'player',
    cost: 220,
    cooldown: 18.0,
    maxActive: 1,
    lane: 'center',
    role: 'command',
    stats: { hp: 1000, dmg: 30, range: 100, speed: 10, fireRate: 1.1, splash: 30, armorClass: 'heavy' },
    traits: {
      aura: { range: 88, atkMult: 1.15, spdMult: 1.08 },
      leavesTrackDecal: true,
      leavesWreckDecal: true,
      enrageAt: 0.5,
      enrageDmgMult: 1.3,
      enrageFireRateMult: 0.8
    },
    counters: { shield: 1.3, assault: 1.2, artillery: 1.3, infantry: 1.2 },
    isTank: true,
    isJang: true,
    isHero: true,
    spriteKey: 'boss_jang',
    shouts: ['你们这群叛徒混蛋！', '粉碎叛军号，出击！'],
    description: '限 1 辆，红温后炮火更猛'
  }
};

export const ATTACKER_UNITS: Record<string, UnitDef> = {
  atk_agent: {
    id: 'atk_agent',
    name: '保安司搜查官',
    team: 'enemy',
    lane: 'lower',
    role: 'suppression',
    stats: { hp: 150, dmg: 11, range: 54, speed: 19, fireRate: 0.82, splash: 0, armorClass: 'light' },
    traits: { slowOnHit: 1.6 },
    counters: { assault: 1.2, infantry: 1.1, armor: 0.55 },
    spriteKey: 'kc_agent',
    reward: 12
  },
  atk_g30: {
    id: 'atk_g30',
    name: '30警备团步兵',
    team: 'enemy',
    lane: 'upper',
    role: 'shield',
    stats: { hp: 260, dmg: 12, range: 42, speed: 15, fireRate: 0.95, splash: 0, armorClass: 'shield' },
    traits: { coverReduction: 0.2 },
    counters: { infantry: 1.2, suppression: 1.1, armor: 0.45 },
    spriteKey: 'g30_inf',
    reward: 16
  },
  atk_airborne: {
    id: 'atk_airborne',
    name: '第1空输特战旅',
    team: 'enemy',
    lane: 'lower',
    role: 'assault',
    stats: { hp: 230, dmg: 15, range: 58, speed: 21, fireRate: 0.48, splash: 0, armorClass: 'light' },
    traits: { airdrop: true },
    counters: { artillery: 1.4, suppression: 1.2, armor: 0.7 },
    spriteKey: 'airborne1',
    reward: 24
  },
  atk_mortar: {
    id: 'atk_mortar',
    name: '白马炮兵',
    team: 'enemy',
    lane: 'upper',
    role: 'artillery',
    stats: { hp: 220, dmg: 36, range: 130, speed: 12, fireRate: 2.1, splash: 30, armorClass: 'light' },
    traits: { mortarArc: true, ignoresCover: true },
    counters: { shield: 1.35, infantry: 1.2, armor: 0.75 },
    spriteKey: 'div9_mortar',
    reward: 30
  },
  atk_patton: {
    id: 'atk_patton',
    name: 'M48A3巴顿坦克',
    team: 'enemy',
    lane: 'center',
    role: 'armor',
    stats: { hp: 750, dmg: 52, range: 100, speed: 10, fireRate: 2.0, splash: 26, armorClass: 'heavy' },
    traits: { leavesTrackDecal: true, leavesWreckDecal: true },
    counters: { infantry: 1.35, shield: 1.2, artillery: 1.45 },
    isTank: true,
    spriteKey: 'patton',
    reward: 50
  },
  boss_heo: {
    id: 'boss_heo',
    name: '许三守·行动队长',
    team: 'enemy',
    lane: 'lower',
    role: 'boss',
    stats: { hp: 1000, dmg: 24, range: 70, speed: 16, fireRate: 0.62, splash: 0, armorClass: 'boss' },
    counters: { suppression: 1.2, shield: 1.15 },
    isBoss: true,
    spriteKey: 'kc_agent',
    reward: 100
  },
  boss_roh: {
    id: 'boss_roh',
    name: '卢泰愚·白马指挥车',
    team: 'enemy',
    lane: 'center',
    role: 'boss',
    stats: { hp: 1250, dmg: 30, range: 96, speed: 12, fireRate: 0.55, splash: 0, armorClass: 'boss' },
    traits: { leavesTrackDecal: true },
    counters: { infantry: 1.2, artillery: 1.2 },
    isBoss: true,
    isTank: true,
    spriteKey: 'hero_jeep',
    reward: 120
  },
  boss_chun: {
    id: 'boss_chun',
    name: '全斗焕·指挥吉普',
    team: 'enemy',
    lane: 'center',
    role: 'boss',
    stats: { hp: 1700, dmg: 42, range: 105, speed: 11, fireRate: 0.5, splash: 20, armorClass: 'boss' },
    traits: { leavesTrackDecal: true, enrageAt: 0.45, enrageDmgMult: 1.3, enrageFireRateMult: 0.82 },
    counters: { infantry: 1.25, shield: 1.2, assault: 1.15 },
    isBoss: true,
    isTank: true,
    spriteKey: 'hero_jeep',
    reward: 220
  },
  jammer_van: {
    id: 'jammer_van',
    name: '通讯干扰车',
    team: 'enemy',
    lane: 'center',
    role: 'command',
    stats: { hp: 560, dmg: 14, range: 78, speed: 7, fireRate: 1.3, splash: 0, armorClass: 'heavy' },
    counters: { infantry: 1.1, shield: 1.1 },
    isJammer: true,
    spriteKey: 'jammer_van',
    reward: 35
  }
};

export interface Roster {
  id: CampaignMode;
  playerUnits: Record<string, UnitDef>;
  playerOrder: readonly string[];
  enemyUnits: Record<string, UnitDef>;
  playerLabel: string;
  enemyLabel: string;
  skills: readonly SkillDef[];
}

export const COUP_ROSTER: Roster = {
  id: 'coup',
  playerUnits: PLAYER_UNITS,
  playerOrder: PLAYER_UNIT_ORDER,
  enemyUnits: ENEMY_UNITS,
  playerLabel: '保安司',
  enemyLabel: '首都守军',
  skills: COUP_SKILLS
};

export const DEFENSE_ROSTER: Roster = {
  id: 'defense',
  playerUnits: DEFENDER_UNITS,
  playerOrder: DEFENDER_UNIT_ORDER,
  enemyUnits: ATTACKER_UNITS,
  playerLabel: '首都警备司令部',
  enemyLabel: '保安司叛军',
  skills: DEFENSE_SKILLS
};

/** 图鉴所需的头像解锁顺序 */
export const CODEX_PORTRAITS = ['chun', 'roh', 'heo', 'jeong', 'kim_jg', 'jbj', 'kim_or', 'jang', 'jang_rage'] as const;
