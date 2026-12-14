import type {
  ArmorClass,
  BonusState,
  CampaignMode,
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
  | 'victory'
  | 'defeat';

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
}

export interface Projectile {
  team: Team;
  x: number;
  y: number;
  vx: number;
  vy: number;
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
}

export interface RunStats {
  playerLosses: number;
  enemyKills: number;
  totalLosses: number;
  totalKills: number;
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
  resource: number;
  maxResource: number;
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
  director: DirectorState;
  screenShake: number;
  redFlash: number;
  hitstop: number;
  enemyFireSlowTimer: number;
  enemyAttackMult: number;
  incomePenaltyTimer: number;
  incomePenaltyMult: number;
  enemySpawnRate: number;
  enemySpawnTimer: number;
  bossQuoteTimer: number;
  ministerX: number;
  heliX: number;
  telegram: TelegramState | null;
  telegramTriggers: number;
  telegramUsed: Set<string>;
  delayedPayouts: Array<{ timer: number; amount: number }>;
  bossEnraged: boolean;
  stats: RunStats;
  notices: SimNotice[];
  sfxQueue: SfxName[];
  decalOps: DecalOp[];
  /** 最近 3 秒的开火事件计数，供动态音轨选轨 */
  intensity: number;
}
