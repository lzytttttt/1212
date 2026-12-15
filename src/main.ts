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
import type {
  BonusState,
  CampaignMode,
  CutsceneScript,
  DeployLane,
  PolicyDef,
  SkillId,
  StageDef
} from './data/schemas';
import { COUP_ROSTER, DEFENSE_ROSTER, CODEX_PORTRAITS, type Roster } from './data/units';
import { COUP_STAGES, DEFENSE_STAGES } from './data/stages';
import { ENDLESS_STAGE, ENDLESS_SUPPLY } from './data/endless';
import { dailyDateKey, getDailyChallenge, type DailyChallenge } from './data/daily';
import { modifierNames } from './data/modifiers';
import { applyPolicy, createBonusState, nextPolicyOffers } from './data/policies';
import { CUTSCENE_LIST, cutsceneForPost, cutsceneForPre, getCutscene } from './data/cutscenes';
import {
  buildDailyNewspaperResult,
  buildEndlessNewspaperResult,
  fmtNewsTime
} from './data/newspaperPayload';
import { Battle, surviveRemaining } from './engine/world';
import {
  computeDailyRank,
  computeRank,
  loadSave,
  markCutsceneSeen,
  markDefenseTutorialSeen,
  markEndlessTutorialSeen,
  rankCriteriaText,
  rankWeight,
  recordDailyResult,
  recordEndlessResult,
  recordStageClear,
  recordStageProgress,
  setCutsceneMode,
  shouldPlayCutscene,
  type CutsceneMode,
  type RankId,
  type SaveData
} from './engine/saveSystem';
import { CutscenePlayer, type CutsceneSnapshot } from './engine/cutscene';
import type { StanceId } from './engine/types';
import { applyDecalOps, renderBattle } from './render/battleRenderer';
import { drawScreenFade, renderCutscene } from './render/cutsceneRenderer';
import { collectCutsceneTextFrame, collectTextFrame } from './render/textFrame';
import { TextOverlay } from './render/textOverlay';
import { HudBridge } from './ui/hudBridge';
import { ScreenScaler } from './ui/screenScaler';
import { TelegramModal } from './ui/telegramModal';
import { DialogueModal } from './ui/dialogueModal';
import { UpgradeModal } from './ui/upgradeModal';
import { NewspaperView } from './ui/newspaperView';
import { renderCodex, renderFilmReplay } from './ui/codexView';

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
let save: SaveData = loadSave();

type RunKind = 'campaign' | 'endless' | 'daily';

/** v0.4 顶层场景状态机（docs/v0.4/01 §一） */
export type AppScene =
  | 'title'
  | 'cutscene_pre'
  | 'battle'
  | 'cutscene_post'
  | 'upgrade'
  | 'newspaper';

interface ActiveCutscene {
  script: CutsceneScript;
  player: CutscenePlayer;
  onComplete: () => void;
  sceneBefore: AppScene;
  markSeen: boolean;
  isReplay: boolean;
  compactPhone: boolean;
  touchUi: boolean;
}

function computeCompactPhone(): boolean {
  return window.matchMedia('(max-width: 590px)').matches;
}

function computeTouchUi(): boolean {
  return (
    computeCompactPhone() ||
    (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches)
  );
}

let appScene: AppScene = 'title';
let activeCutscene: ActiveCutscene | null = null;
let cutsceneAccumulator = 0;
let transitionFlash = 0;
const params = new URLSearchParams(window.location.search);
/** auto=1 仅跳过战前过场/对话；fast=1 跳过全部过场（含战后/终章） */
const autoSkipIntro = params.get('auto') === '1' || params.get('fast') === '1';
const autoSkipAll = params.get('fast') === '1';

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
let pauseMenuResume = false;
let cutsceneBgmPaused = false;

const manualEl = document.getElementById('manual') as HTMLDialogElement | null;
const pauseMenuEl = document.getElementById('pauseMenu');

function isPauseMenuOpen(): boolean {
  return Boolean(pauseMenuEl && !pauseMenuEl.classList.contains('hidden'));
}

/** 全局 UI 暂停守卫：手册或暂停菜单打开时冻结过场/战斗/棋盘计时 */
function isUiFrozen(): boolean {
  return Boolean(manualEl?.open) || isPauseMenuOpen();
}

function fmtTime(sec: number): string {
  return fmtNewsTime(sec);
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
    castImmediateSkill(skillId, current);
  },
  onLane: (lane) => {
    const current = battle;
    if (!current) return;
    if (isUiFrozen()) return;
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

const dialogue = new DialogueModal(synth);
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
    appScene = 'battle';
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

function skillBlockedToast(reason: string | undefined, skill?: 'e' | 'r'): void {
  if (reason === 'inactive') {
    hud.toast(
      skill
        ? '战斗暂停中，无法进入或确认瞄准；恢复战斗后可继续施放。'
        : '战斗暂停中，无法发动技能。',
      true
    );
    return;
  }
  if (reason === 'cooldown') {
    hud.toast('技能尚在冷却中。', true);
    return;
  }
  if (reason === 'command') {
    hud.toast('指挥点不足，无法发动技能。', true);
  }
}

function castImmediateSkill(skillId: SkillId, current: Battle): void {
  if (skillId === 'e' || skillId === 'r') {
    handleTargetedSkillKey(skillId);
    return;
  }
  const check = current.canCastSkill(skillId);
  if (!check.ok) {
    if (check.reason === 'command') {
      current.castSkill(skillId);
      drainBattleQueues(current);
    } else {
      skillBlockedToast(check.reason);
    }
    return;
  }
  current.castSkill(skillId);
  hud.update(current);
  drainBattleQueues(current);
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
    } else {
      skillBlockedToast(check.reason, skill);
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
  // v0.4.5：先校验可施放，再决定是否清除瞄准状态，避免暂停时静默丢技能
  const check = current.canCastSkill(skill);
  if (!check.ok) {
    skillBlockedToast(check.reason, skill);
    if (check.reason !== 'inactive') cancelAim();
    return;
  }
  const x = Math.max(40, Math.min(500, aimX));
  aimingSkill = null;
  updateAimUi();
  current.castSkill(skill, x);
  hud.update(current);
  drainBattleQueues(current);
}

/* ------------------------------------------------------------------ */
/* v0.4 过场播放 / 交互 / 设置                                         */
/* ------------------------------------------------------------------ */

function refreshCutsceneModeUi(): void {
  const control = document.getElementById('cutsceneModeControl');
  if (!control) return;
  control.querySelectorAll<HTMLButtonElement>('button[data-cutscene-mode]').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.cutsceneMode === save.cutsceneMode));
  });
}

function drainCutsceneEvents(player: CutscenePlayer): void {
  for (const event of player.drainEvents()) {
    if (event.type === 'voice') {
      synth.playVoiceBlip(event.pitchHz);
    } else if (event.type === 'audio') {
      if (event.bgm) {
        if (event.bgm === 'silence') {
          music.setTrackOverride(null);
          music.setActive(false);
        } else {
          music.setTrackOverride(event.bgm);
          music.setActive(true);
        }
      }
      if (event.sfx) synth.playSfx(event.sfx);
    }
  }
}

interface PlayCutsceneOptions {
  sceneBefore?: AppScene;
  onComplete: () => void;
  markSeen?: boolean;
  isReplay?: boolean;
}

function stopActiveCutscene(): void {
  if (activeCutscene) {
    activeCutscene.player.skip();
    activeCutscene = null;
  }
  document.getElementById('cutsceneSkipBtn')?.classList.add('hidden');
  document.body.classList.remove('in-cutscene');
  music.setTrackOverride(null);
  cutsceneBgmPaused = false;
}

function playCutscene(script: CutsceneScript, options: PlayCutsceneOptions): void {
  // 安全收尾旧过场：不触发旧 onComplete，避免回放/切换时误启动旧战斗
  stopActiveCutscene();
  if (dialogue.isOpen) dialogue.close(false);
  cancelAim();
  appScene = script.timing === 'pre' ? 'cutscene_pre' : 'cutscene_post';
  activeCutscene = {
    script,
    player: new CutscenePlayer(script),
    onComplete: options.onComplete,
    sceneBefore: options.sceneBefore ?? 'battle',
    markSeen: options.markSeen !== false,
    isReplay: Boolean(options.isReplay),
    compactPhone: computeCompactPhone(),
    touchUi: computeTouchUi()
  };
  document.body.classList.remove('at-title');
  document.body.classList.add('in-cutscene');
  document.getElementById('titleModal')?.classList.add('hidden');
  const skipBtn = document.getElementById('cutsceneSkipBtn');
  if (skipBtn) skipBtn.classList.toggle('hidden', !script.skippable);
  cutsceneAccumulator = 0;
  transitionFlash = 0;
  scaler.refresh();
  textOverlay.resize();
  hud.setMonitor(
    '冬夜胶片',
    `${script.id.toUpperCase()}　/　${script.timing === 'pre' ? 'PRE' : script.timing === 'ending' ? 'ENDING' : 'POST'}`
  );
  music.setTrackOverride(null);
  music.setActive(false);
  drainCutsceneEvents(activeCutscene.player);
}

function advanceCutscene(): void {
  activeCutscene?.player.advance();
}

function finishCutscene(skipped: boolean): void {
  const current = activeCutscene;
  if (!current) return;
  activeCutscene = null;
  // v0.4.5：只有完整播完（或手动推进完成）才记为已看；跳过不会写入 seenCutscenes
  if (!skipped && current.markSeen && current.script.id !== 'demo') {
    save = markCutsceneSeen(save, current.script.id);
    refreshTitleSave();
  }
  music.setTrackOverride(null);
  cutsceneBgmPaused = false;
  document.getElementById('cutsceneSkipBtn')?.classList.add('hidden');
  document.body.classList.remove('in-cutscene');
  if (skipped) transitionFlash = 0.18;
  current.onComplete();
  // 防御：若过场结束时手册/暂停菜单仍打开，保持新开战斗暂停，关闭界面后再恢复
  if (isUiFrozen() && battle?.state.running && appScene === 'battle' && !battle.state.paused) {
    battle.state.paused = true;
    manualResume = true;
    hud.update(battle);
  }
}

function skipCutscene(): void {
  const current = activeCutscene;
  if (!current || !current.script.skippable) return;
  current.player.skip();
  finishCutscene(true);
}

function replayCutsceneById(id: string): boolean {
  const script = getCutscene(id);
  if (!script) return false;
  if (activeCutscene) {
    hud.toast('过场播放中无法回放，请先结束当前过场。');
    return false;
  }
  const before = appScene === 'cutscene_pre' || appScene === 'cutscene_post' ? 'battle' : appScene;
  playCutscene(script, {
    sceneBefore: before,
    markSeen: false,
    isReplay: true,
    onComplete: () => {
      document.body.classList.remove('in-cutscene');
      if (before === 'title' || !battle) {
        returnToTitle();
        return;
      }
      appScene = before === 'upgrade' || before === 'newspaper' ? before : 'battle';
      setRunMonitor();
      scaler.refresh();
      textOverlay.resize();
      if (appScene === 'battle') hud.update(battle);
    }
  });
  return true;
}

/** 调试入口：直接跳转到指定过场（PR #1 验收入口 window.__seoul1979.cutscene(id)） */
function debugPlayCutscene(id: string): boolean {
  const script = getCutscene(id);
  if (!script) return false;
  const isDefense = script.stageId.startsWith('defense-');
  const stages = isDefense ? DEFENSE_STAGES : COUP_STAGES;
  const idx = stages.findIndex((stage) => stage.id === script.stageId);
  const isPreWithStage = idx >= 0 && script.timing === 'pre';

  if (!isPreWithStage) {
    // demo / 战后 / 终章胶片：独立回放，不再错误地启动对应关卡战斗
    const before: AppScene =
      script.id === 'demo' && battle && appScene !== 'title' ? 'battle' : 'title';
    playCutscene(script, {
      sceneBefore: before,
      markSeen: false,
      isReplay: true,
      onComplete: () => {
        document.body.classList.remove('in-cutscene');
        if (before === 'battle' && battle) {
          appScene = 'battle';
          setRunMonitor();
          scaler.refresh();
          textOverlay.resize();
          hud.update(battle);
        } else {
          returnToTitle();
        }
      }
    });
    return true;
  }

  runKind = 'campaign';
  mode = isDefense ? 'defense' : 'coup';
  roster = mode === 'coup' ? COUP_ROSTER : DEFENSE_ROSTER;
  bonus = createBonusState();
  totalTime = 0;
  totalLosses = 0;
  totalKills = 0;
  runPortraits = new Set<PortraitId>();
  dailyInfo = null;
  beginPresentation();
  const stage = stages[idx];
  stageIndex = idx;
  const created = setupBattle(stage, idx, false, false);
  setRunMonitor();
  hud.update(created);
  playCutscene(script, {
    sceneBefore: 'cutscene_pre',
    markSeen: false,
    isReplay: true,
    onComplete: () => {
      document.body.classList.remove('in-cutscene');
      if (!battle) {
        returnToTitle();
        return;
      }
      appScene = 'battle';
      setRunMonitor();
      scaler.refresh();
      textOverlay.resize();
      battle.begin();
      hud.update(battle);
      drainBattleQueues(battle);
    }
  });
  return true;
}

/* ------------------------------------------------------------------ */
/* 标题 / 流程                                                         */
/* ------------------------------------------------------------------ */

function setRunMonitor(): void {
  if (runKind === 'daily') {
    hud.setMonitor('每日挑战监视器', 'DAILY CHALLENGE　/　CH 79');
    return;
  }
  if (runKind === 'endless') {
    hud.setMonitor('寒夜无尽监视器', 'ENDLESS MONITOR　/　CH 24');
    return;
  }
  if (mode === 'defense') {
    hud.setMonitor('首都守备监视器', 'DEFENSE MONITOR　/　CH 12');
    return;
  }
  hud.setMonitor('战场监视器', 'FIELD MONITOR　/　CH 05');
}

function returnToTitle(): void {
  stopActiveCutscene();
  pauseMenuEl?.classList.add('hidden');
  pauseMenuResume = false;
  manualResume = false;
  manualEl?.close();
  appScene = 'title';
  battle = null;
  cancelAim();
  endlessPolicyOpen = false;
  dialogue.close(false);
  upgrades.close();
  newspaper.hide();
  telegram.update(null);
  music.setTrackOverride(null);
  music.setActive(false);
  cutsceneBgmPaused = false;
  hud.clearTransient();
  document.getElementById('warningOverlay')?.classList.add('hidden');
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
  refreshCutsceneModeUi();
}

function beginPresentation(): void {
  stopActiveCutscene();
  closePauseMenu(false);
  if (dialogue.isOpen) dialogue.close(false);
  document.body.classList.remove('at-title');
  document.body.classList.remove('in-cutscene');
  music.setTrackOverride(null);
  document.getElementById('titleModal')?.classList.add('hidden');
  upgrades.close();
  newspaper.hide();
  hud.clearTransient();
  scaler.refresh();
  textOverlay.resize();
  synth.unlock();
  hud.mount(roster);
  cancelAim();
  endlessPolicyOpen = false;
  resolved = false;
}

/* ------------------------------------------------------------------ */
/* v0.4.5 暂停菜单 / 重开本关 / 返回片库                               */
/* ------------------------------------------------------------------ */

function openPauseMenu(): void {
  if (!pauseMenuEl || isPauseMenuOpen()) return;
  if (!battle && !activeCutscene) return;
  synth.unlock();
  pauseMenuResume = Boolean(battle?.state.running && !battle.state.paused);
  if (pauseMenuResume) battle?.togglePause();
  if (activeCutscene && music.getOverride() !== null) {
    cutsceneBgmPaused = true;
    music.setActive(false);
  }
  const info = document.getElementById('pauseMenuInfo');
  if (info) {
    info.textContent = activeCutscene
      ? '过场播放已暂停；继续后从当前位置恢复。'
      : runKind === 'endless'
        ? '无尽战斗已暂停；继续后恢复，重开将重新从第 0 波开始。'
        : '战斗、急电读秒与音乐已暂停。';
  }
  const restartBtn = document.getElementById('pauseRestartBtn');
  if (restartBtn) {
    restartBtn.textContent = activeCutscene
      ? '重播本关过场'
      : runKind === 'daily'
        ? '重开今日挑战'
        : runKind === 'endless'
          ? '重开无尽'
          : '重开本关';
  }
  pauseMenuEl.classList.remove('hidden');
  hud.update(battle);
}

function closePauseMenu(resume = true): void {
  if (!isPauseMenuOpen()) return;
  pauseMenuEl?.classList.add('hidden');
  if (resume && pauseMenuResume && battle?.state.running && battle.state.paused) {
    battle.togglePause();
  }
  pauseMenuResume = false;
  if (resume && activeCutscene && cutsceneBgmPaused) {
    music.setActive(true);
  }
  cutsceneBgmPaused = false;
  hud.update(battle);
}

function restartCurrentStage(): void {
  closePauseMenu(false);
  if (activeCutscene) stopActiveCutscene();
  if (dialogue.isOpen) dialogue.close(false);
  cancelAim();
  music.setTrackOverride(null);
  music.setActive(false);
  if (runKind === 'daily') {
    startDaily();
    return;
  }
  if (runKind === 'endless') {
    startRun('endless');
    return;
  }
  startStage(stageIndex);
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
  setRunMonitor();
  if (nextMode === 'endless') startEndless();
  else startStage(0);
}

/** 创建未开战的 Battle（保持 running=false），供战前过场 / 对话框复用地图与色板 */
function setupBattle(stage: StageDef, index: number, showTutorial: boolean, showDefenseTutorial: boolean): Battle {
  selectedReel = stage.paletteIndex;
  resolved = false;
  endlessPolicyOpen = false;
  cancelAim();
  decals.clear();
  decalFadeTimer = 0;
  for (const line of stage.introDialogue) runPortraits.add(line.portrait);
  runPortraits.add(stage.bossPortrait);
  if (showDefenseTutorial) {
    save = stage.endless
      ? markEndlessTutorialSeen(save)
      : markDefenseTutorialSeen(save);
  }
  const created = new Battle({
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
  battle = created;
  hud.setStage(stage);
  hud.update(created);
  telegram.update(null);
  document.getElementById('warningOverlay')?.classList.add('hidden');
  return created;
}

function beginBattle(stage: StageDef, index: number, showTutorial: boolean, showDefenseTutorial: boolean): void {
  const created = setupBattle(stage, index, showTutorial, showDefenseTutorial);
  appScene = 'battle';
  const preScript = runKind === 'campaign' ? cutsceneForPre(mode, stage.id) : null;

  if (preScript && !autoSkipIntro && shouldPlayCutscene(save, preScript.id)) {
    playCutscene(preScript, {
      sceneBefore: 'cutscene_pre',
      markSeen: true,
      onComplete: () => {
        document.body.classList.remove('in-cutscene');
        if (!battle) return;
        appScene = 'battle';
        setRunMonitor();
        scaler.refresh();
        textOverlay.resize();
        battle.begin();
        hud.update(battle);
        drainBattleQueues(battle);
      }
    });
    return;
  }

  // 配置过场的关卡（正传六关 / 二周目首关）不再弹旧版静态对话框，避免重复讲同一段剧情
  if (preScript) {
    created.begin();
    hud.update(created);
    return;
  }

  // 兜底降级：未配置过场的二周目 2–4 关仍可使用旧版开场对话框；遵守三档剧情模式与「仅首次」
  const dialogueKey = `dialogue:${stage.id}`;
  if (
    runKind === 'campaign' &&
    stage.introDialogue.length > 0 &&
    !autoSkipIntro &&
    shouldPlayCutscene(save, dialogueKey)
  ) {
    save = markCutsceneSeen(save, dialogueKey);
    music.setTrackOverride('tension');
    music.setActive(true);
    dialogue.open(stage.introDialogue, () => {
      music.setTrackOverride(null);
      music.setActive(false);
      if (!battle) return;
      battle.begin();
      hud.update(battle);
      drainBattleQueues(battle);
    });
  } else {
    created.begin();
    hud.update(created);
    drainBattleQueues(created);
  }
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
  beginBattle(ENDLESS_STAGE, 0, false, !save.endlessTutorialSeen);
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
    newspaper.show(
      buildEndlessNewspaperResult({
        wave,
        timeSec: state.time,
        kills: state.stats.totalKills,
        losses: state.stats.totalLosses,
        sceneIndex: state.stage.paletteIndex,
        best: result.best,
        newRecord: result.newRecord,
        mutatorIds,
        mutatorNames: modifierNames(mutatorIds)
      })
    );
    appScene = 'newspaper';
    refreshTitleSave();
    return;
  }

  if (runKind === 'daily' && dailyInfo) {
    const rank: RankId | null = won ? computeDailyRank(state.time, state.stats.totalLosses) : null;
    let newRecord = false;
    if (won && rank) {
      const recorded = recordDailyResult(save, dailyInfo.dateKey, {
        rank,
        timeSec: state.time,
        kills: state.stats.totalKills
      });
      Object.assign(save, recorded.save);
      newRecord = recorded.newRecord;
    }
    const best = save.dailyBest[dailyInfo.dateKey];
    newspaper.show(
      buildDailyNewspaperResult({
        won,
        timeSec: state.time,
        kills: state.stats.totalKills,
        losses: state.stats.totalLosses,
        rank,
        sceneIndex: state.stage.paletteIndex,
        modifierNames: modifierNames(dailyInfo.modifierIds),
        best: best ? { rank: best.rank, timeSec: best.timeSec } : null,
        newRecord,
        dateKey: dailyInfo.dateKey
      })
    );
    appScene = 'newspaper';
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
  appScene = 'newspaper';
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
    if (runKind !== 'campaign') {
      finishRun(true);
      return;
    }
    const stages = stagesFor(mode);
    const isFinal = stageIndex >= stages.length - 1;
    const stageId = battle.state.stage.id;
    const postScript = cutsceneForPost(mode, stageId);
    const proceed = () => {
      if (!battle) return;
      setRunMonitor();
      if (!isFinal) {
        Object.assign(save, recordStageProgress(save, battle.state.stage.id, [...runPortraits]));
        appScene = 'upgrade';
        upgrades.open(nextPolicyOffers(bonus));
      } else {
        finishRun(true);
      }
    };
    if (postScript && !autoSkipAll && shouldPlayCutscene(save, postScript.id)) {
      playCutscene(postScript, {
        sceneBefore: 'battle',
        markSeen: true,
        onComplete: () => {
          document.body.classList.remove('in-cutscene');
          scaler.refresh();
          textOverlay.resize();
          proceed();
        }
      });
      return;
    }
    proceed();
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

  document
    .querySelectorAll<HTMLButtonElement>('#cutsceneModeControl button[data-cutscene-mode]')
    .forEach((button) => {
      button.addEventListener('click', () => {
        const modeValue = button.dataset.cutsceneMode as CutsceneMode | undefined;
        if (!modeValue) return;
        save = setCutsceneMode(save, modeValue);
        refreshCutsceneModeUi();
        synth.unlock();
        synth.playSfx('click');
      });
    });
  refreshCutsceneModeUi();

  document.getElementById('cutsceneSkipBtn')?.addEventListener('click', (event) => {
    event.stopPropagation();
    synth.unlock();
    skipCutscene();
  });
  window.addEventListener('resize', () => {
    if (activeCutscene) {
      activeCutscene.compactPhone = computeCompactPhone();
      activeCutscene.touchUi = computeTouchUi();
    }
  });

  const manual = manualEl;
  document.getElementById('manualBtn')?.addEventListener('click', () => {
    if (!manual) return;
    if (isPauseMenuOpen()) closePauseMenu(true);
    manualResume = Boolean(battle?.state.running && !battle.state.paused && !activeCutscene);
    if (manualResume) battle?.togglePause();
    const codex = document.getElementById('codexStrip');
    if (codex) renderCodex(codex, save.codex, CODEX_PORTRAITS);
    const film = document.getElementById('filmReplay');
    if (film) {
      renderFilmReplay(
        film,
        CUTSCENE_LIST,
        save.seenCutscenes,
        (id) => {
          if (activeCutscene) {
            hud.toast('过场播放中无法回放，请先结束当前过场。', true);
            return;
          }
          manual.close();
          replayCutsceneById(id);
        },
        activeCutscene !== null
      );
    }
    manual.showModal();
  });
  document.getElementById('manualClose')?.addEventListener('click', () => manual?.close());
  manual?.addEventListener('close', () => {
    if (manualResume && battle?.state.running && battle.state.paused) battle.togglePause();
    manualResume = false;
    hud.update(battle);
  });

  document.getElementById('menuBtn')?.addEventListener('click', () => openPauseMenu());
  document.getElementById('pauseResumeBtn')?.addEventListener('click', () => closePauseMenu(true));
  document.getElementById('pauseRestartBtn')?.addEventListener('click', () => restartCurrentStage());
  document.getElementById('pauseTitleBtn')?.addEventListener('click', () => {
    closePauseMenu(false);
    returnToTitle();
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
    if (activeCutscene) {
      if (isUiFrozen()) return;
      synth.unlock();
      // v0.4.5：画布任意位置只推进当前文本/步骤；跳过仅通过右上角 DOM 按钮或 Esc 触发
      advanceCutscene();
      return;
    }
    if (isUiFrozen()) return;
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
    if (event.defaultPrevented) return;
    if (isPauseMenuOpen()) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closePauseMenu(true);
      }
      return;
    }
    if (activeCutscene) {
      if (manual?.open) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        if (!event.repeat) skipCutscene();
        return;
      }
      if (event.key === ' ' || event.key === 'Enter') {
        event.preventDefault();
        if (!event.repeat) advanceCutscene();
      }
      return;
    }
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
      event.preventDefault();
      if (aimingSkill) {
        cancelAim();
      } else {
        openPauseMenu();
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
      castImmediateSkill(key, current);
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
  if (transitionFlash > 0) transitionFlash = Math.max(0, transitionFlash - dt);

  // v0.4.5：手册 / 暂停菜单打开时冻结过场、战斗与所有固定步长累计器
  const uiFrozen = isUiFrozen();
  if (activeCutscene) {
    if (!uiFrozen) {
      if (cutsceneBgmPaused) {
        cutsceneBgmPaused = false;
        if (music.getOverride() !== null) music.setActive(true);
      }
      cutsceneAccumulator += dt;
      let cutSteps = 0;
      while (cutsceneAccumulator >= FIXED_STEP && cutSteps < 5) {
        activeCutscene.player.update(FIXED_STEP);
        drainCutsceneEvents(activeCutscene.player);
        cutsceneAccumulator -= FIXED_STEP;
        cutSteps++;
        if (activeCutscene.player.finished) break;
      }
      if (activeCutscene && activeCutscene.player.finished) {
        finishCutscene(false);
      }
    } else if (music.getOverride() !== null) {
      if (music.isActive()) {
        cutsceneBgmPaused = true;
        music.setActive(false);
      }
    }
  } else if (battle) {
    if (!uiFrozen) {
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
          // 政策卡池已满：转为寒夜补给（每 3 波一次，数值来自 ENDLESS_SUPPLY）
          const st = battle.state;
          st.playerBase.hp = Math.min(
            st.playerBase.maxHp,
            st.playerBase.hp + Math.round(st.playerBase.maxHp * ENDLESS_SUPPLY.healRatio)
          );
          st.resource = Math.min(
            st.maxResource,
            st.resource + ENDLESS_SUPPLY.resource
          );
          if (st.endless) st.endless.policyPromptPending = false;
          battle.gainCommandPoint(ENDLESS_SUPPLY.commandPoints);
          hud.toast(
            `寒夜补给：政策卡池已满，阵地回血 ${Math.round(
              ENDLESS_SUPPLY.healRatio * 100
            )}% · 资金 +${ENDLESS_SUPPLY.resource} · 指挥点 +${ENDLESS_SUPPLY.commandPoints}`
          );
        } else {
          endlessPolicyOpen = true;
          appScene = 'upgrade';
          battle.state.paused = true;
          upgrades.open(offers, '寒夜政策：撑过三波，三选一强化');
          hud.update(battle);
        }
      }
    }
  }

  if (canvas.width !== 540 || canvas.height !== 230) {
    canvas.width = 540;
    canvas.height = 230;
  }
  ctx.imageSmoothingEnabled = false;
  if (activeCutscene) {
    const snapshot = activeCutscene.player.getSnapshot();
    renderCutscene(ctx, snapshot, frameCount, {
      motionQuiet,
      compactPhone: activeCutscene.compactPhone
    });
    if (transitionFlash > 0) drawScreenFade(ctx, transitionFlash / 0.18);
    textOverlay.render(
      collectCutsceneTextFrame(snapshot, activeCutscene.compactPhone, activeCutscene.touchUi)
    );
  } else {
    renderBattle(ctx, battle?.state ?? null, {
      cover: !battle,
      selectedReel,
      motionQuiet,
      decals,
      aim: aimingSkill ? { skill: aimingSkill, x: aimX } : null
    });
    if (transitionFlash > 0) drawScreenFade(ctx, transitionFlash / 0.18);
    textOverlay.render(collectTextFrame(battle?.state ?? null));
  }

  if (frameCount % 6 === 0 && !activeCutscene) {
    hud.update(battle);
    telegram.update(battle?.state ?? null);
  }

  if (!activeCutscene) {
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
      if (dialogue.isOpen) {
        music.setTrackOverride('tension');
        music.setActive(true);
      } else {
        music.setActive(state.running && !state.paused && !uiFrozen);
      }
    } else {
      music.setActive(false);
    }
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

// 开发/验收用直达参数：?start=coup|defense|endless&auto=1&stage=0 / ?daily=1 / ?cutscene=pre_stage_6
if (params.get('daily') === '1') {
  startDaily();
}
const startMode = params.get('start');
if (startMode === 'coup' || startMode === 'defense' || startMode === 'endless') {
  if (startMode === 'defense' || startMode === 'endless') save.reverseUnlocked = true;
  startRun(startMode);
  if (startMode !== 'endless') {
    const stageParam = Number(params.get('stage') ?? '0');
    if (Number.isFinite(stageParam) && stageParam > 0) startStage(stageParam);
  }
}
const initialCutscene = params.get('cutscene');
if (initialCutscene) debugPlayCutscene(initialCutscene);

interface SeoulDebugApi {
  getBattle: () => Battle | null;
  getScene: () => AppScene;
  getCutscene: () => { id: string; finished: boolean; snapshot: CutsceneSnapshot } | null;
  cutscene: (id: string) => boolean;
  cutsceneSkip: () => void;
  cutsceneStep: (seconds?: number) => void;
  startRun: (mode: 'coup' | 'defense' | 'endless') => void;
  startStage: (index: number) => void;
  startDaily: () => void;
  deploy: (unitId: string) => void;
  spawnFree: (unitId: string) => void;
  lane: (lane: DeployLane) => void;
  repair: () => void;
  cast: (skillId: SkillId, targetX?: number) => void;
  choose: (choice: 'A' | 'B') => void;
  offers: () => ReturnType<typeof nextPolicyOffers>;
  setMorale: (value: number) => void;
  fastForward: (seconds?: number) => void;
}

const debugApi: SeoulDebugApi = {
  getBattle: () => battle,
  getScene: () => appScene,
  getCutscene: () =>
    activeCutscene
      ? {
          id: activeCutscene.script.id,
          finished: activeCutscene.player.finished,
          snapshot: activeCutscene.player.getSnapshot()
        }
      : null,
  cutscene: (id: string) => debugPlayCutscene(id),
  cutsceneSkip: () => {
    if (activeCutscene) skipCutscene();
  },
  cutsceneStep: (seconds = 1) => {
    if (!activeCutscene || isUiFrozen()) return;
    const totalSteps = Math.max(1, Math.round(seconds * 60));
    for (let i = 0; i < totalSteps; i++) {
      activeCutscene.player.update(1 / 60);
      drainCutsceneEvents(activeCutscene.player);
      if (activeCutscene.player.finished) break;
    }
    if (activeCutscene && activeCutscene.player.finished) finishCutscene(false);
  },
  startRun,
  startStage,
  startDaily,
  deploy: (unitId: string) => {
    battle?.requestDeploy(unitId);
  },
  spawnFree: (unitId: string) => {
    battle?.deploy(unitId, true);
  },
  lane: (lane: DeployLane) => {
    battle?.setDeployLane(lane);
  },
  repair: () => {
    battle?.repairBarricade();
  },
  cast: (skillId: SkillId, targetX?: number) => {
    battle?.castSkill(skillId, targetX);
  },
  choose: (choice: 'A' | 'B') => {
    battle?.answerTelegram(choice);
  },
  offers: () => nextPolicyOffers(bonus),
  setMorale: (value: number) => {
    if (battle) battle.state.morale = Math.max(0, Math.min(100, value));
  },
  fastForward: (seconds = 30) => {
    if (!battle || isUiFrozen()) return;
    const steps = Math.round(seconds * 60);
    for (let i = 0; i < steps; i++) {
      battle.update(1 / 60);
      const decalOps = battle.drainDecals();
      if (decalOps.length > 0) applyDecalOps(decals, decalOps, battle.state.stage.paletteIndex);
      if (i % 60 === 0) {
        drainBattleQueues(battle);
        handleOutcome();
        if (appScene !== 'battle' || resolved || activeCutscene || !battle) break;
      }
    }
    if (battle) {
      drainBattleQueues(battle);
      handleOutcome();
      hud.update(battle);
      telegram.update(battle.state);
    }
  }
};

(window as unknown as { __seoul1979?: SeoulDebugApi }).__seoul1979 = debugApi;
