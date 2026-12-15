import type { StageDef } from './schemas';

/**
 * 八张关卡配置：正传 4 关（保安司视角）+ 二周目 4 关（首都警备司令部视角）。
 * 所有战中演出均为声明式时间轴，引擎只解析 ScriptedEventDef，不写死关卡分支。
 */

export const COUP_STAGES: readonly StageDef[] = [
  {
    id: 'coup-01',
    order: 1,
    title: '第一关：汉南洞官邸之夜',
    sceneName: '汉南洞',
    clock: '19:00',
    paletteIndex: 0,
    mode: 'assault',
    playerBaseName: '保安司先遣阵地',
    playerBaseHp: 1750,
    enemyBase: { name: '总长官邸', hp: 18000 },
    bossPortrait: 'jeong',
    bossLabel: '郑昇和',
    bossQuotes: ['不要开枪！我是参谋总长！', '保安司竟敢以下犯上！', '警卫队，守住官邸大门！'],
    objective: { name: '汉南洞岗哨电话亭', spriteKey: 'phone_booth', incomeBonus: 11, cdSpeedBonus: 0.08 },
    coverZones: [
      { x: 16, w: 60 },
      { x: 150, w: 40 },
      { x: 300, w: 30 },
      { x: 420, w: 58 }
    ],
    waves: [
      { fromSec: 0, interval: 3.6, pool: ['guard', 'guard', 'mp_white'] },
      { fromSec: 40, interval: 3.0, pool: ['guard', 'mp_white', 'mp_white'] }
    ],
    introDialogue: [
      {
        speaker: '全斗焕',
        portrait: 'chun',
        tag: '1979.12.12 19:00 · 景福宫30警备团',
        text: '诸位，郑昇和总长涉嫌10.26事件。今晚由许三守大校带队，沿着汉南洞公路去“请”总长协助调查！'
      },
      {
        speaker: '许三守',
        portrait: 'heo',
        tag: '1979.12.12 19:05 · 保安司行动队',
        text: '明白！搜查官们已经带好西冰库传票，30警备团随时可以在公路上压上！'
      },
      {
        speaker: '郑昇和',
        portrait: 'jeong',
        tag: '1979.12.12 19:15 · 汉南洞官邸',
        text: '（穿着睡衣披上军大衣）外面枪声怎么回事？保安司的人疯了吗？警卫队立刻依托路障还击！'
      }
    ],
    tacticalTip: '搜查官低费且能减速突击兵，先用30警备团步兵顶住上道掩体，再配合炮兵推进。',
    scriptedEvents: [
      {
        id: 'jeong-boss',
        trigger: { kind: 'enemyBaseHpRatio', ratio: 0.75, fallbackSeconds: 26 },
        once: true,
        timeline: [
          {
            at: 0,
            action: {
              type: 'subtitle',
              speaker: '汉城实况',
              text: '【实况快讯】汉南洞官邸警报大作！参谋总长郑昇和率警卫队冲出大门！',
              duration: 3.6
            }
          },
          { at: 0.1, action: { type: 'bossWarning', text: '郑昇和总长 亲自督战！' } },
          { at: 0.2, action: { type: 'spawnFlare', x: 340, y: 170, color: '#ffd191' } },
          { at: 0.35, action: { type: 'spawnFlare', x: 430, y: 172, color: '#fff4d1' } },
          { at: 0.5, action: { type: 'spawnUnit', unitId: 'boss_jeong' } },
          { at: 0.7, action: { type: 'spawnUnit', unitId: 'guard', count: 2 } },
          { at: 1.0, action: { type: 'speak', side: 'right', text: '不要开枪！我是参谋总长！' } }
        ]
      },
      {
        id: 'guard-waver',
        trigger: { kind: 'enemyBaseHpRatio', ratio: 0.35, fallbackSeconds: 70 },
        once: true,
        timeline: [
          { at: 0, action: { type: 'toast', text: '官邸守军阵脚大乱！敌军攻速下降 15%（5 秒）' } },
          { at: 0.1, action: { type: 'enemyFireSlow', seconds: 5 } },
          { at: 0.2, action: { type: 'speak', side: 'right', text: '警卫队，守住官邸大门！' } }
        ]
      }
    ],
    telegramPool: ['minister_missing', 'banquet_feast', 'president_delay']
  },
  {
    id: 'coup-02',
    order: 2,
    title: '第二关：陆军本部与国防部突袭',
    sceneName: '陆军本部',
    clock: '22:10',
    paletteIndex: 1,
    mode: 'assault',
    playerBaseName: '保安司前进阵地',
    playerBaseHp: 1750,
    enemyBase: { name: '国防部大楼', hp: 15000 },
    bossPortrait: 'kim_jg',
    bossLabel: '金晋基',
    bossQuotes: ['部长！别跑啊部长！', '白盔宪兵队，顶住空输旅！', '绝不能让叛军占领陆本！'],
    objective: { name: '陆本野战通信车', spriteKey: 'radio_truck', incomeBonus: 11, cdSpeedBonus: 0.08 },
    coverZones: [
      { x: 20, w: 52 },
      { x: 120, w: 36 },
      { x: 260, w: 30 },
      { x: 400, w: 60 }
    ],
    waves: [
      { fromSec: 0, interval: 3.4, pool: ['guard', 'mp_white', 'mp_white'] },
      { fromSec: 32, interval: 3.0, pool: ['mp_white', 'mp_white', 'enemy_apc', 'enemy_mortar'] }
    ],
    introDialogue: [
      {
        speaker: '全斗焕',
        portrait: 'chun',
        tag: '1979.12.12 22:10 · 汉城主干道',
        text: '汉南洞已经拿下！听说国防部长卢载铉正在到处找墙翻出去逃跑，趁乱抢占中路陆本通信车，拿下国防部！'
      },
      {
        speaker: '金晋基',
        portrait: 'kim_jg',
        tag: '1979.12.12 22:15 · 陆军本部宪兵监室',
        text: '卢部长已经不知所踪，但我陆本宪兵监还在！全体白盔宪兵，死守国防部公路！'
      }
    ],
    tacticalTip: '抢占中路陆本野战通信车可提高资金与冷却速度；敌方装甲车与迫击炮会陆续登场。',
    scriptedEvents: [
      {
        id: 'minister-run',
        trigger: { kind: 'enemyBaseHpRatio', ratio: 0.72, fallbackSeconds: 22 },
        once: true,
        timeline: [
          {
            at: 0,
            action: {
              type: 'subtitle',
              speaker: '汉城实况',
              text: '【实况快讯】国防部长卢载铉翻墙逃离国防部！机密文件撒落一地！',
              duration: 3.6
            }
          },
          { at: 0.1, action: { type: 'papers', x: 450, y: 170, count: 14 } },
          { at: 0.12, action: { type: 'ministerEscape' } },
          { at: 0.2, action: { type: 'enemyFireSlow', seconds: 6 } },
          { at: 0.3, action: { type: 'speak', side: 'right', text: '部长！别跑啊部长！' } },
          { at: 0.4, action: { type: 'toast', text: '国防部长失踪！敌军攻速降低 15%（6 秒）' } }
        ]
      },
      {
        id: 'kimjg-boss',
        trigger: { kind: 'enemyBaseHpRatio', ratio: 0.78, fallbackSeconds: 28 },
        once: true,
        timeline: [
          {
            at: 0,
            action: {
              type: 'subtitle',
              speaker: '汉城实况',
              text: '【实况快讯】宪兵监金晋基亲率白盔宪兵封锁陆军本部公路！',
              duration: 3.2
            }
          },
          { at: 0.1, action: { type: 'bossWarning', text: '宪兵监金晋基 率白盔宪兵出击！' } },
          { at: 0.3, action: { type: 'spawnUnit', unitId: 'boss_kim_jg' } },
          { at: 0.4, action: { type: 'speak', side: 'right', text: '白盔宪兵队，顶住空输旅！' } }
        ]
      },
      {
        id: 'apc-column',
        trigger: { kind: 'time', seconds: 55 },
        once: true,
        timeline: [
          { at: 0, action: { type: 'toast', text: '警备装甲车纵队驶入公路中道！' } },
          { at: 0.2, action: { type: 'spawnUnit', unitId: 'enemy_apc', count: 1 } }
        ]
      }
    ],
    telegramPool: [
      'minister_missing',
      'banquet_feast',
      'president_delay',
      'press_conference',
      'airborne_petition'
    ]
  },
  {
    id: 'coup-03',
    order: 3,
    title: '第三关：特战司令部死斗',
    sceneName: '特战司令部',
    clock: '23:45',
    paletteIndex: 2,
    mode: 'assault',
    playerBaseName: '保安司合围阵地',
    playerBaseHp: 1800,
    enemyBase: { name: '特战司令部', hp: 16000 },
    bossPortrait: 'jbj',
    bossLabel: '郑柄宙 / 金五郎',
    bossQuotes: ['金少校，掩护我！', '司令官快退后！我拦住他们！', '忠义特战兵，绝不投降！'],
    objective: { name: '特战司指挥电台', spriteKey: 'command_radio', incomeBonus: 12, cdSpeedBonus: 0.1 },
    coverZones: [
      { x: 30, w: 50 },
      { x: 150, w: 40 },
      { x: 300, w: 34 },
      { x: 430, w: 52 }
    ],
    waves: [
      { fromSec: 0, interval: 3.3, pool: ['mp_white', 'swc_elite', 'swc_elite'] },
      { fromSec: 38, interval: 2.9, pool: ['swc_elite', 'mp_white', 'enemy_apc', 'enemy_mortar'] }
    ],
    introDialogue: [
      {
        speaker: '郑柄宙',
        portrait: 'jbj',
        tag: '1979.12.12 23:45 · 特战司令部',
        text: '朴熙道那个叛徒竟然把第1空输旅拉去帮全斗焕了！金五郎，拿好武器，我们守住司令部！'
      },
      {
        speaker: '金五郎',
        portrait: 'kim_or',
        tag: '1979.12.12 23:46 · 秘书室长',
        text: '是，司令官！只要我还有一口气，绝不让叛军踏进这扇门一步！'
      },
      {
        speaker: '卢泰愚',
        portrait: 'roh',
        tag: '1979.12.12 23:50 · 第9师团指挥部',
        text: '老全，特战司令部抵抗很顽强，我已经把白马部队的迫击炮架好了，随时听候调遣！'
      }
    ],
    tacticalTip: '特战司守军善用下道突击切后排，白马炮兵可无视掩体；先稳住军心再总攻。',
    scriptedEvents: [
      {
        id: 'swc-duo-boss',
        trigger: { kind: 'enemyBaseHpRatio', ratio: 0.8, fallbackSeconds: 24 },
        once: true,
        timeline: [
          {
            at: 0,
            action: {
              type: 'subtitle',
              speaker: '汉城实况',
              text: '【实况快讯】特战司令郑柄宙与少校金五郎并肩死守司令部！',
              duration: 3.6
            }
          },
          { at: 0.1, action: { type: 'bossWarning', text: '郑柄宙 & 金五郎 双子星出击！' } },
          { at: 0.3, action: { type: 'spawnUnit', unitId: 'boss_jbj' } },
          { at: 0.45, action: { type: 'spawnUnit', unitId: 'boss_kim_or', x: 470 } },
          { at: 0.6, action: { type: 'speak', side: 'right', text: '司令官快退后！我拦住他们！' } }
        ]
      },
      {
        id: 'roh-support',
        trigger: { kind: 'enemyBaseHpRatio', ratio: 0.5, fallbackSeconds: 80 },
        once: true,
        timeline: [
          {
            at: 0,
            action: {
              type: 'cutIn',
              side: 'left',
              portrait: 'roh',
              title: '卢泰愚',
              text: '老全，白马炮兵已校准坐标！',
              duration: 1.6,
              phone: true
            }
          },
          {
            at: 0.2,
            action: {
              type: 'subtitle',
              speaker: '汉城实况',
              text: '【实况快讯】第9师团长卢泰愚紧急来电，白马炮兵群校准前沿坐标！',
              duration: 3.4
            }
          },
          {
            at: 0.4,
            action: {
              type: 'artilleryWarning',
              xs: [280, 350, 420],
              delay: 0.9,
              stagger: 0.25,
              dmg: 110,
              team: 'player',
              splash: 36,
              bigCrater: true
            }
          }
        ]
      },
      {
        id: 'flank-swc',
        trigger: { kind: 'time', seconds: 55 },
        once: true,
        timeline: [
          { at: 0, action: { type: 'toast', text: '忠义特战兵自下车道侧翼穿插！' } },
          { at: 0.2, action: { type: 'spawnUnit', unitId: 'swc_elite', count: 2 } }
        ]
      }
    ],
    telegramPool: [
      'minister_missing',
      'banquet_feast',
      'president_delay',
      'press_conference',
      'airborne_petition'
    ]
  },
  {
    id: 'coup-04',
    order: 4,
    title: '第四关：景福宫大决战·张泰玩的怒火',
    sceneName: '景福宫',
    clock: '01:10',
    paletteIndex: 3,
    mode: 'assault',
    playerBaseName: '保安司光化门阵地',
    playerBaseHp: 1900,
    enemyBase: { name: '首都警备司令部', hp: 13000 },
    bossPortrait: 'jang',
    bossLabel: '张泰玩',
    bossQuotes: ['你们这群叛徒混蛋！我要把你们送上天！', '粉碎叛军号，撞碎一切！', '全炮兵齐射，轰平景福宫！'],
    objective: { name: '光化门军用广播车', spriteKey: 'broadcast_truck', incomeBonus: 13, cdSpeedBonus: 0.12 },
    coverZones: [
      { x: 24, w: 44 },
      { x: 170, w: 50 },
      { x: 320, w: 46 },
      { x: 430, w: 50 }
    ],
    waves: [
      { fromSec: 0, interval: 3.4, pool: ['mp_white', 'swc_elite', 'enemy_apc', 'enemy_mortar'] },
      { fromSec: 45, interval: 3.0, pool: ['swc_elite', 'enemy_apc', 'mp_white', 'enemy_mortar'] }
    ],
    introDialogue: [
      {
        speaker: '张泰玩',
        portrait: 'jang',
        tag: '1979.12.13 01:10 · 首都警备司令部',
        text: '全斗焕！你们这群叛徒！就算所有人都投降了，我也要亲自开着“粉碎叛军号”重型坦克，把景福宫轰平！'
      },
      {
        speaker: '全斗焕',
        portrait: 'chun',
        tag: '1979.12.13 01:15 · 景福宫光化门前线',
        text: '（额头闪耀着自信的光芒）喂？张司令官吗？何必这么大火气呢……全军听令，全员压上！今夜之后，第五共和国的时代就此开启！忠！诚！'
      }
    ],
    tacticalTip: '张泰玩会驾驶粉碎叛军号撞开路障冲上公路；保留 R 技能与空输增援应对 Boss 阶段。',
    scriptedEvents: [
      {
        id: 'jang-charge',
        trigger: { kind: 'enemyBaseHpRatio', ratio: 0.85, fallbackSeconds: 22 },
        once: true,
        timeline: [
          { at: 0, action: { type: 'breakBarricade', side: 'right' } },
          { at: 0.05, action: { type: 'shake', intensity: 14 } },
          { at: 0.1, action: { type: 'explosion', x: 512, y: 207, count: 26 } },
          {
            at: 0.2,
            action: {
              type: 'cutIn',
              side: 'right',
              portrait: 'jang',
              title: '张泰玩',
              text: '你们这群叛徒混蛋！',
              duration: 1.6
            }
          },
          {
            at: 0.35,
            action: {
              type: 'subtitle',
              speaker: '汉城实况',
              text: '【实况快讯】首都警备司令张泰玩驾驶“粉碎叛军号”撞碎路障冲上公路！',
              duration: 4.0
            }
          },
          { at: 0.5, action: { type: 'bossWarning', text: '张泰玩·粉碎叛军号 亲自出击！' } },
          { at: 0.7, action: { type: 'spawnUnit', unitId: 'boss_jang' } },
          { at: 0.9, action: { type: 'speak', side: 'right', text: '你们这群叛徒混蛋！我要把你们送上天！' } }
        ]
      },
      {
        id: 'jang-enrage',
        trigger: { kind: 'bossHpRatio', bossId: 'boss_jang', ratio: 0.5 },
        once: true,
        timeline: [
          { at: 0, action: { type: 'bossEnrage' } },
          {
            at: 0.1,
            action: {
              type: 'cutIn',
              side: 'right',
              portrait: 'jang_rage',
              title: '张泰玩（红温）',
              text: '全炮兵齐射！轰平他们！',
              duration: 1.6
            }
          },
          {
            at: 0.2,
            action: {
              type: 'subtitle',
              speaker: '汉城实况',
              text: '【实况快讯】张泰玩进入红温暴走状态！信号弹升空，野战炮兵群开始齐射！',
              duration: 3.6
            }
          },
          { at: 0.3, action: { type: 'bossWarning', text: '张泰玩【红温暴走】！注意公路炮击准星！' } },
          { at: 0.4, action: { type: 'spawnFlare', x: 428, y: 190, color: '#a4574f' } },
          { at: 0.5, action: { type: 'spawnFlare', x: 448, y: 188, color: '#d69789' } },
          { at: 0.6, action: { type: 'speak', side: 'right', text: '你们这群叛徒！全炮兵齐射！！' } },
          {
            at: 0.7,
            action: {
              type: 'artilleryWarning',
              xs: [110, 185, 260, 335],
              delay: 1.1,
              stagger: 0.22,
              dmg: 65,
              team: 'enemy',
              splash: 34,
              bigCrater: true
            }
          }
        ]
      },
      {
        id: 'last-stand',
        trigger: { kind: 'enemyBaseHpRatio', ratio: 0.25, fallbackSeconds: 150 },
        once: true,
        timeline: [
          { at: 0, action: { type: 'toast', text: '首都警备司令部开始焚烧文件，准备最后死守！' } },
          { at: 0.2, action: { type: 'speak', side: 'right', text: '粉碎叛军号，撞碎一切！' } }
        ]
      }
    ],
    telegramPool: [
      'minister_missing',
      'banquet_feast',
      'president_delay',
      'press_conference',
      'airborne_petition'
    ]
  },
  {
    id: 'coup-05',
    order: 5,
    title: '第五关：汉江大桥封锁战',
    sceneName: '汉江大桥',
    clock: '03:20',
    paletteIndex: 1,
    mode: 'assault',
    playerBaseName: '保安司汉江北岸阵地',
    playerBaseHp: 1900,
    enemyBase: { name: '汉江桥头堡', hp: 15500 },
    bossPortrait: 'kim_or',
    bossLabel: '汉江守备队',
    bossQuotes: ['桥面已经封死，看你们怎么过江！', '装甲指挥车顶上桥头！', '把叛军赶回北岸去！'],
    objective: { name: '汉江桥头通信站', spriteKey: 'radio_truck', incomeBonus: 12, cdSpeedBonus: 0.1 },
    coverZones: [
      { x: 24, w: 36 },
      { x: 132, w: 28 },
      { x: 236, w: 32 },
      { x: 336, w: 30 },
      { x: 438, w: 44 }
    ],
    waves: [
      { fromSec: 0, interval: 3.4, pool: ['guard', 'mp_white', 'swc_elite'] },
      { fromSec: 36, interval: 3.0, pool: ['swc_elite', 'mp_white', 'enemy_apc', 'enemy_mortar'] },
      { fromSec: 82, interval: 2.7, pool: ['enemy_apc', 'swc_elite', 'enemy_mortar', 'mp_white'] }
    ],
    introDialogue: [
      {
        speaker: '全斗焕',
        portrait: 'chun',
        tag: '1979.12.13 03:20 · 汉江北岸',
        text: '景福宫已经拿下，可汉江桥头还有一支守备队封死了桥面！装甲指挥车就堵在桥心，拿下桥头堡，天亮前就能收工。'
      },
      {
        speaker: '卢泰愚',
        portrait: 'roh',
        tag: '1979.12.13 03:22 · 白马部队后方',
        text: '老全，桥面窄，他们的迫击炮和装甲车配合得很紧，别让步兵在桥头挤成一团！'
      },
      {
        speaker: '金五郎',
        portrait: 'kim_or',
        tag: '1979.12.13 03:25 · 汉江桥头',
        text: '桥头堡在我在！装甲指挥车，给我顶住桥心！'
      }
    ],
    tacticalTip: '桥面窄：别让步兵在桥头挤成一团，用坦克与炮兵配合推进，注意敌方迫击炮与装甲车。',
    scriptedEvents: [
      {
        id: 'bridge-boss',
        trigger: { kind: 'enemyBaseHpRatio', ratio: 0.78, fallbackSeconds: 24 },
        once: true,
        timeline: [
          {
            at: 0,
            action: {
              type: 'subtitle',
              speaker: '汉城实况',
              text: '【实况快讯】汉江守备队装甲指挥车驶上桥心，封锁桥面！',
              duration: 3.5
            }
          },
          { at: 0.1, action: { type: 'bossWarning', text: '汉江守备队·装甲指挥车 顶上桥头！' } },
          { at: 0.3, action: { type: 'spawnUnit', unitId: 'boss_bridge' } },
          { at: 0.4, action: { type: 'spawnUnit', unitId: 'enemy_mortar', count: 2 } },
          { at: 0.5, action: { type: 'speak', side: 'right', text: '桥面已经封死，看你们怎么过江！' } }
        ]
      },
      {
        id: 'bridge-barrage',
        trigger: { kind: 'enemyBaseHpRatio', ratio: 0.5, fallbackSeconds: 78 },
        once: true,
        timeline: [
          { at: 0, action: { type: 'toast', text: '守备队迫击炮群开始覆盖桥面！注意炮击预警圈！' } },
          {
            at: 0.2,
            action: {
              type: 'artilleryWarning',
              xs: [200, 260, 320, 380],
              delay: 0.95,
              stagger: 0.22,
              dmg: 72,
              team: 'enemy',
              splash: 34,
              bigCrater: true
            }
          },
          { at: 0.3, action: { type: 'speak', side: 'right', text: '把叛军赶回北岸去！' } }
        ]
      },
      {
        id: 'bridge-flank',
        trigger: { kind: 'time', seconds: 52 },
        once: true,
        timeline: [
          { at: 0, action: { type: 'toast', text: '守备队特战兵从下车道侧翼反扑！' } },
          { at: 0.2, action: { type: 'spawnUnit', unitId: 'swc_elite', count: 2 } }
        ]
      }
    ],
    telegramPool: [
      'minister_missing',
      'banquet_feast',
      'president_delay',
      'press_conference',
      'airborne_petition'
    ]
  },
  {
    id: 'coup-06',
    order: 6,
    title: '第六关：中央厅最终对峙',
    sceneName: '中央厅',
    clock: '04:40',
    paletteIndex: 3,
    mode: 'assault',
    playerBaseName: '保安司光化门集结地',
    playerBaseHp: 2000,
    enemyBase: { name: '中央厅最后防线', hp: 16500 },
    bossPortrait: 'jang',
    bossLabel: '张泰玩·最后决战',
    bossQuotes: ['中央厅还在我们手里！', '粉碎叛军号，最后一次冲锋！', '就算只剩我一个，也要守住这里！'],
    objective: { name: '中央厅广播车', spriteKey: 'broadcast_truck', incomeBonus: 13, cdSpeedBonus: 0.12 },
    coverZones: [
      { x: 22, w: 40 },
      { x: 150, w: 46 },
      { x: 286, w: 40 },
      { x: 410, w: 54 }
    ],
    waves: [
      { fromSec: 0, interval: 3.3, pool: ['mp_white', 'swc_elite', 'enemy_apc', 'enemy_mortar'] },
      { fromSec: 42, interval: 3.0, pool: ['swc_elite', 'enemy_apc', 'enemy_mortar', 'mp_white'] },
      { fromSec: 88, interval: 2.7, pool: ['enemy_apc', 'enemy_mortar', 'swc_elite', 'guard'] }
    ],
    introDialogue: [
      {
        speaker: '张泰玩',
        portrait: 'jang_rage',
        tag: '1979.12.13 04:40 · 中央厅前',
        text: '你们以为占了景福宫就结束了吗？中央厅还在我们手里！把剩下的炮弹都搬出来，粉碎叛军号，最后一次冲锋！'
      },
      {
        speaker: '全斗焕',
        portrait: 'chun',
        tag: '1979.12.13 04:42 · 光化门集结地',
        text: '（额头反光照亮整条公路）张司令官，天快亮了。全军听令，拿下中央厅，让历史翻到下一页！忠！诚！'
      }
    ],
    tacticalTip: '中央厅最终 Boss 会在低血量红温齐射；留好 W 回血与 E/R 技能，别让前排同时倒下。',
    scriptedEvents: [
      {
        id: 'final-boss',
        trigger: { kind: 'enemyBaseHpRatio', ratio: 0.82, fallbackSeconds: 22 },
        once: true,
        timeline: [
          {
            at: 0,
            action: {
              type: 'cutIn',
              side: 'right',
              portrait: 'jang',
              title: '张泰玩',
              text: '中央厅还在我们手里！',
              duration: 1.5
            }
          },
          {
            at: 0.15,
            action: {
              type: 'subtitle',
              speaker: '汉城实况',
              text: '【实况快讯】张泰玩亲率最后的卫队与“粉碎叛军号”冲出中央厅！',
              duration: 3.8
            }
          },
          { at: 0.3, action: { type: 'bossWarning', text: '张泰玩·中央厅决战 亲自出击！' } },
          { at: 0.45, action: { type: 'spawnUnit', unitId: 'boss_jang_final' } },
          { at: 0.55, action: { type: 'spawnUnit', unitId: 'enemy_mortar', count: 2 } },
          { at: 0.65, action: { type: 'speak', side: 'right', text: '粉碎叛军号，最后一次冲锋！' } }
        ]
      },
      {
        id: 'final-enrage',
        trigger: { kind: 'bossHpRatio', bossId: 'boss_jang_final', ratio: 0.4 },
        once: true,
        timeline: [
          { at: 0, action: { type: 'bossEnrage' } },
          {
            at: 0.05,
            action: {
              type: 'cutIn',
              side: 'right',
              portrait: 'jang_rage',
              title: '张泰玩（红温）',
              text: '全炮兵齐射！守住中央厅！',
              duration: 1.6
            }
          },
          {
            at: 0.15,
            action: {
              type: 'subtitle',
              speaker: '汉城实况',
              text: '【实况快讯】张泰玩红温暴走！中央厅卫队发动最后的炮火齐射！',
              duration: 3.4
            }
          },
          { at: 0.25, action: { type: 'bossWarning', text: '张泰玩【红温暴走】！中央厅炮火覆盖！' } },
          {
            at: 0.35,
            action: {
              type: 'artilleryWarning',
              xs: [100, 170, 240, 310, 380],
              delay: 1.0,
              stagger: 0.2,
              dmg: 70,
              team: 'enemy',
              splash: 34,
              bigCrater: true
            }
          }
        ]
      },
      {
        id: 'final-last-stand',
        trigger: { kind: 'enemyBaseHpRatio', ratio: 0.25, fallbackSeconds: 150 },
        once: true,
        timeline: [
          { at: 0, action: { type: 'toast', text: '中央厅卫队开始焚烧文件，准备最后死守！' } },
          {
            at: 0.1,
            action: {
              type: 'artilleryWarning',
              xs: [140, 210, 280],
              delay: 1.1,
              stagger: 0.25,
              dmg: 64,
              team: 'enemy',
              splash: 32,
              bigCrater: true
            }
          },
          { at: 0.2, action: { type: 'speak', side: 'right', text: '就算只剩我一个，也要守住这里！' } }
        ]
      }
    ],
    telegramPool: [
      'minister_missing',
      'banquet_feast',
      'president_delay',
      'press_conference',
      'airborne_petition'
    ]
  }
];

export const DEFENSE_STAGES: readonly StageDef[] = [
  {
    id: 'defense-01',
    order: 1,
    title: '第一关：汉南洞官邸保卫战',
    sceneName: '汉南洞',
    clock: '19:00',
    paletteIndex: 0,
    mode: 'defend',
    surviveSeconds: 120,
    playerBaseName: '汉南洞官邸防线',
    playerBaseHp: 1800,
    enemyBase: { name: '保安司前进指挥所', hp: 340 },
    bossPortrait: 'heo',
    bossLabel: '许三守',
    bossQuotes: ['保安司行动队，给我冲进去！', '顽抗者一律按叛乱论处！', '这点雪挡不住保安司的脚步！'],
    objective: { name: '官邸外线电话', spriteKey: 'phone_booth', incomeBonus: 11, cdSpeedBonus: 0.08 },
    coverZones: [
      { x: 16, w: 60 },
      { x: 150, w: 40 },
      { x: 300, w: 30 },
      { x: 420, w: 58 }
    ],
    waves: [
      { fromSec: 0, interval: 3.8, pool: ['atk_agent', 'atk_agent', 'atk_g30'] },
      { fromSec: 35, interval: 3.4, pool: ['atk_agent', 'atk_g30', 'atk_airborne'] },
      { fromSec: 75, interval: 3.0, pool: ['atk_g30', 'atk_airborne', 'atk_mortar'] }
    ],
    startingUnits: [
      { unitId: 'def_guard', x: 56 },
      { unitId: 'def_guard', x: 74 },
      { unitId: 'def_mp', x: 96 }
    ],
    barricade: { x: 200, hp: 1200, repairCost: 70, repairRatio: 0.32, rebuildHpRatio: 0.4 },
    counterAttack: {
      firstAt: 40,
      interval: 40,
      windowSeconds: 12,
      holdCutSeconds: 15,
      jammerUnitId: 'jammer_van',
      jammerX: 310,
      jammerHp: 520
    },
    introDialogue: [
      {
        speaker: '张泰玩',
        portrait: 'jang',
        tag: '1979.12.12 19:00 · 首都警备司令部',
        text: '保安司的人今晚动了！全体首都警备队进入战备，汉南洞官邸绝不能丢！'
      },
      {
        speaker: '郑柄宙',
        portrait: 'jbj',
        tag: '1979.12.12 19:05 · 特战司令部',
        text: '张司令官，我特战司的忠义特战兵随时可以出动，绝不让叛军越过汉江！'
      },
      {
        speaker: '全斗焕',
        portrait: 'chun',
        tag: '1979.12.12 19:10 · 保安司',
        text: '喂？张司令官吗？今晚风大雪大，不如放下武器，大家一起喝杯热茶……'
      }
    ],
    tacticalTip: '守城默认路障固守：按 Z 转冲锋或用 E/R 技能击毁反攻窗口的干扰车（-15s）；把 R 炮火覆盖瞄向地图右侧前哨可拆前哨（-30s）。',
    scriptedEvents: [
      {
        id: 'first-airdrop',
        trigger: { kind: 'time', seconds: 30 },
        once: true,
        timeline: [
          { at: 0, action: { type: 'toast', text: '叛军空输旅伞降渗透！注意下车道！' } },
          { at: 0.2, action: { type: 'spawnUnit', unitId: 'atk_airborne', count: 2 } }
        ]
      },
      {
        id: 'heo-arrives',
        trigger: { kind: 'time', seconds: 65 },
        once: true,
        timeline: [
          {
            at: 0,
            action: {
              type: 'subtitle',
              speaker: '汉城实况',
              text: '【实况快讯】保安司行动队长许三守亲率搜查官冲上汉南洞公路！',
              duration: 3.4
            }
          },
          { at: 0.1, action: { type: 'bossWarning', text: '许三守·行动队长 亲自督战！' } },
          { at: 0.3, action: { type: 'spawnUnit', unitId: 'boss_heo' } },
          { at: 0.4, action: { type: 'speak', side: 'right', text: '保安司行动队，给我冲进去！' } }
        ]
      },
      {
        id: 'final-push',
        trigger: { kind: 'time', seconds: 100 },
        once: true,
        timeline: [
          { at: 0, action: { type: 'toast', text: '叛军投入最后的装甲力量，顶住最后二十秒！' } },
          { at: 0.3, action: { type: 'spawnUnit', unitId: 'atk_patton' } }
        ]
      }
    ],
    telegramPool: ['defense_minister_missing', 'defense_banquet_feast', 'defense_president_delay']
  },
  {
    id: 'defense-02',
    order: 2,
    title: '第二关：陆军本部通信死守',
    sceneName: '陆军本部',
    clock: '22:10',
    paletteIndex: 1,
    mode: 'defend',
    surviveSeconds: 135,
    playerBaseName: '陆军本部通信枢纽',
    playerBaseHp: 1850,
    enemyBase: { name: '空输旅集结点', hp: 350 },
    bossPortrait: 'roh',
    bossLabel: '卢泰愚',
    bossQuotes: ['白马部队已越过汉江！', '老全，我来了！', '把通信车给我夺下来！'],
    objective: { name: '陆本通信车', spriteKey: 'radio_truck', incomeBonus: 11, cdSpeedBonus: 0.08 },
    coverZones: [
      { x: 20, w: 52 },
      { x: 120, w: 36 },
      { x: 260, w: 30 },
      { x: 400, w: 60 }
    ],
    waves: [
      { fromSec: 0, interval: 3.7, pool: ['atk_g30', 'atk_agent', 'atk_g30'] },
      { fromSec: 30, interval: 3.5, pool: ['atk_agent', 'atk_airborne', 'atk_g30'] },
      { fromSec: 70, interval: 3.1, pool: ['atk_airborne', 'atk_mortar', 'atk_patton'] }
    ],
    startingUnits: [
      { unitId: 'def_mp', x: 60 },
      { unitId: 'def_guard', x: 80 },
      { unitId: 'def_mortar', x: 42 }
    ],
    barricade: { x: 210, hp: 1400, repairCost: 80, repairRatio: 0.3, rebuildHpRatio: 0.38 },
    counterAttack: {
      firstAt: 40,
      interval: 40,
      windowSeconds: 12,
      holdCutSeconds: 15,
      jammerUnitId: 'jammer_van',
      jammerX: 310,
      jammerHp: 580
    },
    introDialogue: [
      {
        speaker: '张泰玩',
        portrait: 'jang',
        tag: '1979.12.12 22:10 · 陆军本部',
        text: '陆本通信车是汉城最后一条能直接呼叫各团的线路，绝不能让保安司切断！'
      },
      {
        speaker: '金五郎',
        portrait: 'kim_or',
        tag: '1979.12.12 22:15 · 通信值班室',
        text: '张司令官，金五郎已带特战兵接管通信车。白马部队的炮声越来越近了！'
      },
      {
        speaker: '卢泰愚',
        portrait: 'roh',
        tag: '1979.12.12 22:20 · 汉江桥头',
        text: '老全，白马部队已经过桥。今晚这通电话，就由我来掐断吧。'
      }
    ],
    scriptedEvents: [
      {
        id: 'radio-raid',
        trigger: { kind: 'time', seconds: 28 },
        once: true,
        timeline: [
          { at: 0, action: { type: 'toast', text: '保安司空输小队突袭通信车！' } },
          { at: 0.2, action: { type: 'spawnUnit', unitId: 'atk_airborne', count: 2 } }
        ]
      },
      {
        id: 'roh-arrives',
        trigger: { kind: 'time', seconds: 78 },
        once: true,
        timeline: [
          {
            at: 0,
            action: {
              type: 'subtitle',
              speaker: '汉城实况',
              text: '【实况快讯】卢泰愚亲率白马部队抵达汉江桥头，第9师团炮兵开始校射！',
              duration: 3.4
            }
          },
          {
            at: 0.1,
            action: {
              type: 'cutIn',
              side: 'right',
              portrait: 'roh',
              title: '卢泰愚',
              text: '白马部队，越过汉江！',
              duration: 1.4
            }
          },
          { at: 0.3, action: { type: 'bossWarning', text: '卢泰愚·白马指挥车 抵达战场！' } },
          { at: 0.5, action: { type: 'spawnUnit', unitId: 'boss_roh' } },
          { at: 0.6, action: { type: 'speak', side: 'right', text: '老全，我来了！' } }
        ]
      },
      {
        id: 'mortar-barrage',
        trigger: { kind: 'time', seconds: 108 },
        once: true,
        timeline: [
          { at: 0, action: { type: 'toast', text: '白马炮兵群开始覆盖通信枢纽！' } },
          {
            at: 0.2,
            action: {
              type: 'artilleryWarning',
              xs: [180, 250, 320],
              delay: 1.0,
              stagger: 0.24,
              dmg: 70,
              team: 'enemy',
              splash: 34,
              bigCrater: true
            }
          }
        ]
      }
    ],
    telegramPool: [
      'defense_minister_missing',
      'defense_banquet_feast',
      'defense_president_delay',
      'defense_press_conference',
      'defense_airborne_petition'
    ]
  },
  {
    id: 'defense-03',
    order: 3,
    title: '第三关：特战司令部反包围',
    sceneName: '特战司令部',
    clock: '23:45',
    paletteIndex: 2,
    mode: 'defend',
    surviveSeconds: 150,
    playerBaseName: '特战司令部主楼',
    playerBaseHp: 1900,
    enemyBase: { name: '空输旅包围阵地', hp: 360 },
    bossPortrait: 'heo',
    bossLabel: '许三守',
    bossQuotes: ['包围圈已经合拢！', '司令官，投降吧！', '把特战司的旗子给我拔了！'],
    objective: { name: '特战司指挥电台', spriteKey: 'command_radio', incomeBonus: 12, cdSpeedBonus: 0.1 },
    coverZones: [
      { x: 30, w: 50 },
      { x: 150, w: 40 },
      { x: 300, w: 34 },
      { x: 430, w: 52 }
    ],
    waves: [
      { fromSec: 0, interval: 3.6, pool: ['atk_airborne', 'atk_agent', 'atk_g30'] },
      { fromSec: 35, interval: 3.3, pool: ['atk_airborne', 'atk_mortar', 'atk_g30'] },
      { fromSec: 80, interval: 2.9, pool: ['atk_airborne', 'atk_patton', 'atk_mortar'] }
    ],
    startingUnits: [
      { unitId: 'def_swc', x: 58 },
      { unitId: 'def_mp', x: 82 },
      { unitId: 'def_guard', x: 100 },
      { unitId: 'def_mortar', x: 44 }
    ],
    barricade: { x: 195, hp: 1500, repairCost: 80, repairRatio: 0.3, rebuildHpRatio: 0.38 },
    counterAttack: {
      firstAt: 40,
      interval: 40,
      windowSeconds: 12,
      holdCutSeconds: 15,
      jammerUnitId: 'jammer_van',
      jammerX: 310,
      jammerHp: 640
    },
    introDialogue: [
      {
        speaker: '郑柄宙',
        portrait: 'jbj',
        tag: '1979.12.12 23:45 · 特战司令部',
        text: '朴熙道把第1空输旅拉走了，司令部已经被包围。金五郎，把能拿枪的人都叫来！'
      },
      {
        speaker: '金五郎',
        portrait: 'kim_or',
        tag: '1979.12.12 23:46 · 主楼走廊',
        text: '司令官，忠义特战兵全员就位。只要我们还站着，特战司的旗就不会倒！'
      },
      {
        speaker: '张泰玩',
        portrait: 'jang',
        tag: '1979.12.12 23:50 · 首都警备司令部',
        text: '郑司令官，坚持住！我这边已经开动粉碎叛军号，天亮之前一定接应你们！'
      }
    ],
    scriptedEvents: [
      {
        id: 'encircle',
        trigger: { kind: 'time', seconds: 32 },
        once: true,
        timeline: [
          { at: 0, action: { type: 'toast', text: '空输旅完成两翼包围，下车道出现渗透！' } },
          { at: 0.2, action: { type: 'spawnUnit', unitId: 'atk_airborne', count: 2 } },
          { at: 0.3, action: { type: 'speak', side: 'right', text: '包围圈已经合拢！' } }
        ]
      },
      {
        id: 'heo-encircle',
        trigger: { kind: 'time', seconds: 85 },
        once: true,
        timeline: [
          {
            at: 0,
            action: {
              type: 'subtitle',
              speaker: '汉城实况',
              text: '【实况快讯】许三守率保安司行动队抵达特战司外围，开始强攻主楼！',
              duration: 3.4
            }
          },
          { at: 0.1, action: { type: 'bossWarning', text: '许三守 亲自抵近指挥！' } },
          { at: 0.3, action: { type: 'spawnUnit', unitId: 'boss_heo' } },
          { at: 0.5, action: { type: 'speak', side: 'right', text: '把特战司的旗子给我拔了！' } }
        ]
      },
      {
        id: 'last-barrage',
        trigger: { kind: 'time', seconds: 130 },
        once: true,
        timeline: [
          { at: 0, action: { type: 'toast', text: '叛军炮火覆盖主楼，再坚持二十秒！' } },
          {
            at: 0.2,
            action: {
              type: 'artilleryWarning',
              xs: [140, 210, 280, 350],
              delay: 1.0,
              stagger: 0.2,
              dmg: 75,
              team: 'enemy',
              splash: 32,
              bigCrater: true
            }
          }
        ]
      }
    ],
    telegramPool: [
      'defense_minister_missing',
      'defense_banquet_feast',
      'defense_president_delay',
      'defense_press_conference',
      'defense_airborne_petition'
    ]
  },
  {
    id: 'defense-04',
    order: 4,
    title: '第四关：景福宫最后防线',
    sceneName: '景福宫',
    clock: '01:10',
    paletteIndex: 3,
    mode: 'defend',
    surviveSeconds: 165,
    playerBaseName: '光化门最后防线',
    playerBaseHp: 2000,
    enemyBase: { name: '保安司总攻阵地', hp: 540 },
    bossPortrait: 'chun',
    bossLabel: '全斗焕',
    bossQuotes: [
      '喂？张司令官吗？何必这么大火气呢……',
      '今夜之后，第五共和国的时代就此开启！',
      '全军压上，忠！诚！'
    ],
    objective: { name: '光化门广播车', spriteKey: 'broadcast_truck', incomeBonus: 13, cdSpeedBonus: 0.12 },
    coverZones: [
      { x: 24, w: 44 },
      { x: 170, w: 50 },
      { x: 320, w: 46 },
      { x: 430, w: 50 }
    ],
    waves: [
      { fromSec: 0, interval: 3.4, pool: ['atk_g30', 'atk_airborne', 'atk_agent'] },
      { fromSec: 40, interval: 3.1, pool: ['atk_airborne', 'atk_patton', 'atk_mortar'] },
      { fromSec: 95, interval: 2.8, pool: ['atk_patton', 'atk_airborne', 'atk_mortar'] }
    ],
    startingUnits: [
      { unitId: 'def_jang', x: 72 },
      { unitId: 'def_swc', x: 52 },
      { unitId: 'def_mp', x: 96 },
      { unitId: 'def_mortar', x: 40 }
    ],
    barricade: { x: 185, hp: 1700, repairCost: 90, repairRatio: 0.28, rebuildHpRatio: 0.36 },
    counterAttack: {
      firstAt: 40,
      interval: 40,
      windowSeconds: 12,
      holdCutSeconds: 15,
      jammerUnitId: 'jammer_van',
      jammerX: 310,
      jammerHp: 720
    },
    introDialogue: [
      {
        speaker: '张泰玩',
        portrait: 'jang',
        tag: '1979.12.13 01:10 · 景福宫光化门',
        text: '这是最后一道防线了。粉碎叛军号就在我身后，全炮兵听令，把炮弹都给我打光！'
      },
      {
        speaker: '郑柄宙',
        portrait: 'jbj',
        tag: '1979.12.13 01:12 · 特战司残部',
        text: '特战司还能动的人都在这儿了。张司令官，我们一起守住这最后十分钟！'
      },
      {
        speaker: '全斗焕',
        portrait: 'chun',
        tag: '1979.12.13 01:15 · 保安司总攻阵地',
        text: '（额头闪耀着自信的光芒）张司令官，天明之后历史就会翻页。全军听令，全员压上！忠！诚！'
      }
    ],
    scriptedEvents: [
      {
        id: 'airborne-swarm',
        trigger: { kind: 'time', seconds: 30 },
        once: true,
        timeline: [
          { at: 0, action: { type: 'toast', text: '空输旅全旅伞降光化门，务必守住下车道！' } },
          { at: 0.2, action: { type: 'spawnUnit', unitId: 'atk_airborne', count: 3 } }
        ]
      },
      {
        id: 'chun-arrives',
        trigger: { kind: 'time', seconds: 90 },
        once: true,
        timeline: [
          {
            at: 0,
            action: {
              type: 'subtitle',
              speaker: '汉城实况',
              text: '【实况快讯】全斗焕乘指挥吉普抵达光化门前线，保安司发动总攻！',
              duration: 3.6
            }
          },
          {
            at: 0.1,
            action: {
              type: 'cutIn',
              side: 'right',
              portrait: 'chun',
              title: '全斗焕',
              text: '何必这么大火气呢……',
              duration: 1.6,
              phone: true
            }
          },
          { at: 0.3, action: { type: 'bossWarning', text: '全斗焕·指挥吉普 抵达前线！' } },
          { at: 0.5, action: { type: 'spawnUnit', unitId: 'boss_chun' } },
          { at: 0.6, action: { type: 'spawnUnit', unitId: 'atk_patton', count: 1 } },
          { at: 0.7, action: { type: 'speak', side: 'right', text: '全军压上，忠！诚！' } }
        ]
      },
      {
        id: 'chun-enrage',
        trigger: { kind: 'bossHpRatio', bossId: 'boss_chun', ratio: 0.45 },
        once: true,
        timeline: [
          { at: 0, action: { type: 'bossEnrage' } },
          {
            at: 0.1,
            action: {
              type: 'subtitle',
              speaker: '汉城实况',
              text: '【实况快讯】全斗焕额头光芒骤亮，保安司发动不计代价的最后冲锋！',
              duration: 3.2
            }
          },
          { at: 0.2, action: { type: 'bossWarning', text: '全斗焕进入狂怒！炮击覆盖光化门！' } },
          {
            at: 0.35,
            action: {
              type: 'artilleryWarning',
              xs: [120, 200, 280, 360],
              delay: 1.1,
              stagger: 0.2,
              dmg: 80,
              team: 'enemy',
              splash: 34,
              bigCrater: true
            }
          }
        ]
      }
    ],
    telegramPool: [
      'defense_minister_missing',
      'defense_banquet_feast',
      'defense_president_delay',
      'defense_press_conference',
      'defense_airborne_petition'
    ]
  }
];

export function getStageList(mode: 'coup' | 'defense'): readonly StageDef[] {
  return mode === 'coup' ? COUP_STAGES : DEFENSE_STAGES;
}
