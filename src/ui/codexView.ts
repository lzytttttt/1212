import { drawPixelPortrait, type PortraitId } from '../art/portraitPainter';

const NAMES: Record<PortraitId, string> = {
  chun: '全斗焕',
  roh: '卢泰愚',
  heo: '许三守',
  jeong: '郑昇和',
  kim_jg: '金晋基',
  jbj: '郑柄宙',
  kim_or: '金五郎',
  jang: '张泰玩',
  jang_rage: '张泰玩（红温）'
};

/** 角色像素图鉴：56×56 头像板 + 扫描线，未解锁显示墨线剪影 */
export function renderCodex(
  container: HTMLElement,
  unlocked: readonly PortraitId[],
  all: readonly PortraitId[]
): void {
  container.textContent = '';
  for (const id of all) {
    const card = document.createElement('div');
    card.className = 'codex-card';
    const canvas = document.createElement('canvas');
    canvas.width = 56;
    canvas.height = 56;
    canvas.className = 'codex-face';
    const label = document.createElement('span');
    label.textContent = NAMES[id] ?? id;
    if (unlocked.includes(id)) {
      drawPixelPortrait(canvas, id, 0);
    } else {
      const locked = document.createElement('b');
      locked.className = 'codex-locked';
      locked.textContent = '？';
      card.append(canvas, locked, label);
      container.append(card);
      continue;
    }
    card.append(canvas, label);
    container.append(card);
  }
}
