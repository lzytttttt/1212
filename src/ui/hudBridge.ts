import { drawSkillIcon, drawUnitIcon } from '../art/spritePainter';
import { drawPixelPortrait, type PortraitId } from '../art/portraitPainter';
import type { Roster } from '../data/units';
import type { SkillId, StageDef } from '../data/schemas';
import type { Battle } from '../engine/world';
import { unitCost } from '../engine/world';

export interface HudHandlers {
  onDeploy: (unitId: string) => void;
  onCast: (skillId: SkillId) => void;
}

interface UnitCard {
  button: HTMLButtonElement;
  cost: HTMLElement;
  cooldown: HTMLElement;
  canvas: HTMLCanvasElement;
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

function byId<T extends HTMLElement>(id: string): T | null {
  return document.getElementById(id) as T | null;
}

/** 轻量状态订阅：节流同步资源、血条、冷却、对话气泡与头像（不重渲染画布） */
export class HudBridge {
  private readonly unitGrid: HTMLElement | null;
  private readonly skillGrid: HTMLElement | null;
  private readonly unitCards = new Map<string, UnitCard>();
  private readonly skillCards = new Map<SkillId, SkillCard>();
  private toastTimer = 0;
  private bubbleTimers: Record<'left' | 'right', number> = { left: 0, right: 0 };

  constructor(private readonly handlers: HudHandlers) {
    this.unitGrid = byId('unitGrid');
    this.skillGrid = byId('skillGrid');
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
        button.append(kbd, canvas, name, em, desc, cooldown);
        button.addEventListener('click', () => this.handlers.onDeploy(unitId));
        this.unitGrid?.append(button);
        drawUnitIcon(canvas, def.spriteKey, def.isTank === true, def.isMortar === true || def.traits?.mortarArc === true);
        this.unitCards.set(unitId, { button, cost, cooldown, canvas });
      });
    }

    if (this.skillGrid) {
      this.skillGrid.textContent = '';
      for (const skill of roster.skills) {
        const button = document.createElement('button');
        button.className = 'control-card skill-card';
        button.setAttribute('aria-label', `发动技能${skill.name}`);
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
    if (resourceText) resourceText.textContent = state ? String(Math.floor(state.resource)) : '155';
    const incomeText = byId('incomeText');
    if (state && incomeText) {
      const inc = Math.round(
        (14 * state.bonus.incomeMult +
          (state.captureOwner === 'player' ? state.stage.objective.incomeBonus : 0)) *
          state.incomePenaltyMult
      );
      incomeText.textContent = `(+${inc}/s)`;
    }

    const playerBar = byId('playerBaseBar');
    if (state && playerBar) {
      (playerBar as HTMLElement).style.width = `${Math.max(0, (state.playerBase.hp / state.playerBase.maxHp) * 100)}%`;
    }
    const enemyBar = byId('enemyBaseBar');
    if (state && enemyBar) {
      (enemyBar as HTMLElement).style.width = `${Math.max(0, (state.enemyBase.hp / state.enemyBase.maxHp) * 100)}%`;
    }

    if (state) {
      const captureBar = byId('captureBar');
      if (captureBar) captureBar.style.width = `${((state.captureVal + 100) / 200) * 100}%`;
      const owner = byId('captureOwnerText');
      if (owner) {
        if (state.captureOwner === 'player') {
          owner.textContent = `我军掌控 (+${state.stage.objective.incomeBonus}/s)`;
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

    const stanceBtn = byId<HTMLButtonElement>('stanceBtn');
    if (stanceBtn && state) stanceBtn.textContent = `姿态: ${STANCE_LABEL[state.stance] ?? '全军冲锋'}`;
    const speedBtn = byId<HTMLButtonElement>('speedBtn');
    if (speedBtn && state) speedBtn.textContent = `${state.speedMult}x`;
    const pauseBtn = byId<HTMLButtonElement>('pauseBtn');
    if (pauseBtn && state) pauseBtn.textContent = state.paused ? '继续' : '暂停';

    const holdClock = byId('holdClock');
    const holdText = byId('holdClockText');
    if (holdClock && holdText) {
      const defend = state?.stage.mode === 'defend';
      holdClock.classList.toggle('hidden', !defend);
      if (defend && state) {
        const remain = Math.max(0, (state.stage.surviveSeconds ?? 0) - state.stageTime);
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

    for (const unitId of battle.roster.playerOrder) {
      const card = this.unitCards.get(unitId);
      const def = battle.roster.playerUnits[unitId];
      if (!card || !def) continue;
      const cost = unitCost(def, state.bonus);
      card.cost.textContent = String(cost);
      const cd = state.unitCooldowns[unitId] ?? 0;
      const maxCd = (def.cooldown ?? 1) * state.bonus.cdMult;
      card.cooldown.style.width = cd > 0 ? `${Math.min(100, (cd / Math.max(0.01, maxCd)) * 100)}%` : '0%';
      const maxActiveReached =
        def.maxActive !== undefined &&
        state.units.filter((u) => u.team === 'player' && u.def.id === def.id).length >= def.maxActive;
      card.button.disabled =
        !state.running || state.paused || state.resource < cost || cd > 0 || maxActiveReached;
    }

    for (const skill of battle.skills) {
      const card = this.skillCards.get(skill.id);
      if (!card) continue;
      const cd = state.skillCooldowns[skill.id];
      const overlay = card.cooldown;
      if (cd > 0) {
        overlay.classList.remove('hidden');
        overlay.textContent = `${Math.ceil(cd)}s`;
        card.button.disabled = true;
      } else {
        overlay.classList.add('hidden');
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

  toast(text: string): void {
    const box = byId('toastBox');
    if (!box) return;
    box.textContent = text;
    box.style.opacity = '1';
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      box.style.opacity = '0';
    }, 2000);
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
