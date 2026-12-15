import { CURB_Y, WORLD_W } from '../art/constants';
import { getPalette } from '../art/palettes';
import type { FloatTextKind, GameState } from '../engine/types';
import type { CutsceneSnapshot } from '../engine/cutscene';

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

export interface TitleCardTextCommand {
  timestamp: string;
  location: string;
  subtitle: string;
  typedTimestamp: string;
  typedLocation: string;
  typedSubtitle: string;
  cursorOn: boolean;
  alpha: number;
}

export interface PhoneDialogueTextCommand {
  side: 'left' | 'right';
  speaker: string;
  tag: string;
  visibleText: string;
  promptVisible: boolean;
  promptAlpha: number;
  alpha: number;
  speakerColor: string;
  compact: boolean;
  touchUi: boolean;
}

export interface CutsceneCaptionTextCommand {
  speaker?: string;
  visibleText: string;
  alpha: number;
}

export interface TextFrame {
  floats: FloatTextCommand[];
  cutIn: CutInTextCommand | null;
  banner: BannerTextCommand | null;
  subtitle: SubtitleTextCommand | null;
  street: StreetTextCommand | null;
  /** v0.4 过场章节卡通道 */
  titleCard?: TitleCardTextCommand | null;
  /** v0.4 双人电话对峙通道 */
  phoneDialogue?: PhoneDialogueTextCommand | null;
  /** v0.4 电影底部字幕通道 */
  caption?: CutsceneCaptionTextCommand | null;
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

  return { floats, cutIn, banner, subtitle, street, titleCard: null, phoneDialogue: null, caption: null };
}

/** v0.4：把只读过场快照映射为高清文本层命令（保持低分画布只画像素、叠加层只画文字） */
export function collectCutsceneTextFrame(
  snapshot: CutsceneSnapshot | null,
  compactPhone = false,
  touchUi = false
): TextFrame | null {
  if (!snapshot) return null;
  const textFade = Math.max(0, Math.min(1, 1 - snapshot.fadeAlpha));
  const titleCard: TitleCardTextCommand | null = snapshot.titleCard
    ? {
        timestamp: snapshot.titleCard.timestamp,
        location: snapshot.titleCard.location,
        subtitle: snapshot.titleCard.subtitle,
        typedTimestamp: snapshot.titleCard.typedTimestamp,
        typedLocation: snapshot.titleCard.typedLocation,
        typedSubtitle: snapshot.titleCard.typedSubtitle,
        cursorOn: snapshot.titleCard.cursorOn,
        alpha: snapshot.titleCard.alpha
      }
    : null;

  const phoneDialogue: PhoneDialogueTextCommand | null = snapshot.phoneDuel
    ? {
        side: snapshot.phoneDuel.activeSide,
        speaker: snapshot.phoneDuel.speaker,
        tag: snapshot.phoneDuel.tag,
        visibleText: snapshot.phoneDuel.visibleText,
        promptVisible: snapshot.phoneDuel.promptVisible,
        promptAlpha: Math.floor(snapshot.time * 2.5) % 2 === 0 ? 1 : 0.45,
        alpha: textFade,
        speakerColor: snapshot.phoneDuel.activeSide === 'left' ? '#a3c9b3' : '#d69287',
        compact: compactPhone,
        touchUi
      }
    : null;

  const caption: CutsceneCaptionTextCommand | null = snapshot.caption
    ? {
        speaker: snapshot.caption.speaker,
        visibleText: snapshot.caption.visibleText,
        alpha: textFade
      }
    : null;

  return {
    floats: [],
    cutIn: null,
    banner: null,
    subtitle: null,
    street: null,
    titleCard,
    phoneDialogue,
    caption
  };
}
