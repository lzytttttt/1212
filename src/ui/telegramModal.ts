import type { GameState } from '../engine/types';

/** 顶部二选一「急电抉择」电报条：不强制暂停战斗，10 秒倒计时 */
export class TelegramModal {
  private readonly bar: HTMLElement | null;
  private readonly title: HTMLElement | null;
  private readonly text: HTMLElement | null;
  private readonly cd: HTMLElement | null;
  private readonly choices: HTMLElement | null;
  private readonly vignette: HTMLElement | null;
  private currentId = '';
  private readonly onChoose: (choice: 'A' | 'B') => void;

  constructor(onChoose: (choice: 'A' | 'B') => void) {
    this.onChoose = onChoose;
    this.bar = document.getElementById('telegramBar');
    this.title = document.getElementById('tgTitle');
    this.text = document.getElementById('tgText');
    this.cd = document.getElementById('tgCd');
    this.choices = document.getElementById('tgChoices');
    this.vignette = document.getElementById('telegramVignette');

  }

  update(state: GameState | null): void {
    const telegram = state?.telegram ?? null;
    if (!this.bar) return;
    if (!telegram) {
      this.bar.classList.add('hidden');
      this.bar.classList.remove('tutorial');
      this.vignette?.classList.add('hidden');
      this.currentId = '';
      return;
    }
    this.bar.classList.remove('hidden');
    this.bar.classList.toggle('tutorial', Boolean(state?.telegramTutorialActive));
    this.vignette?.classList.toggle('hidden', !state?.telegramTutorialActive);
    if (this.currentId !== telegram.def.id) {
      this.currentId = telegram.def.id;
      if (this.title) this.title.textContent = `《${telegram.def.title}》`;
      if (this.text) this.text.textContent = telegram.def.text;
      if (this.choices) {
        this.choices.textContent = '';
        for (const choice of telegram.def.choices) {
          const button = document.createElement('button');
          button.className = 'tg-choice';
          button.textContent = `[${choice.key}] ${choice.label}`;
          button.addEventListener('click', () => this.onChoose(choice.key));
          this.choices.append(button);
        }
      }
    }
    if (this.cd) this.cd.textContent = `${Math.max(0, Math.ceil(telegram.timer))}s`;
  }

}
