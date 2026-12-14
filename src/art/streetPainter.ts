import { CURB_Y, WORLD_H, WORLD_W } from './constants';
import { getPalette } from './palettes';
import { pixelPen } from './pixelPen';

export interface StreetRenderState {
  captureOwner: 'neutral' | 'player' | 'enemy';
  tick: number;
  ministerX: number;
  heliX: number;
  motionQuiet: boolean;
  playerBaseRatio: number;
  enemyBaseRatio: number;
  leftBarricadeBroken: boolean;
  rightBarricadeBroken: boolean;
}

/** 街道设施、两端岗亭、公路路障、四关差异化中场要害与关卡动态彩蛋 */
export function drawStreetFurniture(
  ctx: CanvasRenderingContext2D,
  index: number,
  state: StreetRenderState
): void {
  const p = getPalette(index);
  const { rect: R, line: L, poly: P } = pixelPen(ctx);
  const phone =
    state.captureOwner === 'player' ? '#80b4a2' : state.captureOwner === 'enemy' ? '#c8877b' : '#c4a47e';
  const y = CURB_Y;

  // 1. 四关差异化中场战略要害（阴影 + #26323c 描边 + p.snow 雪帽）
  if (index === 0) {
    R(260, y - 1, 22, 3, '#34424a99');
    R(263, y - 24, 14, 24, '#344552');
    R(264, y - 23, 12, 22, phone);
    R(265, y - 21, 10, 3, '#f4d89d');
    R(265, y - 17, 10, 14, '#566d75');
    R(266, y - 16, 8, 11, '#b3c4b5');
    R(267, y - 16, 1, 10, '#dae0c4');
    R(270, y - 17, 1, 13, phone);
    R(272, y - 14, 2, 5, '#506169');
    R(266, y - 4, 8, 2, '#849891');
    R(262, y - 25, 16, 2, p.snow);
    R(264, y - 26, 12, 1, p.snow);
    L(269, y - 26, 269, y - 31, p.back);
  } else if (index === 1) {
    R(251, y - 1, 38, 3, '#202b3378');
    R(253, y - 16, 26, 13, '#26323c');
    R(254, y - 15, 24, 11, phone);
    R(254, y - 16, 24, 1, p.snow);
    R(279, y - 12, 9, 9, '#26323c');
    R(279, y - 11, 8, 7, '#4f6368');
    R(281, y - 10, 5, 4, '#b3c4b5');
    R(256, y - 13, 8, 5, '#2e3c44');
    R(266, y - 13, 8, 5, p.lamp);
    for (const wx of [258, 278]) {
      R(wx, y - 5, 5, 5, '#26323c');
      R(wx + 1, y - 4, 3, 3, '#8c9790');
    }
    L(262, y - 16, 262, y - 31, '#a9b8b5');
    L(257, y - 27, 267, y - 27, '#a9b8b5');
    R(261, y - 32, 3, 2, state.tick % 20 < 10 ? p.lamp : '#d69789');
  } else if (index === 2) {
    R(253, y - 1, 34, 3, '#202b3378');
    R(256, y - 15, 28, 15, '#26323c');
    R(257, y - 14, 26, 13, '#3c4e56');
    R(259, y - 12, 22, 10, phone);
    R(261, y - 10, 8, 5, '#233038');
    R(271, y - 10, 8, 5, p.lamp);
    R(255, y - 16, 30, 2, p.snow);
    L(270, y - 16, 270, y - 34, '#a9b8b5');
    P([[265, y - 30], [275, y - 30], [270, y - 24]], '#b0c1bd');
  } else {
    R(251, y - 1, 38, 3, '#202b3378');
    R(253, y - 15, 26, 12, '#26323c');
    R(254, y - 14, 24, 10, phone);
    R(254, y - 15, 24, 1, p.snow);
    R(279, y - 12, 9, 9, '#26323c');
    R(279, y - 11, 8, 7, '#5d5368');
    R(281, y - 10, 5, 4, p.lamp);
    for (const wx of [258, 278]) {
      R(wx, y - 5, 5, 5, '#26323c');
      R(wx + 1, y - 4, 3, 3, '#8c9790');
    }
    R(262, y - 19, 8, 4, '#26323c');
    P([[260, y - 18], [254, y - 22], [254, y - 14]], '#d9c6a0');
    P([[272, y - 18], [278, y - 22], [278, y - 14]], '#d9c6a0');
  }

  // 2. 人行道左右岗亭
  function gatehouse(x: number, color: string, right: boolean): void {
    R(x - 2, y - 1, 36, 3, '#303d4980');
    R(x, y - 29, 31, 29, p.stone);
    R(x + 1, y - 25, 28, 2, p.roof);
    R(x + 4, y - 21, 10, 10, '#485661');
    R(x + 5, y - 20, 8, 8, p.lamp);
    R(x + 9, y - 20, 1, 8, p.roof);
    R(x + 5, y - 16, 8, 1, p.roof);
    R(x + 18, y - 20, 9, 20, '#4b5960');
    R(x + 19, y - 18, 6, 9, '#92a7a6');
    R(x + 24, y - 7, 1, 1, '#d0bf95');
    R(x - 2, y - 30, 35, 2, p.snow);
    R(x + 1, y - 32, 28, 2, p.roof);
    R(x - 1, y - 27, 32, 1, p.roof);
    for (let j = 0; j < 4; j++) R(x + 2 + j * 3, y - 6 + (j % 2) * 2, 2, 1, p.roof);
    const f = x + (right ? 22 : 7);
    L(f, y - 44, f, y - 30, '#c7c2ac');
    R(f + 1, y - 44, 9, 4, color);
    R(f + 5, y - 43, 5, 1, '#e3d9b580');
  }
  gatehouse(3, '#88b2a4', false);
  gatehouse(WORLD_W - 35, '#b97a72', true);

  // 3. 公路两端沙袋 + 捷克拒马 + 闪烁警示灯（墨线描边与雪帽）
  function drawBarricade(bx: number, hpRatio: number, broken: boolean): void {
    if (broken) {
      R(bx - 5, 198, 6, 3, '#6b5e53');
      R(bx + 2, 206, 7, 3, '#5c5047');
      R(bx - 4, 214, 6, 3, '#6b5e53');
      L(bx - 3, 200, bx + 5, 204, '#26323c');
      L(bx - 4, 212, bx + 4, 215, '#26323c');
      return;
    }
    for (let row = 0; row < 3; row++) {
      const by = 195 + row * 9;
      R(bx - 5, by + 2, 11, 2, '#202b3378');
      R(bx - 5, by - 3, 11, 6, '#26323c');
      R(bx - 4, by - 1, 9, 3, '#8d7d6b');
      R(bx - 3, by - 2, 7, 2, '#a4937e');
      R(bx - 3, by - 3, 7, 1, p.snow);
      if (hpRatio > 0.35) {
        L(bx - 5, by + 3, bx + 5, by - 3, '#26323c');
        L(bx - 5, by - 3, bx + 5, by + 3, '#26323c');
        R(bx - 1, by - 1, 2, 2, '#94a3b8');
      }
    }
    const blink = Math.floor(state.tick / 18) % 2 === 0;
    R(bx - 1, 190, 3, 3, '#26323c');
    R(bx, 191, 1, 1, blink ? p.lamp : '#b5705d');
  }
  drawBarricade(28, state.playerBaseRatio, state.leftBarricadeBroken);
  drawBarricade(WORLD_W - 28, state.enemyBaseRatio, state.rightBarricadeBroken);

  // 4. 第二关燃烧吉普
  if (index === 1) {
    const x = 355;
    const ground = CURB_Y - 2;
    const phase = state.motionQuiet ? 0 : Math.floor(state.tick / 8) % 3;
    R(x - 10, ground - 2, 21, 3, '#37434b');
    P(
      [
        [x - 11, ground - 3],
        [x - 10, ground - 8],
        [x - 2, ground - 8],
        [x + 2, ground - 11],
        [x + 7, ground - 8],
        [x + 10, ground - 5],
        [x + 10, ground - 2]
      ],
      '#555854'
    );
    R(x - 8, ground - 3, 4, 4, '#2f3b42');
    R(x + 5, ground - 3, 4, 4, '#2f3b42');
    P(
      [
        [x - 3, ground - 6],
        [x - 5, ground - 10],
        [x - 2, ground - 9],
        [x + 1, ground - 14 - phase],
        [x + 3, ground - 9],
        [x + 5, ground - 12],
        [x + 6, ground - 6]
      ],
      '#cf8263'
    );
    R(x, ground - 10, 2, 4, '#ffd891');
  }

  // 5. 逃跑的国防部长卢载铉（含追踪探照灯）
  if (state.ministerX > -15 && state.ministerX < WORLD_W + 15) {
    const x = Math.round(state.ministerX);
    ctx.fillStyle = '#ffe5b414';
    ctx.beginPath();
    ctx.moveTo(x + 2, y);
    ctx.lineTo(x - 16, 20);
    ctx.lineTo(x + 20, 20);
    ctx.closePath();
    ctx.fill();

    const runStep = Math.floor(state.tick / 5) % 2;
    R(x - 1, y - 15, 7, 15, '#26323c');
    R(x, y - 10, 5, 6, '#69727d');
    R(x + 1, y - 14, 4, 4, '#d8ab89');
    R(x, y - 15, 4, 2, '#4c5059');
    R(x - 1 + runStep, y - 4, 2, 4, '#344451');
    R(x + 4 - runStep, y - 4, 2, 3, '#344451');
    R(x + 5, y - 8, 3, 4, '#6b5040');
    ctx.fillStyle = p.lamp;
    ctx.textAlign = 'center';
    ctx.font = 'bold 7px sans-serif';
    ctx.fillText('卢部长：先去美军司令部！', x + 2, y - 19);
  }

  // 6. 第四关武装直升机
  if (index === 3) {
    const x = Math.round(state.heliX);
    P([[x, 47], [x + 4, 44], [x + 12, 43], [x + 18, 47], [x + 14, 50], [x + 4, 50]], '#353747');
    R(x + 15, 46, 13, 2, '#464455');
    R(x + 25, 43, 2, 5, '#464455');
    R(x + 4, 45, 3, 2, '#8e858c');
    R(x - 3 + (state.tick % 3), 41, 25, 1, '#98929b');
    R(x + 9, 42, 1, 2, '#5c5a68');
  }
}

/** 远景探照灯、塔顶信号灯、烟囱炊烟与标题页飘雪 */
export function drawAtmosphere(
  ctx: CanvasRenderingContext2D,
  index: number,
  cover: boolean,
  tick: number,
  motionQuiet: boolean
): void {
  const time = motionQuiet ? 0 : tick / 60;
  const { rect: R } = pixelPen(ctx);

  if (index > 0) {
    for (const [x, offset] of [[102, 1.8], [452, 3.2]] as const) {
      const drift = motionQuiet ? 0 : Math.sin(time * 0.28 + offset) * 22;
      const beam = ctx.createLinearGradient(0, 10, 0, 139);
      beam.addColorStop(0, '#ecdfab00');
      beam.addColorStop(0.75, '#eeddba0b');
      beam.addColorStop(1, '#ffebc110');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(x, 135);
      ctx.lineTo(x + drift - 19, 14);
      ctx.lineTo(x + drift + 12, 14);
      ctx.closePath();
      ctx.fill();
    }
  }

  const lights: Array<[number, number]> = [[366, 19], [146, 107], [379, 10], [331, 74]];
  const light = lights[index] ?? lights[0];
  if (Math.cos(time * 2.3) > 0.1) R(light[0], light[1], 1, 1, index === 3 ? '#ffe5a1' : '#ffb18e');

  const chimneys = index === 0 ? [99, 311] : index === 1 ? [117, 370] : index === 2 ? [173, 438] : [];
  for (const x of chimneys) {
    const base = index === 0 ? 133 : index === 1 ? 109 : 136;
    for (let j = 0; j < 7; j++) {
      const u = (time * 2 + j * 1.9) % 11;
      R(x - 2 + Math.round(Math.sin(u * 0.5) * 2 + u * 0.28), base - u, 1 + Math.floor(u / 4), 1, '#ded5c140');
    }
  }

  if (cover && !motionQuiet) {
    for (let j = 0; j < 49; j++) {
      const x = (j * 137.13 + WORLD_W - ((time * (3 + (j % 5))) % WORLD_W)) % WORLD_W;
      const y = (j * 42.7 + time * (3 + (j % 4))) % WORLD_H;
      R(x, y, 1, 1, j % 4 === 0 ? '#eee9d3aa' : '#eee9d366');
    }
  }
}
