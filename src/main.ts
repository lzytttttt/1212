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
import type { BonusState, CampaignMode, DeployLane, PolicyDef, SkillId } from './data/schemas';
import { COUP_ROSTER, DEFENSE_ROSTER, CODEX_PORTRAITS, type Roster } from './data/units';
import { COUP_STAGES, DEFENSE_STAGES } from './data/stages';
import { applyPolicy, createBonusState, nextPolicyOffers } from './data/policies';
import { Battle, surviveRemaining } from './engine/world';
import {
  computeRank,
  loadSave,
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

let battle: Battle | null = null;
let roster: Roster = COUP_ROSTER;
let mode: CampaignMode = 'coup';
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
  startStage(stageIndex + 1);
});
const newspaper = new NewspaperView({
  onRetry: () => startStage(stageIndex),
  onRestart: () => startRun(mode),
  onTitle: () => returnToTitle()
});

function returnToTitle(): void {
  battle = null;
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
    const best = save.bestRank['coup:final'] ?? save.bestRank['defense:final'];
    line.textContent =
      save.clearedStages.length > 0
        ? `档案：已通关 ${new Set(save.clearedStages).size} 关${best ? ` · 最高评级 ${best}` : ''}`
        : '尚未建立战役档案';
  }
  const hint = document.getElementById('reverseUnlockHint');
  if (hint) hint.classList.toggle('hidden', save.reverseUnlocked);
  const reverseBtn = document.getElementById('reverseModeBtn');
  if (reverseBtn) reverseBtn.classList.toggle('hidden', !save.reverseUnlocked);
}

function startRun(nextMode: CampaignMode): void {
  mode = nextMode;
  roster = mode === 'coup' ? COUP_ROSTER : DEFENSE_ROSTER;
  bonus = createBonusState();
  totalTime = 0;
  totalLosses = 0;
  totalKills = 0;
  runPortraits = new Set<PortraitId>();
  hud.mount(roster);
  document.body.classList.remove('at-title');
  document.getElementById('titleModal')?.classList.add('hidden');
  upgrades.close();
  newspaper.hide();
  scaler.refresh();
  textOverlay.resize();
  synth.unlock();
  hud.setMonitor(
    mode === 'coup' ? '战场监视器' : '首都守备监视器',
    mode === 'coup' ? 'FIELD MONITOR　/　CH 05' : 'DEFENSE MONITOR　/　CH 12'
  );
  startStage(0);
}

function startStage(index: number): void {
  const stages = stagesFor(mode);
  if (index < 0 || index >= stages.length) return;
  stageIndex = index;
  const stage = stages[index];
  selectedReel = stage.paletteIndex;
  resolved = false;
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
    showTutorial: mode === 'coup' && index === 0 && !save.tutorialSeen
  });
  hud.setStage(stage);
  hud.update(battle);
  telegram.update(null);
  document.getElementById('warningOverlay')?.classList.add('hidden');
  dialogue.open(stage.introDialogue, () => {
    battle?.begin();
  });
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
  const displayTime = won ? state.time : state.time;
  const runTime = won ? state.time : state.time - state.stageTime;
  const rank: RankId = won ? computeRank(mode, state.time, state.stats.totalLosses) : 'C';
  const wasUnlocked = save.reverseUnlocked;
  if (won) {
    if (mode === 'coup' && stageIndex === stagesFor(mode).length - 1) runPortraits.add('jang_rage');
    totalTime = state.time;
    totalLosses = state.stats.totalLosses;
    totalKills = state.stats.totalKills;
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
  } else {
    totalTime = runTime;
    totalLosses = state.stats.totalLosses - state.stats.playerLosses;
    totalKills = state.stats.totalKills - state.stats.enemyKills;
  }
  const justUnlocked = !wasUnlocked && save.reverseUnlocked;
  music.setActive(false);
  newspaper.show({
    won,
    mode,
    timeSec: displayTime,
    kills: won ? totalKills : state.stats.totalKills,
    losses: won ? totalLosses : state.stats.totalLosses,
    rank,
    sceneIndex: state.stage.paletteIndex,
    reverseJustUnlocked: justUnlocked,
    counterAttacks: state.stats.counterAttacks
  });
  refreshTitleSave();
}

function handleOutcome(): void {
  if (!battle || resolved) return;
  const phase = battle.state.phase;
  if (phase === 'victory') {
    resolved = true;
    captureStageTotals();
    if (stageIndex < stagesFor(mode).length - 1) {
      if (battle) Object.assign(save, recordStageProgress(save, battle.state.stage.id));
      upgrades.open(nextPolicyOffers(bonus));
    } else finishRun(true);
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

  canvas.addEventListener('click', (event) => {
    const current = battle;
    if (!current) return;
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
    if (key === 'q' || key === 'w' || key === 'e' || key === 'r') {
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
    decals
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

// 开发/验收用直达参数：?start=coup|defense&auto=1&stage=0
const params = new URLSearchParams(window.location.search);
const startMode = params.get('start');
if (startMode === 'coup' || startMode === 'defense') {
  if (startMode === 'defense') save.reverseUnlocked = true;
  startRun(startMode);
  const stageParam = Number(params.get('stage') ?? '0');
  if (Number.isFinite(stageParam) && stageParam > 0) startStage(stageParam);
  if (params.get('auto') === '1') dialogue.close();
}

if (import.meta.env.DEV) {
  (window as unknown as { __seoul1979?: unknown }).__seoul1979 = {
    getBattle: () => battle,
    startRun,
    startStage,
    deploy: (unitId: string) => battle?.requestDeploy(unitId),
    spawnFree: (unitId: string) => battle?.deploy(unitId, true),
    lane: (lane: DeployLane) => battle?.setDeployLane(lane),
    repair: () => battle?.repairBarricade(),
    cast: (skillId: SkillId) => battle?.castSkill(skillId),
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
