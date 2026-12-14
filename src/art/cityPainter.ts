import { WORLD_H, WORLD_W } from './constants';
import { getPalette } from './palettes';
import { pixelPen, seeded, type Point2D } from './pixelPen';
import { drawCrispPixelText } from './pixelTextBake';

const cityCache: Array<HTMLCanvasElement | undefined> = [];

/**
 * 在 540×230 离屏画布上生成指定关卡的完整冬夜城景（带缓存）。
 * 1:1 保留定稿版的所有建筑层次、路灯倒影、公交车、小吃摊与景福宫飞檐。
 */
export function paintCity(index: number): HTMLCanvasElement {
  const cached = cityCache[index];
  if (cached) return cached;

  const art = document.createElement('canvas');
  art.width = WORLD_W;
  art.height = WORLD_H;
  const c = art.getContext('2d')!;
  c.imageSmoothingEnabled = false;

  const { rect: R, line: L, poly: P } = pixelPen(c);
  const p = getPalette(index);
  const random = seeded(76129 + index * 331);
  const ri = (a: number, b: number) => a + Math.floor(random() * (b - a + 1));
  const W = art.width;
  const H = art.height;

  const sky = c.createLinearGradient(0, 0, 0, 139);
  p.sky.forEach((v, i) => sky.addColorStop(i / 3, v));
  R(0, 0, W, H, sky);

  for (let i = 0; i < 87; i++) {
    const x = ri(0, W);
    const y = ri(1, 72);
    R(x, y, 1, 1, y < 37 ? '#ead9c7aa' : '#e8d8cf55');
  }

  const [mx, my, rad] = p.moon;
  for (let y = -rad; y <= rad; y++) {
    const side = Math.floor(Math.sqrt(rad * rad - y * y));
    R(mx - side, my + y, 2 * side + 1, 1, index === 2 ? '#e0e8d4' : '#ffe5b4');
  }
  for (let i = 0; i < 8; i++) {
    const x = ri(-rad / 2, rad / 2);
    const y = ri(-rad / 2, rad / 2);
    R(mx + x, my + y, ri(1, 4), 1, '#a69aa450');
  }
  for (let i = 0; i < 36; i++) {
    const x = ri(-25, W);
    const y = ri(12, 88);
    const w = ri(9, 52);
    R(x, y, w, 1, '#f5d1ca28');
    if (i % 3 === 0) {
      R(x + 4, y - 1, w * 0.7, 1, '#c8b4c333');
      R(x + 8, y + 1, w * 0.7, 1, '#b594a52e');
    }
  }

  function mountain(top: number, amp: number, color: string, offset: number) {
    for (let x = 0; x < W; x++) {
      const y =
        top +
        amp * Math.cos(x * 0.018 + offset) +
        amp * 0.41 * Math.sin(x * 0.053 + offset) +
        2 * Math.sin(x * 0.137);
      R(x, y, 1, 170 - y, color);
    }
  }
  mountain(85, 13, p.mist, index);
  mountain(94, 13, p.hill, 0.9 + index * 0.7);
  mountain(102, 11, p.ridge, 1.9 + index);

  function skyline(base: number, height: number, col: string) {
    for (let x = -4; x < W; x += ri(9, 18)) {
      const w = ri(8, 19);
      const h = ri(9, height);
      const y = base - h;
      R(x, y, w, h, col);
      R(x + 2, y - 2, w - 5, 2, col);
      if (random() < 0.4) L(x + 3, y - 5, x + 3, y, col);
      for (let a = x + 2; a < x + w - 1; a += 3) {
        for (let b = y + 3; b < base - 1; b += 4) {
          if (random() < 0.35) R(a, b, ri(1, 2), 1, random() < 0.5 ? '#dab89399' : '#abb5ad66');
        }
      }
    }
  }
  R(0, 130, W, 45, p.back);
  skyline(130, index === 1 ? 45 : 31, p.far);
  skyline(143, index === 1 ? 43 : 30, p.city);

  function tower(x: number, base: number, top: number) {
    const wd = base - top;
    L(x, top, x, base, p.back);
    L(x, top + 6, x - 2, top + 24, '#8a8190');
    L(x, top + 17, x + 2, top + 27, p.back);
    R(x - 3, top + 19, 7, 2, p.back);
    R(x - 6, top + 25, 13, 2, p.back);
    R(x - 9, top + 27, 19, 4, p.back);
    R(x - 8, top + 27, 16, 1, p.snow);
    R(x - 6, top + 31, 13, 3, p.back);
    R(x - 2, top + 34, 5, wd - 33, p.back);
    L(x - 1, top + 35, x - 7, base, p.back);
    L(x + 2, top + 35, x + 7, base, p.back);
    R(x - 8, base, 18, 3, p.back);
    R(x, top, 1, 2, '#f8ad8a');
  }
  if (index === 0) tower(366, 100, 19);

  function roof(x: number, y: number, w: number, depth: number, col: string, snow = true) {
    P([[x - 3, y], [x + w + 3, y], [x + w - 6, y - depth], [x + 8, y - depth]], col);
    L(x - 2, y - 1, x + w + 2, y - 1, snow ? p.snow : p.roof);
    L(x + 8, y - depth, x + w - 6, y - depth, snow ? p.snow : '#848591');
    for (let k = 5; k < w - 6; k += 4) L(x + k, y - 2, x + k + 3, y - depth + 1, '#323f4c80');
    R(x - 3, y, w + 7, 2, '#374350');
  }

  function windowBox(x: number, y: number, w: number, h: number, lit: boolean, frame = '#4b545b') {
    R(x - 1, y - 1, w + 2, h + 2, frame);
    R(x, y, w, h, lit ? p.lamp : '#768c91');
    R(x, y, w, 2, lit ? '#be957b' : '#536975');
    R(x + Math.floor(w / 2), y, 1, h, frame);
    if (h > 7) {
      R(x, y + Math.floor(h * 0.56), w, 1, frame);
      R(x + 2, y + h - 2, 2, 2, lit ? '#b48b71' : '#536974');
    }
    R(x - 2, y + h + 1, w + 4, 1, p.snow);
  }

  function wall(x: number, y: number, w: number, h: number, col: string) {
    R(x + 4, y - 3, w, 3, p.snow);
    R(x + w, y - 2, 5, h + 2, p.roof);
    R(x, y, w, h, col);
    R(x, y, w, 2, p.snow);
    R(x, y + 2, w, 2, p.roof);
    for (let i = 0; i < (w * h) / 62; i++) R(x + ri(2, w - 4), y + ri(5, h - 2), ri(1, 3), 1, '#30363e28');
  }

  function fir(x: number, base: number, s: number, shadow: string, lit: string) {
    const h = Math.round(23 * s);
    R(x - 1, base - h, 2, h, '#50616a');
    for (let i = 0; i < 4; i++) {
      const y = base - h + Math.round(i * h * 0.16);
      const width = (3 + i * 1.6) * s;
      P([[x, y - 4 * s], [x - width, y + 5 * s], [x + width + 1, y + 5 * s]], shadow);
      L(x, y - 3 * s, x - width + 1, y + 4 * s, lit);
      R(x - width + 1, y + 4 * s, Math.max(2, width * 0.8), 1, '#c2c4b480');
    }
  }

  function bare(x: number, y: number, s: number) {
    const col = p.back;
    L(x, y, x + 1, y - s, col);
    L(x + 1, y - s * 0.4, x - 5, y - s * 0.75, col);
    L(x - 4, y - s * 0.68, x - 7, y - s * 0.76, col);
    L(x - 2, y - s * 0.57, x - 2, y - s * 0.85, col);
    L(x, y - s * 0.52, x + 7, y - s * 0.87, col);
    L(x + 4, y - s * 0.73, x + 4, y - s * 0.98, col);
    L(x + 1, y - s, x - 1, y - s - 4, col);
  }

  function vent(x: number, y: number, w: number) {
    R(x, y, w, 6, p.roof);
    R(x, y, w, 1, p.snow);
    for (let k = 2; k < 6; k += 2) R(x + 2, y + k, w - 4, 1, '#384755');
  }

  function sign(x: number, y: number, word: string, color: string, bg: string) {
    R(x, y, 12, word.length * 10 + 4, '#37434b');
    R(x + 1, y + 1, 10, word.length * 10 + 2, bg);
    R(x + 2, y + 2, 1, word.length * 10, color + '70');
    [...word].forEach((ch, i) => {
      drawCrispPixelText(c, ch, x + 6, y + 1 + i * 10, color, {
        fontPx: 10,
        align: 'center',
        alphaThreshold: 92
      });
    });
  }

  function house(x: number, base: number, w: number, h: number, k: number) {
    const y = base - h;
    wall(x, y, w, h, ['#9b8b82', '#999d92', '#ad9583', '#898e8d'][k % 4]);
    roof(x, y, w, Math.max(5, w * 0.17), p.roof);
    if (h > 19) R(x + 2, y + 4, w - 4, 2, '#6f7473');
    const count = Math.floor(w / 13);
    for (let j = 0; j < count; j++) windowBox(x + 4 + j * 12, y + 8, 7, Math.min(10, h - 11), (j + k) % 3 !== 0);
    if (k % 3 === 0) {
      R(x + w - 9, y - 11, 4, 8, '#796c69');
      R(x + w - 10, y - 12, 6, 2, p.snow);
    }
  }

  function shop(x: number, base: number, w: number, h: number, k: number) {
    const y = base - h;
    wall(x, y, w, h, ['#a89c8d', '#9f8a80', '#929b91', '#99929b'][k % 4]);
    for (let j = 0; j < Math.floor((w - 7) / 13); j++) windowBox(x + 5 + j * 13, y + 6, 8, 8, (k + j) % 4 !== 0);
    R(x - 2, base - 18, w + 4, 5, ['#917062', '#597b77', '#957d74', '#6e7584'][k % 4]);
    R(x - 2, base - 19, w + 4, 2, p.snow);
    for (let z = 1; z < w; z += 5) R(x + z, base - 17, 2, 3, '#c6a88d');
    for (let j = 0; j < Math.floor((w - 5) / 12); j++) windowBox(x + 4 + j * 12, base - 12, 9, 9, true);
    R(x + w - 10, base - 13, 8, 13, p.back);
    R(x + w - 9, base - 12, 5, 8, '#d7b78d');
  }

  function lattice(x: number, top: number, base: number) {
    L(x, top - 9, x, top + 4, p.back);
    R(x, top - 9, 1, 2, '#f7ad91');
    const bands = 8;
    const dy = (base - top) / bands;
    for (let j = 0; j < bands; j++) {
      const w = 1 + j;
      const y = top + j * dy;
      const dark = j % 2 ? p.back : '#9a8088';
      L(x - w, y, x - w - 1, y + dy, dark);
      L(x + w, y, x + w + 1, y + dy, dark);
      L(x - w, y, x + w + 1, y + dy, dark);
      L(x + w, y, x - w - 1, y + dy, dark);
      L(x - w, y, x + w, y, dark);
      L(x - w - 1, y, x - w - 2, y + dy, p.snow);
    }
    R(x - 5, top + 2 * dy, 11, 2, p.back);
    R(x - 7, top + 4 * dy, 15, 2, p.back);
  }

  function lamps(x: number, y: number) {
    R(x, y - 28, 2, 28, p.back);
    L(x, y - 29, x + 6, y - 30, p.back);
    R(x + 4, y - 30, 6, 2, p.back);
    R(x + 4, y - 28, 6, 1, '#ffdf9b');
    R(x + 5, y - 27, 4, 1, '#f5c991');
    P([[x + 5, y - 26], [x + 9, y - 26], [x + 18, y], [x - 6, y]], '#ffdc9f0c');
  }

  if (index === 0) {
    for (let row = 0; row < 2; row++) {
      let x = -11;
      while (x < W) {
        const w = ri(15, 28);
        house(x, 136 + row * 15 + ri(-4, 4), w, ri(12, 23), ri(0, 6));
        x += w + ri(0, 4);
      }
    }
    shop(24, 173, 49, 34, 1);
    house(84, 171, 47, 29, 0);
    shop(144, 173, 46, 39, 2);
    house(196, 171, 42, 23, 2);
    bare(247, 174, 25);
    house(289, 170, 52, 30, 2);
    shop(364, 174, 58, 38, 0);
    shop(428, 173, 46, 46, 1);
    house(478, 173, 52, 25, 3);
    sign(409, 128, '다방', '#ffd39d', '#875956');
    sign(460, 118, '약국', '#d0e3bf', '#476c64');
    for (const x of [79, 135, 350]) fir(x, 177, 0.86, '#495d60', '#7b8b87');
  } else if (index === 1) {
    for (let x = -10; x < W; x += 42) {
      const h = ri(23, 46);
      wall(x, 151 - h, 37, h, p.city);
      for (let j = 2; j < 32; j += 8) {
        for (let y = 155 - h; y < 146; y += 9) windowBox(x + j, y, 4, 4, ri(0, 2) === 0);
      }
    }
    const x = 311;
    const y = 84;
    const w = 132;
    wall(x, y, w, 86, p.stone);
    wall(x + 18, y - 5, 77, 5, '#808b82');
    vent(x + 54, y - 11, 19);
    for (let j = 0; j < 9; j++) {
      R(x + 5 + j * 14, y + 5, 2, 75, '#727d79');
      for (let k = 0; k < 4; k++) windowBox(x + 8 + j * 14, y + 9 + k * 17, 7, 8, (j + 2 * k) % 3 > 0);
    }
    R(x + 30, 151, 79, 4, p.snow);
    for (let j = 0; j < 5; j++) R(x + 33 + 16 * j, 155, 3, 14, '#657676');
    shop(32, 174, 52, 42, 3);
    shop(98, 174, 58, 53, 2);
    shop(161, 173, 39, 36, 1);
    shop(211, 172, 57, 34, 3);
    shop(456, 172, 44, 40, 0);
    sign(142, 104, '극장', '#ffcd8e', '#875b50');
    sign(202, 130, '신문', '#d5dfbe', '#516866');
    for (const bx of [87, 282, 448]) bare(bx, 178, 25);
  } else if (index === 2) {
    for (let j = 0; j < 85; j++) fir(j * 7 - 7, 151 + ri(0, 8), ri(7, 16) / 10, '#405663', '#748a8c');
    lattice(379, 19, 156);
    L(377, 68, 340, 150, '#677e89');
    L(383, 68, 421, 149, '#71818b');
    for (let j = 0; j < 11; j++) fir(j * 13 - 5, 174, ri(11, 18) / 10, '#364e54', '#71898a');
    wall(158, 140, 78, 33, p.stone);
    roof(157, 141, 79, 7, p.roof);
    for (let j = 0; j < 4; j++) windowBox(165 + j * 17, 150, 10, 9, j !== 1);
    wall(312, 134, 92, 37, '#84918f');
    roof(310, 135, 94, 7, p.roof);
    for (let j = 0; j < 5; j++) windowBox(320 + j * 15, 145, 9, 8, j % 2 === 0);
    wall(418, 145, 60, 26, '#747e80');
    vent(432, 139, 16);
    P([[345, 120], [361, 129], [368, 126], [359, 134], [351, 133]], '#b0c1bd');
    L(355, 125, 361, 118, '#8b9fa1');
    R(355, 133, 2, 4, '#687b80');
    for (const fx of [245, 257, 291, 490, 502, 517]) fir(fx, 178, ri(10, 15) / 10, '#3b5458', '#819a97');
    for (let x = 78; x < 470; x += 12) {
      R(x, 161, 2, 13, p.back);
      L(x, 162, x + 11, 171, '#60727a');
      L(x, 171, x + 11, 162, '#60727a');
    }
  } else {
    const pine = (x: number, y: number, s: number) => {
      R(x, y - 20 * s, 3 * s, 20 * s, '#594e55');
      L(x, y - 9 * s, x - 7 * s, y - 15 * s, '#544857');
      for (let j = 0; j < 4; j++) {
        const w = (8 - j) * s;
        P(
          [
            [x - w, y - 13 * s - j * 3 * s],
            [x - w * 0.6, y - 16 * s - j * 3 * s],
            [x + w * 0.25, y - 18 * s - j * 3 * s],
            [x + w, y - 14 * s - j * 3 * s]
          ],
          '#485458'
        );
        R(x - w * 0.65, y - 16 * s - j * 3 * s, w, 1, p.snow);
      }
    };
    for (let j = 0; j < 25; j++) pine(j * 23, 154, ri(1, 2));
    wall(0, 150, 540, 26, p.stone);
    for (let y = 154; y < 175; y += 5) {
      R(0, y, W, 1, '#82797d');
      for (let x = -13 + (y % 2) * 8; x < W; x += 17) R(x, y + 1, 1, 4, '#82797d');
    }
    roof(0, 149, 540, 6, p.roof);

    function eaves(x: number, y: number, w: number, h: number) {
      const pts: Point2D[] = [
        [x, y - 4],
        [x + w * 0.12, y - 3],
        [x + w * 0.31, y - h * 0.58],
        [x + w * 0.38, y - h],
        [x + w * 0.62, y - h],
        [x + w * 0.69, y - h * 0.58],
        [x + w * 0.87, y - 3],
        [x + w, y - 4],
        [x + w - 3, y + 2],
        [x + w * 0.74, y + 7],
        [x + w * 0.25, y + 7],
        [x + 3, y + 2]
      ];
      P(pts, '#424958');
      for (let i = 0; i < 7; i++) L(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], p.snow);
      for (let i = 4; i < w - 4; i += 4) {
        const u = i / w;
        const dy = u < 0.5 ? u : 1 - u;
        R(x + i, y + Math.round(dy * 10), 2, 2, '#768183');
      }
      for (let k = 5; k < w - 4; k += 4) {
        const t = k / w;
        const d = Math.min(t, 1 - t);
        const rise = Math.max(0, Math.min(1, (d - 0.1) / 0.28));
        L(x + k + (t < 0.5 ? 2 : -2), y - 3 - rise * (h - 5), x + k, y + Math.min(4, Math.floor(d * 10)), '#777b8466');
      }
      R(x + w * 0.26, y + 7, w * 0.48, 2, '#4d716c');
      for (let i = 8; i < w - 8; i += 7) R(x + i, y + 3, 2, 2, '#a49879');
    }

    const bx = 332;
    wall(bx - 57, 137, 114, 36, '#b2a29a');
    for (let yy = 141; yy < 173; yy += 5) {
      R(bx - 57, yy, 114, 1, '#8d8282');
      for (let k = 0; k < 8; k++) R(bx - 55 + k * 16 + (yy % 2) * 6, yy + 1, 1, 4, '#8d8282');
    }
    for (const dx of [-33, 0, 33]) {
      const xx = bx + dx;
      R(xx - 8, 153, 16, 20, '#474650');
      R(xx - 6, 149, 12, 7, '#474650');
      R(xx - 3, 147, 6, 4, '#474650');
      R(xx - 5, 155, 10, 17, '#785955');
      R(xx, 154, 1, 18, '#4b464f');
    }
    R(bx - 45, 118, 90, 19, '#985f58');
    for (let j = 0; j < 8; j++) {
      R(bx - 42 + j * 12, 119, 7, 13, '#4f645e');
      R(bx - 41 + j * 12, 121, 5, 6, j % 2 ? '#d09973' : '#b99b79');
    }
    eaves(bx - 65, 118, 130, 23);
    R(bx - 31, 98, 63, 15, '#945d56');
    for (let j = 0; j < 7; j++) R(bx - 29 + j * 9, 100, 5, 9, '#5f7769');
    eaves(bx - 50, 98, 100, 23);
    R(bx - 12, 74, 24, 2, p.snow);
    R(bx - 9, 72, 18, 2, '#56616a');
    for (const lx of [153, 204, 438, 473]) {
      P([[lx, 148], [lx - 3, 150], [lx - 3, 156], [lx, 159], [lx + 3, 156], [lx + 3, 150]], '#dc8769');
      R(lx - 1, 151, 2, 5, '#ffcf8e');
      R(lx, 159, 1, 3, '#c7896f');
    }
  }

  // 共享人行道、路沿石与柏油公路平面
  R(0, 175, W, 10, p.roof);
  R(0, 175, W, 2, p.snow);
  for (let i = 0; i < 130; i++) {
    const x = ri(0, W);
    const y = ri(175, 183);
    R(x, y, ri(2, 8), 1, random() < 0.6 ? p.snow : p.stone);
  }
  R(0, 183, W, 3, p.snow);
  R(0, 186, W, 2, '#303c48');
  R(0, 188, W, 42, p.road);
  for (let i = 0; i < 680; i++) R(ri(0, W), ri(188, 230), ri(1, 5), 1, random() < 0.55 ? '#d7d1bf19' : '#17243126');
  for (let x = -4; x < W; x += 34) R(x, 202, 15, 1, '#c2b79b');
  R(0, 221, W, 1, '#a49d93');
  R(0, 223, W, 7, p.roof);
  for (let i = 0; i < 175; i++) R(ri(0, W), ri(224, 230), ri(1, 6), 1, '#c5c4b857');

  for (const x of [65, 227, 411]) {
    R(x, 188, 10, 3, '#313f49');
    for (let k = 1; k < 10; k += 3) R(x + k, 189, 1, 1, '#849290');
  }
  for (const x of [64, 193, 345, 488]) {
    lamps(x, 182);
    for (let j = 0; j < 8; j++) R(x + ri(-4, 12), ri(189, 217), ri(2, 7), 1, '#e8b88335');
  }

  if (index === 0 || index === 1) {
    const x = index === 0 ? 313 : 282;
    const y = 177;
    R(x - 2, y, 32, 1, '#36424b');
    P([[x, y - 2], [x, y - 10], [x + 3, y - 12], [x + 24, y - 12], [x + 29, y - 8], [x + 29, y - 2]], '#cdbca0');
    R(x + 2, y - 10, 22, 5, '#6c8287');
    for (let k = 1; k < 5; k++) R(x + k * 5, y - 10, 1, 5, '#d9caaa');
    R(x + 23, y - 9, 3, 4, '#e5ce9d');
    R(x + 1, y - 4, 27, 2, index === 0 ? '#b57765' : '#6e8980');
    for (const a of [4, 21]) {
      R(x + a, y - 3, 5, 4, '#36404b');
      R(x + a + 1, y - 2, 2, 2, '#9a9d94');
    }
    R(x + 27, y - 5, 2, 1, '#ffe7b3');
    R(x + 2, y - 12, 20, 1, p.snow);
  }

  if (index === 0) {
    R(251, 160, 22, 14, '#726c67');
    R(252, 161, 20, 8, '#d2a077');
    R(253, 162, 18, 6, '#f1c88d');
    R(251, 167, 22, 2, '#877865');
    R(252, 170, 20, 4, '#a58d74');
    for (let k = 0; k < 3; k++) R(256 + k * 6, 163, 1, 6, '#7e7568');
    P([[248, 162], [252, 157], [271, 157], [276, 162]], '#a16f62');
    R(250, 161, 25, 1, p.snow);
    R(255, 165, 2, 2, '#ba7d5e');
    R(266, 164, 3, 3, '#b88265');
    R(248, 173, 5, 2, '#7c857b');
    for (let x = 108; x < 131; x += 5) {
      L(x, 164, x + 2, 166, '#776e71');
      R(x, 165, 2, 4, '#8d8691');
    }
  }

  if (index !== 3) {
    const anchors: Point2D[] = [[-3, 91], [154, 108], [333, 101], [543, 94]];
    for (let j = 0; j < 3; j++) {
      const [a, b] = anchors[j];
      const [e, f] = anchors[j + 1];
      for (let x = a; x <= e; x++) {
        const u = (x - a) / (e - a);
        const y = b + (f - b) * u + 11 * 4 * u * (1 - u);
        R(x, y, 1, 1, '#3f495a');
        R(x, y + 3, 1, 1, '#525866');
      }
    }
    for (const [x, y] of anchors.slice(1, 3)) {
      R(x, y - 4, 2, 177 - y, p.back);
      R(x - 5, y - 1, 12, 2, p.back);
      R(x - 4, y - 3, 2, 2, p.snow);
      R(x + 5, y - 3, 2, 2, p.snow);
    }
  }

  cityCache[index] = art;
  return art;
}
