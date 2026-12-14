import type { GameState } from './types';
import { spawnPapers } from './fx';
import { DEFENSE_TUNING } from '../data/tuning';

/**
 * 敌军波次编排与 BOSS 台词轮播。
 * 波次表完全来自 StageDef.waves，越往后 interval 越短、兵种池越强。
 */
export interface AiApi {
  spawnEnemy(unitId: string): void;
  speak(side: 'left' | 'right', text: string): void;
  toast(text: string): void;
}

export function updateAi(state: GameState, dt: number, api: AiApi): void {
  const waves = state.stage.waves;
  let wave = waves[0];
  for (const candidate of waves) {
    if (state.stageTime >= candidate.fromSec) wave = candidate;
  }
  if (!wave) return;

  state.enemySpawnTimer -= dt;
  if (state.enemySpawnTimer <= 0) {
    const pick = wave.pool[Math.floor(Math.random() * wave.pool.length)];
    api.spawnEnemy(pick);
    const jitter = 0.85 + Math.random() * 0.35;
    const windowSlowdown = state.counterWindow?.active ? DEFENSE_TUNING.windowEnemySpawnMult : 1;
    state.enemySpawnTimer = wave.interval * jitter * state.enemySpawnRate * windowSlowdown;
  }

  // BOSS 台词轮播
  const boss = state.units.find((u) => u.isBoss && u.team === 'enemy' && u.hp > 0);
  if (boss) {
    state.bossQuoteTimer -= dt;
    if (state.bossQuoteTimer <= 0) {
      state.bossQuoteTimer = 7;
      const quotes = state.stage.bossQuotes;
      if (quotes.length > 0) {
        api.speak('right', quotes[Math.floor(Math.random() * quotes.length)]);
      }
    }
  }

  // 卢载铉翻墙逃跑：沿人行道奔跑并抛洒机密文件
  if (state.ministerX > -20) {
    state.ministerX -= 54 * dt;
    if (state.tick % 9 === 0) spawnPapers(state, state.ministerX, 174, 1);
    if (state.ministerX < -20) state.ministerX = -40;
  }

  // 第四关武装直升机巡逻
  if (state.stage.paletteIndex === 3) {
    state.heliX -= 22 * dt;
    if (state.heliX < -40) state.heliX = 580;
  }
}
