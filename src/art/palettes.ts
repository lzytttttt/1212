export interface WinterPalette {
  id: string;
  sky: [string, string, string, string];
  mist: string;
  hill: string;
  ridge: string;
  far: string;
  city: string;
  back: string;
  stone: string;
  roof: string;
  snow: string;
  road: string;
  lamp: string;
  moon: [number, number, number];
}

/**
 * 1979 汉城冬夜定稿四套低饱和色板。
 * 任何新关卡色板必须保持相同的明度与低饱和区间。
 */
export const WINTER_PALETTES: readonly WinterPalette[] = [
  {
    id: 'hannam',
    sky: ['#23293f', '#5d536c', '#ae7c80', '#f2b68c'],
    mist: '#a58a95',
    hill: '#746979',
    ridge: '#505365',
    far: '#74707c',
    city: '#585b6b',
    back: '#454e5d',
    stone: '#9a9089',
    roof: '#575d69',
    snow: '#c6b6a9',
    road: '#4f525b',
    lamp: '#ffd191',
    moon: [401, 36, 13]
  },
  {
    id: 'mnd',
    sky: ['#182d36', '#34505d', '#6c8383', '#b2afa0'],
    mist: '#819590',
    hill: '#657b7c',
    ridge: '#4c666b',
    far: '#667c7c',
    city: '#50676d',
    back: '#3c555d',
    stone: '#919e94',
    roof: '#536c70',
    snow: '#c0c8b9',
    road: '#44565c',
    lamp: '#f4ca88',
    moon: [384, 32, 9]
  },
  {
    id: 'swc',
    sky: ['#162338', '#2e405a', '#566e82', '#94abb1'],
    mist: '#7e96a5',
    hill: '#5d7989',
    ridge: '#445d70',
    far: '#587382',
    city: '#445d70',
    back: '#334958',
    stone: '#839398',
    roof: '#526c79',
    snow: '#c1cfd0',
    road: '#3e5061',
    lamp: '#eab987',
    moon: [379, 41, 13]
  },
  {
    id: 'gbg',
    sky: ['#292638', '#594257', '#946273', '#d49986'],
    mist: '#a0838e',
    hill: '#7c687a',
    ridge: '#594d63',
    far: '#736779',
    city: '#5d5368',
    back: '#443f53',
    stone: '#a29895',
    roof: '#555366',
    snow: '#cbbab5',
    road: '#514b56',
    lamp: '#ffd091',
    moon: [435, 28, 14]
  }
] as const;

export function getPalette(index: number): WinterPalette {
  return WINTER_PALETTES[index] ?? WINTER_PALETTES[0];
}
