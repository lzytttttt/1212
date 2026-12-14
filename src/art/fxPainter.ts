import type {
  CinemaState,
  CutInState,
  Flare,
  FloatText,
  Paper,
  Strike,
  WeatherFlake
} from '../engine/types';
import { getFacePlate } from './portraitPainter';
import { pixelPen } from './pixelPen';
import { WORLD_H, WORLD_W } from './constants';

/** 像素特效绘制：全部整数对齐、零 ctx.arc/shadowBlur，技能切屏与复古广播条 */

export function drawCutIn(ctx: CanvasRenderingContext2D, cutIn: CutInState, tick: number): void {
  const progress = Math.min(1, (cutIn.maxTimer - cutIn.timer) * 7);
  const w = 196;
  const h = 44;
  const y = 74;
  const x = cutIn.side === 'left' ? Math.round(-w + progress * w) : Math.round(WORLD_W - progress * w);
  const { rect: R } = pixelPen(ctx);
  R(x, y, w, h, '#1b262aef');
  R(x, y, w, 2, cutIn.side === 'left' ? '#f0c989' : '#d69789');
  R(x, y + h - 2, w, 2, cutIn.side === 'left' ? '#f0c989' : '#d69789');
  ctx.drawImage(getFacePlate(cutIn.portrait, tick), x + 4, y + 4, 36, 36);
  if (cutIn.phone) {
    R(x + 46, y + 12, 12, 4, '#26323c');
    R(x + 44, y + 14, 4, 5, '#26323c');
    R(x + 56, y + 14, 4, 5, '#26323c');
    R(x + 46, y + 13, 9, 1, '#f0c989');
  }
  ctx.textAlign = 'left';
  ctx.font = '700 8px "Noto Sans SC", monospace';
  ctx.fillStyle = cutIn.side === 'left' ? '#99c7ad' : '#d69789';
  ctx.fillText(cutIn.title, x + (cutIn.phone ? 64 : 46), y + 16);
  ctx.font = '900 10px "Noto Sans SC", monospace';
  ctx.fillStyle = '#f2eddc';
  ctx.fillText(cutIn.text, x + (cutIn.phone ? 64 : 46), y + 32);
}

export function drawBanner(ctx: CanvasRenderingContext2D, alpha: number): void {
  if (alpha <= 0) return;
  const { rect: R } = pixelPen(ctx);
  ctx.save();
  ctx.globalAlpha = Math.min(1, alpha);
  R(WORLD_W / 2 - 62, 62, 124, 22, '#1b262ad9');
  R(WORLD_W / 2 - 62, 62, 124, 1, '#f0c989');
  R(WORLD_W / 2 - 62, 83, 124, 1, '#f0c989');
  ctx.font = '900 10px "Noto Sans SC", "Malgun Gothic", monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#26323c';
  ctx.fillText('★ 忠！诚！ ★', WORLD_W / 2 + 1, 78);
  ctx.fillStyle = '#f0c989';
  ctx.fillText('★ 忠！诚！ ★', WORLD_W / 2, 77);
  ctx.restore();
}

export function drawLetterbox(ctx: CanvasRenderingContext2D, cinema: CinemaState): void {
  const lb = Math.round(cinema.letterbox);
  if (lb <= 0) return;
  const { rect: R } = pixelPen(ctx);
  R(0, 0, WORLD_W, lb, '#131c20');
  R(0, WORLD_H - lb, WORLD_W, lb, '#131c20');
  if (cinema.timer > 0 && lb >= 10) {
    const shown = cinema.text.slice(0, Math.floor(cinema.charCount));
    ctx.font = 'bold 9px "Noto Sans SC", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#26323c';
    ctx.fillText(shown, WORLD_W / 2 + 1, WORLD_H - 3);
    ctx.fillStyle = '#f0c989';
    ctx.fillText(shown, WORLD_W / 2, WORLD_H - 4);
  }
}

export function drawSpotlight(ctx: CanvasRenderingContext2D, x: number, timer: number): void {
  if (timer <= 0) return;
  const { rect: R } = pixelPen(ctx);
  const left = Math.round(x - 24);
  R(left, 0, 48, 222, `rgba(240, 201, 137, ${Math.min(0.36, timer * 0.36)})`);
  R(left, 0, 1, 222, '#f0c98966');
  R(left + 47, 0, 1, 222, '#f0c98966');
}

export function drawPhoneWave(ctx: CanvasRenderingContext2D, wave: number): void {
  if (wave <= 0) return;
  const { pixelEllipse } = pixelPen(ctx);
  const r = (1.6 - wave) * 230;
  pixelEllipse(WORLD_W / 2, 189, r, r * 0.45, '#d69789', true);
}

export function drawConvoy(ctx: CanvasRenderingContext2D, convoy: number): void {
  if (convoy <= 0) return;
  const { rect: R, poly: P } = pixelPen(ctx);
  const ox = Math.round((1.7 - convoy) * 165);
  for (let k = 0; k < 4; k++) {
    const cx = ox + k * 34;
    R(cx, 126, 20, 6, '#26323cb8');
    R(cx + 4, 122, 10, 4, '#26323cb8');
    R(cx + 14, 123, 8, 2, '#26323cb8');
    // 白马车队马匹剪影
    P([[cx - 7, 131], [cx - 5, 124], [cx - 2, 123], [cx, 126], [cx - 2, 131]], '#26323c99');
    R(cx - 6, 128, 1, 4, '#26323c99');
    R(cx - 3, 128, 1, 3, '#26323c99');
  }
}

export function drawFlares(ctx: CanvasRenderingContext2D, flares: Flare[]): void {
  const { rect: R } = pixelPen(ctx);
  for (const flare of flares) {
    const fx = Math.round(flare.x);
    const fy = Math.round(flare.y);
    R(fx - 14, fy - 14, 28, 28, `${flare.color}1c`);
    R(fx - 6, fy - 6, 12, 12, `${flare.color}30`);
    if (flare.phase === 'drift') {
      R(fx - 3, fy - 7, 1, 6, '#a9b8b5');
      R(fx + 3, fy - 7, 1, 6, '#a9b8b5');
      R(fx - 4, fy - 9, 9, 2, '#f2eddc');
    }
    R(fx - 1, fy - 1, 3, 3, flare.color);
  }
}

export function drawPapers(ctx: CanvasRenderingContext2D, papers: Paper[], tick: number): void {
  const { rect: R } = pixelPen(ctx);
  for (const paper of papers) {
    const flip = Math.floor(tick / 4 + paper.phase) % 2 === 0;
    R(paper.x, paper.y, flip ? 3 : 2, flip ? 2 : 3, '#f2eddc');
  }
}

export function drawWeather(ctx: CanvasRenderingContext2D, weather: WeatherFlake[], paletteIndex: number): void {
  const { rect: R } = pixelPen(ctx);
  const color = paletteIndex === 2 ? '#adccd799' : '#f0eddc99';
  for (const flake of weather) {
    R(flake.x, flake.y, flake.size, paletteIndex === 2 ? 3 : flake.size, color);
  }
}

export function drawFloatingTexts(ctx: CanvasRenderingContext2D, texts: FloatText[]): void {
  ctx.font = 'bold 8px "Noto Sans SC", "Microsoft YaHei", monospace';
  ctx.textAlign = 'center';
  for (const text of texts) {
    ctx.globalAlpha = Math.max(0, text.life / text.maxLife);
    ctx.fillStyle = '#26323c';
    ctx.fillText(text.text, Math.round(text.x) + 1, Math.round(text.y) + 1);
    ctx.fillStyle = text.color;
    ctx.fillText(text.text, Math.round(text.x), Math.round(text.y));
  }
  ctx.globalAlpha = 1;
}

export function drawStrikeMarkers(ctx: CanvasRenderingContext2D, strikes: Strike[], tick: number): void {
  const { crosshair } = pixelPen(ctx);
  const blink = Math.floor(tick / 5) % 2 === 0;
  for (const strike of strikes) {
    crosshair(strike.x, strike.y, strike.team === 'player' ? '#f0c989' : '#d69789', blink);
  }
}

export function drawRedFlash(ctx: CanvasRenderingContext2D, redFlash: number): void {
  if (redFlash <= 0) return;
  const { rect: R } = pixelPen(ctx);
  R(0, 0, WORLD_W, WORLD_H, `rgba(164, 87, 79, ${Math.min(0.34, redFlash * 0.34)})`);
}
