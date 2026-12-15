import './styles/tokens.css';
import './styles/monitor.css';
import './styles/responsive.css';

import {
  DecalLayer,
  SCENE_CLOCKS,
  SCENE_NAMES,
  drawPixelPortrait,
  paintCity,
  type PortraitId
} from './art';
import { SoundSynth } from './audio/synth';
import { MusicSequencer } from './audio/sequencer';
import type { BonusState, CampaignMode, DeployLane, PolicyDef, SkillId, StageDef } from './data/schemas';
import { COUP_ROSTER, DEFENSE_ROSTER, CODEX_PORTRAITS, type Roster } from './data/units';
import { COUP_STAGES, DEFENSE_STAGES } from './data/stages';
import { ENDLESS_STAGE } from './data/endless';
import { dailyDateKey, getDailyChallenge, type DailyChallenge } from './data/daily';
import { modifierNames } from './data/modifiers';
import { applyPolicy, createBonusState, nextPolicyOffers } from './data/policies';
import { Battle, surviveRemaining } from './engine/world';
import {
  computeDailyRank,
  computeRank,
  dailyCriteriaText,
  loadSave,
  rankCriteriaText,
  rankWeight,
  recordDailyResult,
  recordEndlessResult,
  recordStageClear,
  recordStageProgress,
  type RankId,
  type SaveData
} from './engine/saveSystem';
import type { StanceId } from './engine/types';
import { applyDecalOps, renderBattle } from './render/battleRenderer';
import { collectTextFrame } from './render/textFrame';
import { TextOverlay } from './render/textOverlay';
import { HudBridge } from './ui/hudBridge';
import { ScreenScaler } from './ui/screenScaler';
import { TelegramModal } from './ui/telegramModal';
import { DialogueModal } from './ui/dialogueModal';
import { UpgradeModal } from './ui/upgradeModal';
import { NewspaperView } from './ui/newspaperView';
import { renderCodex } from './ui/codexView';

const FIXED_STEP = 1 / 60;
const canvas = document.getElementById('gameCanvas') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const screenEl = document.getElementById('screen') as HTMLElement;
const frameEl = screenEl.parentElement as HTMLElement;
const overlayCanvas = document.getElementById('textOverlay') as HTMLCanvasElement;
const textOverlay = new TextOverlay(overlayCanvas);
const scaler = new ScreenScaler(screenEl, frameEl, () => textOverlay.resize());
const decals = new DecalLayer();
const motionQuiet = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const synth = new SoundSynth();
const music = new MusicSequencer(synth);
const save: SaveData = loadSave();

type RunKind = 'campaign' | 'endless' | 'daily';

let battle: Battle | null = null;
let roster: Roster = COUP_ROSTER;
let mode: CampaignMode = 'coup';
let runKind: RunKind = 'campaign';
let stageIndex = 0;
let bonus: BonusState = createBonusState();
let totalTime = 0;
let totalLosses = 0;
let totalKills = 0;
let selectedReel = 0;
let decalFadeTimer = 0;
let resolved = false;
let manualResume = false;
let frameCount = 0;
let accumulator = 0;
let lastTimestamp = 0;
let runPortraits = new Set<PortraitId>();
let dailyInfo: DailyChallenge | null = null;
let endlessPolicyOpen = false;
let aimingSkill: 'e' | 'r' | null = null;
let aimX = 360;

function fmtTime(sec: number): string {
  return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
}

function stagesFor(currentMode: CampaignMode) {
  return currentMode === 'coup' ? COUP_STAGES : DEFENSE_STAGES;
}

const hud = new HudBridge({
  onDeploy: (unitId) => {
    const current = battle;
    if (!current) return;
    current.requestDeploy(unitId);
    hud.update(current);
    drainBattleQueues(current);
  },
  onCast: (skillId: SkillId) => {
    const current = battle;
    if (!current) return;
    if (skillId === 'e' || skillId === 'r') {
      handleTargetedSkillKey(skillId);
      return;
    }
    current.castSkill(skillId);
    hud.update(current);
    drainBattleQueues(current);
  },
  onLane: (lane) => {
    const current = battle;
    if (!current) return;
    current.setDeployLane(lane);
    hud.update(current);
  },
  onRepair: () => {
    const current = battle;
    if (!current) return;
    current.repairBarricade();
    hud.update(current);
    drainBattleQueues(current);
  }
});

const dialogue = new DialogueModal();
const telegram = new TelegramModal((choice) => {
  const current = battle;
  if (!current) return;
  if (current.answerTelegram(choice)) {
    telegram.update(current.state);
    hud.update(current);
    drainBattleQueues(current);
  }
});
const upgrades = new UpgradeModal((policy: PolicyDef) => {
  applyPolicy(bonus, policy);
  if (endlessPolicyOpen) {
    endlessPolicyOpen = false;
    if (battle?.state.endless) {
      battle.state.endless.policyPromptPending = false;
      battle.state.paused = false;
    }
    hud.update(battle);
    return;
  }
  startStage(stageIndex + 1);
});
const newspaper = new NewspaperView({
  onRetry: () => {
    if (runKind === 'daily') startDaily();
    else if (runKind === 'endless') startRun('endless');
    else startStage(stageIndex);
  },
  onRestart: () => {
    if (runKind === 'daily') returnToTitle();
    else if (runKind === 'endless') startRun('endless');
    else startRun(mode);
  },
  onTitle: () => returnToTitle()
});

/* ------------------------------------------------------------------ */
/* 瞄准（E / R）                                                       */
/* ------------------------------------------------------------------ */

function aimHintText(skill: 'e' | 'r'): string {
  if (skill === 'e') {
    return '西冰库传票：移动鼠标选择落点，点击公路确认 · Esc / 再按 E 取消';
  }
  return '炮火覆盖：移动鼠标选择中心落点，点击公路确认 · Esc / 再按 R 取消';
}

function updateAimUi(): void {
  const hint = document.getElementById('aimHint');
  if (hint) {
    if (aimingSkill) {
      hint.textContent = aimHintText(aimingSkill);
      hint.classList.remove('hidden');
    } else {
      hint.classList.add('hidden');
    }
  }
  hud.setAiming(aimingSkill);
}

function cancelAim(): void {
  aimingSkill = null;
  updateAimUi();
}

function defaultAimX(skill: 'e' | 'r', current: Battle): number {
  if (skill === 'r') {
    let frontline = 40;
    for (const u of current.state.units) {
      if (u.team === 'player' && u.hp > 0 && !u.parachuting) frontline = Math.max(frontline, u.x);
    }
    return Math.max(136, Math.min(404, frontline + (current.state.stage.mode === 'defend' ? 60 : 70)));
  }
  let bestX = 360;
  let bestScore = -Infinity;
  for (const u of current.state.units) {
    if (u.team !== 'enemy' || u.hp <= 0) continue;
    const score = u.maxHp * 0.5 + (540 - u.x) * 0.6;
    if (score > bestScore) {
      bestScore = score;
      bestX = u.x;
    }
  }
  return Math.max(40, Math.min(500, bestX));
}

function handleTargetedSkillKey(skill: 'e' | 'r'): void {
  const current = battle;
  if (!current) return;
  if (aimingSkill === skill) {
    cancelAim();
    return;
  }
  const check = current.canCastSkill(skill);
  if (!check.ok) {
    if (check.reason === 'command') {
      current.castSkill(skill);
      drainBattleQueues(current);
    } else if (check.reason === 'cooldown') {
      hud.toast('技能尚在冷却中。');
    }
    return;
  }
  aimingSkill = skill;
  aimX = defaultAimX(skill, current);
  updateAimUi();
}

function confirmAimCast(): void {
  const current = battle;
  const skill = aimingSkill;
  if (!current || !skill) return;
  const x = Math.max(40, Math.min(500, aimX));
  aimingSkill = null;
  updateAimUi();
  current.castSkill(skill, x);
  hud.update(current);
  drainBattleQueues(current);
}

/* ------------------------------------------------------------------ */
/* 标题 / 流程                                                         */
/* ------------------------------------------------------------------ */

function returnToTitle(): void {
  battle = null;
  cancelAim();
  endlessPolicyOpen = false;
  dialogue.close();
  upgrades.close();
  newspaper.hide();
  telegram.update(null);
  music.setActive(false);
  const toastBox = document.getElementById('toastBox');
  if (toastBox) toastBox.style.opacity = '0';
  for (const id of ['leftSpeechBubble', 'rightSpeechBubble']) {
    const bubble = document.getElementById(id);
    if (bubble) bubble.style.opacity = '0';
  }
  document.getElementById('warningOverlay')?.classList.add('hidden');
  manualResume = false;
  document.body.classList.add('at-title');
  document.getElementById('titleModal')?.classList.remove('hidden');
  hud.setMonitor('战役片库', 'ARCHIVE MONITOR　/　CH 05');
  scaler.refresh();
  textOverlay.resize();
  textOverlay.render(null);
  refreshTitleSave();
  selectReel(selectedReel);
}

function drainBattleQueues(current: Battle): void {
  const notices = current.drainNotices();
  for (const notice of notices) {
    if (notice.kind === 'toast') hud.toast(notice.text);
    else if (notice.kind === 'warning') hud.warning(notice.text);
    else hud.speak(notice.side, notice.text);
  }
  for (const name of current.drainSfx()) synth.playSfx(name);
  const ops = current.drainDecals();
  if (ops.length > 0) applyDecalOps(decals, ops, current.state.stage.paletteIndex);
}

function refreshTitleSave(): void {
  const line = document.getElementById('titleSaveLine');
  if (line) {
    const cleared = new Set(save.clearedStages).size;
    const best = save.bestRank['coup:final'] ?? save.bestRank['defense:final'];
    const parts: string[] = [];
    if (cleared > 0) parts.push(`已攻克 ${cleared} 关`);
    if (best) parts.push(`最高评级 ${best}`);
    if (save.endlessBest) parts.push(`寒夜最佳 第 ${save.endlessBest.wave} 波`);
    const today = save.dailyBest[dailyDateKey(new Date())];
    if (today) parts.push(`今日挑战 ${today.rank.charAt(0)}`);
    line.textContent = parts.length > 0 ? `档案：${parts.join(' · ')}` : '尚未建立战役档案';
  }
  const hint = document.getElementById('reverseUnlockHint');
  if (hint) hint.classList.toggle('hidden', save.reverseUnlocked);
  const reverseBtn = document.getElementById('reverseModeBtn');
  if (reverseBtn) reverseBtn.classList.toggle('hidden', !save.reverseUnlocked);
  const endlessBtn = document.getElementById('endlessBtn');
  if (endlessBtn) endlessBtn.classList.toggle('hidden', !save.reverseUnlocked);
  const dailyBtn = document.getElementById('dailyBtn');
  if (dailyBtn) {
    const today = save.dailyBest[dailyDateKey(new Date())];
    dailyBtn.innerHTML = `每日挑战${today ? ` · 今日最佳 ${today.rank.charAt(0)}` : ''} <span aria-hidden="true">▶</span>`;
  }
}

function beginPresentation(): void {
  document.body.classList.remove('at-title');
  document.getElementById('titleModal')?.classList.add('hidden');
  upgrades.close();
  newspaper.hide();
  scaler.refresh();
  textOverlay.resize();
  synth.unlock();
  hud.mount(roster);
  cancelAim();
  endlessPolicyOpen = false;
  resolved = false;
}

function startRun(nextMode: 'coup' | 'defense' | 'endless'): void {
  runKind = nextMode === 'endless' ? 'endless' : 'campaign';
  mode = nextMode === 'defense' ? 'defense' : 'coup';
  roster = mode === 'coup' ? COUP_ROSTER : DEFENSE_ROSTER;
  bonus = createBonusState();
  totalTime = 0;
  totalLosses = 0;
  totalKills = 0;
  runPortraits = new Set<PortraitId>();
  dailyInfo = null;
  beginPresentation();
  hud.setMonitor(
    nextMode === 'defense' ? '首都守备监视器' : nextMode === 'endless' ? '寒夜无尽监视器' : '战场监视器',
    nextMode === 'defense'
      ? 'DEFENSE MONITOR　/　CH 12'
      : nextMode === 'endless'
        ? 'ENDLESS MONITOR　/　CH 24'
        : 'FIELD MONITOR　/　CH 05'
  );
  if (nextMode === 'endless') startEndless();
  else startStage(0);
}

function beginBattle(stage: StageDef, index: number, showTutorial: boolean, showDefenseTutorial: boolean): void {
  selectedReel = stage.paletteIndex;
  resolved = false;
  endlessPolicyOpen = false;
  cancelAim();
  decals.clear();
  decalFadeTimer = 0;
  for (const line of stage.introDialogue) runPortraits.add(line.portrait);
  runPortraits.add(stage.bossPortrait);
  battle = new Battle({
    stage,
    stageIndex: index,
    mode,
    roster,
    bonus,
    totalTime,
    totalLosses,
    totalKills,
    showTutorial,
    showDefenseTutorial
  });
  hud.setStage(stage);
  hud.update(battle);
  telegram.update(null);
  document.getElementById('warningOverlay')?.classList.add('hidden');
  dialogue.open(stage.introDialogue, () => {
    battle?.begin();
  });
}

function startStage(index: number): void {
  const stages = stagesFor(mode);
  if (index < 0 || index >= stages.length) return;
  stageIndex = index;
  const stage = stages[index];
  beginBattle(
    stage,
    index,
    runKind === 'campaign' && mode === 'coup' && index === 0 && !save.tutorialSeen,
    runKind === 'campaign' && mode === 'defense' && index === 0 && !save.defenseTutorialSeen
  );
}

function startEndless(): void {
  runKind = 'endless';
  mode = 'coup';
  stageIndex = 0;
  beginBattle(ENDLESS_STAGE, 0, false, !save.defenseTutorialSeen);
}

function startDaily(): void {
  runKind = 'daily';
  mode = 'coup';
  roster = COUP_ROSTER;
  bonus = createBonusState();
  totalTime = 0;
  totalLosses = 0;
  totalKills = 0;
  runPortraits = new Set<PortraitId>();
  dailyInfo = getDailyChallenge(dailyDateKey(new Date()));
  stageIndex = 0;
  beginPresentation();
  hud.setMonitor('每日挑战监视器', 'DAILY CHALLENGE　/　CH 79');
  beginBattle(dailyInfo.stage, 0, false, false);
}

function captureStageTotals(): void {
  if (!battle) return;
  totalTime = battle.state.time;
  totalLosses = battle.state.stats.totalLosses;
  totalKills = battle.state.stats.totalKills;
}

function finishRun(won: boolean): void {
  if (!battle) return;
  const state = battle.state;
  music.setActive(false);

  if (runKind === 'endless') {
    const wave = state.endless?.wave ?? 0;
    const result = recordEndlessResult(save, {
      wave,
      timeSec: state.time,
      kills: state.stats.totalKills
    });
    Object.assign(save, result.save);
    const mutatorIds = state.endless?.appliedMutators ?? [];
    newspaper.show({
      won: false,
      mode: 'endless',
      timeSec: state.time,
      kills: state.stats.totalKills,
      losses: state.stats.totalLosses,
      rank: null,
      sceneIndex: state.stage.paletteIndex,
      reverseJustUnlocked: false,
      performanceNotes: [
        `坚守波数：第 ${wave} 波`,
        `历史最佳：第 ${result.best.wave} 波 · ${fmtTime(result.best.timeSec)} · 歼敌 ${result.best.kills}`,
        mutatorIds.length > 0 ? `经历寒夜变体：${modifierNames(mutatorIds).join(' / ')}` : '尚未触发寒夜变体'
      ],
      bestNote: result.newRecord ? '★ 新纪录：寒夜最佳波数已刷新！' : undefined
    });
    refreshTitleSave();
    return;
  }

  if (runKind === 'daily' && dailyInfo) {
    const rank: RankId = won ? computeDailyRank(state.time, state.stats.totalLosses) : 'C';
    let newRecord = false;
    let bestRank: string | null = save.dailyBest[dailyInfo.dateKey]?.rank ?? null;
    if (won) {
      const recorded = recordDailyResult(save, dailyInfo.dateKey, {
        rank,
        timeSec: state.time,
        kills: state.stats.totalKills
      });
      Object.assign(save, recorded.save);
      newRecord = recorded.newRecord;
      bestRank = recorded.best.rank;
    }
    const best = save.dailyBest[dailyInfo.dateKey];
    newspaper.show({
      won,
      mode: 'daily',
      timeSec: state.time,
      kills: state.stats.totalKills,
      losses: state.stats.totalLosses,
      rank,
      sceneIndex: state.stage.paletteIndex,
      reverseJustUnlocked: false,
      rankCriteria: dailyCriteriaText(),
      modifiers: modifierNames(dailyInfo.modifierIds),
      performanceNotes: [
        won
          ? `本局耗时 ${fmtTime(state.time)} · 战损 ${state.stats.totalLosses} · 歼敌 ${state.stats.totalKills}`
          : '挑战失败，今日最佳记录未被覆盖',
        `生效变体：${modifierNames(dailyInfo.modifierIds).join(' / ')}`
      ],
      bestNote: best
        ? `今日最佳：${best.rank} · ${fmtTime(best.timeSec)}${newRecord ? '（新纪录）' : ''}`
        : '今日尚无通关记录',
      daily: { dateKey: dailyInfo.dateKey, bestRank, newRecord }
    });
    refreshTitleSave();
    return;
  }

  // 正传 / 二周目
  const displayTime = state.time;
  const runTime = won ? state.time : state.time - state.stageTime;
  const rank: RankId = won ? computeRank(mode, state.time, state.stats.totalLosses) : 'C';
  const wasUnlocked = save.reverseUnlocked;
  const finalKey = `${mode}:final`;
  const timeKey = `${mode}:time`;
  const prevBestRank = save.bestRank[finalKey];
  const prevBestTime = save.bestTime[timeKey];
  if (won) {
    if (mode === 'coup' && stageIndex === stagesFor(mode).length - 1) runPortraits.add('jang_rage');
    totalTime = state.time;
    totalLosses = state.stats.totalLosses;
    totalKills = state.stats.totalKills;
    if (stageIndex === stagesFor(mode).length - 1) {
      const next = recordStageClear(save, {
        mode,
        stageId: state.stage.id,
        stageIndex,
        rank,
        timeSec: state.time,
        kills: totalKills,
        losses: totalLosses,
        portraits: [...runPortraits]
      });
      Object.assign(save, next);
    }
  } else {
    totalTime = runTime;
    totalLosses = state.stats.totalLosses - state.stats.playerLosses;
    totalKills = state.stats.totalKills - state.stats.enemyKills;
  }
  const justUnlocked = !wasUnlocked && save.reverseUnlocked;
  const isFinal = stageIndex === stagesFor(mode).length - 1;
  const newTimeRecord =
    won && isFinal && (prevBestTime === undefined || state.time < prevBestTime);
  const newRankRecord =
    won &&
    isFinal &&
    (!prevBestRank || rankWeight(rank) > rankWeight(prevBestRank));
  const bestAfter = save.bestTime[timeKey];
  const notes: string[] = [];
  if (won) {
    notes.push(`累计耗时 ${fmtTime(state.time)} · 累计战损 ${totalLosses} · 累计歼敌 ${totalKills}`);
  } else {
    notes.push(`本关耗时 ${fmtTime(state.stageTime)} · 本局战损 ${state.stats.playerLosses} · 歼敌 ${state.stats.enemyKills}`);
  }
  if (state.stats.counterAttacks > 0) {
    notes.push(`反攻窗口击毁干扰车 ${state.stats.counterAttacks} 次`);
  }
  if (state.stats.outpostsDestroyed > 0) {
    notes.push(`摧毁敌方前进指挥所 ${state.stats.outpostsDestroyed} 次`);
  }
  const bestParts: string[] = [];
  if (newTimeRecord) bestParts.push('★ 新纪录：战役最快耗时');
  if (newRankRecord) bestParts.push('★ 新纪录：最高评级');
  if (bestAfter !== undefined) bestParts.push(`历史最快耗时 ${fmtTime(bestAfter)}`);
  if (save.bestRank[finalKey]) bestParts.push(`历史最高 ${save.bestRank[finalKey]}`);
  newspaper.show({
    won,
    mode,
    timeSec: displayTime,
    kills: won ? totalKills : state.stats.totalKills,
    losses: won ? totalLosses : state.stats.totalLosses,
    rank,
    sceneIndex: state.stage.paletteIndex,
    reverseJustUnlocked: justUnlocked,
    counterAttacks: state.stats.counterAttacks,
    outpostsDestroyed: state.stats.outpostsDestroyed,
    rankCriteria: rankCriteriaText(mode),
    performanceNotes: notes,
    bestNote: bestParts.length > 0 ? bestParts.join(' · ') : undefined
  });
  refreshTitleSave();
}

function handleOutcome(): void {
  if (!battle || resolved) return;
  const phase = battle.state.phase;
  if (phase === 'victory') {
    resolved = true;
    captureStageTotals();
    if (runKind === 'daily') {
      finishRun(true);
      return;
    }
    if (runKind === 'campaign' && stageIndex < stagesFor(mode).length - 1) {
      Object.assign(save, recordStageProgress(save, battle.state.stage.id));
      upgrades.open(nextPolicyOffers(bonus));
    } else {
      finishRun(true);
    }
  } else if (phase === 'defeat') {
    resolved = true;
    finishRun(false);
  }
}

function cycleStance(): void {
  if (!battle) return;
  const order: StanceId[] = ['charge', 'fortify', 'retreat'];
  const next = order[(order.indexOf(battle.state.stance) + 1) % order.length];
  battle.setStance(next);
  hud.update(battle);
}

function wirePresentation(): void {
  const reelsEl = document.getElementById('reels');
  if (reelsEl) {
    for (let i = 0; i < 4; i++) {
      const button = document.createElement('button');
      button.className = 'reel';
      const thumb = document.createElement('canvas');
      thumb.width = 120;
      thumb.height = 58;
      thumb.setAttribute('aria-hidden', 'true');
      const label = document.createElement('span');
      const small = document.createElement('small');
      small.textContent = `REEL 0${i + 1}`;
      const name = document.createElement('b');
      name.textContent = SCENE_NAMES[i];
      label.append(small, name);
      button.append(thumb, label);
      button.setAttribute('aria-label', `预览${SCENE_NAMES[i]}场景`);
      button.addEventListener('click', () => selectReel(i));
      reelsEl.append(button);
      const brush = thumb.getContext('2d');
      if (brush) {
        brush.imageSmoothingEnabled = false;
        brush.drawImage(paintCity(i), 185, 45, 305, 147, 0, 0, 120, 58);
      }
    }
  }
  selectReel(0);
  refreshTitleSave();

  document.getElementById('startCampaignBtn')?.addEventListener('click', () => startRun('coup'));
  document.getElementById('reverseModeBtn')?.addEventListener('click', () => {
    if (save.reverseUnlocked) startRun('defense');
  });
  document.getElementById('endlessBtn')?.addEventListener('click', () => {
    if (save.reverseUnlocked) startRun('endless');
  });
  document.getElementById('dailyBtn')?.addEventListener('click', () => startDaily());

  const manual = document.getElementById('manual') as HTMLDialogElement | null;
  document.getElementById('manualBtn')?.addEventListener('click', () => {
    if (!manual) return;
    manualResume = Boolean(battle?.state.running && !battle.state.paused);
    if (manualResume) battle?.togglePause();
    const codex = document.getElementById('codexStrip');
    if (codex) renderCodex(codex, save.codex, CODEX_PORTRAITS);
    manual.showModal();
  });
  document.getElementById('manualClose')?.addEventListener('click', () => manual?.close());
  manual?.addEventListener('close', () => {
    if (manualResume && battle?.state.running) battle.togglePause();
    manualResume = false;
  });

  document.getElementById('crtBtn')?.addEventListener('click', (event) => {
    const crt = document.getElementById('crtOverlay');
    crt?.classList.toggle('hidden');
    const target = event.currentTarget as HTMLButtonElement;
    target.textContent = crt?.classList.contains('hidden') ? 'CRT:关' : 'CRT:开';
  });

  document.getElementById('audioBtn')?.addEventListener('click', (event) => {
    const enabled = synth.toggle();
    if (enabled) synth.unlock();
    const target = event.currentTarget as HTMLButtonElement;
    target.textContent = enabled ? '音效/BGM:开' : '音效/BGM:关';
  });

  const scaleBtn = document.getElementById('scaleBtn') as HTMLButtonElement | null;
  if (scaleBtn) {
    scaleBtn.textContent = scaler.modeLabel();
    scaleBtn.addEventListener('click', () => {
      scaler.toggle();
      scaleBtn.textContent = scaler.modeLabel();
    });
  }

  document.getElementById('stanceBtn')?.addEventListener('click', cycleStance);
  document.getElementById('speedBtn')?.addEventListener('click', () => {
    if (!battle) return;
    battle.toggleSpeed();
    hud.update(battle);
  });
  document.getElementById('pauseBtn')?.addEventListener('click', () => {
    if (!battle) return;
    battle.togglePause();
    hud.update(battle);
  });

  const canvasX = (event: MouseEvent): number => {
    const rect = canvas.getBoundingClientRect();
    return Math.max(0, Math.min(540, ((event.clientX - rect.left) / Math.max(1, rect.width)) * 540));
  };

  canvas.addEventListener('pointermove', (event) => {
    if (!aimingSkill) return;
    aimX = Math.max(40, Math.min(500, canvasX(event)));
  });

  canvas.addEventListener('click', (event) => {
    const current = battle;
    if (!current) return;
    if (aimingSkill) {
      aimX = Math.max(40, Math.min(500, canvasX(event)));
      confirmAimCast();
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const y = ((event.clientY - rect.top) / Math.max(1, rect.height)) * 230;
    if (y < 188 || y > 222) return;
    current.setDeployLaneByY(y);
    hud.update(current);
  });

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    if (manual?.open) return;
    if (dialogue.isOpen) return;
    const upgradeOpen = !document.getElementById('upgradeModal')?.classList.contains('hidden');
    const newspaperOpen = !document.getElementById('newspaperModal')?.classList.contains('hidden');
    if (upgradeOpen || newspaperOpen) return;

    const key = event.key.toLowerCase();
    const current = battle;
    if (!current) return;

    if (event.key === 'Escape') {
      if (aimingSkill) {
        event.preventDefault();
        cancelAim();
      }
      return;
    }
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      current.cycleDeployLane(event.key === 'ArrowUp' ? -1 : 1);
      hud.update(current);
      return;
    }
    if (key === ' ') {
      event.preventDefault();
      current.togglePause();
      hud.update(current);
      return;
    }
    if (key === 'z') {
      current.setStance('charge');
      hud.update(current);
      return;
    }
    if (key === 'x') {
      current.setStance('fortify');
      hud.update(current);
      return;
    }
    if (key === 'c') {
      current.setStance('retreat');
      hud.update(current);
      return;
    }
    if (key === 'a' || key === 'b') {
      if (current.state.telegram) {
        current.answerTelegram(key === 'a' ? 'A' : 'B');
        telegram.update(current.state);
        hud.update(current);
        drainBattleQueues(current);
      }
      return;
    }
    if (key === 'f') {
      current.repairBarricade();
      hud.update(current);
      drainBattleQueues(current);
      return;
    }
    const unitIndex = Number(key) - 1;
    if (unitIndex >= 0 && unitIndex < roster.playerOrder.length) {
      current.requestDeploy(roster.playerOrder[unitIndex]);
      hud.update(current);
      drainBattleQueues(current);
      return;
    }
    if (key === 'e' || key === 'r') {
      event.preventDefault();
      handleTargetedSkillKey(key);
      return;
    }
    if (key === 'q' || key === 'w') {
      current.castSkill(key);
      hud.update(current);
      drainBattleQueues(current);
    }
  });
  window.addEventListener('pointerdown', () => synth.unlock(), { once: true });
  window.addEventListener('keydown', () => synth.unlock(), { once: true });
}

function selectReel(index: number): void {
  selectedReel = index;
  const caption = document.getElementById('sceneCaption');
  if (caption) caption.textContent = SCENE_NAMES[index] ?? SCENE_NAMES[0];
  const shotTime = document.getElementById('shotTime');
  if (shotTime) shotTime.textContent = SCENE_CLOCKS[index] ?? SCENE_CLOCKS[0];
  const camN = document.getElementById('camN');
  if (camN) camN.textContent = String(index + 1).padStart(2, '0');
  const reelsEl = document.getElementById('reels');
  if (reelsEl) {
    Array.from(reelsEl.children).forEach((child, i) =>
      child.setAttribute('aria-pressed', String(i === index))
    );
  }
}

function frame(timestamp: number): void {
  if (!lastTimestamp) lastTimestamp = timestamp;
  const dt = Math.min(0.05, (timestamp - lastTimestamp) / 1000);
  lastTimestamp = timestamp;
  frameCount++;

  if (battle) {
    accumulator += dt;
    let steps = 0;
    while (accumulator >= FIXED_STEP && steps < 5) {
      battle.update(FIXED_STEP);
      accumulator -= FIXED_STEP;
      steps++;
      const decalOps = battle.drainDecals();
      if (decalOps.length > 0) applyDecalOps(decals, decalOps, battle.state.stage.paletteIndex);
      decalFadeTimer += FIXED_STEP;
      if (decalFadeTimer >= 4) {
        decalFadeTimer -= 4;
        decals.fadeWithSnow(battle.state.stage.paletteIndex);
      }
    }
    drainBattleQueues(battle);
    handleOutcome();
    // v0.3：无尽模式每 3 波弹出政策三选一（暂停战斗）
    if (
      runKind === 'endless' &&
      battle &&
      !resolved &&
      battle.state.phase === 'battle' &&
      battle.state.endless?.policyPromptPending &&
      !endlessPolicyOpen
    ) {
      const offers = nextPolicyOffers(bonus);
      if (offers.length === 0) {
        // 政策卡池已满：转为寒夜补给（每 3 波一次）
        const st = battle.state;
        st.playerBase.hp = Math.min(
          st.playerBase.maxHp,
          st.playerBase.hp + Math.round(st.playerBase.maxHp * 0.06)
        );
        st.resource = Math.min(st.maxResource, st.resource + 60);
        if (st.endless) st.endless.policyPromptPending = false;
        battle.gainCommandPoint(2);
        hud.toast('寒夜补给：政策卡池已满，阵地回血 6% · 资金 +60 · 指挥点 +2');
      } else {
        endlessPolicyOpen = true;
        battle.state.paused = true;
        upgrades.open(offers, '寒夜政策：撑过三波，三选一强化');
        hud.update(battle);
      }
    }
  }

  if (canvas.width !== 540 || canvas.height !== 230) {
    canvas.width = 540;
    canvas.height = 230;
  }
  ctx.imageSmoothingEnabled = false;
  renderBattle(ctx, battle?.state ?? null, {
    cover: !battle,
    selectedReel,
    motionQuiet,
    decals,
    aim: aimingSkill ? { skill: aimingSkill, x: aimX } : null
  });
  textOverlay.render(collectTextFrame(battle?.state ?? null));

  if (frameCount % 6 === 0) {
    hud.update(battle);
    telegram.update(battle?.state ?? null);
  }

  if (battle) {
    const state = battle.state;
    const boss = state.units.find((u) => u.isBoss && u.team === 'enemy' && u.hp > 0);
    const holdRemain = state.stage.mode === 'defend' ? surviveRemaining(state) : Infinity;
    const urgent =
      Boolean(state.counterWindow?.active) || (state.stage.mode === 'defend' && holdRemain <= 20);
    music.update({
      intensity: state.intensity,
      bossAlive: Boolean(boss),
      bossPhase2: Boolean(boss?.phase2),
      morale: state.morale,
      urgent
    });
    music.setActive(state.running && !state.paused);
  } else {
    music.setActive(false);
  }

  requestAnimationFrame(frame);
}

// 标题页头像装饰：让左侧指挥官在片库状态也有生气
const titlePortrait = document.getElementById('hudPortraitLeft') as HTMLCanvasElement | null;
if (titlePortrait) drawPixelPortrait(titlePortrait, 'chun', 0);

wirePresentation();
scaler.refresh();
textOverlay.resize();
requestAnimationFrame(frame);

// 开发/验收用直达参数：?start=coup|defense|endless&auto=1&stage=0 或 ?daily=1
const params = new URLSearchParams(window.location.search);
if (params.get('daily') === '1') {
  startDaily();
  if (params.get('auto') === '1') dialogue.close();
}
const startMode = params.get('start');
if (startMode === 'coup' || startMode === 'defense' || startMode === 'endless') {
  if (startMode === 'defense' || startMode === 'endless') save.reverseUnlocked = true;
  startRun(startMode);
  if (startMode !== 'endless') {
    const stageParam = Number(params.get('stage') ?? '0');
    if (Number.isFinite(stageParam) && stageParam > 0) startStage(stageParam);
  }
  if (params.get('auto') === '1') dialogue.close();
}

if (import.meta.env.DEV) {
  (window as unknown as { __seoul1979?: unknown }).__seoul1979 = {
    getBattle: () => battle,
    startRun,
    startStage,
    startDaily,
    deploy: (unitId: string) => battle?.requestDeploy(unitId),
    spawnFree: (unitId: string) => battle?.deploy(unitId, true),
    lane: (lane: DeployLane) => battle?.setDeployLane(lane),
    repair: () => battle?.repairBarricade(),
    cast: (skillId: SkillId, targetX?: number) => battle?.castSkill(skillId, targetX),
    choose: (choice: 'A' | 'B') => battle?.answerTelegram(choice),
    offers: () => nextPolicyOffers(bonus),
    setMorale: (value: number) => {
      if (battle) battle.state.morale = Math.max(0, Math.min(100, value));
    },
    fastForward: (seconds = 30) => {
      if (!battle) return;
      const steps = Math.round(seconds * 60);
      for (let i = 0; i < steps; i++) battle.update(1 / 60);
    }
  };
}
