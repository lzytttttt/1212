import type {
  ArmorClass,
  BonusState,
  CampaignMode,
  DeployLane,
  DirectorAction,
  LanePreference,
  SkillId,
  StageDef,
  Team,
  TelegramEventDef,
  UnitDef,
  UnitRole
} from '../data/schemas';
import type { PortraitId } from '../art/portraitPainter';

/** 仿真实体的共享类型（engine 不依赖 DOM / Canvas） */

export type StanceId = 'charge' | 'fortify' | 'retreat';
export type CaptureOwner = 'neutral' | 'player' | 'enemy';
export type SfxName =
  | 'click'
  | 'gunshot'
  | 'cannon'
  | 'flare'
  | 'phoneRing'
  | 'telegram'
  | 'cheer'
  | 'subpoena'
  | 'warning'
  | 'capture'
  | 'radio'
  | 'tick'
  | 'block'
  | 'repair'
  | 'victory'
  | 'defeat'
  | 'phoneHangup'
  | 'typewriter'
  | 'shutter'
  | 'siren';

export type FloatTextKind = 'normal' | 'emphasis' | 'crit' | 'mitigated' | 'heal';

export interface Unit {
  uid: number;
  team: Team;
  def: UnitDef;
  spriteKey: string;
  x: number;
  y: number;
  targetY: number;
  lane: LanePreference;
  hp: number;
  maxHp: number;
  dmg: number;
  range: number;
  speed: number;
  fireRate: number;
  fireTimer: number;
  splash: number;
  armorClass: ArmorClass;
  role: UnitRole;
  isTank: boolean;
  isMortar: boolean;
  isHero: boolean;
  isBoss: boolean;
  isJang: boolean;
  isJammer: boolean;
  phase2: boolean;
  enraged: boolean;
  slowOnHit: number;
  coverReduction: number;
  ignoresCover: boolean;
  aura: { range: number; atkMult: number; spdMult: number } | null;
  animTimer: number;
  animFrame: number;
  fireFlash: number;
  hitFlash: number;
  stunTimer: number;
  slowTimer: number;
  saluteTimer: number;
  recoilTimer: number;
  muzzleSmoke: number;
  parachuting: boolean;
  lastTrackX: number;
  reward: number;
  /** 连续处于友方坦克掩护范围的秒数（步坦协同） */
  screenTime: number;
  /** 掩护后撤状态（渲染撤退箭头） */
  retreating: boolean;
  /** 后撤回血飘字节流 */
  retreatHealTimer: number;
  /** 下车道首次锁定后排时触发的十字准星脉冲 */
  flankMarkTimer: number;
}

export interface Projectile {
  team: Team;
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetX: number;
  targetY: number;
  gravity: number;
  dmg: number;
  splash: number;
  life: number;
  bigCrater: boolean;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  life: number;
}

export interface ShellCasing {
  x: number;
  y: number;
  floorY: number;
  vx: number;
  vy: number;
  life: number;
}

export interface Wreck {
  x: number;
  y: number;
  big: boolean;
}

export interface FloatText {
  x: number;
  y: number;
  text: string;
  color: string;
  kind: FloatTextKind;
  life: number;
  maxLife: number;
}

export interface Flare {
  x: number;
  y: number;
  vy: number;
  phase: 'rise' | 'drift';
  color: string;
  life: number;
}

export interface Paper {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  life: number;
}

export interface Strike {
  x: number;
  y: number;
  timer: number;
  maxTimer: number;
  dmg: number;
  splash: number;
  team: Team;
  bigCrater: boolean;
}

export interface WeatherFlake {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
}

export type DecalOp =
  | { type: 'track'; x: number; y: number; big: boolean }
  | { type: 'crater'; x: number; y: number; big: boolean }
  | { type: 'shell'; x: number; y: number };

export type SimNotice =
  | { kind: 'toast'; text: string }
  | { kind: 'speak'; side: 'left' | 'right'; text: string }
  | { kind: 'warning'; text: string };

export interface CutInState {
  side: 'left' | 'right';
  portrait: PortraitId;
  title: string;
  text: string;
  timer: number;
  maxTimer: number;
  phone: boolean;
}

export interface CinemaState {
  timer: number;
  duration: number;
  text: string;
  speaker: string;
  charCount: number;
  letterbox: number;
  letterboxTarget: number;
  slowTimer: number;
  slowScale: number;
}

export interface DirectorState {
  cinema: CinemaState;
  cutIn: CutInState | null;
  pending: Array<{ at: number; action: DirectorAction }>;
  triggered: Set<string>;
}

export interface SkillBuffs {
  phoneWave: number;
  loyalTimer: number;
  loyalAtk: number;
  banner: number;
  moraleTimer: number;
  moraleAtk: number;
  spotlightX: number;
  spotlightTimer: number;
  convoy: number;
}

export interface TelegramState {
  def: TelegramEventDef;
  timer: number;
  /** 最后一声滴答对应的整秒，防止每帧重复播放 */
  lastTickSecond: number;
}

export interface RunStats {
  playerLosses: number;
  enemyKills: number;
  totalLosses: number;
  totalKills: number;
  /** 二周目守城反攻窗口（击毁干扰车）成功次数 */
  counterAttacks: number;
  /** v0.3 守城击毁敌方前进指挥所次数 */
  outpostsDestroyed: number;
}

export interface BarricadeState {
  hp: number;
  maxHp: number;
  broken: boolean;
  repairCd: number;
  /** v0.3：最近一次受击后的压制倒计时（秒），> 0 时无法抢修 */
  lastHitTimer: number;
}

export interface CounterWindowState {
  active: boolean;
  timer: number;
  nextAt: number;
  claimed: number;
  /** v0.3：当前反攻目标通讯干扰车 uid */
  jammerUid: number | null;
  jammerMaxHp: number;
}

export interface TutorialState {
  enabled: boolean;
  coverShown: boolean;
  tankShown: boolean;
  telegramShown: boolean;
  /** v0.3 守城微引导 */
  defenseEnabled: boolean;
  repairTipShown: boolean;
  windowTipShown: boolean;
}

/** v0.3：下一只敌方单位的预告 */
export interface WaveIntel {
  unitId: string;
  name: string;
  lane: LanePreference;
  adaptive: boolean;
  timer: number;
  maxTimer: number;
}

/** v0.3：关卡变体 / 无尽变体汇总倍率（默认全 1） */
export interface RunMods {
  incomeMult: number;
  enemySpeedMult: number;
  enemyAttackMult: number;
  enemyHpMult: number;
  enemyDmgMult: number;
  playerCdMult: number;
  enemySpawnIntervalMult: number;
}

/** v0.3：无尽模式运行时状态 */
export interface EndlessState {
  wave: number;
  nextWaveTimer: number;
  policyPromptPending: boolean;
  appliedMutators: string[];
  pendingWave: string[] | null;
  pendingBoss: string | null;
}

export interface GameState {
  mode: CampaignMode;
  stage: StageDef;
  stageIndex: number;
  tick: number;
  running: boolean;
  paused: boolean;
  phase: 'battle' | 'victory' | 'defeat';
  time: number;
  stageTime: number;
  speedMult: number;
  stance: StanceId;
  /** 当前姿态持续时间，供固守防线淡入 */
  stanceTimer: number;
  resource: number;
  maxResource: number;
  /** 玩家主动选道：auto 恢复兵种默认偏好 */
  deployLane: DeployLane;
  /** 选道反馈脉冲（HUD 高亮） */
  lanePulse: number;
  /** 预输入队列：最多 1 个待出击单位 */
  queuedUnitId: string | null;
  /** 队列确认脉冲（HUD 呼吸边框） */
  queuePulse: number;
  playerBase: { name: string; hp: number; maxHp: number };
  enemyBase: { name: string; hp: number; maxHp: number };
  leftBarricadeBroken: boolean;
  rightBarricadeBroken: boolean;
  captureVal: number;
  captureOwner: CaptureOwner;
  units: Unit[];
  projectiles: Projectile[];
  particles: Particle[];
  shells: ShellCasing[];
  wrecks: Wreck[];
  floatTexts: FloatText[];
  flares: Flare[];
  papers: Paper[];
  strikes: Strike[];
  weather: WeatherFlake[];
  unitCooldowns: Record<string, number>;
  skillCooldowns: Record<SkillId, number>;
  buffs: SkillBuffs;
  bonus: BonusState;
  /** v0.3：共享指挥点 */
  commandPoints: number;
  maxCommandPoints: number;
  commandRegenTimer: number;
  killPointCounter: number;
  director: DirectorState;
  screenShake: number;
  redFlash: number;
  hitstop: number;
  enemyFireSlowTimer: number;
  enemyAttackMult: number;
  incomePenaltyTimer: number;
  incomePenaltyMult: number;
  /** v0.3：急电限时增援加速 */
  enemySpawnBoostTimer: number;
  enemySpawnBoostMult: number;
  enemySpawnTimer: number;
  bossQuoteTimer: number;
  ministerX: number;
  heliX: number;
  telegram: TelegramState | null;
  telegramTriggers: number;
  telegramUsed: Set<string>;
  /** 首关微引导：急电压暗边缘与 A/B 高亮 */
  telegramTutorialActive: boolean;
  delayedPayouts: Array<{ timer: number; amount: number }>;
  bossEnraged: boolean;
  /** 防滚雪球：敌方基地 25% 时的绝地反扑是否已触发 */
  enemyEmergencyTriggered: boolean;
  /** 电台士气（0–100） */
  morale: number;
  moraleCrisis: boolean;
  moraleCrisisTimer: number;
  moraleCrisisCooldown: number;
  moralePenaltyTimer: number;
  /** 二周目守城：可抢修路障 */
  barricade: BarricadeState | null;
  /** 二周目守城：反攻窗口 */
  counterWindow: CounterWindowState | null;
  /** 反攻夺回中场要害后削减的坚守秒数 */
  holdReduction: number;
  /** v0.3：守城敌方指挥前哨已被摧毁 */
  outpostDestroyed: boolean;
  /** v0.3：下一只敌方单位预告 */
  waveIntel: WaveIntel | null;
  /** v0.3：关卡/环境变体汇总倍率与生效列表 */
  mods: RunMods;
  activeModifiers: string[];
  /** v0.3：无尽模式状态（非无尽为 null） */
  endless: EndlessState | null;
  tutorial: TutorialState;
  /** 首次部署坦克后 3 秒的掩护弧高亮 */
  tutorialTankFlash: number;
  stats: RunStats;
  notices: SimNotice[];
  sfxQueue: SfxName[];
  decalOps: DecalOp[];
  /** 最近 3 秒的开火事件计数，供动态音轨选轨 */
  intensity: number;
}
