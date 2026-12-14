import { drawSkillIcon, drawUnitIcon } from '../art/spritePainter';
import { drawPixelPortrait, type PortraitId } from '../art/portraitPainter';
import type { Roster } from '../data/units';
import type { DeployLane, SkillId, StageDef } from '../data/schemas';
import { DEPLOY_TUNING, MORALE_TUNING, STARTING_RESOURCE } from '../data/tuning';
import type { Battle } from '../engine/world';
import { currentIncome, surviveRemaining, unitCost } from '../engine/world';

export interface HudHandlers {
  onDeploy: (unitId: string) => void;
  onCast: (skillId: SkillId) => void;
  onLane: (lane: DeployLane) => void;
  onRepair: () => void;
}

interface UnitCard {
  button: HTMLButtonElement;
  cost: HTMLElement;
  cooldown: HTMLElement;
  canvas: HTMLCanvasElement;
  nextTag: HTMLElement;
}

interface SkillCard {
  button: HTMLButtonElement;
  cooldown: HTMLElement;
  canvas: HTMLCanvasElement;
}

const STANCE_LABEL: Record<string, string> = {
  charge: '全军冲锋',
  fortify: '路障固守',
  retreat: '掩护后撤'
};

const LANE_LABEL: Record<string, string> = {
  auto: '自动分道',
  any: '自动分道',
  upper: '上·掩体',
  center: '中·装甲',
  lower: '下·侧翼'
};

function byId<T extends HTMLElement>(id: string): T | null {
  return document.getElementById(id) as T | null;
}

/** 轻量状态订阅：节流同步资源、血条、冷却、军心、容量、车道与对话气泡 */
export class HudBridge {
  private readonly unitGrid: HTMLElement | null;
  private readonly skillGrid: HTMLElement | null;
  private readonly lanePicker: HTMLElement | null;
  private readonly unitCards = new Map<string, UnitCard>();
  private readonly skillCards = new Map<SkillId, SkillCard>();
  private toastTimer = 0;
  private bubbleTimers: Record<'left' | 'right', number> = { left: 0, right: 0 };

  constructor(private readonly handlers: HudHandlers) {
    this.unitGrid = byId('unitGrid');
    this.skillGrid = byId('skillGrid');
    this.lanePicker = byId('lanePicker');
    this.lanePicker?.addEventListener('click', (event) => {
      const target = event.target as HTMLElement | null;
      const button = target?.closest('button');
      const lane = button?.dataset.lane as DeployLane | undefined;
      if (lane) this.handlers.onLane(lane);
    });
    byId('repairBtn')?.addEventListener('click', () => this.handlers.onRepair());
  }

  mount(roster: Roster): void {
    this.unitCards.clear();
    this.skillCards.clear();
    if (this.unitGrid) {
      this.unitGrid.textContent = '';
      roster.playerOrder.forEach((unitId, index) => {
        const def = roster.playerUnits[unitId];
        if (!def) return;
        const button = document.createElement('button');
        button.className = 'control-card';
        button.style.position = 'relative';
        button.setAttribute('aria-label', `派遣${def.name}`);
        button.title = `${def.name} · 推荐车道：${LANE_LABEL[def.lane]} · ${
          def.description ?? ''
        }`;
        const kbd = document.createElement('kbd');
        kbd.textContent = String(index + 1);
        const canvas = document.createElement('canvas');
        canvas.width = 44;
        canvas.height = 28;
        canvas.setAttribute('aria-hidden', 'true');
        const name = document.createElement('b');
        name.textContent = def.name;
        const em = document.createElement('em');
        em.textContent = '★ ';
        const cost = document.createElement('span');
        cost.textContent = String(def.cost ?? 0);
        em.append(cost);
        const desc = document.createElement('small');
        desc.textContent = def.description ?? '';
        const cooldown = document.createElement('i');
        cooldown.className = 'coolbar';
        const nextTag = document.createElement('i');
        nextTag.className = 'next-tag hidden';
        nextTag.textContent = 'NEXT';
        button.append(kbd, canvas, name, em, desc, cooldown, nextTag);
        button.addEventListener('click', () => this.handlers.onDeploy(unitId));
        this.unitGrid?.append(button);
        drawUnitIcon(
          canvas,
          def.spriteKey,
          def.isTank === true,
          def.isMortar === true || def.traits?.mortarArc === true
        );
        this.unitCards.set(unitId, { button, cost, cooldown, canvas, nextTag });
      });
    }

    if (this.skillGrid) {
      this.skillGrid.textContent = '';
      for (const skill of roster.skills) {
        const button = document.createElement('button');
        button.className = 'control-card skill-card';
        button.setAttribute('aria-label', `发动技能${skill.name}`);
        button.title = `${skill.name} · ${skill.desc} · 冷却 ${skill.cooldown}s`;
        const kbd = document.createElement('kbd');
        kbd.textContent = skill.key;
        const canvas = document.createElement('canvas');
        canvas.width = 16;
        canvas.height = 16;
        canvas.setAttribute('aria-hidden', 'true');
        const name = document.createElement('b');
        name.textContent = skill.name;
        const desc = document.createElement('small');
        desc.textContent = skill.desc;
        const cooldown = document.createElement('i');
        cooldown.className = 'cooldown hidden';
        button.append(kbd, canvas, name, desc, cooldown);
        button.addEventListener('click', () => this.handlers.onCast(skill.id));
        this.skillGrid?.append(button);
        drawSkillIcon(canvas, skill.key);
        this.skillCards.set(skill.id, { button, cooldown, canvas });
      }
    }
  }

  setStage(stage: StageDef): void {
    const label = byId('stageLabel');
    if (label) label.textContent = stage.title;
    const enemy = byId('enemyBaseName');
    if (enemy) enemy.textContent = stage.enemyBase.name;
    const player = byId('playerBaseName');
    if (player) player.textContent = stage.playerBaseName;
    const point = byId('capturePointName');
    if (point) point.textContent = stage.objective.name;
    const boss = byId('hudRightName');
    if (boss) boss.textContent = stage.bossLabel;
    const leftName = byId('hudLeftName');
    if (leftName) leftName.textContent = stage.mode === 'defend' ? '张泰玩' : '全斗焕';
    const caption = byId('sceneCaption');
    if (caption) caption.textContent = stage.sceneName;
    const shotTime = byId('shotTime');
    if (shotTime) shotTime.textContent = stage.clock;
    const cam = byId('camN');
    if (cam) cam.textContent = String(stage.order).padStart(2, '0');
  }

  update(battle: Battle | null): void {
    const state = battle?.state ?? null;
    const resourceText = byId('resourceText');
    if (resourceText) {
      resourceText.textContent = state ? String(Math.floor(state.resource)) : String(STARTING_RESOURCE);
    }
    const incomeText = byId('incomeText');
    if (state && incomeText) {
      incomeText.textContent = `(+${Math.round(currentIncome(state))}/s)`;
    }

    const playerBar = byId('playerBaseBar');
    if (state && playerBar) {
      (playerBar as HTMLElement).style.width = `${Math.max(
        0,
        (state.playerBase.hp / state.playerBase.maxHp) * 100
      )}%`;
    }
    const enemyBar = byId('enemyBaseBar');
    if (state && enemyBar) {
      (enemyBar as HTMLElement).style.width = `${Math.max(
        0,
        (state.enemyBase.hp / state.enemyBase.maxHp) * 100
      )}%`;
    }

    if (state) {
      const captureBar = byId('captureBar');
      if (captureBar) captureBar.style.width = `${((state.captureVal + 100) / 200) * 100}%`;
      const owner = byId('captureOwnerText');
      if (owner) {
        if (state.captureOwner === 'player') {
          owner.textContent = `我军掌控 (+${Math.round(
            state.stage.objective.incomeBonus * state.bonus.captureIncomeMult
          )}/s)`;
          owner.className = 'owner-player';
          if (captureBar) captureBar.className = 'owner-player';
        } else if (state.captureOwner === 'enemy') {
          owner.textContent = '敌军掌控';
          owner.className = 'owner-enemy';
          if (captureBar) captureBar.className = 'owner-enemy';
        } else {
          owner.textContent = '争夺中';
          owner.className = 'owner-neutral';
          if (captureBar) captureBar.className = 'owner-neutral';
        }
      }
    }

    this.updateMorale(battle);
    this.updateTroopCapacity(battle);
    this.updateLanePicker(battle);
    this.updateDefenseStrip(battle);

    const stanceBtn = byId<HTMLButtonElement>('stanceBtn');
    if (stanceBtn && state) {
      stanceBtn.textContent = `Z/X/C 姿态: ${STANCE_LABEL[state.stance] ?? '全军冲锋'}`;
    }
    const speedBtn = byId<HTMLButtonElement>('speedBtn');
    if (speedBtn && state) speedBtn.textContent = `速度 ${state.speedMult}x`;
    const pauseBtn = byId<HTMLButtonElement>('pauseBtn');
    if (pauseBtn && state) pauseBtn.textContent = `空格 ${state.paused ? '继续' : '暂停'}`;

    const holdClock = byId('holdClock');
    const holdText = byId('holdClockText');
    if (holdClock && holdText) {
      const defend = state?.stage.mode === 'defend';
      holdClock.classList.toggle('hidden', !defend);
      if (defend && state) {
        const remain = surviveRemaining(state);
        holdText.textContent = `${String(Math.floor(remain / 60)).padStart(2, '0')}:${String(
          Math.floor(remain % 60)
        ).padStart(2, '0')}`;
      }
    }

    if (!battle || !state) {
      for (const card of this.unitCards.values()) card.button.disabled = true;
      for (const card of this.skillCards.values()) card.button.disabled = true;
      return;
    }

    const fieldFull = battle.playerFieldCount() >= DEPLOY_TUNING.maxPlayerField;
    for (const unitId of battle.roster.playerOrder) {
      const card = this.unitCards.get(unitId);
      const def = battle.roster.playerUnits[unitId];
      if (!card || !def) continue;
      const cost = unitCost(def, state.bonus);
      card.cost.textContent = String(cost);
      const cd = state.unitCooldowns[unitId] ?? 0;
      const maxCd = (def.cooldown ?? 1) * state.bonus.cdMult;
      card.cooldown.style.width =
        cd > 0 ? `${Math.min(100, (cd / Math.max(0.01, maxCd)) * 100)}%` : '0%';
      const maxActiveReached =
        def.maxActive !== undefined &&
        state.units.filter((u) => u.team === 'player' && u.def.id === def.id).length >= def.maxActive;
      const queued = state.queuedUnitId === unitId;
      const bufferReady = cd <= DEPLOY_TUNING.bufferSeconds;
      card.button.classList.toggle('queued', queued);
      card.nextTag.classList.toggle('hidden', !queued);
      card.button.disabled =
        !state.running ||
        state.paused ||
        maxActiveReached ||
        (!queued && (state.resource < cost || (!bufferReady && !fieldFull)));
      card.button.title = queued
        ? `${def.name} 已预选：空位/冷却就绪后自动出击，再次点击取消。`
        : `${def.name} · 推荐车道：${LANE_LABEL[def.lane]} · ${
            def.description ?? ''
          }${fieldFull ? ' · 满员时可点击预选' : ''}`;
    }

    for (const skill of battle.skills) {
      const card = this.skillCards.get(skill.id);
      if (!card) continue;
      const cd = state.skillCooldowns[skill.id];
      if (cd > 0) {
        card.cooldown.classList.remove('hidden');
        card.cooldown.textContent = `${Math.ceil(cd)}s`;
        card.button.disabled = true;
      } else {
        card.cooldown.classList.add('hidden');
        card.button.disabled = !state.running || state.paused;
      }
    }

    if (state.tick % 6 === 0) {
      const left = byId<HTMLCanvasElement>('hudPortraitLeft');
      const right = byId<HTMLCanvasElement>('hudPortraitRight');
      const leftPortrait: PortraitId = state.mode === 'defense' ? 'jang' : 'chun';
      if (left) drawPixelPortrait(left, leftPortrait, state.tick);
      if (right) {
        const jang = state.units.find((u) => u.isJang && u.phase2 && u.team === 'enemy');
        drawPixelPortrait(right, jang ? 'jang_rage' : state.stage.bossPortrait, state.tick);
      }
    }
  }

  private updateMorale(battle: Battle | null): void {
    const box = byId('moraleBox');
    const bar = byId('moraleBar');
    const value = byId('moraleValue');
    const state = battle?.state;
    if (!box || !bar || !value) return;
    if (!state) {
      bar.style.width = '50%';
      value.textContent = String(MORALE_TUNING.initial);
      box.classList.remove('high', 'low', 'crisis');
      return;
    }
    bar.style.width = `${Math.max(0, Math.min(100, state.morale))}%`;
    value.textContent = String(Math.round(state.morale));
    box.classList.toggle('high', state.morale >= MORALE_TUNING.highThreshold);
    box.classList.toggle('low', state.morale <= MORALE_TUNING.lowThreshold);
    box.classList.toggle('crisis', state.moraleCrisis);
    box.title = state.moraleCrisis
      ? `军心动摇：${Math.ceil(state.moraleCrisisTimer)} 秒内夺回中场要害或发动技能`
      : `电台士气 ${Math.round(state.morale)} / 100 · ≥75 全军振奋，≤25 军心动摇`;
  }

  private updateTroopCapacity(battle: Battle | null): void {
    const box = byId('troopBox');
    const text = byId('troopText');
    if (!box || !text) return;
    const count = battle?.playerFieldCount() ?? 0;
    text.textContent = `${count}/${DEPLOY_TUNING.maxPlayerField}`;
    box.classList.toggle('warn', count >= DEPLOY_TUNING.capacityWarnAt);
    box.classList.toggle('full', count >= DEPLOY_TUNING.maxPlayerField);
  }

  private updateLanePicker(battle: Battle | null): void {
    if (!this.lanePicker) return;
    const lane = battle?.state.deployLane ?? 'auto';
    for (const button of Array.from(this.lanePicker.querySelectorAll('button'))) {
      const selected = button.dataset.lane === lane;
      button.setAttribute('aria-pressed', String(selected));
      button.disabled = !battle;
    }
  }

  private updateDefenseStrip(battle: Battle | null): void {
    const strip = byId('defenseStrip');
    const text = byId('barricadeText');
    const counter = byId('counterWindowText');
    const repair = byId<HTMLButtonElement>('repairBtn');
    const state = battle?.state;
    if (!strip || !text || !counter || !repair) return;
    const barricade = state?.barricade;
    strip.classList.toggle('hidden', !barricade);
    if (!state || !barricade) return;
    const ratio = Math.ceil((barricade.hp / Math.max(1, barricade.maxHp)) * 100);
    text.textContent = barricade.broken ? '路障 已破' : `路障 ${ratio}%`;
    text.className = barricade.broken || ratio < 30 ? 'owner-enemy' : ratio < 65 ? 'owner-neutral' : 'owner-player';
    repair.disabled =
      state.paused ||
      !state.running ||
      barricade.repairCd > 0 ||
      (!barricade.broken && barricade.hp >= barricade.maxHp);
    repair.textContent =
      barricade.repairCd > 0 ? `抢修 ${Math.ceil(barricade.repairCd)}s` : 'F 抢修';
    const window = state.counterWindow;
    if (!window) {
      counter.classList.add('hidden');
      return;
    }
    counter.classList.remove('hidden');
    if (window.active) {
      counter.textContent = `反攻窗口 ${Math.ceil(window.timer)}s`;
      counter.className = 'counter-active';
    } else {
      const wait = Math.max(0, Math.ceil(window.nextAt - state.stageTime));
      counter.textContent = `下次反攻 ${wait}s`;
      counter.className = 'counter-wait';
    }
  }

  toast(text: string): void {
    const box = byId('toastBox');
    if (!box) return;
    box.textContent = text;
    box.style.opacity = '1';
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      box.style.opacity = '0';
    }, 2200);
  }

  speak(side: 'left' | 'right', text: string): void {
    const el = byId(side === 'left' ? 'leftSpeechBubble' : 'rightSpeechBubble');
    if (!el) return;
    el.textContent = text;
    el.style.opacity = '1';
    window.clearTimeout(this.bubbleTimers[side]);
    this.bubbleTimers[side] = window.setTimeout(() => {
      el.style.opacity = '0';
    }, 2800);
  }

  warning(text: string): void {
    const overlay = byId('warningOverlay');
    const label = byId('warningBossText');
    if (!overlay) return;
    if (label) label.textContent = text;
    overlay.classList.remove('hidden');
    window.setTimeout(() => overlay.classList.add('hidden'), 2400);
  }

  setMonitor(label: string, code: string): void {
    const monitorLabel = byId('monitorLabel');
    if (monitorLabel) monitorLabel.textContent = label;
    const monitorCode = byId('monitorCode');
    if (monitorCode) monitorCode.textContent = code;
  }
}
