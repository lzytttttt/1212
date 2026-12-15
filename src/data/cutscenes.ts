import type { CampaignMode, CutsceneScript } from './schemas';

/**
 * v0.4《冬夜胶片》过场脚本包（docs/v0.4/02-storyboard-and-script-pack.md）。
 * 全部演出为声明式数据：engine/cutscene.ts 只解释 CutsceneStep，不写死任何关卡分支。
 */

const demo: CutsceneScript = {
  id: 'demo',
  stageId: 'demo',
  timing: 'post',
  paletteIndex: 0,
  skippable: true,
  label: '调试胶片 · 汉南洞雪夜',
  steps: [
    {
      type: 'parallel',
      steps: [
        { type: 'audio', bgm: 'tension', sfx: 'shutter' },
        {
          type: 'titleCard',
          timestamp: '1979.12.12  19:00',
          location: '汉南洞 · 陆军参谋总长官邸',
          subtitle: '调试胶片 · DEMO REEL',
          duration: 2.2
        }
      ]
    },
    {
      type: 'parallel',
      steps: [
        { type: 'fade', toAlpha: 0, duration: 0.5 },
        { type: 'camera', x: 120, y: 198, zoom: 1.36, duration: 2.4, ease: 'easeOut', focusActors: ['lead', 'shield'] },
        { type: 'spawnActor', actor: { id: 'lead', spriteKey: 'kc_agent', side: 'player', x: 38, y: 206, facing: 1 } },
        { type: 'spawnActor', actor: { id: 'shield', spriteKey: 'g30_inf', side: 'player', x: 54, y: 198, facing: 1 } },
        { type: 'spawnActor', actor: { id: 'sentry', spriteKey: 'mp_white', side: 'enemy', x: 380, y: 200, facing: -1 } },
        { type: 'spawnActor', actor: { id: 'guard', spriteKey: 'guard', side: 'enemy', x: 410, y: 214, facing: -1 } }
      ]
    },
    {
      type: 'parallel',
      steps: [
        { type: 'moveActor', id: 'lead', toX: 148, duration: 2.2, pose: 'walk' },
        { type: 'moveActor', id: 'shield', toX: 164, duration: 2.2, pose: 'walk' },
        { type: 'camera', x: 156, y: 198, zoom: 1.4, duration: 2.2, ease: 'linear', focusActors: ['lead', 'shield'] },
        { type: 'fx', kind: 'snowGust', intensity: 0.7 }
      ]
    },
    {
      type: 'parallel',
      steps: [
        { type: 'audio', sfx: 'gunshot' },
        { type: 'fx', kind: 'gunshotFlash', intensity: 1 },
        { type: 'fx', kind: 'shake', intensity: 3 },
        { type: 'fx', kind: 'flare', x: 270, y: 40 },
        { type: 'camera', x: 156, y: 198, zoom: 1.44, duration: 0.35, ease: 'easeOut', focusActors: ['lead', 'shield'] },
        { type: 'actorPose', id: 'lead', pose: 'recoil' },
        { type: 'actorPose', id: 'sentry', pose: 'aim' }
      ]
    },
    {
      type: 'caption',
      speaker: '全斗焕',
      portrait: 'chun',
      text: '今夜的雪很大，但没有人能挡住我们。',
      waitForClick: true
    },
    {
      type: 'parallel',
      steps: [
        { type: 'camera', x: 270, y: 115, zoom: 1.0, duration: 0.8, ease: 'easeOut' },
        { type: 'fade', toAlpha: 1, duration: 0.45 }
      ]
    }
  ]
};

const pre_stage_1: CutsceneScript = {
  id: 'pre_stage_1',
  stageId: 'coup-01',
  timing: 'pre',
  paletteIndex: 0,
  skippable: true,
  label: '第一关 · 汉南洞官邸之夜',
  steps: [
    {
      type: 'parallel',
      steps: [
        { type: 'audio', bgm: 'tension', sfx: 'shutter' },
        {
          type: 'titleCard',
          timestamp: '1979.12.12  19:00',
          location: '汉南洞 · 陆军参谋总长官邸',
          subtitle: '保安司行动队沿公路潜入',
          duration: 2.2
        }
      ]
    },
    {
      type: 'parallel',
      steps: [
        { type: 'fade', toAlpha: 0, duration: 0.5 },
        { type: 'camera', x: 120, y: 198, zoom: 1.38, duration: 2.4, ease: 'easeOut', focusActors: ['kc1', 'g30_1'] },
        { type: 'spawnActor', actor: { id: 'kc1', spriteKey: 'kc_agent', side: 'player', x: 35, y: 206, facing: 1 } },
        { type: 'spawnActor', actor: { id: 'g30_1', spriteKey: 'g30_inf', side: 'player', x: 48, y: 198, facing: 1 } },
        { type: 'spawnActor', actor: { id: 'mp1', spriteKey: 'mp_white', side: 'enemy', x: 360, y: 200, facing: -1 } },
        { type: 'spawnActor', actor: { id: 'guard1', spriteKey: 'guard', side: 'enemy', x: 392, y: 214, facing: -1 } }
      ]
    },
    {
      type: 'parallel',
      steps: [
        { type: 'moveActor', id: 'kc1', toX: 140, duration: 2.2, pose: 'walk' },
        { type: 'moveActor', id: 'g30_1', toX: 158, duration: 2.2, pose: 'walk' },
        { type: 'camera', x: 149, y: 198, zoom: 1.42, duration: 2.2, ease: 'linear', focusActors: ['kc1', 'g30_1'] },
        { type: 'fx', kind: 'snowGust', intensity: 0.6 }
      ]
    },
    {
      type: 'caption',
      speaker: '全斗焕',
      portrait: 'chun',
      text: '保安司搜查官已经进院子了。无论里面开不开枪，今晚总长必须跟我们走。',
      waitForClick: true
    },
    {
      type: 'caption',
      speaker: '官邸警卫',
      portrait: 'jeong',
      text: '什么人！未经总长允许，不许越过警戒线！',
      waitForClick: true
    },
    {
      type: 'parallel',
      steps: [
        { type: 'audio', sfx: 'gunshot' },
        { type: 'fx', kind: 'gunshotFlash', intensity: 1 },
        { type: 'fx', kind: 'shake', intensity: 3 },
        { type: 'fx', kind: 'flare', x: 270, y: 40 },
        { type: 'camera', x: 140, y: 198, zoom: 1.45, duration: 0.35, ease: 'easeOut', focusActors: ['kc1'] },
        { type: 'actorPose', id: 'kc1', pose: 'recoil' },
        { type: 'actorPose', id: 'mp1', pose: 'aim' }
      ]
    },
    {
      type: 'parallel',
      steps: [
        { type: 'camera', x: 270, y: 115, zoom: 1.0, duration: 0.8, ease: 'easeOut' },
        { type: 'fx', kind: 'snowGust', intensity: 0.9 }
      ]
    }
  ]
};

const post_stage_1: CutsceneScript = {
  id: 'post_stage_1',
  stageId: 'coup-01',
  timing: 'post',
  paletteIndex: 0,
  skippable: true,
  label: '第一关 · 雪夜带离',
  steps: [
    {
      type: 'parallel',
      steps: [
        { type: 'audio', bgm: 'epilogue' },
        { type: 'fade', toAlpha: 0, duration: 0.5 },
        { type: 'camera', x: 90, y: 204, zoom: 1.34, duration: 3.2, ease: 'easeOut', focusActors: ['jeep', 'jeong'] },
        { type: 'spawnActor', actor: { id: 'jeep', spriteKey: 'hero_jeep', side: 'player', x: 72, y: 208, facing: 1 } },
        { type: 'spawnActor', actor: { id: 'jeong', spriteKey: 'boss_jeong', side: 'enemy', x: 96, y: 204, facing: 1, pose: 'walk' } }
      ]
    },
    {
      type: 'parallel',
      steps: [
        { type: 'moveActor', id: 'jeep', toX: 260, duration: 2.6, pose: 'walk' },
        { type: 'moveActor', id: 'jeong', toX: 286, duration: 2.6, pose: 'walk' }
      ]
    },
    {
      type: 'caption',
      speaker: '汉城实况',
      text: '总长被带离官邸，车灯划破雪夜。',
      waitForClick: true,
      minDuration: 1.8
    },
    { type: 'fade', toAlpha: 1, duration: 0.5 }
  ]
};

const pre_stage_2: CutsceneScript = {
  id: 'pre_stage_2',
  stageId: 'coup-02',
  timing: 'pre',
  paletteIndex: 1,
  skippable: true,
  label: '第二关 · 陆军本部与国防部突袭',
  steps: [
    {
      type: 'parallel',
      steps: [
        { type: 'audio', bgm: 'tension', sfx: 'shutter' },
        {
          type: 'titleCard',
          timestamp: '1979.12.12  22:10',
          location: '汉城主干道 · 陆军本部',
          subtitle: '国防部乱作一团',
          duration: 2.2
        }
      ]
    },
    {
      type: 'parallel',
      steps: [
        { type: 'fade', toAlpha: 0, duration: 0.5 },
        { type: 'camera', x: 160, y: 202, zoom: 1.32, duration: 2.0, ease: 'easeInOut', focusActors: ['run1', 'run2'] },
        { type: 'spawnActor', actor: { id: 'run1', spriteKey: 'mp_white', side: 'enemy', x: 150, y: 200, facing: 1, pose: 'walk' } },
        { type: 'spawnActor', actor: { id: 'run2', spriteKey: 'guard', side: 'enemy', x: 172, y: 214, facing: 1, pose: 'walk' } }
      ]
    },
    {
      type: 'parallel',
      steps: [
        { type: 'moveActor', id: 'run1', toX: 420, duration: 2.4, pose: 'walk' },
        { type: 'moveActor', id: 'run2', toX: 440, duration: 2.4, pose: 'walk' },
        { type: 'camera', x: 430, y: 202, zoom: 1.36, duration: 2.4, ease: 'linear', focusActors: ['run1', 'run2'] },
        { type: 'fx', kind: 'snowGust', intensity: 0.4 }
      ]
    },
    {
      type: 'parallel',
      steps: [
        { type: 'audio', sfx: 'phoneRing' },
        {
          type: 'phoneDuel',
          leftPortrait: 'chun',
          rightPortrait: 'kim_jg',
          activeSide: 'left',
          speaker: '全斗焕',
          tag: '保安司 · 加密电话',
          text: '汉南洞已经拿下。卢部长人呢？',
          waitForClick: true
        }
      ]
    },
    {
      type: 'phoneDuel',
      leftPortrait: 'chun',
      rightPortrait: 'kim_jg',
      activeSide: 'right',
      speaker: '金晋基',
      tag: '陆军本部 · 宪兵监',
      text: '部长翻墙跑了！白盔宪兵还在死守国防部公路！',
      waitForClick: true
    },
    { type: 'audio', sfx: 'phoneHangup' },
    {
      type: 'parallel',
      steps: [
        { type: 'camera', x: 270, y: 115, zoom: 1.0, duration: 0.7, ease: 'easeOut' },
        { type: 'audio', bgm: 'patrol' }
      ]
    }
  ]
};

const pre_stage_3: CutsceneScript = {
  id: 'pre_stage_3',
  stageId: 'coup-03',
  timing: 'pre',
  paletteIndex: 2,
  skippable: true,
  label: '第三关 · 特战司令部死斗',
  steps: [
    {
      type: 'parallel',
      steps: [
        { type: 'audio', bgm: 'tension', sfx: 'shutter' },
        {
          type: 'titleCard',
          timestamp: '1979.12.12  23:45',
          location: '特战司令部 · 指挥所',
          subtitle: '空输旅的立场正在撕裂',
          duration: 2.2
        }
      ]
    },
    {
      type: 'parallel',
      steps: [
        { type: 'fade', toAlpha: 0, duration: 0.5 },
        { type: 'camera', x: 80, y: 204, zoom: 1.42, duration: 2.0, ease: 'easeInOut', focusActors: ['swc1', 'swc2'] },
        { type: 'spawnActor', actor: { id: 'swc1', spriteKey: 'swc_elite', side: 'player', x: 70, y: 204, facing: 1 } },
        { type: 'spawnActor', actor: { id: 'swc2', spriteKey: 'airborne1', side: 'player', x: 92, y: 216, facing: 1 } },
        { type: 'spawnActor', actor: { id: 'def1', spriteKey: 'mp_white', side: 'enemy', x: 400, y: 200, facing: -1 } }
      ]
    },
    {
      type: 'parallel',
      steps: [
        { type: 'moveActor', id: 'swc1', toX: 144, duration: 2.2, pose: 'walk' },
        { type: 'moveActor', id: 'swc2', toX: 164, duration: 2.2, pose: 'walk' },
        { type: 'camera', x: 154, y: 204, zoom: 1.44, duration: 2.2, ease: 'linear', focusActors: ['swc1', 'swc2'] }
      ]
    },
    {
      type: 'parallel',
      steps: [
        { type: 'audio', sfx: 'phoneRing' },
        {
          type: 'phoneDuel',
          leftPortrait: 'chun',
          rightPortrait: 'jbj',
          activeSide: 'right',
          speaker: '郑柄宙',
          tag: '特战司令部 · 司令官线',
          text: '谁让你们把空输旅开进汉城的？立刻给我撤回去！',
          waitForClick: true
        }
      ]
    },
    {
      type: 'phoneDuel',
      leftPortrait: 'chun',
      rightPortrait: 'jbj',
      activeSide: 'left',
      speaker: '全斗焕',
      tag: '保安司 · 加密电话',
      text: '司令官，命令已经下了。现在站队，还来得及。',
      waitForClick: true
    },
    { type: 'audio', sfx: 'phoneHangup' },
    {
      type: 'parallel',
      steps: [
        { type: 'actorPose', id: 'def1', pose: 'aim' },
        { type: 'audio', sfx: 'gunshot' },
        { type: 'fx', kind: 'gunshotFlash', intensity: 0.8 },
        { type: 'fx', kind: 'shake', intensity: 2 },
        { type: 'camera', x: 400, y: 198, zoom: 1.42, duration: 0.35, ease: 'easeOut', focusActors: ['def1'] },
        { type: 'audio', bgm: 'patrol' }
      ]
    }
  ]
};

const pre_stage_4: CutsceneScript = {
  id: 'pre_stage_4',
  stageId: 'coup-04',
  timing: 'pre',
  paletteIndex: 3,
  skippable: true,
  label: '第四关 · 景福宫大决战',
  steps: [
    {
      type: 'parallel',
      steps: [
        { type: 'audio', bgm: 'tension', sfx: 'shutter' },
        {
          type: 'titleCard',
          timestamp: '1979.12.13  01:10',
          location: '景福宫 · 30警备团营区',
          subtitle: '装甲车驶入市区',
          duration: 2.2
        }
      ]
    },
    {
      type: 'parallel',
      steps: [
        { type: 'fade', toAlpha: 0, duration: 0.5 },
        { type: 'camera', x: 74, y: 202, zoom: 1.34, duration: 2.2, ease: 'easeInOut', focusActors: ['tank', 'inf1', 'inf2'] },
        { type: 'spawnActor', actor: { id: 'inf1', spriteKey: 'g30_inf', side: 'player', x: 50, y: 198, facing: 1 } },
        { type: 'spawnActor', actor: { id: 'inf2', spriteKey: 'g30_inf', side: 'player', x: 68, y: 214, facing: 1 } },
        { type: 'spawnActor', actor: { id: 'tank', spriteKey: 'patton', side: 'player', x: 100, y: 208, facing: 1, pose: 'walk' } },
        { type: 'spawnActor', actor: { id: 'enemy1', spriteKey: 'guard', side: 'enemy', x: 430, y: 202, facing: -1 } }
      ]
    },
    {
      type: 'parallel',
      steps: [
        { type: 'moveActor', id: 'tank', toX: 260, duration: 2.6, pose: 'walk' },
        { type: 'moveActor', id: 'inf1', toX: 206, duration: 2.6, pose: 'walk' },
        { type: 'moveActor', id: 'inf2', toX: 226, duration: 2.6, pose: 'walk' },
        { type: 'camera', x: 230, y: 202, zoom: 1.38, duration: 2.6, ease: 'linear', focusActors: ['tank', 'inf1', 'inf2'] },
        { type: 'fx', kind: 'snowGust', intensity: 0.6 }
      ]
    },
    {
      type: 'caption',
      speaker: '汉城实况',
      text: '30警备团集结景福宫，巴顿坦克沿着公路压向市区。',
      waitForClick: true
    },
    {
      type: 'parallel',
      steps: [
        { type: 'camera', x: 270, y: 115, zoom: 1.0, duration: 0.7, ease: 'easeOut' },
        { type: 'audio', bgm: 'patrol' }
      ]
    }
  ]
};

const pre_stage_5: CutsceneScript = {
  id: 'pre_stage_5',
  stageId: 'coup-05',
  timing: 'pre',
  paletteIndex: 1,
  skippable: true,
  label: '第五关 · 汉江大桥封锁战',
  steps: [
    {
      type: 'parallel',
      steps: [
        { type: 'audio', bgm: 'tension', sfx: 'shutter' },
        {
          type: 'titleCard',
          timestamp: '1979.12.13  03:20',
          location: '汉江大桥 · 北端桥头堡',
          subtitle: '重兵把守桥头',
          duration: 2.2
        }
      ]
    },
    {
      type: 'parallel',
      steps: [
        { type: 'audio', sfx: 'siren' },
        { type: 'fade', toAlpha: 0, duration: 0.5 },
        { type: 'camera', x: 80, y: 204, zoom: 1.4, duration: 2.4, ease: 'easeInOut', focusActors: ['p_tank', 'p_inf'] },
        { type: 'fx', kind: 'searchlight', x: 180, intensity: 1 },
        { type: 'spawnActor', actor: { id: 'apc1', spriteKey: 'enemy_apc', side: 'enemy', x: 390, y: 208, facing: -1 } },
        { type: 'spawnActor', actor: { id: 'mp_bridge', spriteKey: 'mp_white', side: 'enemy', x: 360, y: 198, facing: -1 } },
        { type: 'spawnActor', actor: { id: 'p_tank', spriteKey: 'patton', side: 'player', x: 40, y: 208, facing: 1 } },
        { type: 'spawnActor', actor: { id: 'p_inf', spriteKey: 'airborne1', side: 'player', x: 66, y: 214, facing: 1 } }
      ]
    },
    {
      type: 'parallel',
      steps: [
        { type: 'fx', kind: 'searchlight', x: 320, intensity: 1 },
        { type: 'camera', x: 145, y: 204, zoom: 1.44, duration: 2.6, ease: 'linear', focusActors: ['p_tank', 'p_inf'] },
        { type: 'moveActor', id: 'p_tank', toX: 132, duration: 2.6, pose: 'walk' },
        { type: 'moveActor', id: 'p_inf', toX: 158, duration: 2.6, pose: 'walk' },
        { type: 'fx', kind: 'snowGust', intensity: 0.8 }
      ]
    },
    {
      type: 'parallel',
      steps: [
        { type: 'fx', kind: 'flare', x: 340, y: 36 },
        { type: 'audio', sfx: 'gunshot' },
        { type: 'fx', kind: 'shake', intensity: 2 },
        { type: 'camera', x: 390, y: 202, zoom: 1.42, duration: 0.35, ease: 'easeOut', focusActors: ['apc1'] },
        { type: 'actorPose', id: 'apc1', pose: 'recoil' }
      ]
    },
    {
      type: 'caption',
      speaker: '汉城实况',
      text: '探照灯扫过汉江桥面，桥头堡的机枪已经上膛。',
      waitForClick: true
    },
    {
      type: 'parallel',
      steps: [
        { type: 'camera', x: 270, y: 115, zoom: 1.0, duration: 0.8, ease: 'easeOut' },
        { type: 'audio', bgm: 'patrol' }
      ]
    }
  ]
};

const pre_stage_6: CutsceneScript = {
  id: 'pre_stage_6',
  stageId: 'coup-06',
  timing: 'pre',
  paletteIndex: 3,
  skippable: true,
  label: '第六关 · 中央厅最终对峙',
  steps: [
    {
      type: 'parallel',
      steps: [
        { type: 'audio', bgm: 'tension', sfx: 'shutter' },
        {
          type: 'titleCard',
          timestamp: '1979.12.13  04:40',
          location: '光化门 · 中央厅前广场',
          subtitle: '最终对峙',
          duration: 2.2
        }
      ]
    },
    {
      type: 'parallel',
      steps: [
        { type: 'audio', sfx: 'siren' },
        { type: 'fade', toAlpha: 0, duration: 0.5 },
        { type: 'camera', x: 78, y: 202, zoom: 1.4, duration: 2.4, ease: 'easeInOut', focusActors: ['c_tank1', 'c_inf1'] },
        { type: 'spawnActor', actor: { id: 'c_tank1', spriteKey: 'patton', side: 'player', x: 60, y: 208, facing: 1 } },
        { type: 'spawnActor', actor: { id: 'c_inf1', spriteKey: 'g30_inf', side: 'player', x: 96, y: 198, facing: 1 } },
        { type: 'spawnActor', actor: { id: 'j_boss', spriteKey: 'boss_jang', side: 'enemy', x: 400, y: 208, facing: -1 } },
        { type: 'spawnActor', actor: { id: 'j_inf', spriteKey: 'swc_elite', side: 'enemy', x: 370, y: 216, facing: -1 } }
      ]
    },
    {
      type: 'parallel',
      steps: [
        { type: 'camera', x: 385, y: 204, zoom: 1.42, duration: 2.0, ease: 'easeInOut', focusActors: ['j_boss', 'j_inf'] },
        { type: 'moveActor', id: 'c_tank1', toX: 126, duration: 2.0, pose: 'walk' },
        { type: 'fx', kind: 'searchlight', x: 400, intensity: 0.7 }
      ]
    },
    {
      type: 'parallel',
      steps: [
        { type: 'audio', sfx: 'phoneRing' },
        {
          type: 'phoneDuel',
          leftPortrait: 'chun',
          rightPortrait: 'jang_rage',
          activeSide: 'right',
          speaker: '张泰玩',
          tag: '首都警备司令部 · 怒吼',
          text: '你们这帮叛乱军！我这就把坦克开到你们脑袋顶上，把你们全碾碎！',
          waitForClick: true
        }
      ]
    },
    {
      type: 'parallel',
      steps: [
        { type: 'fx', kind: 'shake', intensity: 2 },
        {
          type: 'phoneDuel',
          leftPortrait: 'chun',
          rightPortrait: 'jang_rage',
          activeSide: 'left',
          speaker: '全斗焕',
          tag: '保安司 · 加密电话',
          text: '张司令官，汉江大桥已经过了，部队都在我们手里。现在放下电话，还来得及。',
          waitForClick: true
        }
      ]
    },
    { type: 'audio', sfx: 'phoneHangup' },
    {
      type: 'parallel',
      steps: [
        { type: 'camera', x: 263, y: 202, zoom: 1.2, duration: 0.8, ease: 'easeOut', focusActors: ['j_boss', 'c_tank1'] },
        { type: 'actorPose', id: 'j_boss', pose: 'aim' },
        { type: 'audio', bgm: 'patrol' }
      ]
    }
  ]
};

const ending_main: CutsceneScript = {
  id: 'ending_main',
  stageId: 'coup-06',
  timing: 'ending',
  paletteIndex: 3,
  skippable: true,
  label: '终章 · 汉城破晓',
  steps: [
    {
      type: 'parallel',
      steps: [
        { type: 'audio', bgm: 'epilogue' },
        { type: 'fade', toAlpha: 1, duration: 0.8 },
        { type: 'camera', x: 270, y: 115, zoom: 1.0, duration: 0.8 }
      ]
    },
    {
      type: 'titleCard',
      timestamp: '1979.12.13  05:10',
      location: '汉城 · 破晓',
      subtitle: '漫长的冬天才刚刚开始',
      duration: 3.6
    },
    {
      type: 'parallel',
      steps: [
        { type: 'fade', toAlpha: 0, duration: 0.8 },
        { type: 'camera', x: 270, y: 118, zoom: 1.16, duration: 6.0, ease: 'easeInOut' },
        { type: 'fx', kind: 'snowGust', intensity: 1 }
      ]
    },
    {
      type: 'caption',
      speaker: '汉城实况',
      text: '1979 年 12 月 13 日，清晨 05:10。',
      waitForClick: true,
      minDuration: 2.0
    },
    {
      type: 'caption',
      speaker: '汉城实况',
      text: '汉城的风雪停了，而漫长的冬天才刚刚开始。',
      waitForClick: true,
      minDuration: 2.0
    },
    { type: 'fade', toAlpha: 1, duration: 0.7 }
  ]
};

const pre_ng_plus: CutsceneScript = {
  id: 'pre_ng_plus',
  stageId: 'defense-01',
  timing: 'pre',
  paletteIndex: 0,
  skippable: true,
  label: '二周目 · 守夜人开篇',
  steps: [
    {
      type: 'parallel',
      steps: [
        { type: 'audio', bgm: 'tension', sfx: 'shutter' },
        {
          type: 'titleCard',
          timestamp: '1979.12.12  19:00',
          location: '汉南洞 · 首都警备司令部防区',
          subtitle: '视角反转 · 死守路障',
          duration: 2.2
        }
      ]
    },
    {
      type: 'parallel',
      steps: [
        { type: 'fade', toAlpha: 0, duration: 0.5 },
        { type: 'camera', x: 130, y: 202, zoom: 1.4, duration: 2.0, ease: 'easeInOut', focusActors: ['def_1', 'def_2'] },
        { type: 'spawnActor', actor: { id: 'def_1', spriteKey: 'g30_inf', side: 'player', x: 120, y: 200, facing: 1 } },
        { type: 'spawnActor', actor: { id: 'def_2', spriteKey: 'mp_white', side: 'player', x: 140, y: 214, facing: 1 } },
        { type: 'spawnActor', actor: { id: 'atk_1', spriteKey: 'kc_agent', side: 'enemy', x: 400, y: 206, facing: -1 } },
        { type: 'spawnActor', actor: { id: 'atk_2', spriteKey: 'airborne1', side: 'enemy', x: 426, y: 216, facing: -1 } }
      ]
    },
    {
      type: 'parallel',
      steps: [
        { type: 'moveActor', id: 'atk_1', toX: 250, duration: 2.4, pose: 'walk' },
        { type: 'moveActor', id: 'atk_2', toX: 276, duration: 2.4, pose: 'walk' },
        { type: 'camera', x: 413, y: 204, zoom: 1.36, duration: 2.4, ease: 'linear', focusActors: ['atk_1', 'atk_2'] },
        { type: 'fx', kind: 'snowGust', intensity: 0.7 }
      ]
    },
    {
      type: 'parallel',
      steps: [
        { type: 'audio', sfx: 'phoneRing' },
        {
          type: 'phoneDuel',
          leftPortrait: 'jang',
          rightPortrait: 'chun',
          activeSide: 'left',
          speaker: '张泰玩',
          tag: '首都警备司令部 · 死守令',
          text: '所有路障给我钉死在公路上！一步也不许退！',
          waitForClick: true
        }
      ]
    },
    {
      type: 'phoneDuel',
      leftPortrait: 'jang',
      rightPortrait: 'chun',
      activeSide: 'right',
      speaker: '全斗焕',
      tag: '保安司 · 加密电话',
      text: '张司令官，你的增援已经被截断了，放下武器吧。',
      waitForClick: true
    },
    { type: 'audio', sfx: 'phoneHangup' },
    {
      type: 'parallel',
      steps: [
        { type: 'camera', x: 130, y: 202, zoom: 1.36, duration: 0.8, ease: 'easeOut', focusActors: ['def_1', 'def_2'] },
        { type: 'actorPose', id: 'def_1', pose: 'aim' },
        { type: 'audio', bgm: 'patrol' }
      ]
    }
  ]
};

/** 全部过场脚本注册表（demo 为调试/PR#1 验收胶片） */
export const CUTSCENE_LIST: readonly CutsceneScript[] = [
  pre_stage_1,
  post_stage_1,
  pre_stage_2,
  pre_stage_3,
  pre_stage_4,
  pre_stage_5,
  pre_stage_6,
  ending_main,
  pre_ng_plus,
  demo
];

export const CUTSCENE_SCRIPTS = CUTSCENE_LIST;

export const CUTSCENES: Record<string, CutsceneScript> = Object.fromEntries(
  CUTSCENE_LIST.map((script) => [script.id, script])
);

export const CUTSCENE_IDS: readonly string[] = CUTSCENE_LIST.map((script) => script.id);

export function getCutscene(id: string): CutsceneScript | null {
  return CUTSCENES[id] ?? null;
}

/** 正传 1–6 关 / 二周目第一关战前过场 */
export function cutsceneForPre(mode: CampaignMode, stageId: string): CutsceneScript | null {
  if (mode === 'coup') {
    const match = /^coup-0([1-6])$/.exec(stageId);
    return match ? getCutscene(`pre_stage_${match[1]}`) : null;
  }
  return stageId === 'defense-01' ? getCutscene('pre_ng_plus') : null;
}

/** 关键战后过场：第一关带离 + 正传终章破晓 */
export function cutsceneForPost(mode: CampaignMode, stageId: string): CutsceneScript | null {
  if (mode !== 'coup') return null;
  if (stageId === 'coup-01') return getCutscene('post_stage_1');
  if (stageId === 'coup-06') return getCutscene('ending_main');
  return null;
}
