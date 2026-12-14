import type { PolicyDef } from '../data/schemas';

/** 战间三选一强化卡牌 */
export class UpgradeModal {
  private readonly modal: HTMLElement | null;
  private readonly cards: HTMLElement | null;

  constructor(private readonly onPick: (policy: PolicyDef) => void) {
    this.modal = document.getElementById('upgradeModal');
    this.cards = document.getElementById('upgradeCards');
  }

  open(pool: readonly PolicyDef[]): void {
    if (!this.cards) return;
    const picks = [...pool].sort(() => Math.random() - 0.5).slice(0, 3);
    this.cards.textContent = '';
    for (const policy of picks) {
      const button = document.createElement('button');
      const body = document.createElement('div');
      const title = document.createElement('div');
      title.className = 'upg-title';
      title.textContent = `★ ${policy.title}`;
      const desc = document.createElement('p');
      desc.textContent = policy.desc;
      body.append(title, desc);
      const footer = document.createElement('div');
      footer.textContent = '选择并进入下一关 ▶';
      button.append(body, footer);
      button.addEventListener('click', () => {
        this.close();
        this.onPick(policy);
      });
      this.cards.append(button);
    }
    this.modal?.classList.remove('hidden');
  }

  close(): void {
    this.modal?.classList.add('hidden');
  }
}
