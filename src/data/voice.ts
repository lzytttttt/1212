import type { PortraitId } from '../art/portraitPainter';

/**
 * v0.4 角色说话声纹音高表（docs/v0.4/01-cutscene-engine-architecture.md §五）。
 * 纯数据：engine/cutscene.ts 只读取音高并产出 voice 事件，由 main 交给 SoundSynth。
 */
export const VOICE_PITCH: Record<PortraitId, number> = {
  chun: 165,
  roh: 230,
  heo: 205,
  jeong: 190,
  kim_jg: 220,
  jbj: 185,
  kim_or: 215,
  jang: 210,
  jang_rage: 260
};

/** 电台 / 播音员 / 旁白等无立绘说话者的默认音高 */
export const NARRATOR_PITCH = 300;
export const RADIO_PITCH = 340;

export function voicePitchFor(portrait?: string, speaker?: string): number {
  if (portrait && portrait in VOICE_PITCH) {
    return VOICE_PITCH[portrait as PortraitId];
  }
  if (speaker && /(实况|广播|电台|播音|号外|旁白)/.test(speaker)) {
    return RADIO_PITCH;
  }
  return NARRATOR_PITCH;
}
