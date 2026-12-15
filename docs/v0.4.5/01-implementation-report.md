# 《1979：汉城冬夜》v0.4.5 实装与验收报告

> **基线**：`v0.4.0` 工作区（`08cf07c release: v0.3` + v0.4 改动）  
> **依据**：`docs/v0.4.5/00-playtest-review-and-fix-plan.md`  
> **日期**：2026-12-15

---

## 一、修复映射总览

### P0 级（全部完成）

| ID | 问题 | 实装 | 验收 |
| :--- | :--- | :--- | :--- |
| P0-1 | 无尽《汉城号外》波数恒为 0 | 新增 `src/data/newspaperPayload.ts`：`buildEndlessNewspaperResult` 统一生成 `endless: { wave, bestWave, newRecord }` 与复盘 notes；`main.ts finishRun` 调用；`newspaperView.ts` 正文/评级/最佳说明共用该数据源 | `tests/newspaper.test.cjs` 覆盖首次记录/破纪录/未破纪录；e2e 注入 `wave=12` 失败后 DOM 显示「第 12 波」且无「第 0 波」 |
| P0-2 | 手册打开过场不停 + 胶片回放软锁 | `isUiFrozen()` 全局守卫：`<dialog id="manual">` 或暂停菜单打开时冻结过场/战斗/固定步长累计器/BGM；`renderFilmReplay(..., locked)` 锁定回放并提示；`playCutscene` 使用 `stopActiveCutscene()` 安全收尾不丢旧回调；`finishCutscene` 结束时若 UI 仍冻结则自动暂停新战斗 | e2e：过场中开手册 3s 时间不增长、回放按钮全禁用且显示锁定说明、关闭手册后继续；替换过场不再产生 `running=false` 死局 |

### P1 级（全部完成）

| ID | 问题 | 实装 | 验收 |
| :--- | :--- | :--- | :--- |
| P1-1 | 窄屏标题裁切；1366×768/1280×720 战斗溢出 | `responsive.css`：≤590px 标题 `#titleModal` 改为自适应高度 + 2 列按钮网格 + ≤430px 压缩；桌面 `max-height:820px` 紧凑皮肤（隐藏 ticker、压缩 mast/live-head/hud/console、标题 shell 限宽 1080、战斗 shell `calc((100vh - 310px) * 2.348)` 控高） | e2e：390×844 已解锁 4 按钮完整在屏；1280×720/1366×768/1024×768/1440×900/1920×1080 `scrollHeight<=innerHeight+1` 且 6 单位卡 + 4 技能卡全可见；1366×768 标题无溢出 |
| P1-2 | `↑/↓` 车道方向相反 | `world.ts` 新增纯函数 `nextDeployLane(current, direction)`：自动时 `↑=upper / ↓=lower`，其余沿 `upper→center→lower→auto` 循环 | `gameplay.test.cjs` #14 全映射断言 + e2e 键盘事件 |
| P1-3 | 瞄准中暂停后点击静默取消 | `canCastSkill` 增加 `reason:'inactive'`；`confirmAimCast` 先校验后清除，暂停时保留瞄准并 toast；`skillBlockedToast` 统一原因反馈并置顶显示 | 单测 #14 + e2e：暂停点击后 `aimHint` 仍在、CP 不变、出现暂停提示；恢复后点击正常施放扣点进入冷却 |
| P1-4 | 过场右上隐形跳过热区 | 删除 canvas `x>=448 && y<=38` 判断，画布点击只走 `advanceCutscene()`；仅 `#cutsceneSkipBtn` / `Esc` 跳过；跳过不写入 `seenCutscenes` | e2e：点击世界坐标 `(460,20)` 命中 canvas 不跳过；点击跳过按钮回战斗且 `seen` 为空；完整播完才记已看 |
| P1-5 | `pre_stage_2` 士兵倒跑 | `run1/run2` `facing` 改为 `1`；`moveActor` 新增可选 `allowBackpedal` 契约 | `cutscene.test.cjs` #8 全脚本位移方向/朝向一致性断言 |
| P1-6 | 4 段战前标题卡时间漂移 | 标题卡统一关卡 `clock`：`pre_stage_1=19:00`、`pre_stage_4=01:10`、`pre_stage_5=03:20`、`pre_stage_6=04:40`、`pre_ng_plus=19:00`、`demo=19:00` | `cutscene.test.cjs` #8 日期+时分校验（`ending_main` 白名单） |
| P1-7 | 每日号外变体重复、失败文案矛盾 | `buildDailyNewspaperResult` 移除 notes 中重复变体行；`newspaperStatRank` 对每日失败固定「挑战失败」，`rank` 传 `null`；`buildNewspaperBreakdownLines` 兜底去重 | `newspaper.test.cjs` 3 组 + e2e 每日失败号外 |
| P1-8 | 无尽沿用守城引导/污染标记 | `defenseTutorialText(stage)` 数据驱动分支；无尽返回仅含路障固守/冲锋/抢修的文案；存档新增 `endlessTutorialSeen`；`recordEndlessResult` 不再修改 `defenseTutorialSeen`；手册拆分「F 抢修」「守城反攻」 | 单测 #14 + e2e 新档进无尽 toast 不含干扰车/前哨且 `defenseTutorialSeen=false, endlessTutorialSeen=true` |
| P1-9 | 守城干扰车难打、模拟未验证目标 | 四关 `jammerX=310`、`DEFENSE_TUNING.counterJammerX=310`、`jammer_van.speed=7`；守城敌方前哨生命调整为 340/350/360/540 使 R 炮火覆盖可拆；窗口提示文案修正；`balanceSim.ts` 机器人反攻窗口切冲锋、E 集火干扰车、R 覆盖右前哨、窗口外固守并预留 3 指挥点 | `gameplay.test.cjs` #15（40s 真实推进后 E+R+冲锋 10s 内击毁干扰车 `-15s`）；`npm run sim` 四策略 4/4，反攻 25 次、拆前哨 16 座 |

### P2 级（全部处理）

| ID | 处理 |
| :--- | :--- |
| P2-1 | `recordStageProgress(current, stageId, portraits)` 合并图鉴去重并落盘，`main.ts` 非终关战后传入 `[...runPortraits]`；终关仍由 `recordStageClear` 合并。`tests/gameplay.test.cjs` #14 覆盖去重/旧存档兼容。未新增「继续战役」按钮：当前存档未保存战中政策/累计时间，直接跳到中途关卡会破坏评级公平性；图鉴与已攻克关卡按关落盘，README/手册说明该规则 |
| P2-2 | 守城 2–4 关兜底对白使用 `dialogue:${stageId}` seen 键，遵守三档剧情模式与「仅首次」；对白期间锁 `tension` 轨并在关闭/跳过后交还（`DialogueModal.close(runCallback=false)` 支持取消） |
| P2-3 | 顶栏新增「菜单」（`in-game` 类，标题隐藏）；新增 `#pauseMenu` 弹层：继续 / 重开本关 / 返回片库；战斗中 `Esc` 打开（瞄准中先取消瞄准），暂停时冻结战斗/过场/急电读秒/BGM；重开按当前模式处理战役/每日/无尽 |
| P2-4 | `ENDLESS_SUPPLY = { healRatio: 0.03, resource: 30, commandPoints: 1 }` 单一事实源（main 与 sim 共用）；无尽 `firstWaveDelay 6 / waveInterval 10 / minInterval 6.8 / intervalDecay 0.12`，基础成长 5.5%/3.2%，15 波后额外 +4%/+2.2%/波，新增 15/20 波高阶池；sim 延长至 1200s 并输出真实阵亡波数、平均波间隔、政策/补给次数；护栏要求最高 ≥30 波且全部策略真实阵亡（本次 24–59 波） |
| P2-5 | `HudBridge` toast 改为最多 3 条等待队列（同文去重），玩家操作反馈支持 `urgent` 置顶；`warning` 保存并重置 timer；`clearTransient` 清理队列/气泡/warning；急电逾期自动代选合并为 `急电逾期：… [A] xxx —— 效果说明` 单条 |
| P2-6 | 单位卡/技能卡/抢修按钮改用 `aria-disabled` 视觉禁用但保持可点击，点击走 `requestDeploy` / `canCastSkill` / `repairBarricade` 统一原因 toast；抢修按钮显示实际费用 `F 抢修 -N`、资金不足加 `.poor` 变色并写入 title |
| P2-7 | `#telegramBar` 移除整条 `role=status aria-live=polite`，仅标题+正文 `.tg-body` 为 `role=status aria-live=polite aria-atomic=true`；倒计时与按钮区 `aria-live=off`；暂停冻结读秒在手册与 README 明确说明 |
| P2-8 | `CutscenePlayer.advance()` 在无文本步骤（标题卡/走位/镜头/等待）时快进当前批次到完成；`touchUi`（窄屏或 coarse pointer）显示 `[点击继续]`；跳过不记已看；兜底对白加入 BGM（见 P2-2） |
| P2-9 | 新增 `StageDef.tacticalTip`（正传六关 + defense-01），`Battle.begin()` 弹出局内提示，解决 `introDialogue` 死数据；`AGENTS.md` 文档路径修正为 `docs/v0.1/...`；调试参数拆为 `auto=1`（仅战前/兜底对白）与 `fast=1`（全部过场）；`?cutscene=post_stage_1/ending_main` 播完返回片库；回放战前过场 `getScene()` 返回 `cutscene_pre`；`debugApi.fastForward` 复用主循环消费队列/战痕/结算并遵守 UI 冻结；`package.json` 测试脚本纳入 `newspaper.test.cjs`，版本号/文档同步 0.4.5 |

---

## 二、过场镜头人物聚焦优化（用户追加要求）

- **引擎能力**：`src/engine/cutscene.ts`
  - `camera` 步骤支持 `focusActors: string[]`、`focusOffsetX/Y`。
  - `resolveCameraTarget` 取可见演员包围盒中心（落脚点 Y 略上移至躯干中心）并按 `clampCamera` 钳制。
  - 带 `focusActors` 的镜头用 0.6s 缓动追上构图目标，之后逐帧跟拍演员移动；无 `focusActors` 的镜头保持原固定机位/缓动逻辑。
- **脚本重构**：`src/data/cutscenes.ts` 全部 10 段胶片重新设定机位：
  - `pre_stage_1/3/4/6`、`post_stage_1`、`pre_ng_plus`：镜头跟随主角小队、车队/坦克与防守方，枪战瞬间切至开火者；`pre_stage_6` 先聚焦我方装甲小队，再摇至敌方 Boss 双人，最后以双方对峙构图收束。
  - `pre_stage_2`：跟拍奔跑宪兵横穿公路（同时修正朝向）。
  - `pre_stage_5`：跟拍桥头推进小队，炮击时切至敌方装甲车。
  - `demo`：同样改为跟拍 `lead/shield` 并在枪响时聚焦双人。
- **测试**：`tests/cutscene.test.cjs` #9 验证初始聚焦重心、走位中实时跟拍、终点构图、Zoom-Clamp 边界及全部脚本 `focusActors` 引用合法性。

---

## 三、命令验收结果

```text
npm run verify   → tsc --noEmit 0 errors；vite build 成功
npm test         → 29 / 29 通过（规则 16 + 过场/镜头 10 + 号外 3）
npm run sim      → 退出码 0
  · 正传四策略全部 6/6 通关
  · 守城四策略全部 4/4 通关；合计反攻 25 次、拆前哨 16 座（四关均 ≥1）
  · 无尽四策略均真实阵亡（最近一次 24 / 46 / 59 / 55 波；平均波间隔约 7.0–8.3s；
    政策 6 次 / 寒夜补给 2–13 次）
  · 每日样例（2026-12-15 / 2026-12-16）正常输出
```

### 无头 Chromium 实机走查（桌面 1366×768 / 1280×720 / 1024×768 / 1440×900 / 1920×1080，移动 390×844）

- 390×844 已解锁存档（含今日最佳）：4 个按钮、剧情模式、档案行完整位于 `.screen` 内，无裁切；
- 1366×768、1280×720、1024×768 战斗页 `scrollHeight <= innerHeight`，6 单位卡 + 4 技能卡全部首屏可见且可点击；1440×900/1920×1080 正常；
- 过场中打开手册：`snapshot.time` 不增长、`scene=cutscene_pre`、胶片回放按钮禁用并显示锁定说明；关闭手册后继续播放；
- 画布世界坐标 `(460,20)` 点击命中 `gameCanvas` 但不跳过；跳过按钮切回战斗且 `seenCutscenes` 未写入；完整播放后写入 seen，二次进入「仅首次」自动跳过；
- 守城 2–4 关兜底对白第二次进入不再弹出；
- `↑` 从自动选上道、`↓` 从自动选下道；暂停中确认 E 瞄准给出提示并保留瞄准，恢复后点击成功施放；
- 暂停菜单（`Esc` 或顶栏菜单）开启后战斗时间冻结、继续恢复；
- 无尽强制 `wave=12` 败北号外显示「第 12 波」；每日失败号外显示「挑战失败」且「生效变体」仅一行；
- 新档无尽首次提示只含「路障固守 / 冲锋 / 抢修」，不含干扰车/前哨；存档 `defenseTutorialSeen=false`、`endlessTutorialSeen=true`；
- `?cutscene=pre_stage_2` 回放期间 `getScene()=cutscene_pre`，`?cutscene=ending_main` 播完返回片库；
- 全流程无 `console.error` / 未捕获异常。

---

## 四、改动文件

- 新增：`src/data/newspaperPayload.ts`、`tests/newspaper.test.cjs`、`docs/v0.4.5/01-implementation-report.md`
- 引擎/数据：`src/engine/cutscene.ts`、`src/engine/world.ts`、`src/engine/saveSystem.ts`、`src/engine/aiController.ts`、`src/data/cutscenes.ts`、`src/data/stages.ts`、`src/data/endless.ts`、`src/data/units.ts`、`src/data/tuning.ts`、`src/data/schemas.ts`、`src/sim/balanceSim.ts`
- 渲染/UI：`src/main.ts`、`src/render/textFrame.ts`、`src/render/textOverlay.ts`、`src/ui/newspaperView.ts`、`src/ui/hudBridge.ts`、`src/ui/dialogueModal.ts`、`src/ui/codexView.ts`、`src/audio/sequencer.ts`
- 外壳/文档/配置：`index.html`、`src/styles/monitor.css`、`src/styles/responsive.css`、`AGENTS.md`、`CLAUDE.md`、`README.md`、`package.json`、`package-lock.json`、`tsconfig.tools.json`
- 测试：`tests/gameplay.test.cjs`、`tests/cutscene.test.cjs`、`tests/newspaper.test.cjs`
