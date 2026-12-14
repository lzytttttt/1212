/** 逻辑画布尺寸：全项目唯一允许的像素栅格 */
export const WORLD_W = 540;
export const WORLD_H = 230;

/** 路沿与人行道基线 */
export const CURB_Y = 184;

/** 柏油公路三车道 Y 轴区间（Milestone 2 主战场纵深带） */
export const ROAD_LANES = {
  upper: [194, 200] as const,
  center: [203, 211] as const,
  lower: [213, 218] as const,
  minY: 194,
  maxY: 218
};

/** 统一墨线与阵营识别色（见 docs/02_ART_CONSISTENCY_BIBLE.md） */
export const ART_INK = {
  sprite: '#26323c',
  portrait: '#303944',
  shadow: '#202b3378',
  playerTag: '#a3c9b3',
  enemyTag: '#d69287',
  hitFlashWarm: '#f8e4c2',
  hitFlashBright: '#fff4d1'
} as const;

export const SCENE_NAMES = ['汉南洞', '陆军本部', '特战司令部', '景福宫'] as const;
export const SCENE_CLOCKS = ['19:00', '22:10', '23:45', '01:10'] as const;
