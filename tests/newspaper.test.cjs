'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  buildEndlessNewspaperResult,
  buildDailyNewspaperResult,
  buildNewspaperBreakdownLines,
  deriveNewspaperButtons,
  newspaperStatRank,
  endlessNewspaperSummary
} = require('../.tools-dist/src/data/newspaperPayload.js');

function endlessInput(overrides = {}) {
  return {
    wave: 12,
    timeSec: 305,
    kills: 66,
    losses: 44,
    sceneIndex: 3,
    best: { wave: 12, timeSec: 305, kills: 66 },
    newRecord: false,
    mutatorIds: [],
    mutatorNames: [],
    ...overrides
  };
}

function dailyInput(overrides = {}) {
  return {
    won: true,
    timeSec: 180,
    kills: 70,
    losses: 20,
    rank: 'A',
    sceneIndex: 0,
    modifierNames: ['电台干扰', '白盔增援'],
    best: { rank: 'A级 · 忠诚的胜利', timeSec: 180 },
    newRecord: true,
    dateKey: '2026-12-15',
    ...overrides
  };
}

test('v0.4.5 号外 1：无尽首次记录 / 破纪录 / 未破纪录均映射真实波数', () => {
  const first = buildEndlessNewspaperResult(
    endlessInput({ wave: 12, best: { wave: 12, timeSec: 305, kills: 66 }, newRecord: true })
  );
  assert.equal(first.mode, 'endless');
  assert.deepEqual(first.endless, { wave: 12, bestWave: 12, newRecord: true });
  assert.equal(newspaperStatRank(first), '第 12 波');
  assert.match(endlessNewspaperSummary(first), /第 12 波/);
  assert.match(endlessNewspaperSummary(first), /新的寒夜纪录/);
  assert.equal(first.bestNote, '★ 新纪录：寒夜最佳波数已刷新！');
  assert.ok(first.performanceNotes.some((n) => n.includes('坚守波数：第 12 波')));
  assert.ok(first.performanceNotes.some((n) => n.includes('历史最佳：第 12 波')));

  const recordBroken = buildEndlessNewspaperResult(
    endlessInput({
      wave: 18,
      best: { wave: 18, timeSec: 420, kills: 90 },
      newRecord: true
    })
  );
  assert.equal(newspaperStatRank(recordBroken), '第 18 波');
  assert.match(endlessNewspaperSummary(recordBroken), /第 18 波/);
  assert.equal(recordBroken.endless.newRecord, true);

  const notBroken = buildEndlessNewspaperResult(
    endlessInput({
      wave: 9,
      best: { wave: 12, timeSec: 305, kills: 66 },
      newRecord: false
    })
  );
  assert.equal(newspaperStatRank(notBroken), '第 9 波');
  assert.deepEqual(notBroken.endless, { wave: 9, bestWave: 12, newRecord: false });
  assert.match(endlessNewspaperSummary(notBroken), /历史最佳：第 12 波/);
  assert.doesNotMatch(endlessNewspaperSummary(notBroken), /新的寒夜纪录/);
  assert.equal(notBroken.bestNote, undefined);
  assert.equal(notBroken.rank, null);
});

test('v0.4.5 号外 2：每日挑战变体只出现一行，失败固定显示挑战失败', () => {
  const win = buildDailyNewspaperResult(dailyInput());
  const winLines = buildNewspaperBreakdownLines(win);
  assert.equal(winLines.filter((line) => line.startsWith('生效变体：')).length, 1);
  assert.equal(newspaperStatRank(win), 'A级 · 忠诚的胜利');
  assert.deepEqual(win.modifiers, ['电台干扰', '白盔增援']);
  assert.ok(win.performanceNotes.every((n) => !n.startsWith('生效变体：')));
  assert.equal(win.daily.newRecord, true);
  assert.match(win.bestNote, /今日最佳/);

  const lose = buildDailyNewspaperResult(
    dailyInput({
      won: false,
      rank: 'C',
      newRecord: false,
      best: { rank: 'B级 · 惨胜汉城夜', timeSec: 200 }
    })
  );
  assert.equal(lose.won, false);
  assert.equal(lose.rank, null);
  assert.equal(newspaperStatRank(lose), '挑战失败');
  assert.notEqual(newspaperStatRank(lose), 'C级 · 功亏一篑');
  const loseLines = buildNewspaperBreakdownLines(lose);
  assert.equal(loseLines.filter((line) => line.startsWith('生效变体：')).length, 1);
  assert.ok(lose.performanceNotes.includes('挑战失败，今日最佳记录未被覆盖'));
});

test('v0.4.5 号外 3：复盘去重防御与四模式按钮显隐文案', () => {
  const legacyDaily = {
    won: false,
    mode: 'daily',
    timeSec: 100,
    kills: 10,
    losses: 30,
    rank: 'C',
    sceneIndex: 0,
    reverseJustUnlocked: false,
    modifiers: ['电台干扰', '白盔增援'],
    performanceNotes: ['生效变体：电台干扰 / 白盔增援', '自定义说明']
  };
  const deduped = buildNewspaperBreakdownLines(legacyDaily);
  assert.equal(deduped.filter((line) => line.startsWith('生效变体：')).length, 1);
  assert.ok(deduped.includes('自定义说明'));

  const coupWin = deriveNewspaperButtons({
    won: true,
    mode: 'coup',
    timeSec: 100,
    kills: 1,
    losses: 1,
    rank: 'S',
    sceneIndex: 0,
    reverseJustUnlocked: false
  });
  assert.equal(coupWin.showRetry, false);
  assert.equal(coupWin.playAgainLabel, '重返 1979');

  const coupLose = deriveNewspaperButtons({
    won: false,
    mode: 'coup',
    timeSec: 100,
    kills: 1,
    losses: 1,
    rank: 'C',
    sceneIndex: 0,
    reverseJustUnlocked: false
  });
  assert.equal(coupLose.showRetry, true);
  assert.equal(coupLose.retryLabel, '重玩本关');

  const dailyWin = deriveNewspaperButtons(
    buildDailyNewspaperResult(dailyInput())
  );
  assert.equal(dailyWin.showRetry, true);
  assert.equal(dailyWin.retryLabel, '再战今日挑战');
  assert.equal(dailyWin.playAgainLabel, '返回标题');

  const endless = deriveNewspaperButtons(
    buildEndlessNewspaperResult(endlessInput({ newRecord: true }))
  );
  assert.equal(endless.showRetry, false);
  assert.equal(endless.playAgainLabel, '再守一夜');

  const defenseWin = deriveNewspaperButtons({
    won: true,
    mode: 'defense',
    timeSec: 100,
    kills: 1,
    losses: 1,
    rank: 'A',
    sceneIndex: 0,
    reverseJustUnlocked: false
  });
  assert.equal(defenseWin.showRetry, false);
  assert.equal(defenseWin.playAgainLabel, '重守汉城');
});
