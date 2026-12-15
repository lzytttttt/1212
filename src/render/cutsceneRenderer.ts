import {
  WORLD_H,
  WORLD_W,
  drawAnimatedFace,
  drawAtmosphere,
  drawFlares,
  drawUnitSprite,
  getPalette,
  paintCity,
  pixelPen,
  type PortraitId,
  type UnitRenderModel
} from '../art';
import type { CutsceneSnapshot } from '../engine/cutscene';

export { clampCamera, cameraVisibleRect } from '../engine/cutscene';

/**
 * v0.4 过场电影渲染器（只读 CutsceneSnapshot）。
 * 所有新增像素均通过 pixelPen 的 rect / line / poly 绘制，整数对齐，零 ctx.arc / shadowBlur。
 */

export interface CutsceneRenderOptions {
  motionQuiet: boolean;
  compactPhone?: boolean;
}

function drawCutsceneSnow(
  ctx: CanvasRenderingContext2D,
  paletteIndex: number,
  time: number,
  gust: number,
  motionQuiet: boolean
): void {
  if (motionQuiet) return;
  const { rect: R } = pixelPen(ctx);
  const color = paletteIndex === 2 ? '#adccd799' : '#f0eddc99';
  const count = Math.round(44 + gust * 36);
  for (let i = 0; i < count; i++) {
    const speedX = (8 + (i % 5) * 3) * (1 + gust * 0.8);
    const speedY = (16 + (i % 6) * 5) * (1 + gust * 0.9);
    const x = (((i * 97 + ((i * i * 13) % 89)) % WORLD_W) + WORLD_W - time * speedX) % WORLD_W;
    const y = (((i * 53 + ((i * i * 7) % 113)) % WORLD_H) + time * speedY) % WORLD_H;
    const size = i % 9 === 0 ? 2 : 1;
    R(x, y, size, size, color);
  }
}

function drawTitleCardBackdrop(
  ctx: CanvasRenderingContext2D,
  snapshot: CutsceneSnapshot
): void {
  const card = snapshot.titleCard;
  if (!card) return;
  const { rect: R, line: L } = pixelPen(ctx);
  ctx.save();
  ctx.globalAlpha = card.alpha;
  R(0, 0, WORLD_W, WORLD_H, '#0d151a');
  // 胶片颗粒 / 扫描线与电报机边框（整数像素）
  for (let y = 0; y < WORLD_H; y += 3) R(0, y, WORLD_W, 1, '#151c2726');
  R(70, 72, 1, 86, '#405054');
  R(469, 72, 1, 86, '#405054');
  R(70, 72, 20, 1, '#f0c989');
  R(450, 72, 20, 1, '#f0c989');
  R(70, 157, 20, 1, '#f0c989');
  R(450, 157, 20, 1, '#f0c989');
  R(74, 76, 12, 2, '#f0c98955');
  R(454, 76, 12, 2, '#f0c98955');
  for (let i = 0; i < 7; i++) {
    R(78 + i * 3, 63, 2, 2, i <= 3 ? '#f0c989' : '#405054');
  }
  // 暗角压边
  R(0, 0, WORLD_W, 20, '#080d10cc');
  R(0, WORLD_H - 20, WORLD_W, 20, '#080d10cc');
  L(86, 54, 454, 54, '#40505455');
  ctx.restore();
}

function drawPhoneDuelOverlay(
  ctx: CanvasRenderingContext2D,
  snapshot: CutsceneSnapshot,
  tick: number,
  compact: boolean
): void {
  const duel = snapshot.phoneDuel;
  if (!duel) return;
  const { rect: R } = pixelPen(ctx);
  const size = compact ? 40 : 56;
  const leftX = compact ? 12 : 22;
  const topY = compact ? 100 : 88;
  const rightX = WORLD_W - leftX - size;
  const panelX = compact ? 60 : 90;
  const panelW = compact ? 420 : 360;
  const panelY = 66;
  const panelH = 126;
  const leftColor = '#a3c9b3';
  const rightColor = '#d69287';
  const activeColor = duel.activeSide === 'left' ? leftColor : rightColor;

  // 暗色胶片幕
  R(0, 0, WORLD_W, WORLD_H, '#0f171cbd');
  // 中段对话框
  R(panelX, panelY, panelW, panelH, '#141f25f0');
  R(panelX, panelY, panelW, 1, '#405054');
  R(panelX, panelY + panelH - 1, panelW, 1, '#405054');
  R(panelX, panelY, 2, panelH, '#405054');
  R(panelX + panelW - 2, panelY, 2, panelH, '#405054');
  R(panelX + 6, panelY + 1, panelW - 12, 2, activeColor);
  R(panelX + 10, panelY + panelH - 4, panelW - 20, 1, `${activeColor}55`);

  // 红蓝像素电话脉冲波形（横贯中央）
  const waveStart = leftX + size + 4;
  const waveEnd = rightX - 4;
  const baseline = 59;
  R(waveStart, baseline, waveEnd - waveStart, 1, '#405054');
  const ampPattern = [0, 1, 2, 3, 2, 1, 0, -1, -2, -3, -2, -1];
  const phase = Math.floor(snapshot.time * 14);
  for (let x = waveStart; x + 4 <= waveEnd; x += 7) {
    const seg = Math.floor((x - waveStart) / 7);
    const amp = ampPattern[(seg + phase) % ampPattern.length];
    const color = (seg + phase) % 5 === 0 ? '#f0c989' : activeColor;
    R(x, baseline + amp, 4, seg % 4 === 0 ? 2 : 1, color);
  }
  // 波形两端接线柱
  R(waveStart - 2, baseline - 2, 2, 5, activeColor);
  R(waveEnd, baseline - 2, 2, 5, activeColor);

  const portraitLeft = duel.leftPortrait as PortraitId;
  const portraitRight = duel.rightPortrait as PortraitId;
  const leftActive = duel.activeSide === 'left';
  const talking = !duel.done;

  const drawPortraitCard = (
    portrait: PortraitId,
    px: number,
    active: boolean,
    color: string
  ): void => {
    R(px - 4, topY - 4, size + 8, size + 8, '#0d151a');
    const border = active ? color : '#405054';
    const thickness = active ? 2 : 1;
    R(px - 4, topY - 4, size + 8, thickness, border);
    R(px - 4, topY + size + 4 - thickness, size + 8, thickness, border);
    R(px - 4, topY - 4, thickness, size + 8, border);
    R(px + size + 4 - thickness, topY - 4, thickness, size + 8, border);
    if (active) {
      R(px - 6, topY - 6, 6, 1, color);
      R(px - 6, topY - 6, 1, 6, color);
      R(px + size, topY + size, 6, 1, color);
      R(px + size + 5, topY + size - 5, 1, 6, color);
    }
    drawAnimatedFace(ctx, portrait, px, topY, {
      size,
      tick,
      time: snapshot.time,
      talking: active && talking,
      dim: !active
    });
  };

  drawPortraitCard(portraitLeft, leftX, leftActive, leftColor);
  drawPortraitCard(portraitRight, rightX, !leftActive, rightColor);
}

function drawCaptionBar(ctx: CanvasRenderingContext2D, snapshot: CutsceneSnapshot, tick: number): void {
  const caption = snapshot.caption;
  if (!caption) return;
  const { rect: R } = pixelPen(ctx);
  R(0, 186, WORLD_W, 28, '#131c20dc');
  R(0, 186, WORLD_W, 1, '#405054');
  R(14, 186, 34, 1, '#f0c989');
  if (caption.portrait) {
    drawAnimatedFace(ctx, caption.portrait as PortraitId, 10, 188, {
      size: 24,
      tick,
      time: snapshot.time,
      talking: !caption.done
    });
  }
}

function applyCameraTransform(ctx: CanvasRenderingContext2D, snapshot: CutsceneSnapshot): void {
  const cam = snapshot.camera;
  ctx.translate(WORLD_W / 2, WORLD_H / 2);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-Math.round(cam.x), -Math.round(cam.y));
}

/** 节点过滤：只接受已注册精灵键（渲染层容错） */
function actorRenderModel(
  actor: CutsceneSnapshot['actors'][number],
  tick: number,
  snowColor: string
): UnitRenderModel {
  const type = actor.spriteKey;
  const walking = actor.pose === 'walk';
  return {
    team: actor.side,
    type,
    x: actor.x,
    y: actor.y,
    animFrame: walking ? Math.floor(tick / 8 + actor.x / 12) % 2 : 0,
    hitFlash: 0,
    fireFlash: 0,
    stunTimer: 0,
    isTank: type === 'patton' || type === 'enemy_apc',
    isMortar: type === 'div9_mortar',
    isBoss: type.startsWith('boss_'),
    isJang: type === 'boss_jang',
    phase2: type === 'boss_jang',
    saluteTimer: actor.pose === 'salute' ? 1 : 0,
    recoilTimer: actor.pose === 'recoil' ? 0.2 : 0,
    muzzleSmoke: 0,
    parachuting: actor.pose === 'parachute',
    snowColor,
    facing: actor.facing
  };
}

export function renderCutscene(
  ctx: CanvasRenderingContext2D,
  snapshot: CutsceneSnapshot,
  tick: number,
  options: CutsceneRenderOptions
): void {
  ctx.imageSmoothingEnabled = false;
  const { rect: R } = pixelPen(ctx);
  const palette = getPalette(snapshot.paletteIndex);

  // L0–L4 城景 + 演员（受 Zoom-Clamped 虚拟相机与震屏影响）
  ctx.save();
  if (snapshot.shake > 0.5) {
    const s = snapshot.shake;
    ctx.translate(
      Math.round((Math.random() - 0.5) * s * 2),
      Math.round((Math.random() - 0.5) * s * 2)
    );
  }
  ctx.save();
  applyCameraTransform(ctx, snapshot);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(paintCity(snapshot.paletteIndex), 0, 0);
  drawAtmosphere(ctx, snapshot.paletteIndex, false, tick, options.motionQuiet);

  // 探照灯束
  if (snapshot.searchlight && snapshot.searchlight.strength > 0.02) {
    const lx = Math.round(snapshot.searchlight.x);
    const st = snapshot.searchlight.strength;
    R(lx - 22, 0, 44, 190, `rgba(240, 201, 137, ${Math.min(0.2, 0.18 * st)})`);
    R(lx - 10, 0, 20, 190, `rgba(255, 216, 145, ${Math.min(0.18, 0.14 * st)})`);
    R(lx - 23, 0, 1, 190, `${'#f0c989'}55`);
    R(lx + 22, 0, 1, 190, `${'#f0c989'}55`);
    R(lx - 7, 187, 14, 5, `rgba(240, 201, 137, ${Math.min(0.3, 0.25 * st)})`);
  }

  // 过场演员（按 y 排序，已由快照排序）
  for (const actor of snapshot.actors) {
    if (actor.hidden) continue;
    drawUnitSprite(ctx, actorRenderModel(actor, tick, palette.snow), tick);
  }

  // 照明弹
  if (snapshot.flare) {
    drawFlares(ctx, [
      {
        x: snapshot.flare.x,
        y: snapshot.flare.y,
        vy: 0,
        phase: 'drift',
        color: snapshot.flare.color,
        life: snapshot.flare.life
      }
    ]);
  }

  // 暴雪粒子
  drawCutsceneSnow(ctx, snapshot.paletteIndex, snapshot.time, snapshot.snowGust, options.motionQuiet);
  ctx.restore();
  ctx.restore();

  // 枪口闪光（暖米白，全屏低透明闪一帧）
  if (snapshot.gunshotFlash > 0.01) {
    R(
      0,
      0,
      WORLD_W,
      WORLD_H,
      `rgba(248, 228, 194, ${Math.min(0.42, snapshot.gunshotFlash * 0.42)})`
    );
  }

  // 双人电话对峙 / 底部字幕 / 章节卡暗幕
  if (snapshot.phoneDuel) {
    drawPhoneDuelOverlay(ctx, snapshot, tick, Boolean(options.compactPhone));
  }
  if (snapshot.caption) {
    drawCaptionBar(ctx, snapshot, tick);
  }
  if (snapshot.titleCard) {
    drawTitleCardBackdrop(ctx, snapshot);
  }

  // 电影黑边（不受相机缩放影响）
  const lb = Math.round(snapshot.letterboxHeight);
  if (lb > 0) {
    R(0, 0, WORLD_W, lb, '#131c20');
    R(0, WORLD_H - lb, WORLD_W, lb, '#131c20');
    // 黑边内侧 1px 胶片压线
    R(0, lb, WORLD_W, 1, '#0d151a');
    R(0, WORLD_H - lb - 1, WORLD_W, 1, '#0d151a');
  }

  // 全屏淡入淡出（白闪用暖米白替代高饱和纯白）
  if (snapshot.fadeAlpha > 0.001) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, snapshot.fadeAlpha));
    R(0, 0, WORLD_W, WORLD_H, snapshot.fadeColor === '#ffffff' ? '#f2eddc' : '#000000');
    ctx.restore();
  }
}

/** 跳过过场的 0.18s 快速黑幕淡出（由 main 在转场帧调用） */
export function drawScreenFade(
  ctx: CanvasRenderingContext2D,
  alpha: number,
  color = '#000000'
): void {
  if (alpha <= 0.001) return;
  const { rect: R } = pixelPen(ctx);
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  R(0, 0, WORLD_W, WORLD_H, color);
  ctx.restore();
}
