import { ART_INK, WORLD_H, WORLD_W } from './constants';
import { getPalette } from './palettes';
import { pixelPen } from './pixelPen';

/**
 * 公路持久化战痕离屏层（540×230）。
 * 坦克履带印、炮击弹坑、落地弹壳与装甲残骸直接烙印在此画布，
 * 每 4 秒由暴雪极低透明度像素缓慢掩埋。所有绘制均走 pixelPen.rect。
 */
export class DecalLayer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private wreckCount = 0;
  private readonly maxWrecks = 4;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = WORLD_W;
    this.canvas.height = WORLD_H;
    this.ctx = this.canvas.getContext('2d')!;
    this.ctx.imageSmoothingEnabled = false;
  }

  clear(): void {
    this.ctx.clearRect(0, 0, WORLD_W, WORLD_H);
    this.wreckCount = 0;
  }

  /** 重型装甲移动时压出两道低饱和像素履带印 */
  stampTrack(x: number, y: number, big = false): void {
    const rx = Math.round(x);
    const ry = Math.round(y);
    if (ry < 188 || ry > 224) return;
    const { rect: R } = pixelPen(this.ctx);
    if (big) {
      R(rx - 2, ry - 2, 3, 1, '#202b3358');
      R(rx - 2, ry + 1, 3, 1, '#202b3358');
    } else {
      R(rx - 1, ry - 1, 2, 1, '#202b3358');
      R(rx - 1, ry + 1, 2, 1, '#202b3358');
    }
  }

  /** 迫击炮或主炮落地烙下像素焦坑、飞溅碎屑与雪面烧灼 */
  stampCrater(x: number, y: number, paletteIdx: number, big = false): void {
    const { rect: R } = pixelPen(this.ctx);
    const p = getPalette(paletteIdx);
    const rx = Math.round(x);
    const ry = Math.max(191, Math.min(220, Math.round(y)));
    R(rx - (big ? 5 : 3), ry - 1, big ? 10 : 6, 3, '#202830a8');
    R(rx - (big ? 4 : 2), ry, big ? 8 : 4, 1, '#161d24bb');
    R(rx - (big ? 3 : 2), ry - 2, big ? 6 : 4, 1, '#2b343d90');
    R(rx - (big ? 3 : 2), ry + 2, big ? 6 : 4, 1, '#2b343d90');
    R(rx - (big ? 5 : 3), ry - 3, 2, 1, p.stone);
    R(rx + (big ? 4 : 2), ry + 2, 2, 1, p.stone);
    for (let i = 0; i < (big ? 6 : 3); i++) {
      R(
        rx + Math.round((Math.random() - 0.5) * 14),
        ry + Math.round((Math.random() - 0.5) * 6),
        1,
        1,
        '#3c4650'
      );
    }
  }

  /** 步兵抛出的黄铜弹壳落地后永久定格 */
  stampShell(x: number, y: number): void {
    const { rect: R } = pixelPen(this.ctx);
    R(Math.round(x), Math.max(190, Math.min(222, Math.round(y))), 1, 1, '#d9ba7fb8');
  }

  /** 装甲载具阵亡后在公路留下像素残骸（带积雪边缘） */
  stampWreck(x: number, y: number, paletteIdx: number): void {
    if (this.wreckCount >= this.maxWrecks) return;
    this.wreckCount++;
    const { rect: R } = pixelPen(this.ctx);
    const p = getPalette(paletteIdx);
    R(x - 10, y - 1, 20, 3, '#1a232a88');
    R(x - 9, y - 6, 18, 5, ART_INK.sprite);
    R(x - 8, y - 5, 16, 3, '#4a5257');
    R(x - 5, y - 8, 9, 3, '#3c454a');
    R(x - 4, y - 8, 6, 1, p.snow);
  }

  /** 暴雪缓慢掩埋早期战痕（每 4 秒调用一次） */
  fadeWithSnow(paletteIdx: number): void {
    const { rect: R } = pixelPen(this.ctx);
    const p = getPalette(paletteIdx);
    this.ctx.save();
    this.ctx.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < 40; i++) {
      R(Math.floor(Math.random() * WORLD_W), 188 + Math.floor(Math.random() * 35), 3 + Math.floor(Math.random() * 4), 1, `${p.road}26`);
    }
    for (let i = 0; i < 24; i++) {
      R(Math.floor(Math.random() * WORLD_W), 188 + Math.floor(Math.random() * 35), 2, 1, `${p.snow}22`);
    }
    this.ctx.restore();
  }

  drawTo(targetCtx: CanvasRenderingContext2D): void {
    targetCtx.drawImage(this.canvas, 0, 0);
  }
}
