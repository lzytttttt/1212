import type {
  AdaptiveAiTuning,
  CommandTuning,
  DefenseTuning,
  DeployTuning,
  EnemyEmergencyTuning,
  FeelTuning,
  MoraleTuning,
  SynergyTuning,
  TacticalTuning
} from './schemas';

/**
 * v0.2 / v0.3 全量数值单一事实源（docs/v0.3/01-gameplay-iteration-spec.md）。
 * 引擎、渲染与 HUD 只读取这里的数据，禁止把新参数重新硬编码回主循环。
 */

export const STARTING_RESOURCE = 155;
export const BASE_INCOME = 14;
export const MAX_RESOURCE = 600;

export const TACTICAL_TUNING: TacticalTuning = {
  coverBadgeColor: '#c1d0cf',
  tankScreenBasePx: 26,
  tankScreenArcColor: '#ffd891',
  fortifyLineX: 183.6,
  fortifyLineColor: '#ffd891',
  fortifyLineFadeSeconds: 2,
  fortifyLineIdleAlpha: 0.3,
  flankMarkSeconds: 0.3,
  flankDamageMult: 1,
  flankMarkColor: '#d69287',
  retreatArrowColor: '#a3c9b3',
  retreatHealInterval: 0.8,
  retreatHealPerSecond: 0.018
};

export const DEPLOY_TUNING: DeployTuning = {
  bufferSeconds: 0.4,
  maxPlayerField: 16,
  maxEnemyField: 18,
  capacityWarnAt: 14
};

export const MORALE_TUNING: MoraleTuning = {
  initial: 50,
  min: 0,
  max: 100,
  highThreshold: 75,
  lowThreshold: 25,
  highSpeedMult: 1.08,
  highCaptureMult: 1.25,
  crisisSeconds: 15,
  crisisCooldown: 20,
  crisisPenaltySeconds: 12,
  crisisPenaltyAtkMult: 0.8,
  killGain: 0.35,
  bossKillGain: 8,
  lossPenalty: 0.9,
  heroLostPenalty: 12,
  captureGain: 6,
  captureLostPenalty: 6,
  skillCastGain: 1.5,
  cheerGain: 8,
  crisisResolveGain: 20,
  driftPerSecond: 0.08
};

export const SYNERGY_TUNING: SynergyTuning = {
  infantryTankSeconds: 2,
  infantryTankRateMult: 1.1,
  tankRegenPerSecond: 5,
  artilleryCalibrationReloadMult: 0.85
};

export const FEEL_TUNING: FeelTuning = {
  hitstopBoss: 0.045,
  hitstopCapture: 0.045,
  hitstopArtillery: 0.028,
  mortarWarnSeconds: 0.6,
  mortarShake: 2
};

export const DEFENSE_TUNING: DefenseTuning = {
  repairUnderFireSeconds: 2.5,
  repairCooldown: 12,
  windowEnemyAttackMult: 0.85,
  windowEnemySpawnMult: 1.25,
  outpostCutSeconds: 30,
  counterJammerX: 350,
  counterJammerHp: 560,
  counterJammerUnitId: 'jammer_van'
};

export const COMMAND_TUNING: CommandTuning = {
  initial: 2,
  max: 5,
  passiveSeconds: 24,
  killsPerPoint: 8,
  captureGain: 1,
  bossKillGain: 1,
  telegramGain: 1,
  costs: { q: 1, w: 1, e: 1, r: 2 }
};

export const ADAPTIVE_AI_TUNING: AdaptiveAiTuning = {
  leadSeconds: 2.6,
  minStageTime: 15,
  minPlayerUnits: 3,
  laneShare: 0.5,
  tankCenterShare: 0.4,
  chance: 0.45
};

export const ENEMY_EMERGENCY_TUNING: EnemyEmergencyTuning = {
  atRatio: 0.25,
  strikeXs: [120, 190, 260, 330, 400],
  strikeY: 206,
  strikeDamage: 72,
  strikeSplash: 32,
  strikeDelay: 1.15,
  strikeStep: 0.16,
  spawnUnitIds: ['swc_elite', 'swc_elite']
};
