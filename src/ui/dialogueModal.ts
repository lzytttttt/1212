import { drawPixelPortrait } from '../art/portraitPainter';
import type { SoundSynth } from '../audio/synth';
import type { DialogueLine } from '../data/schemas';
import { voicePitchFor } from '../data/voice';

/** 开场剧情对话弹窗（v0.4：打字机、角色声纹与 Space / Enter 推进；作为无过场关卡的兜底） */
export class DialogueModal {
  private readonly modal: HTMLElement | null;
  private lines: readonly DialogueLine[] = [];
  private index = 0;
  private onDone: (() => void) | null = null;
  private typing = false;
  private fullText = '';
  private visibleChars = 0;
  private voicedChars = 0;
  private typeTimer: number | null = null;

  constructor(private readonly synth?: SoundSynth) {
    this.modal = document.getElementById('dialogueModal');
    document.getElementById('nextDialogueBtn')?.addEventListener('click', (event) => {
      event.stopPropagation();
      this.handleAdvance();
    });
    document.getElementById('skipDialogueBtn')?.addEventListener('click', (event) => {
      event.stopPropagation();
      this.close();
    });
    this.modal?.addEventListener('click', (event) => {
      if ((event.target as HTMLElement | null)?.closest('button')) return;
      this.handleAdvance();
    });
    window.addEventListener('keydown', (event) => {
      if (!this.isOpen) return;
      if (event.key !== ' ' && event.key !== 'Enter') return;
      event.preventDefault();
      if (event.repeat) return;
      this.handleAdvance();
    });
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

  private handleAdvance(): void {
    if (!this.isOpen) return;
    if (this.typing) {
      this.finishTyping();
      return;
    }
    this.step();
  }

  private step(): void {
    this.index++;
    if (this.index >= this.lines.length) {
      this.close();
      return;
    }
    this.render();
  }

  private stopTyping(): void {
    if (this.typeTimer !== null) {
      window.clearInterval(this.typeTimer);
      this.typeTimer = null;
    }
    this.typing = false;
  }

  private finishTyping(): void {
    this.stopTyping();
    this.visibleChars = this.fullText.length;
    const text = document.getElementById('dialogueText');
    if (text) text.textContent = this.fullText;
  }

  private startTyping(text: string, pitchHz: number): void {
    this.stopTyping();
    this.fullText = text;
    this.visibleChars = 0;
    this.voicedChars = 0;
    this.typing = true;
    const textEl = document.getElementById('dialogueText');
    if (textEl) textEl.textContent = '';
    this.typeTimer = window.setInterval(() => {
      this.visibleChars = Math.min(this.fullText.length, this.visibleChars + 1);
      const ch = this.fullText[this.visibleChars - 1] ?? '';
      if (ch && !/[，。！？、；：,.!?;:（）()《》【】…—·"'“”‘’\s]/u.test(ch)) {
        this.voicedChars++;
        if (this.voicedChars % 2 === 0) this.synth?.playVoiceBlip(pitchHz);
      }
      if (textEl) textEl.textContent = this.fullText.slice(0, this.visibleChars);
      if (this.visibleChars >= this.fullText.length) this.stopTyping();
    }, 34);
  }

  private render(): void {
    const line = this.lines[this.index];
    if (!line) return;
    const speaker = document.getElementById('speakerName');
    if (speaker) speaker.textContent = line.speaker;
    const tag = document.getElementById('dialogueStageTag');
    if (tag) tag.textContent = line.tag;
    const portrait = document.getElementById('portraitCanvas') as HTMLCanvasElement | null;
    if (portrait) drawPixelPortrait(portrait, line.portrait, 0);
    this.startTyping(line.text, voicePitchFor(line.portrait, line.speaker));
  }

  close(runCallback = true): void {
    this.stopTyping();
    this.modal?.classList.add('hidden');
    const callback = this.onDone;
    this.onDone = null;
    if (runCallback && callback) callback();
  }
}
