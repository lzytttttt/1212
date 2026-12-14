import { drawPixelPortrait } from '../art/portraitPainter';
import type { DialogueLine } from '../data/schemas';

/** 开场剧情对话弹窗 */
export class DialogueModal {
  private readonly modal: HTMLElement | null;
  private lines: readonly DialogueLine[] = [];
  private index = 0;
  private onDone: (() => void) | null = null;

  constructor() {
    this.modal = document.getElementById('dialogueModal');
    document.getElementById('nextDialogueBtn')?.addEventListener('click', () => this.step());
    document.getElementById('skipDialogueBtn')?.addEventListener('click', () => this.close());
  }

  get isOpen(): boolean {
    return this.modal ? !this.modal.classList.contains('hidden') : false;
  }

  open(lines: readonly DialogueLine[], onDone: () => void): void {
    this.lines = lines;
    this.index = 0;
    this.onDone = onDone;
    this.modal?.classList.remove('hidden');
    this.render();
  }

  private step(): void {
    this.index++;
    if (this.index >= this.lines.length) {
      this.close();
      return;
    }
    this.render();
  }

  private render(): void {
    const line = this.lines[this.index];
    if (!line) return;
    const speaker = document.getElementById('speakerName');
    if (speaker) speaker.textContent = line.speaker;
    const tag = document.getElementById('dialogueStageTag');
    if (tag) tag.textContent = line.tag;
    const text = document.getElementById('dialogueText');
    if (text) text.textContent = line.text;
    const portrait = document.getElementById('portraitCanvas') as HTMLCanvasElement | null;
    if (portrait) drawPixelPortrait(portrait, line.portrait, 0);
  }

  close(): void {
    this.modal?.classList.add('hidden');
    const callback = this.onDone;
    this.onDone = null;
    if (callback) callback();
  }
}
