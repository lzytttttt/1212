import type { PortraitId } from '../art/portraitPainter';

/**
 * 全项目数据契约。
 * 兵种、关卡、战中演出、急电事件、技能与政策卡必须严格实现本文件接口，
 * 引擎主循环不得硬编码具体关卡分支（docs/v0.1/04_EXTENSIBILITY_DATA_SCHEMAS.md）。
 */

export type Team = 'player' | 'enemy';

/** 公路三车道偏好：重型载具固定中道 */
export type LanePreference = 'upper' | 'center' | 'lower' | 'any';

/** 玩家主动选道：auto 保持 v0.1 的兵种默认偏好 */
export type DeployLane = 'auto' | 'upper' | 'center' | 'lower';

/** 护甲类型决定克制系数与掩体规则 */
export type ArmorClass = 'light' | 'shield' | 'heavy' | 'boss';

/** 战术职能：软克制矩阵的键 */
export type UnitRole = 'infantry' | 'suppression' | 'shield' | 'assault' | 'artillery' | 'armor' | 'command' | 'boss';

export interface UnitStats {
  hp: number;
  dmg: number;
  range: number;
  speed: number;
  /** 两次开火之间的秒数 */
  fireRate: number;
  splash: number;
  armorClass: ArmorClass;
}

export interface UnitTraits {
  /** 伞降进场（第1空输特战旅） */
  airdrop?: boolean;
  /** 抛物线弹道，无视掩体减伤 */
  mortarArc?: boolean;
  /** 命中附带减速 / 降低敌方攻速的秒数 */
  slowOnHit?: number;
  /** 指挥光环：攻速与移速加成 */
  aura?: { range: number; atkMult: number; spdMult: number };
  leavesTrackDecal?: boolean;
  leavesWreckDecal?: boolean;
  /** 血量低于该比例时进入二阶段（红温） */
  enrageAt?: number;
  enrageDmgMult?: number;
  enrageFireRateMult?: number;
  /** 防爆盾正面减伤（0~1），迫击炮无视 */
  coverReduction?: number;
  /** 无视掩体减伤 */
  ignoresCover?: boolean;
}

export interface UnitDef {
  id: string;
  name: string;
  team: Team;
  cost?: number;
  cooldown?: number;
  maxActive?: number;
  lane: LanePreference;
  role: UnitRole;
  stats: UnitStats;
  traits?: UnitTraits;
  /** 对特定职能的伤害倍率（软克制闭环） */
  counters?: Partial<Record<UnitRole, number>>;
  spriteKey: string;
  shouts?: string[];
  reward?: number;
  isTank?: boolean;
  isMortar?: boolean;
  isHero?: boolean;
  isBoss?: boolean;
  isJang?: boolean;
  /** v0.3：守城反攻窗口的通讯干扰车（任务目标） */
  isJammer?: boolean;
  description?: string;
}

/* ------------------------------------------------------------------ */
/* 声明式导演时间轴                                                     */
/* ------------------------------------------------------------------ */

export type DirectorAction =
  | { type: 'letterbox'; active: boolean }
  | { type: 'slowmo'; scale: number; duration: number }
  | { type: 'subtitle'; speaker: string; text: string; duration: number }
  | { type: 'portraitBubble'; side: 'left' | 'right'; text: string }
  | { type: 'spawnFlare'; x: number; y?: number; color: string }
  | { type: 'breakBarricade'; side: 'left' | 'right' }
  | {
      type: 'artilleryWarning';
      xs: number[];
      delay: number;
      stagger?: number;
      dmg: number;
      team: Team;
      y?: number;
      splash?: number;
      bigCrater?: boolean;
    }
  | { type: 'spawnUnit'; unitId: string; x?: number; count?: number }
  | { type: 'shake'; intensity: number }
  | { type: 'explosion'; x: number; y: number; count?: number }
  | {
      type: 'cutIn';
      side: 'left' | 'right';
      portrait: PortraitId;
      title: string;
      text: string;
      duration?: number;
      phone?: boolean;
    }
  | { type: 'bossWarning'; text: string }
  | { type: 'bossEnrage' }
  | { type: 'ministerEscape' }
  | { type: 'toast'; text: string }
  | { type: 'speak'; side: 'left' | 'right'; text: string }
  | { type: 'papers'; x: number; y: number; count: number }
  | { type: 'enemyFireSlow'; seconds: number };

export interface ScriptedEventDef {
  id: string;
  trigger:
    | { kind: 'time'; seconds: number }
    | { kind: 'enemyBaseHpRatio'; ratio: number; fallbackSeconds?: number }
    | { kind: 'bossHpRatio'; bossId: string; ratio: number; fallbackSeconds?: number };
  once: boolean;
  timeline: Array<{ at: number; action: DirectorAction }>;
}

/* ------------------------------------------------------------------ */
/* v0.4 过场剧情动画契约（docs/v0.4/01-cutscene-engine-architecture.md）  */
/* ------------------------------------------------------------------ */

export interface CutsceneCamera {
  /** 镜头焦点中心 X (0..540) */
  x: number;
  /** 镜头焦点中心 Y (0..230) */
  y: number;
  /** 缩放倍率 (1.0 ~ 1.45) */
  zoom: number;
}

export type CutscenePose = 'idle' | 'walk' | 'salute' | 'aim' | 'recoil' | 'parachute';

export interface CutsceneActor {
  id: string;
  /** 直接复用 spritePainter.ts 的兵种 / Boss / 车辆键名 */
  spriteKey: string;
  side: Team;
  x: number;
  /** 公路 y 范围 194..218 */
  y: number;
  facing: 1 | -1;
  pose?: CutscenePose;
  hidden?: boolean;
}

export type CutsceneBgm = 'tension' | 'epilogue' | 'patrol' | 'silence';
export type CutsceneSfx =
  | 'phoneRing'
  | 'phoneHangup'
  | 'typewriter'
  | 'gunshot'
  | 'siren'
  | 'shutter';
export type CutsceneFxKind =
  | 'flare'
  | 'shake'
  | 'gunshotFlash'
  | 'snowGust'
  | 'searchlight';

export type CutsceneStep =
  /** 1. 章节时间地点卡（纯黑/暗幕 + 复古电报打字机） */
  | {
      type: 'titleCard';
      timestamp: string;
      location: string;
      subtitle?: string;
      duration: number;
    }
  /** 2. 画面淡入/淡出（黑幕或白闪） */
  | { type: 'fade'; toAlpha: number; color?: '#000000' | '#ffffff'; duration: number }
  /** 3. 虚拟相机推拉摇移（自动平滑缓动；v0.4.5 支持 focusActors 动态聚焦演员） */
  | {
      type: 'camera';
      x: number;
      y: number;
      zoom: number;
      duration: number;
      ease?: 'linear' | 'easeOut' | 'easeInOut';
      /** 动态聚焦这些演员的包围盒中心（随演员走位实时跟随），x/y 退化为兜底 */
      focusActors?: string[];
      /** 在演员焦点基础上的像素偏移（可用于构图留白） */
      focusOffsetX?: number;
      focusOffsetY?: number;
    }
  /** 4. 演员进场 / 走位 / 动作（复用 spritePainter） */
  | { type: 'spawnActor'; actor: CutsceneActor }
  | {
      type: 'moveActor';
      id: string;
      toX: number;
      toY?: number;
      duration: number;
      pose?: CutscenePose;
      /** 显式允许面朝方向与水平位移相反（倒走/背身撤离等特殊调度） */
      allowBackpedal?: boolean;
    }
  | { type: 'actorPose'; id: string; pose: CutscenePose; facing?: 1 | -1 }
  /** 5. 电影底部字幕（可自动走完或等待按键） */
  | {
      type: 'caption';
      speaker?: string;
      text: string;
      portrait?: string;
      waitForClick?: boolean;
      minDuration?: number;
    }
  /** 6. 招牌镜头：双人电话对峙分屏（左右头像 + 电话脉冲线） */
  | {
      type: 'phoneDuel';
      leftPortrait: string;
      rightPortrait: string;
      activeSide: 'left' | 'right';
      speaker: string;
      tag: string;
      text: string;
      waitForClick?: boolean;
    }
  /** 7. 场景特效与音频（复用现有粒子/照明弹/震屏/BGM） */
  | {
      type: 'fx';
      kind: CutsceneFxKind;
      x?: number;
      y?: number;
      intensity?: number;
    }
  | { type: 'audio'; bgm?: CutsceneBgm; sfx?: CutsceneSfx }
  /** 8. 纯等待停顿（支持并行组 parallel） */
  | { type: 'wait'; duration: number }
  | { type: 'parallel'; steps: CutsceneStep[] };

export interface CutsceneScript {
  id: string;
  stageId: string;
  timing: 'pre' | 'post' | 'ending';
  /** 复用 cityPainter 0..3 */
  paletteIndex: number;
  skippable: boolean;
  steps: CutsceneStep[];
  /** v0.4 胶片回放 / 调试菜单显示名 */
  label?: string;
}

/* ------------------------------------------------------------------ */
/* 关卡                                                                */
/* ------------------------------------------------------------------ */

export interface WaveDef {
  fromSec: number;
  interval: number;
  pool: string[];
}

export interface DialogueLine {
  speaker: string;
  portrait: PortraitId;
  tag: string;
  text: string;
}

export interface StageObjective {
  name: string;
  spriteKey: string;
  incomeBonus: number;
  cdSpeedBonus: number;
}

export interface CoverZone {
  x: number;
  w: number;
}

/** 二周目守城：可抢修路障 */
export interface BarricadeDef {
  x: number;
  hp: number;
  repairCost: number;
  /** 每次抢修恢复的最大生命比例 */
  repairRatio: number;
  /** 路障被打断后重建时的初始生命比例 */
  rebuildHpRatio: number;
}

/** 二周目守城：周期性反攻窗口 */
export interface CounterAttackDef {
  firstAt: number;
  interval: number;
  windowSeconds: number;
  /** 反攻击毁通讯干扰车后削减的坚守秒数 */
  holdCutSeconds: number;
  /** v0.3：反攻目标通讯干扰车（默认 jammer_van） */
  jammerUnitId?: string;
  jammerX?: number;
  jammerHp?: number;
}

/** v0.3：关卡变体 / 无尽环境变体效果（全部为乘算倍率或开局增量） */
export interface ModifierEffects {
  incomeMult?: number;
  enemySpeedMult?: number;
  enemyAttackMult?: number;
  enemyHpMult?: number;
  enemyDmgMult?: number;
  playerCdMult?: number;
  enemySpawnIntervalMult?: number;
  startResourceDelta?: number;
  moraleStartDelta?: number;
}

export interface ModifierDef {
  id: string;
  name: string;
  desc: string;
  effects: ModifierEffects;
}

/** v0.3：无尽模式「景福宫寒夜」波次与变体配置 */
export interface EndlessDef {
  firstWaveDelay: number;
  waveInterval: number;
  minInterval: number;
  intervalDecay: number;
  baseCount: number;
  maxCount: number;
  countEveryWaves: number;
  hpGrowthPerWave: number;
  dmgGrowthPerWave: number;
  /** v0.4.5：从该波次开始进入加速成长（分段线性） */
  lateGrowthFromWave: number;
  /** v0.4.5：加速阶段每波额外生命成长率 */
  lateHpGrowthPerWave: number;
  /** v0.4.5：加速阶段每波额外伤害成长率 */
  lateDmgGrowthPerWave: number;
  policyEveryWaves: number;
  bossEveryWaves: number;
  bossIds: string[];
  tiers: Array<{ fromWave: number; pool: string[] }>;
  mutators: Array<{ atWave: number; modifierId: string }>;
}

export interface StageDef {
  id: string;
  order: number;
  title: string;
  sceneName: string;
  clock: string;
  paletteIndex: number;
  /** assault：摧毁敌方基地；defend：死守若干秒 */
  mode: 'assault' | 'defend';
  surviveSeconds?: number;
  playerBaseName: string;
  playerBaseHp: number;
  enemyBase: { name: string; hp: number };
  bossPortrait: PortraitId;
  bossLabel: string;
  bossQuotes: string[];
  objective: StageObjective;
  /** 上车道掩体区（敌方迫击炮无视） */
  coverZones: CoverZone[];
  waves: WaveDef[];
  /** 剧情对白：过场关卡用于图鉴解锁与关闭过场时的兜底；无过场关卡直接弹出 */
  introDialogue: DialogueLine[];
  /** v0.4.5：局内开战提示（关键战术提示，保证过场关卡也能在战斗中看到） */
  tacticalTip?: string;
  scriptedEvents: ScriptedEventDef[];
  telegramPool: string[];
  /** 二周目防守关：开局基地前已有少量守军 */
  startingUnits?: Array<{ unitId: string; x?: number }>;
  /** 二周目防守关专属：可抢修路障 */
  barricade?: BarricadeDef;
  /** 二周目防守关专属：反攻窗口 */
  counterAttack?: CounterAttackDef;
  /** v0.3：关卡变体 ID 列表（每日挑战 / 特殊关卡） */
  modifiers?: string[];
  /** v0.3：无尽模式配置（存在即按无尽波次运行） */
  endless?: EndlessDef;
}

/* ------------------------------------------------------------------ */
/* 战斗中急电抉择                                                       */
/* ------------------------------------------------------------------ */

export interface TelegramEffect {
  resource?: number;
  baseHealRatio?: number;
  resetUnitCooldowns?: boolean;
  enemyAttackSlow?: { seconds: number; mult: number };
  /** v0.3：限时增援加速（乘算到刷兵间隔：0.85 表示加快 15%） */
  enemySpawnBoost?: { seconds: number; mult: number };
  /** v0.3：立即可得的指挥点 */
  commandPoints?: number;
  incomePenalty?: { seconds: number; mult: number };
  delayedBudget?: { seconds: number; amount: number };
  airdrops?: Array<{ unitId: string; count: number }>;
  bossEnrage?: boolean;
  loyalCheer?: { seconds: number; atkMult: number; healRatio: number };
  paperBurst?: boolean;
  /** 军心变化（0–100，可正可负） */
  morale?: number;
  toast?: string;
  sfx?: 'cheer' | 'telegram' | 'phoneRing' | 'warning';
}

export interface TelegramChoiceDef {
  key: 'A' | 'B';
  label: string;
  cost?: number;
  effects: TelegramEffect[];
}

export interface TelegramEventDef {
  id: string;
  title: string;
  text: string;
  choices: [TelegramChoiceDef, TelegramChoiceDef];
}

/* ------------------------------------------------------------------ */
/* 指挥官技能                                                          */
/* ------------------------------------------------------------------ */

interface SkillBase {
  id: 'q' | 'w' | 'e' | 'r';
  key: string;
  name: string;
  desc: string;
  cooldown: number;
  cutIn?: {
    side: 'left' | 'right';
    portrait: PortraitId;
    title: string;
    text: string;
    duration?: number;
    phone?: boolean;
  };
  shout?: string;
}

export type SkillDef =
  | (SkillBase & {
      id: 'q';
      effect: 'phoneStun';
      params: { stun: number; bossStunRatio: number; money: number; waveSeconds: number };
    })
  | (SkillBase & {
      id: 'w';
      effect: 'loyalCheer';
      params: { duration: number; atkMult: number; healRatio: number; salute: number; banner: number };
    })
  | (SkillBase & {
      id: 'e';
      effect: 'subpoena';
      params: {
        damage: number;
        radius: number;
        knockback: number;
        bossKnockback: number;
        spotlight: number;
        enemySlow: number;
      };
    })
  | (SkillBase & {
      id: 'r';
      effect: 'whiteHorse';
      params: {
        convoy: number;
        units: string[];
        strikes: {
          count: number;
          startRatio: number;
          stepX: number;
          y: number;
          laneJitter: number;
          delay: number;
          delayStep: number;
          dmg: number;
          splash: number;
        };
      };
    });

export type SkillId = SkillDef['id'];

/* ------------------------------------------------------------------ */
/* 战间政策强化                                                         */
/* ------------------------------------------------------------------ */

export interface BonusState {
  heroCostReduce: number;
  heroAuraBonus: number;
  skillCdMult: number;
  captureSpeedMult: number;
  airborneCostReduce: number;
  airborneHpMult: number;
  qCdReduce: number;
  qStunBonus: number;
  qMoneyBonus: number;
  incomeMult: number;
  cdMult: number;
  enemySlowMult: number;
  eliteDmgMult: number;
  tankHpMult: number;
  rCdReduce: number;
  /* -------- v0.2 流派构筑与战术加成 -------- */
  /** 坦克移动掩护范围额外像素（基础 26px） */
  tankScreenRange: number;
  /** 固守姿态额外减伤（叠加在 15% 之上） */
  fortifyDamageBonus: number;
  /** 固守姿态额外射程 */
  fortifyRangeBonus: number;
  /** 步坦协同额外攻速倍率（基础 +10%） */
  synergyBonus: number;
  /** 步坦协同时坦克每秒回血 */
  tankRegen: number;
  /** 下车道切后排额外伤害倍率（1 为无加成） */
  flankDmgMult: number;
  /** 指挥官技能威力倍率（1 为无加成） */
  skillPowerMult: number;
  /** 急电正面军心收益加成 */
  telegramMoraleBonus: number;
  /** 中场要害资金倍率（1 为无加成） */
  captureIncomeMult: number;
  /** 军心下限（舆论情报线低士气免疫） */
  moraleFloor: number;
  /** 抢修路障费用减免 */
  repairDiscount: number;
  /** v0.3 规则型政策：固守线后视为掩体（装甲 T2） */
  fortifyFieldCover: boolean;
  /** v0.3 规则型政策：击杀敌方炮兵/指挥/Boss 后全兵种冷却缩减秒数（特战 T2） */
  flankKillCdReduce: number;
  /** v0.3 规则型政策：急电时限加成秒数（舆论 T2） */
  telegramTimeBonus: number;
  /** v0.3 规则型政策：急电逾期自动按军心优先代选（舆论 T2） */
  telegramAutoResolve: boolean;
  /** 三条流派已投入的层数 */
  branchTiers: Record<PolicyBranch, number>;
  /** 最近一次投入的流派，用于战后「继续深耕 / 转线」二选一 */
  lastBranch: PolicyBranch | null;
}

export type PolicyBranch = 'armor' | 'raider' | 'media';

export interface PolicyDef {
  id: string;
  title: string;
  desc: string;
  branch: PolicyBranch;
  /** 流派内层级：1 → 3，每关解锁下一层 */
  tier: 1 | 2 | 3;
  apply: (bonus: BonusState) => void;
}

/** 战役阵营（正传 / 二周目首都警备司令部视角） */
export type CampaignMode = 'coup' | 'defense';

/* ------------------------------------------------------------------ */
/* v0.2 数值调参契约（docs/v0.2/01-gameplay-fun-upgrade.md §5）          */
/* 所有新增手感参数必须落在 src/data/tuning.ts，禁止散落在引擎里          */
/* ------------------------------------------------------------------ */

export interface TacticalTuning {
  coverBadgeColor: string;
  tankScreenBasePx: number;
  tankScreenArcColor: string;
  fortifyLineX: number;
  fortifyLineColor: string;
  fortifyLineFadeSeconds: number;
  fortifyLineIdleAlpha: number;
  flankMarkSeconds: number;
  flankDamageMult: number;
  flankMarkColor: string;
  retreatArrowColor: string;
  retreatHealInterval: number;
  retreatHealPerSecond: number;
}

export interface DeployTuning {
  bufferSeconds: number;
  maxPlayerField: number;
  maxEnemyField: number;
  capacityWarnAt: number;
}

export interface MoraleTuning {
  initial: number;
  min: number;
  max: number;
  highThreshold: number;
  lowThreshold: number;
  highSpeedMult: number;
  highCaptureMult: number;
  crisisSeconds: number;
  crisisCooldown: number;
  crisisPenaltySeconds: number;
  crisisPenaltyAtkMult: number;
  killGain: number;
  bossKillGain: number;
  lossPenalty: number;
  heroLostPenalty: number;
  captureGain: number;
  captureLostPenalty: number;
  skillCastGain: number;
  cheerGain: number;
  crisisResolveGain: number;
  driftPerSecond: number;
}

export interface SynergyTuning {
  infantryTankSeconds: number;
  infantryTankRateMult: number;
  tankRegenPerSecond: number;
  artilleryCalibrationReloadMult: number;
}

export interface FeelTuning {
  hitstopBoss: number;
  hitstopCapture: number;
  hitstopArtillery: number;
  mortarWarnSeconds: number;
  mortarShake: number;
}

export interface DefenseTuning {
  repairUnderFireSeconds: number;
  repairCooldown: number;
  windowEnemyAttackMult: number;
  windowEnemySpawnMult: number;
  outpostCutSeconds: number;
  counterJammerX: number;
  counterJammerHp: number;
  counterJammerUnitId: string;
}

/** v0.3：技能共享指挥点 */
export interface CommandTuning {
  initial: number;
  max: number;
  passiveSeconds: number;
  killsPerPoint: number;
  captureGain: number;
  bossKillGain: number;
  telegramGain: number;
  costs: Record<'q' | 'w' | 'e' | 'r', number>;
}

/** v0.3：敌情预告与适应波次 */
export interface AdaptiveAiTuning {
  leadSeconds: number;
  minStageTime: number;
  minPlayerUnits: number;
  laneShare: number;
  tankCenterShare: number;
  chance: number;
}

/** 防滚雪球：玩家三叠加压到敌方基地 25% 时的一次绝地反扑 */
export interface EnemyEmergencyTuning {
  atRatio: number;
  strikeXs: number[];
  strikeY: number;
  strikeDamage: number;
  strikeSplash: number;
  strikeDelay: number;
  strikeStep: number;
  spawnUnitIds: string[];
}
