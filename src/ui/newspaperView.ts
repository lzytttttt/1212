import { paintCity } from '../art/cityPainter';
import type { CampaignMode } from '../data/schemas';
import { rankLabel, type RankId } from '../engine/saveSystem';

export interface NewspaperResult {
  won: boolean;
  mode: CampaignMode;
  timeSec: number;
  kills: number;
  losses: number;
  rank: RankId;
  sceneIndex: number;
  reverseJustUnlocked: boolean;
  /** 二周目反攻窗口成功次数 */
  counterAttacks?: number;
}

export interface NewspaperHandlers {
  onRetry: () => void;
  onRestart: () => void;
  onTitle: () => void;
}

/** 复古《汉城号外》战报 */
export class NewspaperView {
  private readonly modal: HTMLElement | null;
  private readonly retryBtn: HTMLButtonElement | null;
  private readonly playAgainBtn: HTMLButtonElement | null;

  constructor(handlers: NewspaperHandlers) {
    this.modal = document.getElementById('newspaperModal');
    this.retryBtn = document.getElementById('retryStageBtn') as HTMLButtonElement | null;
    this.playAgainBtn = document.getElementById('playAgainBtn') as HTMLButtonElement | null;
    this.retryBtn?.addEventListener('click', () => {
      this.hide();
      handlers.onRetry();
    });
    this.playAgainBtn?.addEventListener('click', () => {
      this.hide();
      handlers.onRestart();
    });
    document.getElementById('backToTitleBtn')?.addEventListener('click', () => {
      this.hide();
      handlers.onTitle();
    });
  }

  hide(): void {
    this.modal?.classList.add('hidden');
  }

  show(result: NewspaperResult): void {
    const time = `${String(Math.floor(result.timeSec / 60)).padStart(2, '0')}:${String(
      Math.floor(result.timeSec % 60)
    ).padStart(2, '0')}`;
    this.setText('statTime', time);
    this.setText('statLosses', `${result.losses} / ${result.kills}`);
    this.setText('statRank', rankLabel(result.mode, result.rank));

    if (result.mode === 'coup') {
      if (result.won) {
        this.setText('newsHeadline', '双十二之夜尘埃落定！保安司全面接管汉城');
        this.setText('newsWeather', '天气：汉城大雪初霁');
        const extra = result.reverseJustUnlocked
          ? ' 另讯：首都警备司令部残部正在集结，二周目「汉城守夜人」视角已经解锁。'
          : '';
        this.setText(
          'newsSummary',
          `本报讯：经过一夜的激烈交锋，全斗焕指挥吉普、第1空输特战旅与卢泰愚麾下白马部队在汉城暴雪公路上留下累累弹坑与履带印。清晨时分，从汉南洞官邸到景福宫光化门，全城要害均已挂起保安司旗帜，一个充满戏剧性的新时代就此拉开帷幕……${extra}`
        );
      } else {
        this.setText('newsHeadline', '保安司行动受挫！首都防线成功击退叛军');
        this.setText('newsWeather', '天气：汉城暴雪严寒');
        this.setText(
          'newsSummary',
          '本报讯：昨晚爆发的武装冲突已于拂晓前平息。陆军本部与首都警备司令部官兵成功顶住了保安司的猛烈进攻，张泰玩司令官亲自驾驶重型坦克稳定了局势，汉城暂时恢复平静。'
        );
      }
    } else if (result.won) {
      this.setText('newsHeadline', '光化门防线屹立不倒！首都守军守住汉城');
      this.setText('newsWeather', '天气：暴雪渐止，汉江封冻');
      const commendation =
        result.counterAttacks && result.counterAttacks > 0
          ? ` 另讯：守军把握 ${result.counterAttacks} 次反攻窗口夺回中场要害，为光化门防线赢得宝贵时间，首都警备司令部通令嘉奖。`
          : '';
      this.setText(
        'newsSummary',
        `本报讯：保安司的装甲纵队在光化门公路上被首都警备司令部与特战司残部死死挡住。张泰玩司令官的“粉碎叛军号”在弹坑与履带印之间来回机动，郑柄宙与金五郎的忠义特战兵守住了最后一座通信电台。天亮时，汉城仍在守军手中，历史在暴雪中留下了另一种可能……${commendation}`
      );
    } else {
      this.setText('newsHeadline', '保安司突破光化门！首都警备司令部失守');
      this.setText('newsWeather', '天气：暴雪压城');
      this.setText(
        'newsSummary',
        '本报讯：保安司装甲部队在凌晨突破光化门最后防线，首都警备司令部与特战司令部余部被迫撤退。汉城街头只剩履带印、弹坑与散落的传单。全斗焕的指挥吉普停在景福宫前，第五共和国的时代在雪夜里正式开启。'
      );
    }

    const retryBtn = this.retryBtn;
    if (retryBtn) retryBtn.classList.toggle('hidden', result.won);
    if (this.playAgainBtn) {
      this.playAgainBtn.textContent = result.mode === 'coup' ? '重返 1979' : '重守汉城';
    }

    const canvas = document.getElementById('newsScene') as HTMLCanvasElement | null;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.imageSmoothingEnabled = false;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(paintCity(result.sceneIndex), 0, 75, 540, 105, 0, 0, 540, 105);
      }
    }
    this.modal?.classList.remove('hidden');
  }

  private setText(id: string, text: string): void {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  }
}
