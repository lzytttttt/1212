import { WORLD_H, WORLD_W } from '../art/constants';

export type ScaleMode = 'integer' | 'fill';

const SCALE_KEY = 'seoul-1979-rts.scale.v1';

/** 桌面端整数倍缩放锁定（docs/v0.2/02 §策略 C）；窄屏回退为铺满 */
export class ScreenScaler {
  private mode: ScaleMode;
  private readonly onResize: () => void;

  constructor(
    private readonly screen: HTMLElement,
    private readonly frame: HTMLElement,
    private readonly onChange: () => void
  ) {
    this.mode = this.loadMode();
    this.onResize = () => {
      this.refresh();
      this.onChange();
    };
    window.addEventListener('resize', this.onResize);
    window.visualViewport?.addEventListener('resize', this.onResize);
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(this.onResize).observe(this.frame);
    }
  }

  getMode(): ScaleMode {
    return this.mode;
  }

  modeLabel(): string {
    return this.mode === 'integer' ? '缩放:整数' : '缩放:铺满';
  }

  toggle(): ScaleMode {
    this.mode = this.mode === 'integer' ? 'fill' : 'integer';
    try {
      localStorage.setItem(SCALE_KEY, this.mode);
    } catch {
      // 隐私模式静默降级
    }
    this.refresh();
    this.onChange();
    return this.mode;
  }

  refresh(): void {
    const title = document.body.classList.contains('at-title');
    const available = this.frame.clientWidth;
    const integer = Math.floor(available / WORLD_W);
    if (title || this.mode === 'fill' || integer < 2) {
      this.screen.style.width = '100%';
      this.screen.style.height = '';
      return;
    }
    this.screen.style.width = `${WORLD_W * integer}px`;
    this.screen.style.height = `${WORLD_H * integer}px`;
  }

  private loadMode(): ScaleMode {
    try {
      return localStorage.getItem(SCALE_KEY) === 'fill' ? 'fill' : 'integer';
    } catch {
      return 'integer';
    }
  }
}
