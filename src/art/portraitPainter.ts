import { ART_INK } from './constants';
import { pixelPen } from './pixelPen';

export type PortraitId =
  | 'chun'
  | 'roh'
  | 'heo'
  | 'jeong'
  | 'kim_jg'
  | 'jbj'
  | 'kim_or'
  | 'jang'
  | 'jang_rage';

interface FaceSpec {
  bg: string;
  rim: string;
  coat: string;
  hair: 'bald' | 'part' | 'shades' | 'silver' | 'helmet' | 'beret' | 'crop' | 'cap';
  jaw: number;
  brow: number;
}

const FACES: Record<PortraitId, FaceSpec> = {
  chun: { bg: '#536563', rim: '#a1aaa0', coat: '#57665a', hair: 'bald', jaw: 2, brow: 1 },
  roh: { bg: '#72616a', rim: '#c09984', coat: '#63665a', hair: 'part', jaw: 0, brow: 0 },
  heo: { bg: '#485f69', rim: '#8da5a0', coat: '#3d4e5a', hair: 'shades', jaw: 1, brow: 0 },
  jeong: { bg: '#776d67', rim: '#b8aa94', coat: '#676453', hair: 'silver', jaw: -1, brow: 1 },
  kim_jg: { bg: '#50646f', rim: '#94a7a6', coat: '#475a62', hair: 'helmet', jaw: 1, brow: 2 },
  jbj: { bg: '#476670', rim: '#88a59e', coat: '#435e65', hair: 'beret', jaw: 0, brow: 2 },
  kim_or: { bg: '#615f70', rim: '#a59aa8', coat: '#475967', hair: 'crop', jaw: -1, brow: 2 },
  jang: { bg: '#79544f', rim: '#bc9277', coat: '#595d52', hair: 'cap', jaw: 2, brow: 3 },
  jang_rage: { bg: '#853f44', rim: '#d2846f', coat: '#63564c', hair: 'cap', jaw: 2, brow: 4 }
};

const facePlates = new Map<string, HTMLCanvasElement>();

/** 生成并缓存 56×56 像素头像纹理（docs/v0.1/02_ART_CONSISTENCY_BIBLE.md §6） */
export function getFacePlate(who: PortraitId, tick = 0): HTMLCanvasElement {
  const glint = who === 'chun' && Math.floor(tick / 18) % 3 === 0 ? 1 : 0;
  const key = `${who}-${glint}`;

  const size = 56;
  if (!facePlates.has(key)) {
    const tex = document.createElement('canvas');
    tex.width = size;
    tex.height = size;
    const c = tex.getContext('2d')!;
    c.imageSmoothingEnabled = false;
    const { rect: R, line: L, poly: P } = pixelPen(c);
    const f = FACES[who] ?? FACES.chun;
    const h = f.hair;
    const ink = ART_INK.portrait;
    const skin = who === 'jang_rage' ? '#db9275' : '#dfa987';
    const light = '#f3c6a0';
    const shade = '#b67e6d';
    const deep = '#865f5e';
    const j = f.jaw;

    R(0, 0, 56, 56, f.bg);
    for (let y = 0; y < 56; y += 3) R(0, y, 56, 1, '#151c2726');
    for (let k = 0; k < 16; k++) L(k * 5, 0, k * 5 - 34, 55, '#bbc8af10');
    R(0, 0, 2, 56, f.rim);
    R(3, 2, 7, 1, f.rim);
    R(3, 3, 1, 5, f.rim);

    P([[0, 56], [2, 48], [10, 44], [19, 41], [21, 36], [36, 35], [38, 41], [48, 44], [55, 49], [56, 56]], ink);
    P([[2, 56], [4, 49], [17, 43], [22, 40], [37, 41], [49, 45], [54, 51], [55, 56]], f.coat);
    P([[20, 41], [25, 39], [34, 39], [38, 42], [32, 52], [29, 56], [26, 50]], '#c9b79c');
    P([[25, 42], [29, 45], [26, 49], [20, 43]], '#e0d2ba');
    P([[30, 45], [35, 41], [37, 44], [33, 49]], '#acaa99');
    P([[28, 45], [31, 45], [32, 47], [30, 49], [32, 56], [27, 56], [28, 49], [27, 47]], ink);
    P([[5, 48], [19, 41], [17, 47], [23, 48], [22, 50], [28, 56], [3, 56]], f.coat);
    L(18, 44, 14, 47, '#95a08a');
    L(16, 49, 25, 55, '#95a08a');
    L(38, 45, 41, 49, '#93a18b');
    R(5, 47, 8, 2, h === 'shades' ? '#63757b' : '#d9ba7f');
    R(42, 46, 7, 2, h === 'shades' ? '#63757b' : '#d9ba7f');
    if (h !== 'shades') {
      R(39, 51, 3, 2, '#a7685d');
      R(42, 51, 3, 2, '#d4b57e');
      R(45, 51, 3, 2, '#8da89c');
    }

    P([[21, 31], [34, 32], [35, 39], [32, 43], [26, 43], [21, 39]], shade);
    P([[23, 33], [35, 33], [34, 38], [27, 40], [22, 37]], deep);
    P([[17, 14], [19, 9], [25, 7], [33, 7], [39, 10], [42, 16], [42, 27], [40, 33], [36 + j, 38], [29, 40], [22, 38], [17, 33], [15, 27], [14, 20]], ink);
    P([[17, 16], [20, 10], [25, 8], [33, 8], [39, 11], [41, 17], [40, 29], [38, 33], [35 + j, 37], [29, 39], [23, 36], [19, 31], [16, 25]], skin);
    P([[17, 17], [21, 11], [26, 9], [32, 9], [34, 11], [27, 12], [23, 16], [21, 22], [18, 23]], light);
    P([[37, 12], [40, 16], [40, 27], [38, 31], [35 + j, 36], [29, 38], [23, 35], [22, 33], [28, 35], [34, 34], [37, 30], [38, 23]], shade);
    P([[19, 22], [23, 21], [26, 22], [25, 25], [21, 26]], '#cf977e');
    R(14, 22, 4, 7, shade);
    R(15, 22, 3, 3, skin);
    R(16, 25, 1, 2, deep);
    R(40, 21, 2, 6, shade);
    L(30, 23, 29, 28, '#be866e');
    R(28, 28, 5, 2, shade);
    R(31, 26, 2, 2, light);
    R(29, 30, 3, 1, '#9e6b60');

    if (h === 'bald') {
      R(17, 16, 2, 6, '#53504b');
      R(39, 15, 2, 5, '#5b514a');
      R(23, 12, 5, 2, '#f6d1a9');
      R(27, 11, 3, 1, '#f6d1a9');
    }
    if (h === 'part' || h === 'silver' || h === 'shades' || h === 'crop') {
      const hair = h === 'silver' ? '#b6b6a9' : '#3b4248';
      const edge = h === 'silver' ? '#d8d3be' : '#66706f';
      P([[15, 22], [15, 15], [18, 10], [23, 7], [31, 6], [37, 8], [41, 12], [42, 18], [39, 19], [37, 15], [34, 12], [26, 14], [23, 16], [19, 17], [18, 22]], hair);
      L(19, 12, 27, 8, edge);
      L(23, 12, 32, 9, edge);
      L(32, 9, 38, 12, edge);
      R(17, 18, 2, 6, hair);
      if (h === 'crop') {
        for (let x = 20; x < 37; x += 3) R(x, 14, 1, 2, hair);
      }
    }
    if (h === 'helmet') {
      P([[15, 18], [16, 12], [19, 8], [25, 6], [34, 6], [40, 9], [43, 15], [44, 18]], '#d6d8c7');
      R(15, 17, 29, 2, '#828d89');
      R(20, 10, 5, 1, '#faf0d6');
      R(29, 8, 4, 5, '#9c665b');
      L(40, 19, 38, 31, '#766b60');
    }
    if (h === 'beret') {
      P([[13, 16], [16, 12], [25, 7], [37, 6], [42, 8], [43, 12], [37, 16], [20, 19]], '#303b48');
      L(17, 12, 32, 7, '#6c7880');
      R(36, 9, 3, 3, '#dbb673');
    }
    if (h === 'cap') {
      P([[13, 13], [15, 9], [21, 6], [34, 5], [41, 8], [43, 12], [39, 16], [19, 17]], ink);
      P([[15, 12], [17, 10], [24, 7], [34, 7], [39, 9], [40, 12], [36, 14], [19, 15]], '#677461');
      R(19, 14, 21, 2, '#b8a478');
      P([[18, 16], [39, 15], [44, 16], [36, 19], [20, 18]], '#353d42');
      R(29, 9, 3, 3, '#e7c98a');
    }

    const b = f.brow;
    L(20, 20, 26, 20 + Math.min(2, b), ink);
    L(33, 21 + Math.min(1, b), 38, 19, ink);
    if (h === 'silver' || h === 'shades') {
      const lens = h === 'shades' ? '#354958' : '#969e97';
      R(18, 22, 10, 5, ink);
      R(31, 21, 9, 5, ink);
      R(27, 23, 4, 1, ink);
      R(19, 23, 7, 3, lens);
      R(32, 22, 6, 3, lens);
      R(20, 23, 3, 1, '#b8c4ba');
      R(33, 22, 3, 1, '#b8c4ba');
      if (h === 'silver') {
        R(23, 24, 2, 2, ink);
        R(34, 23, 2, 2, ink);
      }
    } else {
      R(21, 23, 5, 2, '#efc6a6');
      R(24, 23, 2, 2, ink);
      R(33, 22, 4, 2, '#efc6a6');
      R(34, 22, 2, 2, ink);
    }

    if (h === 'cap') {
      P([[25, 32], [29, 31], [34, 31], [35, 33], [33, 35], [27, 35]], '#7e4e4b');
      R(27, 32, 6, 1, '#eed9b7');
    } else {
      L(25, 32, 32, 32, h === 'bald' ? '#8d5e56' : '#805950');
      R(28, 33, 5, 1, '#d7937b');
      R(27, 35, 4, 1, '#e1b08c');
    }

    if (who === 'chun' && glint === 1) {
      R(24, 9, 1, 5, '#fff1c4');
      R(22, 11, 5, 1, '#fff1c4');
    }
    if (who === 'jang_rage') {
      L(38, 17, 40, 15, '#c47061');
      R(42, 11, 2, 1, '#faad79');
    }

    facePlates.set(key, tex);
  }
  return facePlates.get(key)!;
}

/* ------------------------------------------------------------------ */
/* v0.4 立绘微动画：眨眼 + 说话口型（不重画 9 张基础头像，仅覆盖锚点像素） */
/* ------------------------------------------------------------------ */

export type PixelRect = readonly [x: number, y: number, w: number, h: number];

export interface FaceAnchors {
  eyeL: PixelRect;
  eyeR: PixelRect;
  mouth: PixelRect;
  eyeCover: string;
  eyeLid: string;
  mouthInk: string;
  mouthTongue: string;
}

const ANCHORS: Record<PortraitId, FaceAnchors> = {
  chun: { eyeL: [21, 23, 5, 2], eyeR: [33, 22, 5, 2], mouth: [27, 32, 6, 3], eyeCover: '#dfa987', eyeLid: '#7c564d', mouthInk: '#6b4642', mouthTongue: '#cf8a76' },
  roh: { eyeL: [21, 23, 5, 2], eyeR: [33, 22, 5, 2], mouth: [27, 32, 6, 3], eyeCover: '#dfa987', eyeLid: '#7c564d', mouthInk: '#6b4642', mouthTongue: '#cf8a76' },
  heo: { eyeL: [19, 23, 7, 3], eyeR: [32, 22, 6, 3], mouth: [27, 32, 6, 3], eyeCover: '#354958', eyeLid: '#26323c', mouthInk: '#634843', mouthTongue: '#c98674' },
  jeong: { eyeL: [19, 23, 7, 3], eyeR: [32, 22, 6, 3], mouth: [27, 32, 6, 3], eyeCover: '#969e97', eyeLid: '#4d5b62', mouthInk: '#6a4c48', mouthTongue: '#c98a78' },
  kim_jg: { eyeL: [21, 23, 5, 2], eyeR: [33, 22, 5, 2], mouth: [27, 32, 6, 3], eyeCover: '#dfa987', eyeLid: '#7c564d', mouthInk: '#6b4642', mouthTongue: '#cf8a76' },
  jbj: { eyeL: [21, 23, 5, 2], eyeR: [33, 22, 5, 2], mouth: [27, 32, 6, 3], eyeCover: '#dfa987', eyeLid: '#7c564d', mouthInk: '#6b4642', mouthTongue: '#cf8a76' },
  kim_or: { eyeL: [21, 23, 5, 2], eyeR: [33, 22, 5, 2], mouth: [27, 32, 6, 3], eyeCover: '#dfa987', eyeLid: '#7c564d', mouthInk: '#6b4642', mouthTongue: '#cf8a76' },
  jang: { eyeL: [21, 23, 5, 2], eyeR: [33, 22, 5, 2], mouth: [27, 32, 6, 3], eyeCover: '#dfa987', eyeLid: '#7c564d', mouthInk: '#52363a', mouthTongue: '#d18b74' },
  jang_rage: { eyeL: [21, 23, 5, 2], eyeR: [33, 22, 5, 2], mouth: [27, 32, 6, 3], eyeCover: '#db9275', eyeLid: '#7c564d', mouthInk: '#4c3034', mouthTongue: '#dc927a' }
};

export function getFaceAnchors(who: PortraitId): FaceAnchors {
  return ANCHORS[who] ?? ANCHORS.chun;
}

function hashName(name: string): number {
  let h = 2166136261;
  for (let i = 0; i < name.length; i++) {
    h ^= name.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** 每个角色 3.2 ~ 4.8 秒随机相位眨眼一次，持续 0.12 秒 */
export function isBlinking(who: PortraitId, timeSec: number): boolean {
  const h = hashName(who);
  const period = 3.2 + ((h % 1000) / 1000) * 1.6;
  const phase = (((h >>> 10) % 1000) / 1000) * period;
  const t = (((timeSec + phase) % period) + period) % period;
  return t >= period - 0.12;
}

export interface AnimatedFaceOptions {
  size?: number;
  tick?: number;
  time?: number;
  talking?: boolean;
  dim?: boolean;
}

/**
 * 绘制带眨眼 / 说话口型 / 非发言方压暗的像素头像。
 * 在 56×56 缓存基础帧上以 pixelPen 覆盖锚点像素，天然支持 56 / 40 等整数尺寸。
 */
export function drawAnimatedFace(
  ctx: CanvasRenderingContext2D,
  who: PortraitId,
  x: number,
  y: number,
  options: AnimatedFaceOptions = {}
): void {
  const size = Math.max(16, Math.round(options.size ?? 56));
  const tick = options.tick ?? 0;
  const time = options.time ?? tick / 60;
  const px = Math.round(x);
  const py = Math.round(y);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  if (options.dim) ctx.globalAlpha = 0.55;
  ctx.drawImage(getFacePlate(who, tick), px, py, size, size);
  const anchors = getFaceAnchors(who);
  const scale = size / 56;
  const { rect: R } = pixelPen(ctx);
  const map = (r: PixelRect): [number, number, number, number] => [
    px + Math.round(r[0] * scale),
    py + Math.round(r[1] * scale),
    Math.max(1, Math.round(r[2] * scale)),
    Math.max(1, Math.round(r[3] * scale))
  ];

  if (isBlinking(who, time)) {
    for (const eye of [anchors.eyeL, anchors.eyeR]) {
      const [ex, ey, ew, eh] = map(eye);
      R(ex, ey, ew, eh, anchors.eyeCover);
      const lidY = eh >= 3 ? ey + Math.floor(eh / 2) : ey;
      R(ex, lidY, ew, 1, anchors.eyeLid);
    }
  }

  if (options.talking && Math.floor(time * 10) % 2 === 0) {
    const [mx, my, mw, mh] = map(anchors.mouth);
    R(mx, my, mw, Math.max(2, mh), anchors.mouthInk);
    R(mx + 1, my + Math.max(1, mh - 2), Math.max(1, mw - 2), 1, anchors.mouthTongue);
  }
  ctx.restore();
}

/** 绘制 56×56 像素头像板（含 3px 扫描线与左上角 f.rim 边条） */
export function drawPixelPortrait(canvas: HTMLCanvasElement, who: PortraitId, tick = 0): void {
  const glint = who === 'chun' && Math.floor(tick / 18) % 3 === 0 ? 1 : 0;
  const key = `${who}-${glint}`;
  if (canvas.dataset.plate === key) return;
  const tex = getFacePlate(who, tick);
  canvas.width = 56;
  canvas.height = 56;
  const dst = canvas.getContext('2d')!;
  dst.imageSmoothingEnabled = false;
  dst.drawImage(tex, 0, 0);
  canvas.dataset.plate = key;
}
