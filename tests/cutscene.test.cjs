'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  CutscenePlayer,
  clampCamera,
  cameraVisibleRect
} = require('../.tools-dist/src/engine/cutscene.js');
const {
  CUTSCENE_LIST,
  CUTSCENES,
  cutsceneForPre,
  cutsceneForPost,
  getCutscene
} = require('../.tools-dist/src/data/cutscenes.js');
const { WINTER_PALETTES } = require('../.tools-dist/src/art/palettes.js');
const { COUP_ROSTER, DEFENSE_ROSTER, CODEX_PORTRAITS } = require('../.tools-dist/src/data/units.js');
const { COUP_STAGES, DEFENSE_STAGES } = require('../.tools-dist/src/data/stages.js');
const { voicePitchFor } = require('../.tools-dist/src/data/voice.js');
const saveSystem = require('../.tools-dist/src/engine/saveSystem.js');

const PORTRAITS = new Set(CODEX_PORTRAITS);
const SPRITE_KEYS = new Set(['jammer_van']);
for (const roster of [COUP_ROSTER, DEFENSE_ROSTER]) {
  for (const unit of Object.values(roster.playerUnits)) SPRITE_KEYS.add(unit.spriteKey);
  for (const unit of Object.values(roster.enemyUnits)) SPRITE_KEYS.add(unit.spriteKey);
}
const STAGE_IDS = new Set([...COUP_STAGES, ...DEFENSE_STAGES].map((s) => s.id));

function flattenSteps(steps, out = []) {
  for (const step of steps) {
    if (step.type === 'parallel') flattenSteps(step.steps, out);
    else out.push(step);
  }
  return out;
}

function stepPlayer(player, seconds) {
  const steps = Math.round(seconds * 60);
  for (let i = 0; i < steps; i++) {
    player.update(1 / 60);
    player.drainEvents();
  }
}

test('1. 过场脚本完整性：所有头像 / 精灵 / 色板 / 关卡引用均在合法注册表中', () => {
  assert.ok(CUTSCENE_LIST.length >= 10);
  for (const required of [
    'pre_stage_1',
    'post_stage_1',
    'pre_stage_2',
    'pre_stage_3',
    'pre_stage_4',
    'pre_stage_5',
    'pre_stage_6',
    'ending_main',
    'pre_ng_plus',
    'demo'
  ]) {
    assert.ok(CUTSCENES[required], `missing cutscene ${required}`);
  }

  const stepTypes = new Set([
    'titleCard',
    'fade',
    'camera',
    'spawnActor',
    'moveActor',
    'actorPose',
    'caption',
    'phoneDuel',
    'fx',
    'audio',
    'wait',
    'parallel'
  ]);
  const actorIds = new Map();

  for (const script of CUTSCENE_LIST) {
    assert.equal(typeof script.id, 'string');
    assert.ok(script.timing === 'pre' || script.timing === 'post' || script.timing === 'ending');
    assert.ok(
      Number.isInteger(script.paletteIndex) &&
        script.paletteIndex >= 0 &&
        script.paletteIndex < WINTER_PALETTES.length,
      `${script.id}: invalid paletteIndex ${script.paletteIndex}`
    );
    assert.ok(Array.isArray(script.steps) && script.steps.length > 0);
    if (script.id !== 'demo') {
      assert.ok(STAGE_IDS.has(script.stageId), `${script.id}: unknown stageId ${script.stageId}`);
    }
    actorIds.set(script.id, new Set());
    const allSteps = flattenSteps(script.steps);
    for (const step of allSteps) {
      assert.ok(stepTypes.has(step.type), `${script.id}: unknown step ${step.type}`);
      if (step.type === 'titleCard') {
        assert.ok(step.timestamp && step.location && step.duration > 0);
      } else if (step.type === 'spawnActor') {
        const actor = step.actor;
        assert.ok(SPRITE_KEYS.has(actor.spriteKey), `${script.id}: unknown spriteKey ${actor.spriteKey}`);
        assert.ok(actor.y >= 194 && actor.y <= 218, `${script.id}: actor y out of road lane (${actor.y})`);
        assert.ok(actor.facing === 1 || actor.facing === -1);
        actorIds.get(script.id).add(actor.id);
      } else if (step.type === 'moveActor') {
        assert.ok(actorIds.get(script.id).has(step.id), `${script.id}: moveActor unknown actor ${step.id}`);
        if (step.toY !== undefined) {
          assert.ok(step.toY >= 194 && step.toY <= 218, `${script.id}: moveActor toY out of road lane`);
        }
        assert.ok(step.duration > 0);
      } else if (step.type === 'actorPose') {
        assert.ok(actorIds.get(script.id).has(step.id), `${script.id}: actorPose unknown actor ${step.id}`);
      } else if (step.type === 'caption') {
        if (step.portrait) {
          assert.ok(PORTRAITS.has(step.portrait), `${script.id}: unknown caption portrait ${step.portrait}`);
        }
        assert.ok(step.text && step.text.length > 0);
      } else if (step.type === 'phoneDuel') {
        assert.ok(PORTRAITS.has(step.leftPortrait), `${script.id}: unknown leftPortrait ${step.leftPortrait}`);
        assert.ok(PORTRAITS.has(step.rightPortrait), `${script.id}: unknown rightPortrait ${step.rightPortrait}`);
        assert.ok(step.activeSide === 'left' || step.activeSide === 'right');
        assert.ok(step.text && step.speaker && step.tag);
      } else if (step.type === 'camera') {
        assert.ok(step.zoom >= 1 && step.zoom <= 1.45, `${script.id}: camera zoom ${step.zoom} out of 1..1.45`);
        assert.ok(step.duration > 0);
      } else if (step.type === 'fade') {
        assert.ok(step.toAlpha >= 0 && step.toAlpha <= 1);
        assert.ok(step.duration >= 0);
      } else if (step.type === 'audio') {
        if (step.bgm) {
          assert.ok(['tension', 'epilogue', 'patrol', 'silence'].includes(step.bgm));
        }
        if (step.sfx) {
          assert.ok(['phoneRing', 'phoneHangup', 'typewriter', 'gunshot', 'siren', 'shutter'].includes(step.sfx));
        }
      } else if (step.type === 'wait') {
        assert.ok(step.duration >= 0);
      }
    }
  }

  // 关卡过场映射
  for (let i = 1; i <= 6; i++) {
    assert.equal(cutsceneForPre('coup', `coup-0${i}`).id, `pre_stage_${i}`);
  }
  assert.equal(cutsceneForPre('defense', 'defense-01').id, 'pre_ng_plus');
  assert.equal(cutsceneForPre('defense', 'defense-02'), null);
  assert.equal(cutsceneForPost('coup', 'coup-01').id, 'post_stage_1');
  assert.equal(cutsceneForPost('coup', 'coup-06').id, 'ending_main');
  assert.equal(cutsceneForPost('coup', 'coup-03'), null);
  assert.equal(cutsceneForPost('defense', 'defense-01'), null);
  assert.equal(getCutscene('not_exists'), null);
});

test('2. 推进状态机：打字机未完成时 advance 补全，完成后推进下一步', () => {
  const script = {
    id: 'unit_test',
    stageId: 'demo',
    timing: 'pre',
    paletteIndex: 0,
    skippable: true,
    steps: [
      {
        type: 'caption',
        speaker: '全斗焕',
        portrait: 'chun',
        text: '保安司搜查官已经进院子了，今晚总长必须跟我们走。',
        waitForClick: true
      },
      {
        type: 'phoneDuel',
        leftPortrait: 'chun',
        rightPortrait: 'jang_rage',
        activeSide: 'right',
        speaker: '张泰玩',
        tag: '首都警备司令部',
        text: '你们这帮叛乱军！',
        waitForClick: true
      },
      { type: 'wait', duration: 0.2 }
    ]
  };
  const player = new CutscenePlayer(script);
  player.update(0.25);
  const events = player.drainEvents();
  assert.ok(events.some((e) => e.type === 'voice' && e.pitchHz === 165), 'caption should emit chun voice blips');
  let snap = player.getSnapshot();
  assert.ok(snap.caption, 'caption should be active');
  assert.ok(snap.caption.visibleText.length > 0, 'typing should have started');
  assert.ok(snap.caption.visibleText.length < snap.caption.text.length, 'typing should be incomplete');

  // 第一次 advance：瞬间补全整句，不切步
  player.advance();
  snap = player.getSnapshot();
  assert.equal(snap.caption.visibleText, script.steps[0].text);
  assert.equal(snap.caption.done, true);

  // 第二次 advance：推进到电话对峙
  player.advance();
  snap = player.getSnapshot();
  assert.equal(snap.caption, null);
  assert.ok(snap.phoneDuel, 'phoneDuel should be active after advancing');
  assert.equal(snap.phoneDuel.visibleText, '');

  player.update(0.1);
  const phoneEvents = player.drainEvents();
  assert.ok(
    phoneEvents.some((e) => e.type === 'voice' && e.pitchHz === 260),
    'phoneDuel should use speaking-side portrait voice pitch'
  );
  player.advance();
  assert.equal(player.getSnapshot().phoneDuel.visibleText, '你们这帮叛乱军！');
  player.advance();
  assert.equal(player.getSnapshot().phoneDuel, null);
  assert.ok(player.getSnapshot().caption === null);

  stepPlayer(player, 0.25);
  assert.equal(player.finished, false, 'outro letterbox close should still run');
  stepPlayer(player, 0.4);
  assert.equal(player.finished, true);
});

test('3. skip() 在任意步骤都立即干净结束并清空残余事件队列', () => {
  for (const script of CUTSCENE_LIST) {
    for (const at of [0, 0.5, 2.4, 5.5]) {
      const player = new CutscenePlayer(script);
      stepPlayer(player, at);
      player.skip();
      const snap = player.getSnapshot();
      assert.equal(player.finished, true, `${script.id} should finish immediately on skip`);
      assert.equal(snap.finished, true);
      assert.equal(snap.skipping, true);
      assert.equal(snap.fadeAlpha, 1);
      assert.equal(snap.caption, null);
      assert.equal(snap.phoneDuel, null);
      assert.equal(snap.titleCard, null);
      assert.equal(player.drainEvents().length, 0, 'residual audio events should be cleared');
      player.update(0.25);
      assert.equal(player.finished, true);
    }
  }
});

test('4. Zoom-Clamped 虚拟相机：极端焦点严格落在 540×230 内，零越界露黑边', () => {
  const extremes = [
    { x: 0, y: 0, zoom: 1.0 },
    { x: 540, y: 230, zoom: 1.4 },
    { x: -100, y: -100, zoom: 1.24 },
    { x: 999, y: 999, zoom: 1.45 },
    { x: 270, y: 115, zoom: 1.0 },
    { x: 160, y: 150, zoom: 1.24 }
  ];
  for (const raw of extremes) {
    const clamped = clampCamera(raw);
    assert.ok(clamped.zoom >= 1 && clamped.zoom <= 1.45);
    const rect = cameraVisibleRect(raw);
    assert.ok(rect.x0 >= -1e-6 && rect.x0 <= 540, `x0=${rect.x0}`);
    assert.ok(rect.y0 >= -1e-6 && rect.y0 <= 230, `y0=${rect.y0}`);
    assert.ok(rect.x1 <= 540 + 1e-6 && rect.x1 >= 0, `x1=${rect.x1}`);
    assert.ok(rect.y1 <= 230 + 1e-6 && rect.y1 >= 0, `y1=${rect.y1}`);
    assert.ok(Math.abs(rect.x1 - rect.x0 - 540 / clamped.zoom) < 1e-6);
    assert.ok(Math.abs(rect.y1 - rect.y0 - 230 / clamped.zoom) < 1e-6);
  }
  // zoom=1 时焦点只能居中
  assert.deepEqual(clampCamera({ x: 0, y: 0, zoom: 1.0 }), { x: 270, y: 115, zoom: 1 });
  // 相机步骤同样输出钳制后的快照
  const player = new CutscenePlayer({
    id: 'cam_test',
    stageId: 'demo',
    timing: 'pre',
    paletteIndex: 0,
    skippable: true,
    steps: [{ type: 'camera', x: 0, y: 0, zoom: 1.0, duration: 0.2 }]
  });
  player.update(0.25);
  const snap = player.getSnapshot();
  assert.deepEqual(snap.camera, { x: 270, y: 115, zoom: 1 });
});

test('5. seenCutscenes 持久化与三档剧情模式（默认 unseen，仅首次自动跳过）', () => {
  const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const store = new Map();
  globalThis.localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value))
  };
  try {
    let save = saveSystem.loadSave();
    assert.deepEqual(save.seenCutscenes, []);
    assert.equal(save.cutsceneMode, 'unseen');
    assert.equal(saveSystem.shouldPlayCutscene(save, 'pre_stage_1'), true);

    // 首次播完写入存档
    save = saveSystem.markCutsceneSeen(save, 'pre_stage_1');
    assert.deepEqual(save.seenCutscenes, ['pre_stage_1']);
    assert.equal(saveSystem.shouldPlayCutscene(save, 'pre_stage_1'), false);
    assert.equal(saveSystem.shouldPlayCutscene(save, 'pre_stage_2'), true);

    // 重新加载后仍然持久化，二次进入同关 unseen 模式自动跳过
    let reloaded = saveSystem.loadSave();
    assert.ok(reloaded.seenCutscenes.includes('pre_stage_1'));
    assert.equal(saveSystem.shouldPlayCutscene(reloaded, 'pre_stage_1'), false);

    // 三档模式
    reloaded = saveSystem.setCutsceneMode(reloaded, 'all');
    assert.equal(saveSystem.shouldPlayCutscene(reloaded, 'pre_stage_1'), true);
    reloaded = saveSystem.setCutsceneMode(reloaded, 'off');
    assert.equal(saveSystem.shouldPlayCutscene(reloaded, 'pre_stage_1'), false);
    assert.equal(saveSystem.shouldPlayCutscene(reloaded, 'pre_stage_2'), false);
    reloaded = saveSystem.loadSave();
    assert.equal(reloaded.cutsceneMode, 'off');
    assert.ok(reloaded.seenCutscenes.includes('pre_stage_1'));

    // 旧版存档兼容：缺少新字段时回落默认值
    store.set(
      'seoul-1979-rts.save.v1',
      JSON.stringify({
        version: 1,
        clearedStages: ['coup-01'],
        bestRank: {},
        codex: [],
        reverseUnlocked: false,
        totalKills: 0,
        totalLosses: 0,
        bestTime: {},
        tutorialSeen: true
      })
    );
    const legacy = saveSystem.loadSave();
    assert.deepEqual(legacy.seenCutscenes, []);
    assert.equal(legacy.cutsceneMode, 'unseen');
  } finally {
    if (originalStorage) Object.defineProperty(globalThis, 'localStorage', originalStorage);
    else delete globalThis.localStorage;
  }
});

test('6. 全脚本可无人值守完整播放（自动 3.2s 兜底推进 + 黑边收束）', () => {
  for (const script of CUTSCENE_LIST) {
    const player = new CutscenePlayer(script);
    let frames = 0;
    let sawTitle = false;
    let sawActor = false;
    let sawCaptionOrPhone = false;
    while (!player.finished && frames < 60 * 40) {
      player.update(1 / 60);
      player.drainEvents();
      if (frames % 15 === 0) {
        const snap = player.getSnapshot();
        if (snap.titleCard) sawTitle = true;
        if (snap.actors.length > 0) sawActor = true;
        if (snap.caption || snap.phoneDuel) sawCaptionOrPhone = true;
      }
      frames++;
    }
    assert.equal(player.finished, true, `${script.id} should auto-finish within 40s (frames=${frames})`);
    const snap = player.getSnapshot();
    assert.equal(snap.finished, true);
    assert.equal(snap.letterboxHeight, 0);
    if (script.id !== 'post_stage_1') {
      assert.ok(sawTitle, `${script.id} should show titleCard`);
    }
    if (script.id !== 'ending_main') {
      assert.ok(sawActor, `${script.id} should spawn actors`);
    }
    if (['pre_stage_1', 'pre_stage_2', 'pre_stage_3', 'ending_main', 'pre_stage_6'].includes(script.id)) {
      assert.ok(sawCaptionOrPhone, `${script.id} should show caption/phoneDuel`);
    }
  }
});

test('7. 角色声纹音高表：主要角色专属音高与电台旁白兜底', () => {
  assert.equal(voicePitchFor('chun'), 165);
  assert.equal(voicePitchFor('jang'), 210);
  assert.equal(voicePitchFor('jang_rage'), 260);
  assert.equal(voicePitchFor(undefined, '汉城实况'), 340);
  assert.equal(voicePitchFor(undefined, undefined), 300);
});

test('8. v0.4.5：演员水平移动方向与朝向一致，战前标题卡时间与关卡时钟一致', () => {
  for (const script of CUTSCENE_LIST) {
    const actors = new Map();
    const ids = new Set();
    for (const step of flattenSteps(script.steps)) {
      if (step.type === 'spawnActor') {
        actors.set(step.actor.id, { x: step.actor.x, facing: step.actor.facing });
        ids.add(step.actor.id);
      } else if (step.type === 'actorPose') {
        const actor = actors.get(step.id);
        if (actor && step.facing) actor.facing = step.facing;
      } else if (step.type === 'moveActor') {
        const actor = actors.get(step.id);
        assert.ok(actor, `${script.id}: moveActor unknown actor ${step.id}`);
        const delta = step.toX - actor.x;
        if (delta !== 0 && Math.sign(delta) !== actor.facing && !step.allowBackpedal) {
          assert.fail(
            `${script.id}: actor ${step.id} moves ${delta > 0 ? 'right' : 'left'} but faces ${
              actor.facing
            } without allowBackpedal`
          );
        }
        actor.x = step.toX;
      }
    }
    assert.ok(ids.size >= 0);
  }

  // 战前过场标题卡日期+时间与 stages.ts 的 clock 单一事实源一致（ending_main 为破晓尾声，白名单）
  const stageById = new Map([...COUP_STAGES, ...DEFENSE_STAGES].map((stage) => [stage.id, stage]));
  for (const script of CUTSCENE_LIST) {
    if (script.timing !== 'pre' || script.id === 'demo') continue;
    const stage = stageById.get(script.stageId);
    assert.ok(stage, `${script.id}: unknown stage ${script.stageId}`);
    const cards = flattenSteps(script.steps).filter((step) => step.type === 'titleCard');
    assert.ok(cards.length > 0, `${script.id}: missing titleCard`);
    const expectedDate = Number(stage.clock.slice(0, 2)) < 12 ? '1979.12.13' : '1979.12.12';
    for (const card of cards) {
      const match = /^(\d{4}\.\d{2}\.\d{2})\s+(\d{2}:\d{2})$/.exec(card.timestamp.trim());
      assert.ok(match, `${script.id}: malformed timestamp ${card.timestamp}`);
      assert.equal(match[1], expectedDate, `${script.id}: date mismatch ${card.timestamp}`);
      assert.equal(match[2], stage.clock, `${script.id}: clock mismatch ${card.timestamp} vs ${stage.clock}`);
    }
  }
});

test('9. v0.4.5：focusActors 动态聚焦镜头跟随演员重心而非固定居中', () => {
  const script = {
    id: 'focus_test',
    stageId: 'demo',
    timing: 'pre',
    paletteIndex: 0,
    skippable: true,
    steps: [
      { type: 'spawnActor', actor: { id: 'a', spriteKey: 'kc_agent', side: 'player', x: 190, y: 204, facing: 1 } },
      { type: 'spawnActor', actor: { id: 'b', spriteKey: 'g30_inf', side: 'player', x: 230, y: 204, facing: 1 } },
      {
        type: 'camera',
        x: 270,
        y: 115,
        zoom: 1.4,
        duration: 0.5,
        ease: 'linear',
        focusActors: ['a', 'b']
      },
      {
        type: 'parallel',
        steps: [
          { type: 'moveActor', id: 'a', toX: 290, duration: 2, pose: 'walk' },
          { type: 'moveActor', id: 'b', toX: 330, duration: 2, pose: 'walk' },
          {
            type: 'camera',
            x: 270,
            y: 115,
            zoom: 1.4,
            duration: 2,
            ease: 'linear',
            focusActors: ['a', 'b']
          }
        ]
      }
    ]
  };
  const player = new CutscenePlayer(script);
  stepPlayer(player, 0.6);
  let snap = player.getSnapshot();
  // 初始重心 x=210，zoom1.4 半宽约 192.85，可直接居中到 210（y 被钳制到底部）
  assert.ok(Math.abs(snap.camera.x - 210) < 2, `initial focus x=${snap.camera.x}`);
  stepPlayer(player, 1.0);
  snap = player.getSnapshot();
  const actorA = snap.actors.find((actor) => actor.id === 'a');
  const actorB = snap.actors.find((actor) => actor.id === 'b');
  const midX = (actorA.x + actorB.x) / 2;
  assert.ok(midX > 230 && midX < 310, `actors should be mid-walk, midX=${midX}`);
  assert.ok(Math.abs(snap.camera.x - midX) < 2, `tracking focus x=${snap.camera.x} expected≈${midX}`);
  assert.ok(snap.camera.zoom > 1.3, 'focus camera should keep close zoom');
  stepPlayer(player, 1.4);
  snap = player.getSnapshot();
  assert.ok(Math.abs(snap.camera.x - 310) < 2, `final focus x=${snap.camera.x} expected 310`);
  // 可见区域仍严格钳制在 540×230 内
  const rect = cameraVisibleRect(snap.camera);
  assert.ok(rect.x0 >= -1e-6 && rect.x1 <= 540 + 1e-6);
  assert.ok(rect.y0 >= -1e-6 && rect.y1 <= 230 + 1e-6);

  // 所有带 focusActors 的正式脚本演员 ID 必须存在
  for (const cutscene of CUTSCENE_LIST) {
    const allSteps = flattenSteps(cutscene.steps);
    const spawned = new Set();
    for (const step of allSteps) {
      if (step.type === 'spawnActor') spawned.add(step.actor.id);
    }
    for (const step of allSteps) {
      if (step.type === 'camera' && step.focusActors) {
        assert.ok(step.focusActors.length > 0, `${cutscene.id}: empty focusActors`);
        for (const id of step.focusActors) {
          assert.ok(spawned.has(id), `${cutscene.id}: focusActors references unknown actor ${id}`);
        }
      }
    }
  }
});

test('10. v0.4.5：标题卡/走位等非文本步骤可由 advance 快进到下一步', () => {
  const script = {
    id: 'advance_test',
    stageId: 'demo',
    timing: 'pre',
    paletteIndex: 0,
    skippable: true,
    steps: [
      {
        type: 'titleCard',
        timestamp: '1979.12.12  19:00',
        location: '汉南洞',
        subtitle: '测试',
        duration: 2.2
      },
      {
        type: 'caption',
        speaker: '全斗焕',
        portrait: 'chun',
        text: '前进。',
        waitForClick: true
      }
    ]
  };
  const player = new CutscenePlayer(script);
  player.update(0.1);
  assert.ok(player.getSnapshot().titleCard, 'title card should be active at start');
  player.advance();
  const snap = player.getSnapshot();
  assert.equal(snap.titleCard, null, 'advance should fast-forward title card');
  assert.ok(snap.caption, 'next caption step should be active');
  assert.equal(snap.caption.visibleText, '');
});
