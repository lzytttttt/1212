import { CURB_Y, WORLD_W } from '../art/constants';
import { getPalette } from '../art/palettes';
import type { FloatTextKind, GameState } from '../engine/types';

/** 画布内的动态文字统一抽取为只读文本帧，交由高清叠加层绘制 */

export interface FloatTextCommand {
  x: number;
  y: number;
  text: string;
  color: string;
  kind: FloatTextKind;
  alpha: number;
}

export interface CutInTextCommand {
  side: 'left' | 'right';
  x: number;
  y: number;
  width: number;
  height: number;
  textX: number;
  titleY: number;
  textY: number;
  title: string;
  text: string;
  titleColor: string;
  alpha: number;
}

export interface BannerTextCommand {
  text: string;
  alpha: number;
}

export interface SubtitleTextCommand {
  text: string;
  alpha: number;
}

export interface StreetTextCommand {
  x: number;
  y: number;
  text: string;
  color: string;
  alpha: number;
}

export interface TextFrame {
  floats: FloatTextCommand[];
  cutIn: CutInTextCommand | null;
  banner: BannerTextCommand | null;
  subtitle: SubtitleTextCommand | null;
  street: StreetTextCommand | null;
}

export function collectTextFrame(state: GameState | null): TextFrame | null {
  if (!state) return null;

  const floats: FloatTextCommand[] = state.floatTexts.map((text) => ({
    x: text.x,
    y: text.y,
    text: text.text,
    color: text.color,
    kind: text.kind,
    alpha: Math.max(0, Math.min(1, text.life / Math.max(0.01, text.maxLife)))
  }));

  let cutIn: CutInTextCommand | null = null;
  const cut = state.director.cutIn;
  if (cut) {
    const progress = Math.min(1, (cut.maxTimer - cut.timer) * 7);
    const width = 196;
    const height = 44;
    const y = 74;
    const x = cut.side === 'left' ? -width + progress * width : WORLD_W - progress * width;
    cutIn = {
      side: cut.side,
      x,
      y,
      width,
      height,
      textX: x + (cut.phone ? 64 : 46),
      titleY: y + 16,
      textY: y + 32,
      title: cut.title,
      text: cut.text,
      titleColor: cut.side === 'left' ? '#99c7ad' : '#d69789',
      alpha: Math.min(1, progress * 2.2)
    };
  }

  const banner =
    state.buffs.banner > 0
      ? { text: '★ 忠！诚！ ★', alpha: Math.min(1, state.buffs.banner) }
      : null;

  const cinema = state.director.cinema;
  const subtitle =
    cinema.timer > 0 && cinema.letterbox >= 10 && cinema.charCount > 0
      ? {
          text: cinema.text.slice(0, Math.floor(cinema.charCount)),
          alpha: 1
        }
      : null;

  let street: StreetTextCommand | null = null;
  if (state.ministerX > -15 && state.ministerX < WORLD_W + 15) {
    street = {
      x: Math.max(58, Math.min(WORLD_W - 58, state.ministerX + 2)),
      y: CURB_Y - 19,
      text: '卢部长：先去美军司令部！',
      color: getPalette(state.stage.paletteIndex).lamp,
      alpha: 1
    };
  }

  return { floats, cutIn, banner, subtitle, street };
}
