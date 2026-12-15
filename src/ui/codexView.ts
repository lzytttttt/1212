import { drawPixelPortrait, type PortraitId } from '../art/portraitPainter';
import type { CutsceneScript } from '../data/schemas';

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

/** v0.4 图鉴「胶片回放」：已观看过场可随时重温，未解锁显示 ???；locked 时禁止回放 */
export function renderFilmReplay(
  container: HTMLElement,
  scripts: readonly CutsceneScript[],
  unlockedIds: readonly string[],
  onPlay: (id: string) => void,
  locked = false
): void {
  container.textContent = '';
  if (locked) {
    const notice = document.createElement('p');
    notice.className = 'film-replay-locked';
    notice.textContent = '过场播放中无法回放，请先结束当前过场。';
    container.append(notice);
  }
  for (const script of scripts) {
    if (script.id === 'demo') continue;
    const unlocked = unlockedIds.includes(script.id);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'film-card';
    button.disabled = !unlocked || locked;
    button.dataset.cutsceneId = script.id;
    if (locked) button.title = '过场播放中无法回放';
    const tag = document.createElement('small');
    tag.textContent =
      script.timing === 'pre' ? '战前胶片' : script.timing === 'ending' ? '终章胶片' : '战后胶片';
    const title = document.createElement('b');
    title.textContent = unlocked ? (script.label ?? script.id) : '？？？ 尚未观看';
    button.append(tag, title);
    if (unlocked && !locked) {
      button.addEventListener('click', () => onPlay(script.id));
    }
    container.append(button);
  }
}
