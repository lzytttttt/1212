import { paintCity } from '../art/cityPainter';
import {
  buildNewspaperBreakdownLines,
  deriveNewspaperButtons,
  endlessNewspaperSummary,
  fmtNewsTime,
  newspaperStatRank,
  type NewspaperResult
} from '../data/newspaperPayload';

export type { NewspaperMode, NewspaperResult } from '../data/newspaperPayload';

export interface NewspaperHandlers {
  onRetry: () => void;
  onRestart: () => void;
  onTitle: () => void;
}

/** 复古《汉城号外》战报：支持正传/守城/无尽/每日挑战与 v0.3 复盘明细 */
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
    const time = fmtNewsTime(result.timeSec);
    this.setText('statTime', time);
    this.setText('statLosses', `${result.losses} / ${result.kills}`);
    this.setText('statRank', newspaperStatRank(result));

    if (result.mode === 'endless') {
      this.setText('newsHeadline', '景福宫寒夜未明！光化门阵地仍在死守');
      this.setText('newsWeather', '天气：特大暴雪，路面结冰');
      this.setText('newsSummary', endlessNewspaperSummary(result));
    } else if (result.mode === 'daily') {
      if (result.won) {
        this.setText('newsHeadline', '今日挑战告捷！特别任务目标顺利达成');
        this.setText('newsWeather', '天气：汉城雪夜，变体生效');
        this.setText(
          'newsSummary',
          `本报讯：今日特别挑战在异常条件下展开，指挥官顶住变体压力完成了作战目标。${
            result.daily?.newRecord ? ' 今日最佳纪录已刷新！' : ''
          }`
        );
      } else {
        this.setText('newsHeadline', '今日挑战受挫！特别任务未能完成');
        this.setText('newsWeather', '天气：暴雪压城，变体肆虐');
        this.setText(
          'newsSummary',
          '本报讯：今日特别挑战条件严苛，作战部队未能突破防线。参谋部建议重整队形后再战一次。'
        );
      }
    } else if (result.mode === 'coup') {
      if (result.won) {
        this.setText('newsHeadline', '双十二之夜尘埃落定！保安司全面接管汉城');
        this.setText('newsWeather', '天气：汉城大雪初霁');
        const extra = result.reverseJustUnlocked
          ? ' 另讯：首都警备司令部残部正在集结，二周目「汉城守夜人」与无尽「景福宫寒夜」已经解锁。'
          : '';
        this.setText(
          'newsSummary',
          `本报讯：经过一夜的激烈交锋，全斗焕指挥吉普、第1空输特战旅与卢泰愚麾下白马部队在汉城暴雪公路上留下累累弹坑与履带印。从汉南洞官邸、陆军本部、特战司令部、景福宫到汉江大桥与中央厅，全城要害均已挂起保安司旗帜，一个充满戏剧性的新时代就此拉开帷幕……${extra}`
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
      const parts: string[] = [];
      if (result.counterAttacks && result.counterAttacks > 0) {
        parts.push(`把握 ${result.counterAttacks} 次反攻窗口击毁通讯干扰车`);
      }
      if (result.outpostsDestroyed && result.outpostsDestroyed > 0) {
        parts.push(`摧毁敌方前进指挥所 ${result.outpostsDestroyed} 座`);
      }
      const commendation =
        parts.length > 0
          ? ` 另讯：守军${parts.join('，')}，为光化门防线赢得宝贵时间，首都警备司令部通令嘉奖。`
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

    // v0.3 复盘明细（v0.4.5：集中去重，变体只出现一行）
    const breakdown = document.getElementById('newsBreakdown');
    if (breakdown) {
      breakdown.textContent = '';
      const lines = buildNewspaperBreakdownLines(result);
      for (const line of lines) {
        const p = document.createElement('p');
        p.textContent = line;
        breakdown.append(p);
      }
      if (result.bestNote) {
        const p = document.createElement('p');
        p.className = 'record';
        p.textContent = result.bestNote;
        breakdown.append(p);
      }
    }

    const buttons = deriveNewspaperButtons(result);
    if (this.retryBtn) {
      this.retryBtn.classList.toggle('hidden', !buttons.showRetry);
      this.retryBtn.textContent = buttons.retryLabel;
    }
    if (this.playAgainBtn) {
      this.playAgainBtn.textContent = buttons.playAgainLabel;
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
