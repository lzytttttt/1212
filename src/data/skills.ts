import type { SkillDef } from './schemas';

/**
 * 指挥官技能配置（docs/v0.1/03_GAMEPLAY_DEPTH_DESIGN.md）。
 * 正传为保安司四技能；二周目替换为首都警备司令部同构技能，数据驱动切换。
 */

export const COUP_SKILLS: readonly SkillDef[] = [
  {
    id: 'q',
    key: 'Q',
    name: '喂？司令官吗',
    desc: '全屏敌军眩晕 + 政治资金',
    cooldown: 14,
    cutIn: { side: 'left', portrait: 'chun', title: '全斗焕', text: '喂？司令官吗？', phone: true, duration: 1.15 },
    shout: '喂？司令官吗？先听我说完嘛！',
    effect: 'phoneStun',
    params: { stun: 2.6, bossStunRatio: 0.55, money: 35, waveSeconds: 1.6 }
  },
  {
    id: 'w',
    key: 'W',
    name: '忠！诚！',
    desc: '全军狂热 + 回血 + 敬礼',
    cooldown: 18,
    cutIn: { side: 'left', portrait: 'chun', title: '全斗焕', text: '忠！诚！为了大韩民国！', duration: 1.2 },
    shout: '忠！诚！为了大韩民国！',
    effect: 'loyalCheer',
    params: { duration: 5.5, atkMult: 1.45, healRatio: 0.25, salute: 0.6, banner: 1.4 }
  },
  {
    id: 'e',
    key: 'E',
    name: '西冰库传票',
    desc: '聚光灯巨伤 + 击退',
    cooldown: 20,
    cutIn: { side: 'left', portrait: 'heo', title: '保安司', text: '请这位同志去西冰库喝茶！', duration: 1.1 },
    shout: '请这位同志去西冰库喝杯热茶！',
    effect: 'subpoena',
    params: { damage: 210, radius: 48, knockback: 42, bossKnockback: 18, spotlight: 0.95, enemySlow: 2.0 }
  },
  {
    id: 'r',
    key: 'R',
    name: '白马越界增援',
    desc: '精锐空降 + 斜向炮火',
    cooldown: 34,
    cutIn: { side: 'left', portrait: 'roh', title: '卢泰愚', text: '白马部队越过汉江增援！', duration: 1.3, phone: true },
    shout: '卢泰愚，白马部队越过汉江增援！',
    effect: 'whiteHorse',
    params: {
      convoy: 1.7,
      units: ['airborne1', 'div9_mortar', 'g30_inf'],
      strikes: {
        count: 6,
        startRatio: 0.36,
        stepX: 40,
        y: 201,
        laneJitter: 5,
        delay: 0.55,
        delayStep: 0.16,
        dmg: 95,
        splash: 38
      }
    }
  }
];

export const DEFENSE_SKILLS: readonly SkillDef[] = [
  {
    id: 'q',
    key: 'Q',
    name: '全城电话总动员',
    desc: '电话压制全屏敌军 + 资金',
    cooldown: 14,
    cutIn: { side: 'left', portrait: 'jang', title: '张泰玩', text: '各部注意，我是张泰玩！', phone: true, duration: 1.15 },
    shout: '各部注意！我是张泰玩！',
    effect: 'phoneStun',
    params: { stun: 2.4, bossStunRatio: 0.5, money: 30, waveSeconds: 1.6 }
  },
  {
    id: 'w',
    key: 'W',
    name: '忠！诚！死守',
    desc: '守军狂热 + 回血 + 敬礼',
    cooldown: 18,
    cutIn: { side: 'left', portrait: 'jang', title: '张泰玩', text: '忠！诚！死守汉城！', duration: 1.2 },
    shout: '忠！诚！死守汉城！',
    effect: 'loyalCheer',
    params: { duration: 5.5, atkMult: 1.45, healRatio: 0.3, salute: 0.6, banner: 1.4 }
  },
  {
    id: 'e',
    key: 'E',
    name: '军法处置',
    desc: '聚光灯巨伤 + 击退',
    cooldown: 20,
    cutIn: { side: 'left', portrait: 'jang_rage', title: '张泰玩', text: '军法处置！', duration: 1.1 },
    shout: '以军法处置叛军！',
    effect: 'subpoena',
    params: { damage: 190, radius: 46, knockback: 36, bossKnockback: 14, spotlight: 0.95, enemySlow: 2.0 }
  },
  {
    id: 'r',
    key: 'R',
    name: '首都警备队总反击',
    desc: '装甲反扑 + 斜向炮火',
    cooldown: 34,
    cutIn: { side: 'left', portrait: 'jang', title: '张泰玩', text: '首都警备队，全线反击！', duration: 1.3, phone: true },
    shout: '首都警备队，全线反击！',
    effect: 'whiteHorse',
    params: {
      convoy: 1.7,
      units: ['def_swc', 'def_apc', 'def_mortar'],
      strikes: {
        count: 6,
        startRatio: 0.36,
        stepX: 40,
        y: 201,
        laneJitter: 5,
        delay: 0.55,
        delayStep: 0.16,
        dmg: 90,
        splash: 36
      }
    }
  }
];
