import { WORLD_H, WORLD_W } from '../art/constants';
import type { FloatTextKind } from '../engine/types';
import type { TextFrame } from './textFrame';

/**
 * 高清像素文本叠加层（docs/v0.2/02 §策略 A）。
 * 逻辑坐标仍来自 540×230 引擎，但文字按设备像素原生分辨率渲染，
 * 彻底避开「低分辨率画布 fillText + 最近邻放大」造成的灰边毛刺。
 */

const FONT_STACK = '"Noto Sans SC", "Microsoft YaHei", "Malgun Gothic", sans-serif';
const MONO_STACK = 'ui-monospace, Consolas, "Liberation Mono", monospace';
const INK = '#26323c';

interface TextStyle {
  size: number;
  weight: string;
  outline: boolean;
  mono?: boolean;
}

const FLOAT_STYLE: Record<FloatTextKind, TextStyle> = {
  normal: { size: 10, weight: '700', outline: false },
  mitigated: { size: 9, weight: '700', outline: false },
  emphasis: { size: 11, weight: '800', outline: true },
  crit: { size: 12, weight: '900', outline: true },
  heal: { size: 11, weight: '800', outline: false }
};

export class TextOverlay {
  private readonly ctx: CanvasRenderingContext2D;
  private scaleX = 1;
  private scaleY = 1;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const context = canvas.getContext('2d');
    if (!context) throw new Error('text overlay context unavailable');
    this.ctx = context;
    this.resize();
  }

  resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const dpr = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
    const width = Math.max(1, Math.round(rect.width * dpr));
    const height = Math.max(1, Math.round(rect.height * dpr));
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
    this.scaleX = width / WORLD_W;
    this.scaleY = height / WORLD_H;
  }

  render(frame: TextFrame | null): void {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    if (!frame || this.scaleX <= 0) return;
    ctx.imageSmoothingEnabled = false;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';

    for (const float of frame.floats) {
      this.drawText(float.text, float.x, float.y, float.color, FLOAT_STYLE[float.kind], {
        align: 'center',
        alpha: float.alpha
      });
    }

    if (frame.cutIn) {
      const cut = frame.cutIn;
      ctx.save();
      ctx.beginPath();
      ctx.rect(
        Math.round(cut.x * this.scaleX),
        Math.round(cut.y * this.scaleY),
        Math.round(cut.width * this.scaleX),
        Math.round(cut.height * this.scaleY)
      );
      ctx.clip();
      this.drawText(
        cut.title,
        cut.textX,
        cut.titleY,
        cut.titleColor,
        { size: 10, weight: '800', outline: false },
        { align: 'left', alpha: cut.alpha }
      );
      this.drawText(
        cut.text,
        cut.textX,
        cut.textY + 1,
        '#f2eddc',
        { size: 12, weight: '900', outline: false },
        { align: 'left', alpha: cut.alpha }
      );
      ctx.restore();
    }

    if (frame.banner) {
      this.drawText(
        frame.banner.text,
        WORLD_W / 2,
        77,
        '#f0c989',
        { size: 12, weight: '900', outline: true },
        { align: 'center', alpha: frame.banner.alpha }
      );
    }

    if (frame.subtitle) {
      this.drawText(
        frame.subtitle.text,
        WORLD_W / 2,
        WORLD_H - 4,
        '#f0c989',
        { size: 11, weight: '800', outline: false },
        { align: 'center', alpha: frame.subtitle.alpha }
      );
    }

    if (frame.street) {
      this.drawText(
        frame.street.text,
        frame.street.x,
        frame.street.y,
        frame.street.color,
        { size: 10, weight: '800', outline: false },
        { align: 'center', alpha: frame.street.alpha }
      );
    }

    if (frame.titleCard) {
      this.drawTitleCard(frame.titleCard);
    }

    if (frame.phoneDialogue) {
      this.drawPhoneDialogue(frame.phoneDialogue);
    }

    if (frame.caption) {
      const cap = frame.caption;
      const text = cap.speaker ? `${cap.speaker} · ${cap.visibleText}` : cap.visibleText;
      this.drawText(text, WORLD_W / 2, 207, '#f2eddc', { size: 11, weight: '700', outline: false }, {
        align: 'center',
        alpha: cap.alpha
      });
    }
  }

  private drawTitleCard(card: NonNullable<TextFrame['titleCard']>): void {
    const alpha = card.alpha;
    const hasLoc = card.typedLocation.length > 0;
    const hasSub = card.typedSubtitle.length > 0;
    const ts = card.typedTimestamp + (!hasLoc && card.cursorOn ? '█' : '');
    const loc = card.typedLocation + (hasLoc && !hasSub && card.cursorOn ? '█' : '');
    const sub = card.typedSubtitle + (hasSub && card.cursorOn ? '█' : '');
    this.drawText(ts, WORLD_W / 2, 104, '#f0c989', { size: 16, weight: '800', outline: false, mono: true }, {
      align: 'center',
      alpha
    });
    if (loc) {
      this.drawText(loc, WORLD_W / 2, 132, '#f8f4e6', { size: 15, weight: '800', outline: false }, {
        align: 'center',
        alpha
      });
    }
    if (sub) {
      this.drawText(sub, WORLD_W / 2, 151, '#a9b8b5', { size: 10, weight: '600', outline: false }, {
        align: 'center',
        alpha
      });
    }
  }

  private drawPhoneDialogue(phone: NonNullable<TextFrame['phoneDialogue']>): void {
    const textX = phone.compact ? 74 : 104;
    const maxW = phone.compact ? 392 : 332;
    const alpha = phone.alpha;
    this.drawText(
      phone.speaker,
      textX,
      96,
      phone.speakerColor,
      { size: 12, weight: '800', outline: false },
      { align: 'left', alpha }
    );
    this.drawText(
      phone.tag,
      textX,
      109,
      '#f0c989',
      { size: 8.5, weight: '700', outline: false },
      { align: 'left', alpha }
    );
    if (phone.visibleText) {
      const bodyStyle: TextStyle = { size: 11, weight: '700', outline: false };
      const lines = this.wrapText(phone.visibleText, maxW, bodyStyle);
      lines.slice(0, 4).forEach((line, index) => {
        this.drawText(line, textX, 127 + index * 15, '#f2eddc', bodyStyle, {
          align: 'left',
          alpha
        });
      });
    }
    if (phone.promptVisible) {
      this.drawText(
        phone.touchUi ? '[点击继续]' : '[SPACE / 点击继续]',
        textX + maxW,
        185,
        '#f0c989',
        { size: 8, weight: '700', outline: false },
        { align: 'right', alpha: alpha * phone.promptAlpha }
      );
    }
  }

  private wrapText(text: string, maxWidthWorld: number, style: TextStyle): string[] {
    const ctx = this.ctx;
    const fontPx = Math.max(8, Math.round(style.size * this.scaleX));
    ctx.font = `${style.weight} ${fontPx}px ${style.mono ? MONO_STACK : FONT_STACK}`;
    const maxWidthPx = maxWidthWorld * this.scaleX;
    const lines: string[] = [];
    let line = '';
    for (const ch of text) {
      if (ch === '\n') {
        lines.push(line);
        line = '';
        continue;
      }
      const test = line + ch;
      if (line && ctx.measureText(test).width > maxWidthPx) {
        lines.push(line);
        line = ch;
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);
    return lines;
  }

  private drawText(
    text: string,
    x: number,
    y: number,
    color: string,
    style: TextStyle,
    options: { align: 'left' | 'center' | 'right'; alpha: number }
  ): void {
    if (!text) return;
    const ctx = this.ctx;
    const fontPx = Math.max(8, Math.round(style.size * this.scaleX));
    const weight = style.weight;
    ctx.font = `${weight} ${fontPx}px ${style.mono ? MONO_STACK : FONT_STACK}`;
    ctx.globalAlpha = Math.max(0, Math.min(1, options.alpha));

    const measured = ctx.measureText(text).width;
    const px = Math.round(x * this.scaleX);
    const drawX =
      options.align === 'center'
        ? Math.round(px - measured / 2)
        : options.align === 'right'
          ? Math.round(px - measured)
          : px;
    const drawY = Math.round(y * this.scaleY);
    const shadow = Math.max(1, Math.round(this.scaleX * 0.8));

    if (style.outline) {
      ctx.lineWidth = Math.max(2, Math.round(this.scaleX * 1.1));
      ctx.strokeStyle = INK;
      ctx.strokeText(text, drawX, drawY);
    } else {
      ctx.fillStyle = INK;
      ctx.fillText(text, drawX + shadow, drawY + shadow);
    }
    ctx.fillStyle = color;
    ctx.fillText(text, drawX, drawY);
    ctx.globalAlpha = 1;
  }
}

