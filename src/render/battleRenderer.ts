import {
  DecalLayer,
  drawAtmosphere,
  drawBanner,
  drawConvoy,
  drawCutIn,
  drawFlares,
  drawGroundTactics,
  drawLetterbox,
  drawPapers,
  drawPhoneWave,
  drawProjectileWarnings,
  drawRedFlash,
  drawSpotlight,
  drawStrikeMarkers,
  drawStreetFurniture,
  drawUnitTactics,
  drawUnitSprite,
  drawWeather,
  getPalette,
  paintCity,
  pixelPen
} from '../art';
import type { DecalOp, GameState } from '../engine/types';
import { hasTankScreen, inCover, tankScreenRange } from '../engine/combat';

export interface BattleRenderOptions {
  /** 标题页只渲染城景与氛围 */
  cover: boolean;
  selectedReel: number;
  motionQuiet: boolean;
  decals: DecalLayer;
}

export function applyDecalOps(decals: DecalLayer, ops: DecalOp[], paletteIndex: number): void {
  for (const op of ops) {
    if (op.type === 'track') decals.stampTrack(op.x, op.y, op.big);
    else if (op.type === 'crater') decals.stampCrater(op.x, op.y, paletteIndex, op.big);
    else decals.stampShell(op.x, op.y);
  }
}

/** L0–L8 战场渲染管线（docs/v0.1/02_ART_CONSISTENCY_BIBLE.md §3） */
export function renderBattle(
  ctx: CanvasRenderingContext2D,
  state: GameState | null,
  options: BattleRenderOptions
): void {
  ctx.imageSmoothingEnabled = false;
  const tick = state?.tick ?? 0;
  const paletteIndex = options.cover ? options.selectedReel : (state?.stage.paletteIndex ?? 0);

  ctx.save();
  if (state && state.screenShake > 0.5) {
    const shake = state.screenShake;
    ctx.translate(
      Math.round((Math.random() - 0.5) * shake),
      Math.round((Math.random() - 0.5) * shake)
    );
  }

  // L0 城景缓存
  ctx.drawImage(paintCity(paletteIndex), 0, 0);
  // L1 远景动态氛围
  drawAtmosphere(ctx, paletteIndex, options.cover, tick, options.motionQuiet);

  if (!state || options.cover) {
    ctx.restore();
    return;
  }

  // L2 持久化战痕
  options.decals.drawTo(ctx);
  // R 技能地平线白马车队剪影
  drawConvoy(ctx, state.buffs.convoy);

  // L3 公路路障与中场要害
  drawStreetFurniture(ctx, paletteIndex, {
    captureOwner: state.captureOwner,
    tick: state.tick,
    ministerX: state.ministerX,
    heliX: state.heliX,
    motionQuiet: options.motionQuiet,
    playerBaseRatio: state.playerBase.hp / state.playerBase.maxHp,
    enemyBaseRatio: state.enemyBase.hp / state.enemyBase.maxHp,
    leftBarricadeBroken: state.leftBarricadeBroken,
    rightBarricadeBroken: state.rightBarricadeBroken
  });

  const palette = getPalette(paletteIndex);
  const tacticalUnits = state.units.map((u) => ({
    x: u.x,
    y: u.y,
    team: u.team,
    hp: u.hp,
    maxHp: u.maxHp,
    isTank: u.isTank,
    isHero: u.isHero,
    retreating: u.retreating,
    flankMarkTimer: u.flankMarkTimer,
    screened: hasTankScreen(state, u),
    covered: inCover(state, u)
  }));
  const tacticalState = {
    tick: state.tick,
    stance: state.stance,
    stanceTimer: state.stanceTimer,
    coverZones: state.stage.coverZones,
    units: tacticalUnits,
    barricade:
      state.barricade && state.stage.barricade
        ? {
            x: state.stage.barricade.x,
            hp: state.barricade.hp,
            maxHp: state.barricade.maxHp,
            broken: state.barricade.broken,
            repairCd: state.barricade.repairCd
          }
        : null,
    counterWindow: state.counterWindow,
    captureOwner: state.captureOwner,
    deployLane: state.deployLane,
    lanePulse: state.lanePulse,
    screenRange: tankScreenRange(state),
    tankScreenFlash: state.tutorialTankFlash
  };

  // L2/L3 战术可读性地面层
  drawGroundTactics(ctx, paletteIndex, tacticalState);

  // 残骸（墨线描边 + 暗火）
  const pen = pixelPen(ctx);
  for (const wreck of state.wrecks) {
    const rx = Math.round(wreck.x);
    const ry = Math.round(wreck.y);
    const half = wreck.big ? 14 : 10;
    pen.rect(rx - half - 2, ry, half * 2 + 4, 2, '#202b3378');
    pen.rect(rx - half - 1, ry - 7, half * 2 + 2, 8, '#26323c');
    pen.rect(rx - half, ry - 6, half * 2, 6, '#343c44');
    pen.rect(rx - 6, ry - 9, 12, 4, '#434c54');
    pen.rect(rx - 2, ry - 10, 4, 2, state.tick % 10 < 5 ? '#cf8263' : '#ffd891');
    pen.rect(rx - 5, ry - 9, 10, 1, palette.snow);
  }

  // 全斗焕/张泰玩忠诚光环（像素阶梯椭圆）
  const hero = state.units.find((u) => u.isHero && u.hp > 0);
  if (hero) {
    const range = (hero.aura?.range ?? 0) * (1 + state.bonus.heroAuraBonus);
    pen.pixelEllipse(hero.x, hero.y - 1, range, 9, '#f0c98988', true);
  }

  // 照明弹与信号弹
  drawFlares(ctx, state.flares);
  // 迫击炮落点预警圈
  drawProjectileWarnings(ctx, state.projectiles, state.tick);
  // L5 炮击落点像素准星
  drawStrikeMarkers(ctx, state.strikes, state.tick);

  // L4 单位精灵层（按 Y 纵深排序，含 2–4 帧动画）
  [...state.units]
    .sort((a, b) => a.y - b.y)
    .forEach((u) => {
      drawUnitSprite(
        ctx,
        {
          team: u.team,
          type: u.spriteKey,
          x: u.x,
          y: u.y,
          animFrame: u.animFrame,
          hitFlash: u.hitFlash,
          fireFlash: u.fireFlash,
          stunTimer: u.stunTimer,
          isTank: u.isTank,
          isMortar: u.isMortar,
          isBoss: u.isBoss,
          isJang: u.isJang,
          phase2: u.phase2,
          saluteTimer: u.saluteTimer,
          recoilTimer: u.recoilTimer,
          muzzleSmoke: u.muzzleSmoke,
          parachuting: u.parachuting,
          snowColor: palette.snow
        },
        tick
      );
      if (u.parachuting) return;
      const bw = u.isJang ? 34 : u.isBoss ? 24 : u.isTank ? 22 : 12;
      const clearance = u.isJang ? 40 : u.spriteKey === 'hero_jeep' || u.isBoss ? 29 : 24;
      const by = u.y - clearance;
      pen.rect(u.x - bw / 2, by, bw, 3, '#26323c');
      pen.rect(
        u.x - bw / 2,
        by,
        Math.round(bw * Math.max(0, u.hp / u.maxHp)),
        2,
        u.team === 'player' ? '#a3c9b3' : '#d69287'
      );
    });

  // L4 单位状态：掩体盾徽、步坦连接点、后撤箭头、切后准星
  drawUnitTactics(ctx, paletteIndex, tacticalState);

  // L5 炮弹、弹壳、粒子、纸片、飘字
  for (const projectile of state.projectiles) pen.rect(projectile.x, projectile.y, 3, 3, '#ffd191');
  for (const shell of state.shells) pen.rect(shell.x, shell.y, 1, 1, '#d9ba7f');
  for (const particle of state.particles) pen.rect(particle.x, particle.y, particle.size, particle.size, particle.color);
  drawPapers(ctx, state.papers, state.tick);

  // L6 技能与天气
  drawSpotlight(ctx, state.buffs.spotlightX, state.buffs.spotlightTimer);
  drawPhoneWave(ctx, state.buffs.phoneWave);
  drawWeather(ctx, state.weather, paletteIndex);
  drawBanner(ctx, state.buffs.banner);

  // L7 导演演出层
  if (state.director.cutIn) drawCutIn(ctx, state.director.cutIn, tick);
  drawLetterbox(ctx, state.director.cinema);
  drawRedFlash(ctx, state.redFlash);

  ctx.restore();
}
