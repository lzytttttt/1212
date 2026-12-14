export type Point2D = [number, number];

export interface PixelPen {
  rect: (x: number, y: number, w: number, h: number, color: string | CanvasGradient) => void;
  line: (x: number, y: number, xx: number, yy: number, color: string) => void;
  poly: (points: Point2D[], color: string) => void;
  /** 像素阶梯椭圆：用 1px 方块点阵替代 ctx.arc / ctx.ellipse */
  pixelEllipse: (cx: number, cy: number, rx: number, ry: number, color: string, dashed?: boolean) => void;
  /** 炮击落点像素准星 [ + ] */
  crosshair: (cx: number, cy: number, color: string, blink: boolean) => void;
}

/** 确定性伪随机数生成器（保证每次生成的城景完全一致） */
export function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * 全项目唯一允许的底层像素画笔。
 * 强制整数对齐坐标，使用 Bresenham 直线与扫描线多边形填充。
 */
export function pixelPen(c: CanvasRenderingContext2D): PixelPen {
  function rect(x: number, y: number, w: number, h: number, color: string | CanvasGradient): void {
    c.fillStyle = color;
    c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  function line(x: number, y: number, xx: number, yy: number, color: string): void {
    let x0 = Math.round(x);
    let y0 = Math.round(y);
    const x1 = Math.round(xx);
    const y1 = Math.round(yy);
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      rect(x0, y0, 1, 1, color);
      if (x0 === x1 && y0 === y1) break;
      const v = err * 2;
      if (v >= dy) {
        err += dy;
        x0 += sx;
      }
      if (v <= dx) {
        err += dx;
        y0 += sy;
      }
    }
  }

  function poly(points: Point2D[], color: string): void {
    const ys = points.map((p) => p[1]);
    const minY = Math.ceil(Math.min(...ys));
    const maxY = Math.max(...ys);
    for (let y = minY; y <= maxY; y++) {
      const xs: number[] = [];
      const scan = y + 0.49;
      for (let i = 0; i < points.length; i++) {
        const [a, b] = points[i];
        const [u, v] = points[(i + 1) % points.length];
        if ((b > scan) !== (v > scan)) {
          xs.push(a + ((u - a) * (scan - b)) / (v - b));
        }
      }
      xs.sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        const a = Math.ceil(xs[i] - 0.5);
        const b = Math.ceil(xs[i + 1] - 0.5);
        if (b > a) rect(a, y, b - a, 1, color);
      }
    }
  }

  function pixelEllipse(cx: number, cy: number, rx: number, ry: number, color: string, dashed = false): void {
    const steps = Math.max(20, Math.round((rx + ry) * 2.2));
    for (let i = 0; i < steps; i++) {
      if (dashed && i % 3 === 0) continue;
      const a = (i / steps) * Math.PI * 2;
      rect(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, 1, 1, color);
    }
  }

  function crosshair(cx: number, cy: number, color: string, blink: boolean): void {
    const x = Math.round(cx);
    const y = Math.round(cy);
    rect(x - 6, y - 3, 2, 1, color);
    rect(x - 6, y - 3, 1, 7, color);
    rect(x - 6, y + 3, 2, 1, color);
    rect(x + 5, y - 3, 2, 1, color);
    rect(x + 6, y - 3, 1, 7, color);
    rect(x + 5, y + 3, 2, 1, color);
    if (blink) {
      rect(x - 2, y, 5, 1, color);
      rect(x, y - 2, 1, 5, color);
    }
  }

  return { rect, line, poly, pixelEllipse, crosshair };
}
