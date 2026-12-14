import { ART_INK } from './constants';

/**
 * 城景静态招牌的「离屏二值化点阵烘焙」（docs/v0.2/02 §策略 B）。
 * 先以 3 倍尺寸渲染系统字体，再按 3×3 覆盖率硬阈值降采样为纯色像素，
 * 让招牌文字与 pixelPen 绘制的建筑彻底同源，不产生任何半透明灰边。
 */

const SS = 3;
const CACHE = new Map<string, HTMLCanvasElement>();
const DEFAULT_FAMILY = '"Malgun Gothic", "Noto Sans CJK KR", "Microsoft YaHei", sans-serif';
const PAD = 2;

export interface CrispTextOptions {
  fontPx?: number;
  align?: 'left' | 'center';
  family?: string;
  weight?: string;
  alphaThreshold?: number;
  /** 可选硬阴影（右下 1px 墨线），默认关闭 */
  shadow?: boolean;
}

interface Glyph {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
}

function buildGlyph(text: string, color: string, options: Required<Omit<CrispTextOptions, 'shadow'>>): Glyph {
  const font = `${options.weight} ${options.fontPx * SS}px ${options.family}`;
  const probe = document.createElement('canvas').getContext('2d');
  if (!probe) {
    return { canvas: document.createElement('canvas'), width: 0, height: 0 };
  }
  probe.font = font;
  const measured = probe.measureText(text);
  const width = Math.max(1, Math.ceil(measured.width / SS) + PAD * 2);
  const height = options.fontPx + PAD * 2;

  const source = document.createElement('canvas');
  source.width = width * SS;
  source.height = height * SS;
  const sctx = source.getContext('2d', { willReadFrequently: true });
  if (!sctx) return { canvas: source, width, height };
  sctx.imageSmoothingEnabled = false;
  sctx.font = font;
  sctx.textAlign = 'center';
  sctx.textBaseline = 'middle';
  sctx.fillStyle = '#ffffff';
  sctx.fillText(text, source.width / 2, source.height / 2 + 1);

  const sourceData = sctx.getImageData(0, 0, source.width, source.height).data;
  const target = document.createElement('canvas');
  target.width = width;
  target.height = height;
  const tctx = target.getContext('2d');
  if (!tctx) return { canvas: target, width, height };
  const image = tctx.createImageData(width, height);
  const out = image.data;
  const r = parseInt(color.slice(1, 3), 16);
  const g = parseInt(color.slice(3, 5), 16);
  const b = parseInt(color.slice(5, 7), 16);
  const threshold = options.alphaThreshold;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let coverage = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const px = x * SS + sx;
          const py = y * SS + sy;
          if (px >= source.width || py >= source.height) continue;
          coverage += sourceData[(py * source.width + px) * 4 + 3] / 255;
        }
      }
      const ratio = coverage / (SS * SS);
      const index = (y * width + x) * 4;
      if (ratio * 255 >= threshold) {
        out[index] = r;
        out[index + 1] = g;
        out[index + 2] = b;
        out[index + 3] = 255;
      }
    }
  }

  tctx.putImageData(image, 0, 0);
  return { canvas: target, width, height };
}

function glyphFor(text: string, color: string, options: Required<Omit<CrispTextOptions, 'shadow'>>): Glyph {
  const key = [
    text,
    color,
    options.fontPx,
    options.align,
    options.family,
    options.weight,
    options.alphaThreshold
  ].join('|');
  const cached = CACHE.get(key);
  if (cached) return { canvas: cached, width: cached.width, height: cached.height };
  const glyph = buildGlyph(text, color, options);
  CACHE.set(key, glyph.canvas);
  return glyph;
}

/**
 * 将文字以整数坐标贴回 540×230 像素画布。
 * @returns 实际绘制的矩形（逻辑像素），便于美术验收时定位
 */
export function drawCrispPixelText(
  target: CanvasRenderingContext2D,
  text: string,
  x: number,
  topY: number,
  color: string,
  options: CrispTextOptions = {}
): { x: number; y: number; w: number; h: number } {
  const resolved = {
    fontPx: options.fontPx ?? 9,
    align: options.align ?? 'center',
    family: options.family ?? DEFAULT_FAMILY,
    weight: options.weight ?? 'bold',
    alphaThreshold: options.alphaThreshold ?? 108
  };
  const glyph = glyphFor(text, color, resolved);
  if (glyph.width <= 0) return { x: Math.round(x), y: Math.round(topY), w: 0, h: 0 };
  const drawX = Math.round(resolved.align === 'center' ? x - glyph.width / 2 : x);
  const drawY = Math.round(topY);
  if (options.shadow) {
    const shadow = glyphFor(text, ART_INK.sprite, resolved);
    target.drawImage(shadow.canvas, drawX + 1, drawY + 1);
  }
  target.drawImage(glyph.canvas, drawX, drawY);
  return { x: drawX, y: drawY, w: glyph.width, h: glyph.height };
}

