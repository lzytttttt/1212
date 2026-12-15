import type { PolicyDef } from '../data/schemas';
import { branchLabel } from '../data/policies';

/** 战后 / 寒夜无尽三选一政策卡牌 */
export class UpgradeModal {
  private readonly modal: HTMLElement | null;
  private readonly cards: HTMLElement | null;

  constructor(private readonly onPick: (policy: PolicyDef) => void) {
    this.modal = document.getElementById('upgradeModal');
    this.cards = document.getElementById('upgradeCards');
  }

  open(pool: readonly PolicyDef[], headingText?: string): void {
    if (!this.cards) return;
    const picks = [...pool].slice(0, 3);
    this.cards.textContent = '';
    const heading = document.getElementById('upgradeTitle');
    if (heading) heading.textContent = headingText ?? '战后政策：三选一（继续深耕，或转投另一流派）';
    for (const policy of picks) {
      const button = document.createElement('button');
      button.dataset.branch = policy.branch;
      const body = document.createElement('div');
      const branch = document.createElement('small');
      branch.className = 'upg-branch';
      branch.textContent = `${branchLabel(policy.branch)} · TIER ${policy.tier}`;
      const title = document.createElement('div');
      title.className = 'upg-title';
      title.textContent = `★ ${policy.title}`;
      const desc = document.createElement('p');
      desc.textContent = policy.desc;
      body.append(branch, title, desc);
      const footer = document.createElement('div');
      footer.textContent = '投入该流派并进入下一关 ▶';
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
