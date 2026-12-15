import type { StageDef } from './schemas';

/**
 * v0.3 无尽模式「景福宫寒夜」关卡数据（docs/v0.3/01-gameplay-iteration-spec.md §3.2）。
 * 玩家扮演保安司死守光化门阵地，波次、政策抽取与环境变体全部由 ENDLESS_STAGE.endless 驱动。
 */

/** v0.4.5：政策卡池耗尽后的「寒夜补给」数值单一事实源（main 与 balanceSim 共用） */
export const ENDLESS_SUPPLY = {
  healRatio: 0.03,
  resource: 30,
  commandPoints: 1
} as const;

export const ENDLESS_STAGE: StageDef = {
  id: 'endless-gyeongbok',
  order: 1,
  title: '景福宫寒夜 · 无尽死守',
  sceneName: '景福宫',
  clock: '01:10',
  paletteIndex: 3,
  mode: 'defend',
  surviveSeconds: 9999,
  playerBaseName: '保安司光化门阵地',
  playerBaseHp: 2000,
  enemyBase: { name: '首都守军集结点', hp: 999999 },
  bossPortrait: 'jang',
  bossLabel: '冬夜残部',
  bossQuotes: ['雪越下越大了……', '叛军？不对，是保安司！', '守住中央厅！'],
  objective: { name: '光化门广播车', spriteKey: 'broadcast_truck', incomeBonus: 13, cdSpeedBonus: 0.12 },
  coverZones: [
    { x: 24, w: 44 },
    { x: 170, w: 50 },
    { x: 320, w: 46 },
    { x: 430, w: 50 }
  ],
  waves: [],
  introDialogue: [
    {
      speaker: '全斗焕',
      portrait: 'chun',
      tag: '1979.12.13 寒夜 · 光化门',
      text: '景福宫的灯还亮着，雪却越下越大了。首都守军的残部正沿着公路一波波涌来，今夜没有援军，只有我们和他们。'
    },
    {
      speaker: '张泰玩',
      portrait: 'jang',
      tag: '寒夜 · 广播车电波',
      text: '全斗焕！你以为占了景福宫就赢了吗？只要雪还在下，我们就不会停下！'
    }
  ],
  scriptedEvents: [],
  telegramPool: [
    'minister_missing',
    'banquet_feast',
    'president_delay',
    'press_conference',
    'airborne_petition'
  ],
  startingUnits: [
    { unitId: 'g30_inf', x: 56 },
    { unitId: 'g30_inf', x: 78 }
  ],
  barricade: { x: 190, hp: 1500, repairCost: 80, repairRatio: 0.3, rebuildHpRatio: 0.4 },
  endless: {
    firstWaveDelay: 6,
    waveInterval: 10,
    minInterval: 6.8,
    intervalDecay: 0.12,
    baseCount: 1,
    maxCount: 6,
    countEveryWaves: 2,
    hpGrowthPerWave: 0.055,
    dmgGrowthPerWave: 0.032,
    lateGrowthFromWave: 15,
    lateHpGrowthPerWave: 0.04,
    lateDmgGrowthPerWave: 0.022,
    policyEveryWaves: 3,
    bossEveryWaves: 5,
    bossIds: ['boss_jeong', 'boss_kim_jg', 'boss_jbj', 'boss_kim_or', 'boss_jang'],
    tiers: [
      { fromWave: 1, pool: ['guard', 'mp_white'] },
      { fromWave: 3, pool: ['guard', 'mp_white', 'swc_elite'] },
      { fromWave: 5, pool: ['guard', 'mp_white', 'swc_elite', 'enemy_apc', 'enemy_mortar'] },
      { fromWave: 8, pool: ['guard', 'mp_white', 'swc_elite', 'enemy_apc', 'enemy_mortar', 'enemy_apc'] },
      {
        fromWave: 15,
        pool: ['swc_elite', 'enemy_apc', 'enemy_mortar', 'mp_white', 'enemy_apc']
      },
      {
        fromWave: 20,
        pool: ['swc_elite', 'enemy_apc', 'enemy_mortar', 'enemy_apc', 'boss_kim_or']
      }
    ],
    mutators: [
      { atWave: 5, modifierId: 'blizzard' },
      { atWave: 10, modifierId: 'iron_convoy' },
      { atWave: 15, modifierId: 'blackout' },
      { atWave: 20, modifierId: 'radio_jam' }
    ]
  }
};
