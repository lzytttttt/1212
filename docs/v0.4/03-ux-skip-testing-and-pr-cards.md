# 《1979：汉城冬夜》v0.4 交互防拖沓、遗留修复、测试与 PR 任务卡

---

## 一、过场交互与“绝不拖沓”体验规范

动作/策略游戏做过场最怕惹怒老玩家。v0.4 必须把“尊重玩家时间”写进底层：

1. **统一按键与鼠标操作**
   - `Space` / `Enter` / 点击画布任意位置：打字机未播完 → 瞬间补全整句；已播完 → 立刻切下一句/下一步。
   - `Esc` 或点击画布右上角半透明像素按钮 `跳过 [ESC]`：0.18s 淡出，直接跳过整段过场进入下一阶段（绝不弹二次确认弹窗打断爽感）。
2. **已看记录与三档设置（`src/engine/saveSystem.ts`）**
   - 在 LocalStorage 存档结构中新增 `seenCutscenes: string[]` 与 `cutsceneMode: 'all' | 'unseen' | 'off'`（默认 `'unseen'`，即**首次自动播放，重打同一关自动跳过**）。
   - 标题页或战中设置栏增加「剧情演出：仅首次 / 完整 / 关闭」三档切换；图鉴（`codexView.ts`）中可顺手增加一个「胶片回放」入口，让喜欢的玩家随时重温已解锁过场。
3. **移动端/窄屏适配（`responsive.css`）**
   - 双人电话对峙时，在 `@media (max-width: 590px)` 下将左右立绘缩小为 `40×40` 贴边摆放，中间台词区扩大安全宽度，确保台词不折行溢出画布。

---

## 二、P0 顺手修复：v0.3 审查发现的 `2x` 急电读秒 Bug

在 `src/engine/world.ts`（第 968 行与第 1021 行）中，急电倒计时当前使用的是乘以 `state.speedMult` 的 `step`，导致 `2x` 倍速下 10 秒急电在现实 5 秒内超时。

**精确修改建议**：
```ts
// src/engine/world.ts
// 修改前：
// const step = realDt * state.speedMult * slow;
// ...
// state.telegram.timer -= step;

// 修改后：急电读秒按真实时间扣除（不受 2x 倍速加速，但受暂停控制）
if (state.telegram) {
  state.telegram.timer -= realDt;
  if (state.telegram.timer <= 0) {
    // 触发超时自动抉择逻辑...
  }
}
```
并在 `tests/gameplay.test.cjs` 中追加 1 条回归断言：设置 `speedMult = 2` 后步进 `realDt = 1.0` 共 5 次，验证 `telegram.timer` 仍剩余约 `5.0s` 而未提前超时。

---

## 三、调试接口与自动化回归测试（延续 v0.3 工程标准）

1. **调试钩子（`window.__seoul1979`）**
   - 新增 `window.__seoul1979.cutscene(id: string)`：一键直接跳转到指定过场（如 `pre_stage_6`、`ending_main`），极大加快分镜调优与截图验收效率。
   - 新增 `window.__seoul1979.cutsceneSkip()`：供无头 Chromium 自动化脚本测试跳过逻辑。
2. **单元测试（新增 `tests/cutscene.test.cjs`）**
   - **脚本完整性校验**：遍历 `src/data/cutscenes.ts` 所有脚本，校验每个 `portrait`、`spriteKey`、`paletteIndex` 均在合法注册表中，防止拼写错误导致运行时黑屏。
   - **推进与跳过状态机测试**：验证打字机未完成时 `advance()` 补全文字、完成后推进下一步；验证 `skip()` 在任意步骤都能在 ≤ 0.25s 内干净结束并置 `finished = true`。
   - **相机边界钳制测试**：测试极端 `camera(x: 0, y: 0, zoom: 1.0)` 与 `camera(x: 540, y: 230, zoom: 1.4)`，断言可见矩形严格落在 `[0, 540] × [0, 230]` 内，零越界露黑边。
   - **`seenCutscenes` 持久化测试**：验证首次播完写入存档，二次进入同关在 `'unseen'` 模式下直接跳过。

---

## 四、面向开发 / AI 编程助手的 v0.4 PR 拆分任务卡

延续仓库 `CLAUDE.md` / `AGENTS.md` 的干净协作节奏，建议拆分为 **4 个独立可验收 PR**：

| PR 序号 | 分支建议 | 核心范围 | 验收关键点 |
| :--- | :--- | :--- | :--- |
| **PR #1（P0）** | `fix/telegram-realtime-and-cutscene-core` | 修复 `world.ts` `2x` 急电读秒 + 搭建 `src/engine/cutscene.ts`、`src/render/cutsceneRenderer.ts`（含 Zoom-Clamped 虚拟相机）与 `main.ts` `AppScene` 状态机 | `tests/gameplay.test.cjs` 新增 2x 急电断言通过；`window.__seoul1979.cutscene('demo')` 可流畅跑通章节卡/相机摇镜/小人走位 |
| **PR #2（P1）** | `feat/portrait-anim-phone-duel-audio` | `portraitPainter.ts` 口型与眨眼微动画、`textOverlay.ts` 新增 `titleCard` & `phoneDialogue` 通道、`sequencer.ts` 锁轨与 `tension`/`epilogue` 轨、`synth.ts` 角色声纹/电话音 | 双人电话对峙镜头清晰无裁切、口型与声纹同步、非战斗态过场 BGM 正常启停无爆音 |
| **PR #3（P1）** | `feat/campaign-cutscene-scripts` | 编写 `src/data/cutscenes.ts` 正传 6 关战前/关键战后/终局过场 + 二周目开篇过场，实现战前过场无缝衔接 `battle.begin()` | 通关第 1 关与第 6 关无割裂黑屏；不再与旧 `dialogueModal.ts` 重复弹窗 |
| **PR #4（P2）** | `feat/cutscene-ux-replay-and-tests` | `saveSystem.ts` `seenCutscenes` + 三档剧情设置 + 图鉴胶片回放入口 + `tests/cutscene.test.cjs` 回归测试 + README 更新 | 二次进关自动略过；`Esc`/`Space` 手感干脆；`npm run build` 与全部测试 100% 通过 |
