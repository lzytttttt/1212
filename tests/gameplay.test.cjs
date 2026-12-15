'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  Battle,
  currentIncome,
  isBarricadeUnderFire,
  nextDeployLane,
  defenseTutorialText,
  surviveRemaining
} = require('../.tools-dist/src/engine/world.js');
const { COUP_ROSTER, DEFENSE_ROSTER } = require('../.tools-dist/src/data/units.js');
const { COUP_STAGES, DEFENSE_STAGES } = require('../.tools-dist/src/data/stages.js');
const { ENDLESS_STAGE } = require('../.tools-dist/src/data/endless.js');
const { getDailyChallenge } = require('../.tools-dist/src/data/daily.js');
const { MODIFIERS, getModifier } = require('../.tools-dist/src/data/modifiers.js');
const { TELEGRAM_EVENTS } = require('../.tools-dist/src/data/events.js');
const {
  POLICY_POOL,
  applyPolicy,
  createBonusState,
  nextPolicyOffers
} = require('../.tools-dist/src/data/policies.js');
const {
  chooseEnemyUnit,
  detectPlayerBias
} = require('../.tools-dist/src/engine/aiController.js');
const {
  damageContext,
  hasTankScreen
} = require('../.tools-dist/src/engine/combat.js');
const saveSystem = require('../.tools-dist/src/engine/saveSystem.js');
const { drawProjectileWarnings } = require('../.tools-dist/src/art/tacticalPainter.js');
const { drawStrikeMarkers } = require('../.tools-dist/src/art/fxPainter.js');

function makeBattle(stage, roster, mode = 'coup', bonus = createBonusState(), extra = {}) {
  const battle = new Battle({
    stage,
    stageIndex: 0,
    mode,
    roster,
    bonus,
    totalTime: 0,
    totalLosses: 0,
    totalKills: 0,
    ...extra
  });
  battle.begin();
  return battle;
}

function step(battle, seconds) {
  const steps = Math.max(1, Math.round(seconds * 60));
  for (let i = 0; i < steps; i++) battle.update(1 / 60);
}

function isolatedStage(base) {
  return {
    ...base,
    waves: [],
    scriptedEvents: [],
    telegramPool: [],
    startingUnits: undefined
  };
}

function policyById(id) {
  const policy = POLICY_POOL.find((item) => item.id === id);
  assert.ok(policy, `missing policy ${id}`);
  return policy;
}

test('1. 后撤姿态：重伤单位在交火中优先后撤并回血', () => {
  const stage = isolatedStage(COUP_STAGES[0]);
  const battle = makeBattle(stage, COUP_ROSTER);
  const guardBase = COUP_ROSTER.enemyUnits.guard;
  const weakGuard = {
    ...guardBase,
    stats: { ...guardBase.stats, dmg: 0.5, fireRate: 0.5, range: 48 }
  };
  battle.spawnUnit(weakGuard, 160);
  const inf = battle.spawnUnit(COUP_ROSTER.playerUnits.g30_inf, 140);
  inf.hp = 100;
  battle.setStance('retreat');
  step(battle, 1);
  assert.ok(inf.x < 137, `wounded unit should retreat under fire, x=${inf.x}`);
  // 移走敌人，验证到达基地后回血
  battle.state.units = battle.state.units.filter((u) => u.team === 'player');
  step(battle, 18);
  assert.ok(inf.x <= 46.5, `should reach base zone, x=${inf.x}`);
  assert.ok(inf.hp > 100, `should heal at base, hp=${inf.hp}`);
});

test('2. 守城默认固守，反攻窗口击毁干扰车 -15s，超时无奖励', () => {
  const stage = isolatedStage(DEFENSE_STAGES[0]);
  const battle = makeBattle(stage, DEFENSE_ROSTER, 'defense');
  assert.equal(battle.state.stance, 'fortify');

  battle.state.stageTime = 39.9;
  step(battle, 0.3);
  const win = battle.state.counterWindow;
  assert.ok(win && win.active, 'counter window should open at 40s');
  const jammer = battle.state.units.find((u) => u.uid === win.jammerUid);
  assert.ok(jammer && jammer.def.id === 'jammer_van', 'jammer vehicle should spawn');
  assert.equal(jammer.maxHp, 520);
  jammer.hp = 0;
  step(battle, 0.15);
  assert.equal(win.active, false);
  assert.equal(battle.state.holdReduction, 15);
  assert.equal(battle.state.stats.counterAttacks, 1);
  assert.ok(battle.state.morale > 50, 'morale should rise on window success');

  // 超时分支
  const battle2 = makeBattle(stage, DEFENSE_ROSTER, 'defense');
  battle2.state.stageTime = 39.9;
  step(battle2, 0.3);
  const win2 = battle2.state.counterWindow;
  assert.ok(win2.active);
  step(battle2, 12.2);
  assert.equal(win2.active, false);
  assert.equal(battle2.state.holdReduction, 0);
  assert.equal(battle2.state.stats.counterAttacks, 0);
  assert.equal(battle2.state.units.some((u) => u.isJammer), false);
});

test('3. 守城敌方前哨被摧毁：-30s 并可提前结束', () => {
  const stage = isolatedStage(DEFENSE_STAGES[0]);
  const battle = makeBattle(stage, DEFENSE_ROSTER, 'defense');
  battle.state.stageTime = stage.surviveSeconds - 29;
  battle.state.enemyBase.hp = 0;
  step(battle, 0.1);
  assert.equal(battle.state.outpostDestroyed, true);
  assert.equal(battle.state.holdReduction, 30);
  assert.equal(battle.state.stats.outpostsDestroyed, 1);
  assert.equal(battle.state.phase, 'victory');
  assert.ok(surviveRemaining(battle.state) <= 0);
});

test('4. 路障受击 2.5s 内无法抢修，停止受击后可抢修', () => {
  const stage = isolatedStage(DEFENSE_STAGES[0]);
  const battle = makeBattle(stage, DEFENSE_ROSTER, 'defense');
  const barricade = battle.state.barricade;
  barricade.hp = 600;
  barricade.lastHitTimer = 0;
  assert.equal(battle.repairBarricade(), 'repaired');
  assert.equal(barricade.hp, 600 + Math.round(1200 * 0.32));

  // 让敌方步兵真实射击路障
  barricade.lastHitTimer = 0;
  barricade.repairCd = 0;
  barricade.hp = 600;
  const guard = battle.spawnUnit(DEFENSE_ROSTER.enemyUnits.atk_g30, 225);
  guard.fireTimer = 0;
  step(battle, 0.1);
  assert.ok(barricade.lastHitTimer > 0, 'barricade should be under fire after hit');
  assert.ok(isBarricadeUnderFire(battle.state));
  assert.equal(battle.repairBarricade(), 'blocked');

  battle.state.units = battle.state.units.filter((u) => u.team === 'player');
  step(battle, 3);
  assert.equal(barricade.lastHitTimer, 0);
  barricade.repairCd = 0;
  barricade.hp = 600;
  battle.state.resource = 200;
  assert.equal(battle.repairBarricade(), 'repaired');
});

test('5. 坦克掩护不再依赖随机 y；步坦协同计时与回血生效', () => {
  const stage = isolatedStage(COUP_STAGES[0]);
  const battle = makeBattle(stage, COUP_ROSTER);
  const tank = battle.spawnUnit(COUP_ROSTER.playerUnits.patton, 200);
  tank.speed = 0;
  tank.y = 211;
  const inf = battle.spawnUnit(COUP_ROSTER.playerUnits.g30_inf, 190);
  inf.speed = 0;
  inf.y = 194; // 旧规则 |dy|=17 > 6 会失败
  assert.equal(hasTankScreen(battle.state, inf), true);
  inf.x = 160;
  assert.equal(hasTankScreen(battle.state, inf), false);
  battle.state.bonus.tankScreenRange = 8; // 34px
  inf.x = 172;
  assert.equal(hasTankScreen(battle.state, inf), true);

  inf.x = 190;
  tank.hp = 500;
  step(battle, 2.2);
  assert.ok(inf.screenTime >= 2, `screenTime=${inf.screenTime}`);
  assert.ok(tank.hp > 500, `tank should regen when screened, hp=${tank.hp}`);
});

test('6. 炮击预警圈半径与真实 splash 一致', () => {
  function mockCtx() {
    const rects = [];
    return {
      rects,
      ctx: {
        fillStyle: '',
        fillRect(x, y, w, h) {
          rects.push({ x: Math.round(x), y: Math.round(y), w, h });
        }
      }
    };
  }
  const mortar = mockCtx();
  drawProjectileWarnings(
    mortar.ctx,
    [{ team: 'enemy', x: 100, y: 180, targetX: 200, targetY: 206, splash: 30, life: 0.1 }],
    0
  );
  const mortarMinX = Math.min(...mortar.rects.map((r) => r.x));
  assert.ok(mortarMinX <= 200 - 28, `warning radius must match splash 30, minX=${mortarMinX}`);

  const strikeMock = mockCtx();
  drawStrikeMarkers(
    strikeMock.ctx,
    [{ x: 200, y: 206, timer: 0.1, maxTimer: 1, dmg: 50, splash: 36, team: 'enemy', bigCrater: true }],
    0
  );
  const strikeMinX = Math.min(...strikeMock.rects.map((r) => r.x));
  assert.ok(strikeMinX <= 200 - 34, `strike warning radius must match splash 36, minX=${strikeMinX}`);
});

test('7. 切后伤害加成只对玩家生效', () => {
  const battle = makeBattle(isolatedStage(COUP_STAGES[0]), COUP_ROSTER);
  battle.state.bonus.flankDmgMult = 1.3;

  const enemyAssault = battle.spawnUnit(COUP_ROSTER.enemyUnits.swc_elite, 300);
  enemyAssault.lane = 'lower';
  enemyAssault.x = 240;
  const playerArtillery = battle.spawnUnit(COUP_ROSTER.playerUnits.div9_mortar, 260);
  playerArtillery.x = 260;
  const enemyCtx = damageContext(battle.state, enemyAssault, playerArtillery);
  assert.equal(enemyCtx.flank, false, 'enemy flanker must not receive player policy bonus');
  assert.ok(Math.abs(enemyCtx.mult - 1.5) < 1e-6, `enemy mult=${enemyCtx.mult}`);

  const playerAssault = battle.spawnUnit(COUP_ROSTER.playerUnits.airborne1, 240);
  playerAssault.lane = 'lower';
  playerAssault.x = 240;
  const enemyArtilleryDef = { ...COUP_ROSTER.playerUnits.div9_mortar, team: 'enemy', id: 'dummy_enemy_mortar' };
  const enemyArtillery = battle.spawnUnit(enemyArtilleryDef, 260);
  enemyArtillery.lane = 'upper';
  enemyArtillery.x = 260;
  const playerCtx = damageContext(battle.state, playerAssault, enemyArtillery);
  assert.equal(playerCtx.flank, true);
  assert.ok(Math.abs(playerCtx.mult - 1.4 * 1.3) < 1e-6, `player mult=${playerCtx.mult}`);
});

test('8. 政策首轮三流派全开放，TIER 2 规则效果生效', () => {
  const fresh = createBonusState();
  const firstOffers = nextPolicyOffers(fresh);
  assert.equal(firstOffers.length, 3);
  assert.deepEqual(
    firstOffers.map((p) => p.branch).sort(),
    ['armor', 'media', 'raider']
  );

  // 装甲 T2：野战工事掩体
  const armorBonus = createBonusState();
  applyPolicy(armorBonus, policyById('patton_steel'));
  applyPolicy(armorBonus, policyById('armor_bulwark'));
  assert.equal(armorBonus.fortifyFieldCover, true);
  assert.equal(armorBonus.rCdReduce, 4);
  const fieldBattle = makeBattle(isolatedStage(COUP_STAGES[0]), COUP_ROSTER, 'coup', armorBonus);
  fieldBattle.state.stance = 'fortify';
  const target = fieldBattle.spawnUnit(COUP_ROSTER.playerUnits.g30_inf, 120);
  target.lane = 'upper';
  target.x = 120;
  const guardDef = COUP_ROSTER.enemyUnits.guard;
  const attacker = fieldBattle.spawnUnit(guardDef, 300);
  const ctxCovered = damageContext(fieldBattle.state, attacker, target);
  assert.equal(ctxCovered.covered, true, 'fortify field cover should mark covered');
  const mortarDef = COUP_ROSTER.enemyUnits.enemy_mortar;
  const mortar = fieldBattle.spawnUnit(mortarDef, 300);
  const ctxMortar = damageContext(fieldBattle.state, mortar, target);
  assert.equal(ctxMortar.covered, false);
  assert.equal(ctxMortar.ignoredCover, true);
  const plainBattle = makeBattle(isolatedStage(COUP_STAGES[0]), COUP_ROSTER);
  plainBattle.state.stance = 'fortify';
  const plainTarget = plainBattle.spawnUnit(COUP_ROSTER.playerUnits.g30_inf, 120);
  plainTarget.lane = 'upper';
  plainTarget.x = 120;
  const plainAttacker = plainBattle.spawnUnit(guardDef, 300);
  assert.equal(damageContext(plainBattle.state, plainAttacker, plainTarget).covered, false);

  // 特战 T2：击杀炮兵触发全兵种冷却缩短
  const raiderBonus = createBonusState();
  applyPolicy(raiderBonus, policyById('park_airborne'));
  applyPolicy(raiderBonus, policyById('raider_night'));
  assert.equal(raiderBonus.flankKillCdReduce, 1.5);
  const raidBattle = makeBattle(isolatedStage(COUP_STAGES[0]), COUP_ROSTER, 'coup', raiderBonus);
  raidBattle.state.unitCooldowns.patton = 5;
  const deadMortar = raidBattle.spawnUnit(COUP_ROSTER.enemyUnits.enemy_mortar, 300);
  deadMortar.hp = 0;
  raidBattle.cleanupDead();
  assert.equal(raidBattle.state.unitCooldowns.patton, 3.5);

  // 舆论 T2：急电时限 +5s 且逾期自动按军心优先代选
  const mediaBonus = createBonusState();
  applyPolicy(mediaBonus, policyById('banquet_fund'));
  applyPolicy(mediaBonus, policyById('minister_missing'));
  assert.equal(mediaBonus.telegramTimeBonus, 5);
  assert.equal(mediaBonus.telegramAutoResolve, true);
  assert.equal(mediaBonus.qStunBonus, 0.5);
  const mediaStage = {
    ...isolatedStage(COUP_STAGES[0]),
    telegramPool: ['minister_missing']
  };
  const mediaBattle = makeBattle(mediaStage, COUP_ROSTER, 'coup', mediaBonus);
  mediaBattle.openTelegram();
  assert.ok(mediaBattle.state.telegram);
  assert.ok(Math.abs(mediaBattle.state.telegram.timer - 15) < 0.01);
  mediaBattle.state.telegram.timer = 0.01;
  step(mediaBattle, 0.1);
  assert.equal(mediaBattle.state.telegram, null);
  assert.equal(mediaBattle.state.telegramUsed.has('minister_missing'), true);
  assert.ok(mediaBattle.state.morale > 60, 'auto-resolve should pick positive morale choice A');
  const autoToast = mediaBattle.state.notices.find(
    (n) => n.kind === 'toast' && n.text.includes('急电逾期')
  );
  assert.ok(autoToast, 'auto-resolve should emit merged toast');
  assert.match(autoToast.text, /代选 \[A\]/);
  assert.match(autoToast.text, /——/);
  assert.match(autoToast.text, /全城通缉广播/);
  assert.equal(
    mediaBattle.state.notices.some((n) => n.kind === 'toast' && n.text === '全城通缉广播！敌军攻速 -20%，持续 10 秒'),
    false,
    'auto-resolve should not emit duplicate separate effect toast'
  );
});

test('9. 免费部署遵守 16 人上限；急电增援加速限时；Boss 狂怒提示明确', () => {
  const battle = makeBattle(isolatedStage(COUP_STAGES[0]), COUP_ROSTER);
  for (let i = 0; i < 16; i++) battle.spawnUnit(COUP_ROSTER.playerUnits.g30_inf, 60 + i);
  assert.equal(battle.playerFieldCount(), 16);
  assert.equal(battle.deploy('g30_inf', true), false);
  assert.equal(battle.playerFieldCount(), 16);

  const battle2 = makeBattle(isolatedStage(COUP_STAGES[0]), COUP_ROSTER);
  battle2.state.telegram = {
    def: TELEGRAM_EVENTS.minister_missing,
    timer: 10,
    lastTickSecond: 10
  };
  assert.equal(battle2.answerTelegram('B'), true);
  assert.equal(battle2.state.enemySpawnBoostTimer, 25);
  assert.ok(Math.abs(battle2.state.enemySpawnBoostMult - 0.85) < 1e-6);
  step(battle2, 25.2);
  assert.equal(battle2.state.enemySpawnBoostTimer, 0);
  assert.equal(battle2.state.enemySpawnBoostMult, 1);

  const battle3 = makeBattle(isolatedStage(COUP_STAGES[0]), COUP_ROSTER);
  battle3.state.telegram = {
    def: TELEGRAM_EVENTS.president_delay,
    timer: 10,
    lastTickSecond: 10
  };
  assert.equal(battle3.answerTelegram('B'), true);
  assert.equal(battle3.state.bossEnraged, true);
  assert.ok(
    battle3.state.notices.some((n) => n.kind === 'toast' && n.text.includes('下一名 Boss')),
    'should warn that next boss will spawn enraged'
  );
  const boss = battle3.spawnUnit(COUP_ROSTER.enemyUnits.boss_jeong, 400);
  assert.equal(boss.enraged, true);
});

test('10. 敌情预告与适应波次', () => {
  const battle = makeBattle(isolatedStage(COUP_STAGES[0]), COUP_ROSTER);
  battle.state.stageTime = 20;
  for (const x of [150, 160, 170]) {
    const u = battle.spawnUnit(COUP_ROSTER.playerUnits.g30_inf, x);
    u.lane = 'upper';
  }
  const bias = detectPlayerBias(battle.state);
  assert.equal(bias.upperHeavy, true);
  const adaptive = chooseEnemyUnit(battle.state, ['guard', 'mp_white'], COUP_ROSTER.enemyUnits, () => 0.01);
  assert.equal(adaptive.adaptive, true);
  assert.equal(adaptive.unitId, 'enemy_mortar');
  const normal = chooseEnemyUnit(battle.state, ['guard', 'mp_white'], COUP_ROSTER.enemyUnits, () => 0.99);
  assert.equal(normal.adaptive, false);
  assert.equal(normal.unitId, 'mp_white');

  const intelStage = {
    ...isolatedStage(COUP_STAGES[0]),
    waves: [{ fromSec: 0, interval: 5, pool: ['guard'] }]
  };
  const battle2 = makeBattle(intelStage, COUP_ROSTER);
  step(battle2, 0.2);
  assert.ok(battle2.state.waveIntel, 'wave intel should be planned before spawn');
  assert.equal(battle2.state.waveIntel.unitId, 'guard');
  assert.equal(battle2.state.waveIntel.name, '官邸卫兵');
  assert.ok(battle2.state.waveIntel.timer <= 2.6);
  step(battle2, 2.2);
  assert.ok(battle2.state.units.some((u) => u.team === 'enemy'), 'enemy should spawn after countdown');
  assert.equal(battle2.state.waveIntel, null);
});

test('11. 指挥点消耗/恢复与 E/R 指定落点', () => {
  const battle = makeBattle(isolatedStage(COUP_STAGES[0]), COUP_ROSTER);
  assert.equal(battle.state.commandPoints, 2);
  assert.equal(battle.castSkill('r', 300), true);
  assert.equal(battle.state.commandPoints, 0);
  const strikeXs = battle.state.strikes.map((s) => s.x);
  assert.deepEqual(strikeXs, [200, 240, 280, 320, 360, 400]);

  assert.equal(battle.castSkill('q'), false, 'insufficient command points should reject q');
  assert.equal(battle.state.skillCooldowns.q, 0);
  assert.ok(battle.state.notices.some((n) => n.kind === 'toast' && n.text.includes('指挥点不足')));

  step(battle, 24.1);
  assert.ok(battle.state.commandPoints >= 1, 'passive command point regen');

  battle.state.commandPoints = 1;
  const farEnemy = battle.spawnUnit(COUP_ROSTER.enemyUnits.guard, 120);
  const nearEnemy = battle.spawnUnit(COUP_ROSTER.enemyUnits.guard, 400);
  farEnemy.y = 196;
  nearEnemy.y = 196;
  const farHp = farEnemy.hp;
  assert.equal(battle.castSkill('e', 400), true);
  assert.equal(battle.state.buffs.spotlightX, 400);
  assert.ok(nearEnemy.hp < nearEnemy.maxHp, 'targeted subpoena should hit x=400');
  assert.equal(farEnemy.hp, farHp, 'far enemy at x=120 should be untouched');
});

test('12. 数据完整性、每日挑战、变体、存档兼容与无尽模式', () => {
  assert.equal(COUP_STAGES.length, 6);
  COUP_STAGES.forEach((stage, index) => {
    assert.equal(stage.id, `coup-0${index + 1}`);
    assert.ok(stage.introDialogue.length > 0);
    for (const event of stage.scriptedEvents) {
      for (const stepDef of event.timeline) {
        if (stepDef.action.type === 'spawnUnit') {
          const id = stepDef.action.unitId;
          assert.ok(
            COUP_ROSTER.enemyUnits[id] || COUP_ROSTER.playerUnits[id],
            `unknown spawnUnit ${id} in ${stage.id}`
          );
        }
      }
    }
    for (const wave of stage.waves) {
      for (const id of wave.pool) assert.ok(COUP_ROSTER.enemyUnits[id], `unknown wave unit ${id}`);
    }
    for (const id of stage.telegramPool) assert.ok(TELEGRAM_EVENTS[id], `unknown telegram ${id}`);
  });
  for (const stage of DEFENSE_STAGES) {
    assert.ok(stage.counterAttack?.jammerUnitId);
    const jammer = DEFENSE_ROSTER.enemyUnits[stage.counterAttack.jammerUnitId];
    assert.ok(jammer && jammer.isJammer);
    for (const wave of stage.waves) {
      for (const id of wave.pool) assert.ok(DEFENSE_ROSTER.enemyUnits[id], `unknown def wave unit ${id}`);
    }
    for (const id of stage.telegramPool) assert.ok(TELEGRAM_EVENTS[id], `unknown telegram ${id}`);
  }
  assert.ok(ENDLESS_STAGE.endless);
  for (const tier of ENDLESS_STAGE.endless.tiers) {
    for (const id of tier.pool) assert.ok(COUP_ROSTER.enemyUnits[id], `unknown endless unit ${id}`);
  }
  for (const id of ENDLESS_STAGE.endless.bossIds) assert.ok(COUP_ROSTER.enemyUnits[id]);
  for (const mut of ENDLESS_STAGE.endless.mutators) assert.ok(getModifier(mut.modifierId));

  // 每日挑战确定性
  const dailyA = getDailyChallenge('2026-12-15');
  const dailyB = getDailyChallenge('2026-12-15');
  assert.equal(dailyA.stage.id, 'daily-2026-12-15');
  assert.deepEqual(dailyA.modifierIds, dailyB.modifierIds);
  assert.equal(dailyA.modifierIds.length, 2);
  assert.notEqual(dailyA.modifierIds[0], dailyA.modifierIds[1]);
  assert.deepEqual(dailyA.stage.modifiers, dailyA.modifierIds);
  assert.ok(dailyA.stage.title.startsWith('每日挑战'));
  const combos = new Set();
  for (let d = 10; d <= 20; d++) {
    const key = `2026-12-${String(d).padStart(2, '0')}`;
    const ch = getDailyChallenge(key);
    ch.modifierIds.forEach((id) => assert.ok(MODIFIERS.some((m) => m.id === id)));
    combos.add(`${ch.stage.id}:${ch.modifierIds.join(',')}`);
  }
  assert.ok(combos.size >= 2, 'different dates should vary daily challenge');

  // 变体倍率与初始修正
  const modStage = {
    ...isolatedStage(COUP_STAGES[0]),
    modifiers: ['blizzard', 'radio_jam']
  };
  const modBattle = makeBattle(modStage, COUP_ROSTER);
  assert.ok(Math.abs(modBattle.state.mods.playerCdMult - 1.15) < 1e-9);
  assert.ok(Math.abs(modBattle.state.mods.incomeMult - 0.9) < 1e-9);
  assert.ok(Math.abs(modBattle.state.mods.enemyAttackMult - 1.1) < 1e-9);
  assert.equal(modBattle.state.morale, 42);
  assert.ok(currentIncome(modBattle.state) < 14);
  const blackoutBattle = makeBattle(
    { ...isolatedStage(COUP_STAGES[0]), modifiers: ['blackout'] },
    COUP_ROSTER
  );
  assert.equal(blackoutBattle.state.resource, 155 + 80);
  assert.ok(Math.abs(blackoutBattle.state.mods.enemyDmgMult - 1.08) < 1e-9);

  // 存档兼容与六关解锁
  const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const store = new Map();
  globalThis.localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value))
  };
  try {
    store.set(
      'seoul-1979-rts.save.v1',
      JSON.stringify({
        version: 1,
        clearedStages: ['coup-01'],
        bestRank: {},
        codex: [],
        reverseUnlocked: false,
        totalKills: 1,
        totalLosses: 2,
        bestTime: {},
        tutorialSeen: true
      })
    );
    const loaded = saveSystem.loadSave();
    assert.equal(loaded.tutorialSeen, true);
    assert.equal(loaded.defenseTutorialSeen, false);
    assert.equal(loaded.endlessBest, null);
    assert.deepEqual(loaded.dailyBest, {});

    let save = loaded;
    for (let i = 1; i <= 5; i++) {
      save = saveSystem.recordStageProgress(save, `coup-0${i}`);
    }
    assert.equal(save.reverseUnlocked, false);
    save = saveSystem.recordStageClear(save, {
      mode: 'coup',
      stageId: 'coup-06',
      stageIndex: 5,
      rank: 'S',
      timeSec: 900,
      kills: 300,
      losses: 80,
      portraits: ['chun', 'jang_rage']
    });
    assert.equal(save.reverseUnlocked, true);
    const endless1 = saveSystem.recordEndlessResult(save, { wave: 7, timeSec: 100, kills: 50 });
    assert.equal(endless1.newRecord, true);
    const endless2 = saveSystem.recordEndlessResult(endless1.save, { wave: 5, timeSec: 90, kills: 40 });
    assert.equal(endless2.newRecord, false);
    assert.equal(endless2.best.wave, 7);
    const daily1 = saveSystem.recordDailyResult(endless2.save, '2026-12-15', {
      rank: 'B',
      timeSec: 200,
      kills: 30
    });
    assert.equal(daily1.newRecord, true);
    const daily2 = saveSystem.recordDailyResult(daily1.save, '2026-12-15', {
      rank: 'A',
      timeSec: 210,
      kills: 30
    });
    assert.equal(daily2.newRecord, true);
  } finally {
    if (originalStorage) Object.defineProperty(globalThis, 'localStorage', originalStorage);
    else delete globalThis.localStorage;
  }

  // 无尽：波次递增、每 3 波政策待选、每 5 波变体与 Boss
  const endlessBonus = createBonusState();
  const endlessBattle = makeBattle(ENDLESS_STAGE, COUP_ROSTER, 'coup', endlessBonus, {
    showDefenseTutorial: false
  });
  endlessBattle.state.playerBase.hp = 50_000_000;
  endlessBattle.state.playerBase.maxHp = 50_000_000;
  let policyPicks = 0;
  let sawBoss = false;
  for (let i = 0; i < 60 * 90; i++) {
    const st = endlessBattle.state;
    if (st.endless.policyPromptPending) {
      const offers = nextPolicyOffers(endlessBonus);
      assert.ok(offers.length >= 1);
      applyPolicy(endlessBonus, offers[0]);
      st.endless.policyPromptPending = false;
      policyPicks++;
    }
    if (st.telegram) st.telegram = null;
    endlessBattle.update(1 / 60);
    if (endlessBattle.state.units.some((u) => u.isBoss)) sawBoss = true;
    if (endlessBattle.state.endless.wave >= 5) break;
  }
  const es = endlessBattle.state;
  assert.ok(es.endless.wave >= 5, `endless wave=${es.endless.wave}`);
  assert.ok(policyPicks >= 1, 'should have offered policy at wave 3');
  assert.ok(es.endless.appliedMutators.includes('blizzard'));
  assert.ok(es.activeModifiers.includes('blizzard'));
  assert.equal(sawBoss, true, 'boss wave should spawn a boss');
});

test('13. v0.4：2x 倍速下急电倒计时按真实时间扣除，不提前超时', () => {
  const battle = makeBattle(isolatedStage(COUP_STAGES[0]), COUP_ROSTER);
  battle.state.telegram = {
    def: TELEGRAM_EVENTS.minister_missing,
    timer: 10,
    lastTickSecond: 10
  };
  battle.state.speedMult = 2;
  for (let i = 0; i < 5; i++) step(battle, 1);
  assert.ok(battle.state.telegram, 'telegram should still be pending after 5 real seconds');
  assert.ok(
    Math.abs(battle.state.telegram.timer - 5) < 0.05,
    `telegram timer should be ~5.0s, got ${battle.state.telegram.timer}`
  );
  // 同一步进下战场时间仍受 2x 加速
  assert.ok(battle.state.stageTime > 9.5, `stageTime should run at 2x, got ${battle.state.stageTime}`);
});

test('14. v0.4.5：车道方向映射、暂停技能原因、无尽/守城引导分离与存档标记', () => {
  assert.equal(nextDeployLane('auto', -1), 'upper');
  assert.equal(nextDeployLane('auto', 1), 'lower');
  assert.equal(nextDeployLane('upper', 1), 'center');
  assert.equal(nextDeployLane('center', 1), 'lower');
  assert.equal(nextDeployLane('lower', 1), 'auto');
  assert.equal(nextDeployLane('upper', -1), 'auto');
  assert.equal(nextDeployLane('center', -1), 'upper');
  assert.equal(nextDeployLane('lower', -1), 'center');

  const battle = makeBattle(isolatedStage(COUP_STAGES[0]), COUP_ROSTER);
  assert.equal(battle.canCastSkill('e').ok, true);
  battle.togglePause();
  assert.deepEqual(battle.canCastSkill('e'), { ok: false, reason: 'inactive' });
  assert.equal(battle.castSkill('e', 300), false, 'paused cast must fail without mutating state');
  assert.equal(battle.state.commandPoints, 2);
  battle.togglePause();
  assert.equal(battle.canCastSkill('e').ok, true);

  const endlessTutorial = defenseTutorialText(ENDLESS_STAGE);
  assert.ok(endlessTutorial);
  assert.match(endlessTutorial, /路障固守/);
  assert.match(endlessTutorial, /抢修/);
  assert.doesNotMatch(endlessTutorial, /干扰车|前哨/);
  const defenseTutorial = defenseTutorialText(DEFENSE_STAGES[0]);
  assert.ok(defenseTutorial);
  assert.match(defenseTutorial, /干扰车/);
  assert.match(defenseTutorial, /前哨/);
  assert.equal(
    defenseTutorialText({ ...ENDLESS_STAGE, mode: 'assault', endless: undefined, counterAttack: undefined }),
    null
  );

  const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const store = new Map();
  globalThis.localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value))
  };
  try {
    let save = saveSystem.loadSave();
    assert.equal(save.defenseTutorialSeen, false);
    assert.equal(save.endlessTutorialSeen, false);

    // recordEndlessResult 不再污染守城微引导标记
    const endlessRes = saveSystem.recordEndlessResult(save, { wave: 12, timeSec: 300, kills: 60 });
    assert.equal(endlessRes.save.defenseTutorialSeen, false);
    assert.equal(endlessRes.save.endlessTutorialSeen, true);
    assert.equal(endlessRes.save.endlessBest.wave, 12);

    // 关卡进度落盘合并图鉴并去重
    save = saveSystem.recordStageProgress(endlessRes.save, 'coup-01', ['chun', 'jeong']);
    assert.deepEqual([...save.codex].sort(), ['chun', 'jeong']);
    const same = saveSystem.recordStageProgress(save, 'coup-01', ['chun', 'jeong']);
    assert.equal(same, save, 'same progress should return unchanged save reference');
    save = saveSystem.recordStageProgress(save, 'coup-02', ['jeong', 'heo']);
    assert.deepEqual([...save.codex].sort(), ['chun', 'heo', 'jeong']);
    const reloaded = saveSystem.loadSave();
    assert.deepEqual([...reloaded.codex].sort(), ['chun', 'heo', 'jeong']);
    assert.ok(reloaded.clearedStages.includes('coup-01'));
    assert.ok(reloaded.clearedStages.includes('coup-02'));
  } finally {
    if (originalStorage) Object.defineProperty(globalThis, 'localStorage', originalStorage);
    else delete globalThis.localStorage;
  }
});

test('15. v0.4.5：守城干扰车前移+提速后，合理冲锋与 E/R 集火可在窗口内击毁', () => {
  const stage = {
    ...DEFENSE_STAGES[0],
    waves: [],
    scriptedEvents: [],
    telegramPool: []
  };
  const battle = makeBattle(stage, DEFENSE_ROSTER, 'defense');
  // 真实推进到 40 秒窗口：初始守军会先走到路障固守线
  step(battle, 39.8);
  step(battle, 0.3);
  const win = battle.state.counterWindow;
  assert.ok(win && win.active);
  const jammer = battle.state.units.find((u) => u.uid === win.jammerUid);
  assert.ok(jammer);
  assert.equal(jammer.isJammer, true);
  assert.ok(jammer.x <= 311, `jammer should spawn closer to hold line, x=${jammer.x}`);
  assert.equal(jammer.speed, 7);

  battle.state.commandPoints = 5;
  battle.setStance('charge');
  assert.equal(battle.castSkill('e', jammer.x), true);
  assert.equal(battle.castSkill('r', jammer.x), true);
  step(battle, 10);
  assert.equal(battle.state.stats.counterAttacks, 1, 'jammer should be destroyed in the window');
  assert.equal(battle.state.holdReduction, 15);
  assert.equal(win.active, false);
  assert.equal(battle.state.units.some((u) => u.isJammer), false);
});

test('16. v0.4.5：政策卡池耗尽后的寒夜补给数值与模拟共用单一事实源', () => {
  const { ENDLESS_SUPPLY } = require('../.tools-dist/src/data/endless.js');
  assert.ok(ENDLESS_SUPPLY.healRatio <= 0.04);
  assert.ok(ENDLESS_SUPPLY.resource <= 35);
  assert.ok(ENDLESS_SUPPLY.commandPoints <= 1);
  const endlessDef = ENDLESS_STAGE.endless;
  assert.ok(endlessDef);
  assert.ok(endlessDef.minInterval >= 6, `endless minInterval=${endlessDef.minInterval}`);
  assert.ok(endlessDef.lateGrowthFromWave > 0);
  assert.ok(endlessDef.lateHpGrowthPerWave > 0);
});
