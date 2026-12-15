import { ART_INK } from './constants';
import { pixelPen } from './pixelPen';

export interface UnitRenderModel {
  team: 'player' | 'enemy';
  type: string;
  x: number;
  y: number;
  animFrame: number;
  hitFlash: number;
  fireFlash: number;
  stunTimer: number;
  isTank: boolean;
  isMortar?: boolean;
  isBoss?: boolean;
  isJang?: boolean;
  phase2?: boolean;
  saluteTimer?: number;
  recoilTimer?: number;
  muzzleSmoke?: number;
  parachuting?: boolean;
  /** 当前关卡 p.snow，用于车顶 1–2px 积雪线 */
  snowColor?: string;
  /** v0.4 过场演员朝向覆盖（默认按阵营） */
  facing?: 1 | -1;
}

/** 1:1 定稿单位像素精灵绘制（含伞降、后坐、炮口白烟与敬礼帧） */
export function drawUnitSprite(ctx: CanvasRenderingContext2D, u: UnitRenderModel, tick: number): void {
  ctx.save();
  const dir = u.facing ?? (u.team === 'player' ? 1 : -1);
  const bodyRecoil = (u.recoilTimer ?? 0) > 0 && (u.isTank || u.isMortar) ? -dir * 2 : 0;
  const sway = u.parachuting ? Math.round(Math.sin(tick * 0.14 + u.x) * 3) : 0;
  ctx.translate(Math.round(u.x + bodyRecoil + sway), Math.round(u.y));
  ctx.scale(dir, 1);

  const { rect: R, line: L, poly: P } = pixelPen(ctx);
  const step = u.animFrame % 2;
  const flash = u.hitFlash > 0;
  const fire = u.fireFlash > 0;
  const ink = ART_INK.sprite;
  const skin = flash ? ART_INK.hitFlashBright : '#dfb088';
  const tag = u.team === 'player' ? ART_INK.playerTag : ART_INK.enemyTag;
  const team = u.team === 'player';

  if (u.parachuting) {
    L(-7, -28, -2, -16, '#a9b8b5');
    L(7, -28, 2, -16, '#a9b8b5');
    L(0, -30, 0, -16, '#a9b8b5');
    P([[-10, -28], [-7, -35], [0, -37], [7, -35], [10, -28]], ink);
    P([[-9, -28], [-6, -34], [0, -36], [6, -34], [9, -28]], '#d6d3be');
    R(-6, -33, 12, 2, '#889e92');
    R(-3, -35, 6, 1, '#f2eddc');
  } else {
    R(-6, 0, 13, 2, ART_INK.shadow);
  }

  if (u.type === 'hero_jeep') {
    R(-15, -2, 30, 3, '#29354080');
    R(-14, -9, 30, 6, ink);
    R(-14, -10, 20, 5, flash ? '#fff1d0' : '#8b9677');
    R(6, -9, 10, 5, '#73816f');
    R(-14, -6, 30, 2, '#a7a488');
    for (const x of [-12, 7]) {
      R(x, -6, 7, 6, ink);
      R(x + 2, -5, 3, 3, '#8c9790');
      R(x + 3, -4, 1, 1, '#47545a');
    }
    R(-12, -13, 3, 4, '#64776c');
    R(-6, -14, 7, 5, '#57695d');
    R(-5, -18, 5, 5, skin);
    R(-4, -18, 3, 1, '#f7d6a3');
    R(-1, -16, 2, 2, skin);
    L(6, -10, 4, -17, '#bcc6b4');
    R(3, -17, 3, 1, '#e0d7b7');
    R(6, -12, 4, 2, '#718d91');
    R(12, -8, 3, 2, '#f4d496');
    R(-14, -8, 2, 2, '#ce826a');
    R(-3, -8, 4, 1, tag);
    if (fire) {
      R(15, -10, 4, 2, '#ffd795');
      R(19, -10, 1, 1, '#eea16c');
    }
    if (Math.floor(tick / 11) % 3 === 0) {
      R(-4, -22, 1, 5, '#fff1b9');
      R(-6, -20, 5, 1, '#fff1b9');
    }
    if (u.snowColor) {
      R(-13, -10, 18, 1, u.snowColor);
      R(7, -9, 8, 1, u.snowColor);
    }
  } else if (u.type === 'jammer_van') {
    // v0.3 通讯干扰车：接地阴影 + 墨线车身 + 顶部积雪 + 天线电波（全部 pixelPen）
    R(-15, 0, 30, 3, ART_INK.shadow);
    R(-14, -11, 28, 9, ink);
    R(-13, -10, 26, 7, flash ? '#fff1d0' : '#6e7d82');
    R(5, -9, 8, 5, '#8b9a98');
    R(7, -8, 5, 3, '#a4b1ac');
    R(-12, -7, 14, 2, '#4b5a60');
    R(-10, -12, 8, 2, '#57695d');
    R(-8, -12, 4, 1, u.snowColor ?? '#dfe3d2');
    // 天线与脉冲电波
    L(-11, -12, -8, -24, '#bcc6b4');
    R(-10, -25, 5, 2, '#d69287');
    const pulse = Math.floor(tick / 10) % 2;
    R(-3, -24 + pulse, 6, 1, '#d69287aa');
    R(-1, -21 + pulse, 8, 1, '#d69287aa');
    R(2, -18 + pulse, 9, 1, '#d6928766');
    R(11, -14, 2, 4, '#a9b8b5');
    for (const wx of [-12, 6]) {
      R(wx, -6, 7, 6, ink);
      R(wx + 1, -5, 5, 4, '#47545a');
      R(wx + 3, -4, 2, 2, '#8c9790');
    }
    R(-13, -8, 2, 2, '#ce826a');
    R(-7, -8, 4, 1, tag);
    R(12, -7, 3, 2, '#f4d496');
    if (fire) {
      R(15, -9, 4, 2, '#ffd891');
      R(18, -8, 2, 1, '#cf8263');
    }
    if (u.snowColor) {
      R(-13, -11, 16, 1, u.snowColor);
      R(5, -10, 8, 1, u.snowColor);
    }
  } else if (u.isTank) {
    const big = Boolean(u.isJang);
    const hot = big && Boolean(u.phase2);
    if (big) ctx.scale(1.4, 1.4);
    const body = flash ? '#f6ebc7' : hot ? '#a4574f' : team ? '#879579' : '#76818a';
    const top = hot ? '#ce7962' : team ? '#b2b295' : '#9eaba8';
    P([[-16, -6], [-13, -8], [12, -8], [16, -5], [13, 0], [-12, 0]], ink);
    R(-12, -5, 25, 4, '#47565d');
    for (let x = -11; x < 13; x += 5) {
      R(x, -5, 4, 3, top);
      R(x + 1, -4, 2, 2, ink);
      R(x + step, -1, 2, 1, '#7b8989');
    }
    P([[-16, -7], [-12, -11], [7, -12], [15, -9], [16, -6], [-14, -5]], body);
    R(-11, -11, 17, 1, top);
    R(-8, -8, 3, 2, tag);
    R(3, -8, 7, 1, '#536466');
    P([[-8, -11], [-7, -15], [-2, -17], [5, -16], [9, -13], [7, -11]], body);
    R(-4, -16, 8, 1, top);
    R(5, -14, 14 - (fire ? 2 : 0), 2, ink);
    R(9, -14, 8, 1, top);
    if (big) {
      R(-8, -23, 1, 10, '#c1bbb0');
      R(-7, -23, 6, 4, hot ? '#cf8263' : '#b36d63');
      if (hot) {
        R(-11, -20 - (Math.floor(tick / 5) % 4), 2, 2, '#f2eddc');
        R(1, -22 - (Math.floor((tick + 3) / 5) % 4), 2, 2, '#f2eddc');
        R(6, -23, 4, 1, '#d69789');
        R(8, -25, 1, 4, '#d69789');
      }
    }
    if (fire) {
      R(18, -15, 4, 3, '#ffd891');
      R(21, -14, 3, 1, '#cf8263');
    }
    if ((u.muzzleSmoke ?? 0) > 0) {
      const s = 4 - (u.muzzleSmoke ?? 0);
      R(18 + s, -17 - s, 3 + s, 3 + s, '#f2eddc99');
    }
    if (u.snowColor) {
      R(-11, -12, 18, 1, u.snowColor);
      R(3, -10, 10, 1, u.snowColor);
    }
  } else {
    if (u.isBoss) ctx.scale(1.18, 1.18);
    const type = u.type;
    const agent = type === 'kc_agent';
    const blue = ['swc_elite', 'boss_jbj', 'boss_kim_or'].includes(type);
    const pale = ['mp_white', 'boss_kim_jg'].includes(type);
    const coat = flash
      ? ART_INK.hitFlashWarm
      : agent
        ? '#475662'
        : blue
          ? '#627887'
          : team
            ? '#82937b'
            : '#7d8992';
    const head = flash
      ? '#f9e6cd'
      : pale
        ? '#dae1cb'
        : type === 'boss_jeong'
          ? '#aeb2a9'
          : agent || blue || type === 'airborne1'
            ? '#34404d'
            : '#5d716c';
    const saluting = (u.saluteTimer ?? 0) > 0 && team;

    P([[-5, -11], [-3, -13], [-3, -17], [-2, -19], [1, -20], [4, -19], [5, -16], [5, -13], [4, -12], [6, -10], [5, -4], [2, -2], [-4, -3]], ink);
    if (saluting) {
      R(-2, -5, 2, 5, ink);
      R(1, -5, 2, 5, ink);
    } else {
      R(-3 - step, -5, 3, 5, ink);
      R(1 + step, -4, 2, 4, ink);
      R(-3 - step, -1, 3, 1, '#8c948c');
      R(1 + step, 0, 3, 1, ink);
    }
    P([[-4, -11], [-2, -13], [2, -13], [5, -10], [4, -4], [-4, -4]], coat);
    R(-4, -11, 2, 4, '#a3ab97');
    R(-3, -6, 7, 1, '#404e53');
    R(0, -6, 1, 1, '#d3b486');
    R(-3, -16, 6, 5, skin);
    R(2, -14, 2, 2, skin);
    R(1, -15, 1, 1, ink);
    R(-3, -14, 2, 2, '#b1836f');

    if (agent) {
      R(-3, -17, 6, 2, ink);
      R(0, -15, 3, 1, ink);
      P([[-4, -10], [-2, -12], [0, -10], [-1, -5]], '#677882');
    } else {
      P([[-4, -16], [-3, -18], [0, -19], [3, -18], [4, -16], [2, -15], [-4, -15]], head);
      R(-2, -18, 3, 1, pale ? '#f1e8ce' : '#8d9b8b');
      if (pale) R(1, -17, 1, 2, '#b97462');
    }

    R(-4, -10, 2, 2, tag);

    if (saluting) {
      L(2, -10, 5, -15, coat);
      R(3, -16, 3, 2, skin);
    } else if (type === 'boss_kim_or') {
      R(3, -11, 5, 2, ink);
      R(2, -7, 5, 2, ink);
      R(1, -10, 2, 2, skin);
      if (fire) {
        R(8, -12, 3, 2, '#ffd891');
        R(7, -8, 3, 2, '#f4a572');
      }
    } else {
      R(2, -10, 6, 2, ink);
      R(0, -10, 3, 2, skin);
      if (type === 'g30_inf') {
        P([[4, -12], [7, -12], [7, -5], [5, -3], [4, -5]], '#889b9e');
        R(5, -11, 1, 5, '#bac6ba');
      }
      if (type === 'div9_mortar') {
        R(-6, -12, 3, 7, '#586957');
        L(3, -7, 7, -12, '#a9b1a3');
        L(4, -7, 8, -12, ink);
      }
      if (fire) {
        R(8, -11, 3, 2, '#ffd895');
        R(11, -10, 1, 1, '#f4a572');
      }
      if ((u.muzzleSmoke ?? 0) > 0 && type === 'div9_mortar') {
        R(7, -15, 4, 4, '#f2eddc99');
      }
    }
  }

  if (u.stunTimer > 0) {
    R(-3 + (Math.floor(tick / 5) % 4), -22, 2, 1, '#a1d6d3');
    R(4 - (Math.floor(tick / 5) % 4), -24, 1, 2, '#a1d6d3');
  }

  ctx.restore();
}

/** 招募卡图标：只接收只读渲染模型，不查询 DOM */
export function drawUnitIcon(canvas: HTMLCanvasElement, unitId: string, isTank: boolean, isMortar: boolean): void {
  const vehicle = isTank || unitId === 'hero_jeep' || unitId === 'boss_jang' || unitId === 'def_jang';
  canvas.width = vehicle ? 39 : unitId === 'div9_mortar' || unitId === 'def_mortar' ? 26 : 19;
  canvas.height = vehicle ? 24 : 23;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;
  drawUnitSprite(
    ctx,
    {
      team: 'player',
      type: unitId,
      x: vehicle ? 16 : unitId === 'div9_mortar' || unitId === 'def_mortar' ? 10 : 7,
      y: 21,
      animFrame: 0,
      hitFlash: 0,
      fireFlash: 0,
      stunTimer: 0,
      isTank,
      isMortar
    },
    0
  );
}

/** 技能图标像素字模 */
export function drawSkillIcon(canvas: HTMLCanvasElement, key: string): void {
  const rows = SKILL_GLYPHS[key];
  if (!rows) return;
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;
  const colors: Record<string, string> = {
    a: '#ddbd8a',
    b: key === 'Q' ? '#9fb6a3' : '#a78f7a',
    c: key === 'E' ? '#d48872' : '#edc98e'
  };
  rows.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      if (ch === '.') return;
      ctx.fillStyle = colors[ch];
      ctx.fillRect(x + 1, y + 1, 1, 1);
    });
  });
}

const SKILL_GLYPHS: Record<string, string[]> = {
  Q: ['....aaaaaa....', '..aabbbbbbaa..', '.abbbaaaabbba.', 'abba......abba', 'abb........abb', '.aa........aa.', '.....aaaa.....', '....abbcba....', '...abbccbba...', '..abbccccbba..', '..abbbccbbba..', '..abbbbbbbba..', '..aaaaaaaaaa..'],
  W: ['......c.......', '.....ccc......', '....bcacb.....', '...bcaaacb....', '.bbbbaaabbbb..', '..bcaaaaaacb..', '...bcaaaacb...', '....caaacb....', '...caaacaac...', '...ccbbbbbcc..', '...bb....bbb..', '...bba..abb...', '....b....b....'],
  E: ['.........cc...', '..cccccccbcc..', '.caaaaaaaaac..', '.cbaaaaaaabc..', '.cabaaaababc..', '.caabbbbaabc..', '.caaabbaaaac..', '.caaabbbaaac..', '.caabaaaabac..', '.cababbaaabc..', '.cbbbbccbbbc..', '..ccccccccc...', '..............'],
  R: ['.....aa..a....', '....abcaab....', '...abbbaba....', '..abbbbbba....', '.abacbbbbba...', '.acbbabbbba...', '..aabbbabba...', '....abbbbaa...', '...abbbba.....', '..abbbbba.....', '..abbbbbba....', '.acccccccca...', '.aaaaaaaaaa...']
};
