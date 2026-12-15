# 《1979：汉城冬夜》v0.4 全面试玩审查 & v0.4.5 修复方案

> **审查对象**：`0.4.0`（`v0.4《冬夜胶片》`工作区版本；基于 `08cf07c release: v0.3` + 未提交 v0.4 改动）  
> **审查日期**：2026-12-15  
> **审查方式**：源码走查 + `typecheck` / `test` / `sim` 命令验收 + 桌面/窄屏无头 Chromium 实机走查（含 `390×844`、`500×900`、`1024×768`、`1280×720`、`1366×768`、`1440×900`、`1920×1080`）  
> **文档定位**：本文档只形成 **v0.4.5 修复与回归方案**，不包含运行时代码改动。

---

## 一、审查结论摘要

**总体判断**：v0.4 的过场引擎、三档剧情模式、胶片回放、音频升级与 20 组回归测试整体质量仍然在线，控制台零报错，正常通关/失败/升级/每日/守城流程均可走通。但实机试玩与边界走查发现 **2 个 P0 级流程缺陷、9 个 P1 级功能/体验/一致性问题、9 个 P2 级打磨项**，集中在四类：

1. **结算数据断链**：无尽模式《汉城号外》波数全部显示 `0`；每日挑战《汉城号外》变体行重复、失败文案不一致。
2. **过场/手册状态机漏洞**：过场中打开「操作说明」不会暂停，战斗会在手册背后开打；再点胶片回放会跳过旧过场但不触发 `battle.begin()`，直接卡死在不可操作状态。
3. **界面与数据一致性**：窄屏解锁后的标题页内容被裁切；`1366×768`/`1280×720` 常见笔记本视口战斗页纵向溢出；`↑/↓` 车道键方向相反；过场 `pre_stage_2` 士兵倒着跑；4 段过场标题时间与关卡时钟矛盾；无尽模式错用守城反攻/前哨提示。
4. **验证盲区**：现有 20 组测试全部通过，但多为引擎/DOM-free 单测，未覆盖结算视图、手册与过场交互、响应式尺寸、车道键方向与过场数据方向/时间线；平衡模拟对守城反攻/前哨与无尽真实终局覆盖不足。

### 命令验收基线

| 命令 | 结果 |
| :--- | :--- |
| `npm run typecheck` | 0 errors |
| `npm test` | 20 / 20 通过（v0.3 规则 13 + v0.4 过场 7） |
| `npm run sim` | 正传 4 策略 6/6 通关；守城 4 策略 4/4 通关但 **拆前哨 0 座、反攻合计仅 5 次**；无尽 3/4 策略 420s 仍存活于第 87 波；每日样例 1 胜 1 负 |
| 浏览器走查 | 标题/手册/过场/战斗/守城/升级/无尽/每日/终局流程均无未捕获异常或 `console.error` |

### 问题统计

| 优先级 | 数量 | 含义 |
| :--- | :---: | :--- |
| **P0** | 2 | 核心模式结算错误或可复现软锁，必须在 0.4.5 修复 |
| **P1** | 9 | 影响核心体验、数据一致性或常见设备可用性，建议 0.4.5 全部修复 |
| **P2** | 9 | 体验打磨、可访问性、平衡与工程债，可进入 0.4.5 或紧随其后的小版本 |

---

## 二、问题总表

| ID | 优先级 | 模块 | 问题一句话 | 主要证据 |
| :--- | :---: | :--- | :--- | :--- |
| P0-1 | P0 | 结算/无尽 | 无尽《汉城号外》波数恒为 0，新纪录丢失 | `main.ts:741-756` 未传 `endless` 字段；`newspaperView.ts:80-90` 回落 `?? 0` |
| P0-2 | P0 | 过场/手册 | 过场中打开手册不暂停；手册内点胶片回放会软锁 | `main.ts:1003-1022, 330-363, 390-412, 1216-1228` |
| P1-1 | P1 | 响应式 | 解锁后窄屏标题裁切；1366×768/1280×720 战斗页纵向溢出 | `responsive.css:34-39, 107-125`；实测 `scrollHeight` 与裁切量 |
| P1-2 | P1 | 输入 | `↑/↓` 切换出兵车道方向相反 | `world.ts:392-397` + `main.ts:1129-1133` |
| P1-3 | P1 | 输入/技能 | E/R 瞄准中暂停后再点击，瞄准静默取消且不施放 | `main.ts:280-290, 1069-1088, 1135-1140` |
| P1-4 | P1 | 过场输入 | 右上角隐形跳过热区远大于按钮，易误触跳过整段过场 | `main.ts:1069-1081`；实测 `world(460,20)` 命中 canvas 仍跳过 |
| P1-5 | P1 | 过场数据 | `pre_stage_2` 两名士兵向右跑却面朝左（倒走） | `cutscenes.ts:215-223` |
| P1-6 | P1 | 过场数据 | 4 段过场标题时间与关卡时钟/对白矛盾 | `cutscenes.ts:358,416,485,619` vs `stages.ts` clock |
| P1-7 | P1 | 结算/每日 | 每日号外「生效变体」重复两行；失败评级显示矛盾 | `main.ts:787-793` + `newspaperView.ts:95,167-169` |
| P1-8 | P1 | 引导/无尽 | 无尽沿用守城微引导与手册文案，提示不存在的反攻/前哨 | `main.ts:701`、`world.ts:311-316`、`index.html:236` |
| P1-9 | P1 | 守城平衡/模拟 | 反攻窗口干扰车在固守姿态下几乎打不到，模拟从未验证前哨 | `stages.ts` 守城配置、`combat.ts:56-61`、`sim` 输出 |
| P2-1 | P2 | 存档/成长 | 图鉴仅在通关最终关时落盘；标题无「继续战役」 | `saveSystem.ts:203,228-246`、`main.ts:903` |
| P2-2 | P2 | 剧情一致性 | 守城 2–4 关兜底对话无视「仅首次」模式且无 BGM | `main.ts:675-681`、`frame` 音乐逻辑 |
| P2-3 | P2 | 流程体验 | 战斗/过场中没有返回片库、重开本关或暂停菜单入口 | 全局搜索仅结算/标题有 `returnToTitle` |
| P2-4 | P2 | 平衡/模拟 | 无尽卡池满后每 3 波补给过强，官方模拟 420s 截断掩盖真实终局 | `main.ts:1257-1266`、`balanceSim.ts:289-341,393` |
| P2-5 | P2 | HUD 提示 | 单一 toast/warning 槽互相覆盖；急电自动代选覆盖效果说明 | `hudBridge.ts:499-528`、`world.ts:1030-1042` |
| P2-6 | P2 | HUD 可用性 | 禁用按钮点击无反馈；抢修费用/缺钱原因不直观 | `hudBridge.ts:276-322, 388-399` |
| P2-7 | P2 | 可访问性/急电 | 急电条在 `aria-live` 区域内以 10Hz 更新倒计时；暂停可冻结读秒 | `index.html:96-101`、`main.ts:1244-1245` |
| P2-8 | P2 | 过场体验 | 标题卡阶段 Space/Enter 无响应；触屏仍显示 `[SPACE]`；跳过即记已读；兜底对话静音 | `cutscene.ts:522-548`、`textOverlay.ts:208-215`、`main.ts:373-375` |
| P2-9 | P2 | 内容/文档/测试 | 过场关卡的 `introDialogue` 成为死数据；`AGENTS.md` 文档路径失效；调试参数与测试盲区 | `main.ts:667-681`、`AGENTS.md:4`、`cutscene.test.cjs` |

---

## 三、P0 级问题详述

### P0-1 无尽《汉城号外》波数全部显示 0

**复现**
1. 进入无尽模式，推进到任意波数（如实机注入 `state.endless.wave = 12` 后触发基地被毁）。
2. 结算号外显示：
   - 历史评级：`第 0 波`
   - 正文：`保安司阵地坚守到第 0 波后终于被突破……历史最佳：第 0 波。`
   - 同页复盘却写着：`坚守波数：第 12 波`、`历史最佳：第 12 波`、`★ 新纪录：寒夜最佳波数已刷新！`

**根因**
- `src/main.ts:741-756` 调用 `newspaper.show({...})` 时没有传 `NewspaperResult.endless`。
- `src/ui/newspaperView.ts:79-91` 使用 `result.endless?.wave ?? 0`、`result.endless?.bestWave ?? 0`、`result.endless?.newRecord`，全部回落为 0 / false。
- `save` 中的 `endlessBest` 与 `performanceNotes` 实际是正确值，造成同屏自相矛盾。

**修复方案**
1. `finishRun` 无尽分支传入：
   ```ts
   endless: { wave, bestWave: result.best.wave, newRecord: result.newRecord },
   ```
2. `NewspaperView.show` 对 `mode === 'endless'` 增加缺字段防御：`wave` 使用 `result.endless?.wave ?? 0` 时不应与复盘提示冲突；更建议把结算数据构造提取为纯函数（供单测直接断言）。
3. `bestNote` 与号外正文的「新纪录/历史最佳」只在同一数据源上生成，避免双写。

**验收**
- 无尽失败且 `wave=12` 时：历史评级 `第 12 波`、正文含 `坚守到第 12 波`、若首次纪录则含新纪录字样、否则 `历史最佳：第 N 波`。
- 回归测试至少覆盖：首次记录、破纪录、未破纪录三种 payload。

---

### P0-2 过场中打开「操作说明」不暂停 + 胶片回放导致软锁

**复现 A：手册打开期间过场继续播放，战斗在背后开打**
1. 首次进入正传第一关（或标题选「完整」模式），进入战前过场 `pre_stage_1`。
2. 点击顶栏「操作说明」。此时 `battle.state.running === false`，`manualResume === false`，过场播放器并未暂停。
3. 等待/步进过场直至结束：`appScene` 变为 `battle`，`battle.state.running === true`，`manual.open === true`，战斗在手册背后实时进行，玩家可能在看手册时掉血甚至失败。

**复现 B：手册内点击胶片回放后软锁（不可操作）**
1. 接上，在过场进行中打开手册，点击「胶片回放」任一已解锁胶片。
2. `replayCutsceneById` → `playCutscene` 检测到已有 `activeCutscene`，执行 `activeCutscene.player.skip(); activeCutscene = null;`，**没有调用旧过场的 `onComplete`**，所以 `battle.begin()` 永远不会执行。
3. 回放结束后 `before === 'cutscene_pre'` 分支把 `appScene` 设为 `battle`，但 `battle.state.running === false`；实测最终状态：`scene='battle'`、`cut=null`、`running=false`、`paused=false`、全部单位卡 `disabled=true`，只能刷新页面。

**根因**
- `src/main.ts:1003-1022` 只对「正在运行且未暂停的战斗」执行暂停/恢复，没有处理 `activeCutscene` 与对话框状态。
- `src/main.ts:1216-1228` 帧循环在 `manual.open` 时仍更新过场；过场结束后 `battle.begin()` 启动战斗，帧循环也不感知手册仍打开。
- `src/main.ts:330-334` 替换 `activeCutscene` 时直接丢弃旧实例，不保证其完成回调执行。
- `src/main.ts:1011-1014` 在过场中仍允许点击胶片回放。

**修复方案**
1. **全局 UI 暂停守卫**：在帧循环开头判断 `<dialog id="manual">` 是否打开；打开时冻结过场 `player.update` 与战斗 `battle.update`（同时不推进 `cutsceneAccumulator` / `accumulator`），关闭后恢复（保留原有 `manualResume` 逻辑，只用于战斗暂停按钮/音乐状态同步）。
2. **手册期间禁用胶片回放**：`activeCutscene !== null` 时 `renderFilmReplay` 不渲染/禁用回放按钮（或回调中直接 return 并提示「过场播放中无法回放」）。
3. **替换过场必须安全收尾**：`playCutscene` 若遇到已有 `activeCutscene`，应显式调用安全收尾（例如先 `old.player.skip(); finishCutscene(true);` 但需要避免其 `onComplete` 启动旧战斗；更稳妥的是让胶片回放仅允许在 `title` / `battle` 场景且无过场时触发）。
4. **防御性处理**：`finishCutscene` / 过场 `onComplete` 若检测到 `manual.open`，应保持战斗 `paused=true`，在手册关闭时再决定是否 `begin()`/恢复。

**验收**
- 过场中打开手册 10 秒，过场不推进、不自动开战；关闭手册后从原进度继续。
- 过场中打开手册时胶片回放按钮不可用或有明确 toast，不出现 `running=false` 的 battle 场景。
- 战斗中打开手册仍能暂停/恢复战斗；2x 速度设置保留。
- 自动化 e2e 覆盖：过场中开手册 → 等 3s → 关手册 → 过场仍可继续；点击回放（若允许）结束后战斗正常运行或正确回到原场景。

---

## 四、P1 级问题详述

### P1-1 窄屏解锁标题裁切 + 常见笔记本视口纵向溢出

**实测数据**

| 视口 | 页面 | 实测结果 |
| :--- | :--- | :--- |
| `390×844`（全新存档） | 标题 | 屏幕高 260px，`cover-copy` 高 262px，基本贴边（可接受） |
| `390×844`（已解锁 `reverseUnlocked=true` + 今日最佳） | 标题 | 4 个按钮竖向堆叠，`cover-copy` 高 **357px**，顶部超出 49px、底部超出 48px；`剧情演出` 三档与档案行被裁切 |
| `500×900`（已解锁 + 今日最佳） | 标题 | `cover-copy` 高 283px，上下各超出 11px |
| `1366×768` | 战斗 | `scrollHeight=876`；`.console` 底部 840、`.ticker` 底部 870，单位/技能卡下半部与底部滚动条被折在首屏外 |
| `1280×720` | 战斗 | `scrollHeight=856`；`.console` 底部 820、`.ticker` 底部 850 |
| `1024×768` | 战斗 | `scrollHeight=840` |
| `1440×900` / `1920×1080` | 战斗 | 正常（`scrollHeight` 等于视口高度） |
| `1366×768` | 标题 | `scrollHeight=848`，战役选景/快报被折在首屏外 |

**根因**
- `src/styles/responsive.css:34-39` 在 `<=590px` 把 `.at-title .screen` 锁死为 `height: 260px`，配合 `.screen { overflow: hidden }` 与 `.frame { overflow: hidden }`；解锁后按钮换行增多，`cover-copy` 垂直居中后上下同时被裁。
- `src/styles/responsive.css:107-125` 的 `max-width: max(885px, calc(234.78vh - 690px))` 与整数缩放共同导致 720/768 高度下画布仍为 415–460px 高；`mast + live-head + monitor + hud + console + ticker` 总高约 840–876px。
- 1280×720 下整数倍 `floor(外壳/540)=1 < 2` 触发回退铺满（425px 高），但仍溢出 136px。

**修复方案**
1. **窄屏标题**
   - `<=590px`：`.title-actions` 改为 2 列 grid（`grid-template-columns: repeat(2, minmax(0, 1fr))`），压缩按钮 `gap/padding/字体`；或让 `.at-title .screen` 高度随内容自适应并允许标题区滚动（背景 canvas 可绝对定位拉伸）。
   - 4 个按钮 + 剧情模式 + 档案行在 `390px` 宽、已解锁存档下必须完整可见；可用 `@media (max-width: 430px)` 进一步压缩标题字号与 `.cover-date`。
2. **桌面低高度适配（<=820px 高）**
   - 战斗页目标：`1366×768` 与 `1280×720` 首屏无纵向滚动且 6 张单位卡、4 张技能卡完整可见。
   - 可选组合：`max-height: 820px` 时隐藏 `.ticker`、合并/压缩 `.live-head` 或将其并入 `.monitor-bar`、把 `.mast` 压到 40px、收紧 `.control-card` 内边距与描述行；或者给 `ScreenScaler` 增加 `fit-height` 上限并用非整数铺满/严格 2x 二选一做明确策略（若保持整数缩放，则优先压缩页面 chrome）。
   - 标题页同样保证主按钮与战役选景在 768 高度下尽量首屏可见。
3. 回归检查：将上述断点写入 e2e/截图脚本，断言无横向滚动、无关键元素被 `overflow:hidden` 裁切、`scrollHeight <= innerHeight + 1`。

---

### P1-2 `↑/↓` 出兵车道方向相反

**复现**
- 开局默认 `auto`（自动）：按 `ArrowUp` → 变为 `lower`（下·侧翼）；按 `ArrowDown` → 变为 `upper`（上·掩体）。
- 实测序列：`auto --↑→ lower --↓→ auto --↓→ upper --↓→ center`。

**根因**
- `src/engine/world.ts:392-397`：`order = ['auto', 'upper', 'center', 'lower']`，`cycleDeployLane(direction)` 取 `index + direction`。
- `src/main.ts:1131`：`ArrowUp ? -1 : 1`，于是 `auto` 向上取到数组末尾 `lower`，向下取到 `upper`。

**修复方案**
- 明确符合直觉的映射并在 README/手册写明，例如：
  - `auto` 时 `↑ → upper`、`↓ → lower`；
  - 其余状态沿「上→中→下→自动」向下循环，反向上循环（或直接保留循环但保证 `auto` 起步的上下方向正确）。
- 建议在 `world.ts` 提供纯函数/明确单测，而不是把方向逻辑埋在键盘回调里。

**验收**
- 单测覆盖：`auto + ↑ = upper`、`auto + ↓ = lower`、`upper + ↓ = center`、`center + ↓ = lower`、`lower + ↓ = auto` 及对应反向。
- 手册 `↑/↓` 说明与实际一致。

---

### P1-3 技能瞄准中暂停后静默取消

**复现**
1. 战斗中有 2 点指挥点，按 `E` 进入西冰库传票瞄准（提示条出现、技能卡高亮）。
2. 按空格暂停（`state.paused = true`）。
3. 点击公路确认落点：瞄准提示消失，但 `commandPoints` 仍为 2、`skillCooldowns.e = 0`，技能既未施放也无任何 toast 提示。

**根因**
- `src/main.ts:1135-1140` 允许瞄准状态下切换暂停。
- `src/main.ts:280-290` `confirmAimCast()` 先清空 `aimingSkill` 并隐藏 UI，再调用 `current.castSkill(skill, x)`；后者在 `paused` 时直接 `return false`（`world.ts:797-799`）。
- 同理，暂停时按 `E`/`R` 走 `canCastSkill` 返回 `{ ok:false }` 无 `reason`（`world.ts:788`），也是静默无响应。

**修复方案**
- 方案 A（推荐）：进入瞄准后按暂停键 = 取消瞄准并暂停，或暂停时禁止进入/保留瞄准；`confirmAimCast` 在清除状态前先 `const check = current.canCastSkill(skill)`，`ok=false` 时按 reason 给出 toast 并保留瞄准（或明确取消）。
- 对 `canCastSkill` 的 `!running || paused || phase!=='battle'` 分支补充 `reason: 'inactive'`，在 `handleTargetedSkillKey` 中按 reason 给反馈。

**验收**
- 单测/e2e：暂停状态下确认瞄准不会静默清空；恢复后可正常施放，或得到明确原因 toast。
- 正常 E/R 瞄准→点击施放、Esc/再按同键取消行为不回归。

---

### P1-4 过场跳过热区过大，误触即整段跳过

**复现**
1. 播放任意过场（如 `?cutscene=pre_stage_2`），跳过按钮实际仅位于屏幕右上角小矩形：在 1080px 宽画布实测 DOM 按钮 `x=1305..1380, y=99..119`（约 75×20 CSS px）。
2. 在画布世界坐标 `(460, 20)`（客户端约 `(1228, 121)`，位于按钮左侧 77px、下方 2px）派发点击，`document.elementFromPoint` 命中 `gameCanvas`，但 `main.ts:1075` 的 `x >= 448 && y <= 38` 判定为跳过。
3. 整段过场被跳过并立即写入 `seenCutscenes`（`finishCutscene(true)` 仍 `markSeen`），「仅首次」模式下再也看不到。

**根因**
- `src/main.ts:1069-1081` 对 canvas 点击用世界坐标大区域模拟跳过按钮，和 DOM 按钮实际几何完全不一致；按钮 `stopPropagation()` 已能阻止事件冒泡到 canvas。

**修复方案**
- 删除 canvas 点击里的跳过热区判断，只保留 DOM `#cutsceneSkipBtn` 的点击与 `Esc`；canvas 任意点击统一走 `advanceCutscene()`。
- 如果确实希望扩大热区，必须按实际按钮 `getBoundingClientRect()` 对齐或直接用 CSS 扩大按钮点击区域，不要手写世界坐标魔法数。
- 考虑把「跳过」与「已读」解耦，或在跳过按钮上明确标注 `跳过 [ESC]`（已有）并避免误触。

**验收**
- 点击跳过按钮或按 `Esc` 才跳过；点击右上角画布其余区域只推进/补全当前文字。
- 过场中不因点击画布非按钮区域写入 `seenCutscenes`。

---

### P1-5 `pre_stage_2` 演员行走方向与朝向相反

**证据**
- `src/data/cutscenes.ts:215-223`：
  - `run1`（`mp_white`）生成 `x:150, facing:-1`，`moveActor toX:420`；
  - `run2`（`guard`）生成 `x:172, facing:-1`，`moveActor toX:440`。
- `cutsceneRenderer.ts:216` 将 `facing` 传入 `drawUnitSprite`，`spritePainter.ts:31` 以 `facing` 决定精灵朝向，因此两名士兵向右奔跑（x 增大）却面朝左，持续 2.4 秒「太空步」。
- 其余脚本（`pre_stage_1/3/4/5/6`、`pre_ng_plus`、`demo`、`post_stage_1`）的移动方向与 `facing` 一致，仅此段异常。

**修复方案**
- 若设定是「从国防部向陆军本部方向跑」：将 `run1/run2` 的 `facing` 改为 `1`（右）。
- 若设定是「向左溃逃」：将 `toX` 改为 `60/80` 并保持 `facing:-1`。
- 在 `tests/cutscene.test.cjs` 增加数据断言：`moveActor` 的 `toX - actor.x` 与 `facing` 异号时仅允许显式标记 `allowBackpedal: true`（本段未标记即失败）。

**验收**
- 过场 `pre_stage_2` 奔跑士兵面朝移动方向；测试新增方向一致性用例通过。

---

### P1-6 过场标题卡时间与关卡时钟/对白不一致

| 过场 | 标题卡时间 | 对应关卡 `clock` | 关卡 `introDialogue` 标签 | 判定 |
| :--- | :--- | :--- | :--- | :--- |
| `pre_stage_1` | `1979.12.12 19:05` | `19:00` | `19:00 / 19:05 / 19:15` | 轻微不一致（建议统一 19:00 或明确过场为 19:05 突击时刻） |
| `pre_stage_2` | `1979.12.12 22:10` | `22:10` | `22:10 / 22:15` | 一致 |
| `pre_stage_3` | `1979.12.12 23:45` | `23:45` | `23:45 / 23:46 / 23:50` | 一致 |
| `pre_stage_4` | `1979.12.13 00:20` | `01:10` | `01:10 / 01:15` | **不一致（差 50 分钟）** |
| `pre_stage_5` | `1979.12.13 00:55` | `03:20` | `03:20 / 03:22 / 03:25` | **不一致（差 2 小时 25 分）** |
| `pre_stage_6` | `1979.12.13 01:40` | `04:40` | `04:40 / 04:42` | **不一致（差 3 小时）** |
| `ending_main` | `1979.12.13 05:10` | `04:40` | — | 合理（终局破晓晚于开场） |
| `pre_ng_plus` | `1979.12.12 19:20` | `19:00`（defense-01） | `19:00 / 19:05 / 19:10` | **不一致（晚于关卡时钟与对白）** |

**根因**
- v0.3 做过时间线统一（`stages.ts` 的 `clock` 与 `introDialogue.tag`），v0.4 新写 `cutscenes.ts` 时沿用了旧草案时间未同步。

**修复方案**
- 以 `stages.ts` 的 `clock` 为单一事实源，将 `pre_stage_4/5/6` 标题卡分别改为 `01:10 / 03:20 / 04:40`，`pre_ng_plus` 改为 `19:00`，`pre_stage_1` 统一为 `19:00`（或同步修改关卡时钟与对白，择一保持一致）。
- 在 `tests/cutscene.test.cjs` 增加时间线校验：对 `timing === 'pre'` 且存在 `titleCard` 的脚本，断言时间戳日期+时分匹配对应关卡 `clock`（`ending_main` 例外，显式白名单）。

**验收**
- 所有战前过场标题卡与关卡 HUD 时钟/开场对白一致；测试锁定防止再次漂移。

---

### P1-7 每日挑战《汉城号外》重复变体行与失败文案矛盾

**复现**
1. 通关/失败一次每日挑战（`window.__seoul1979.startDaily()` 后强制结算）。
2. 战报复盘出现两行完全相同的 `生效变体：电台干扰 / 白盔增援`。
3. 失败时：标题为 `今日挑战受挫！特别任务未能完成`，历史评级栏却显示 `C级 · 功亏一篑`。

**根因**
- `src/main.ts:787` 传 `modifiers: modifierNames(dailyInfo.modifierIds)`，同时 `main.ts:792` 的 `performanceNotes` 又拼了一次 `生效变体：...`；`newspaperView.ts:167-169` 会追加 `result.modifiers`，造成重复。
- `main.ts:763` 在失败时仍令 `rank='C'`；`newspaperView.ts:95` 写 `result.rank ? rankLabel('coup', result.rank) : '挑战失败'`，`'挑战失败'` 分支永远走不到。

**修复方案**
- 二者只保留一处：推荐保留 `modifiers` 结构化字段、从 `performanceNotes` 删除重复行。
- 统一每日失败表现：`NewspaperView` 对 `mode === 'daily' && !won` 固定显示「挑战失败」，或 `main.ts` 失败时传 `rank: null`；README/手册同步描述。
- 回归断言 daily payload 的 breakdown 行去重与失败 statRank。

**验收**
- 每日胜负号外均只有一行变体；失败时评级栏显示「挑战失败」且与标题/摘要一致。

---

### P1-8 无尽模式沿用守城反攻/前哨引导，提示不存在的机制

**证据**
- `src/main.ts:697-702` `startEndless()` 将 `!save.defenseTutorialSeen` 传给 `showDefenseTutorial`。
- `src/engine/world.ts:311-316`：只要 `state.tutorial.defenseEnabled` 就 toast：
  > 守城提示：部队默认【路障固守】停在防线；按 Z 转冲锋反攻。反攻窗口击毁通讯干扰车 -15 秒，摧毁敌方前哨 -30 秒！
- `src/data/endless.ts`：`ENDLESS_STAGE` 没有 `counterAttack` 字段（`state.counterWindow = null`），`updateDefenseOutpost` 明确跳过 `stage.endless`，敌方基地 HP 为 `999999`；无尽里根本没有干扰车反攻窗口与可拆前哨。
- `index.html:236` 手册 `F` 条目也把「二周目守城/无尽专属」写在一起并描述干扰车/前哨，误导无尽玩家。
- `src/engine/saveSystem.ts:303` `recordEndlessResult` 无条件写 `defenseTutorialSeen: true`，若玩家从未打过守城直接玩无尽，会把守城首关微引导也吞掉。

**修复方案**
- 无尽使用独立的微引导文案：只说明「默认路障固守、Z 冲锋反攻、F 抢修路障」，不提前哨/干扰车；`Battle.begin()` 根据 `stage.endless` 分支（数据驱动字段，不要写死 ID）。
- 手册拆分为「二周目守城」与「无尽」两条说明；或把 `F` 条目拆成抢修（通用）与反攻窗口（守城限定）。
- `recordEndlessResult` 仅记录无尽相关标记，不要改写 `defenseTutorialSeen`；无尽自己的首次引导可用独立标记（如 `endlessTutorialSeen`，旧存档缺省 false）。

**验收**
- 清空存档后直接进入无尽（调试解锁），toast 与手册不含「干扰车/前哨」；进入守城首关仍能看到完整守城引导。
- `recordEndlessResult` 单测断言不改写守城引导标记。

---

### P1-9 守城反攻窗口在固守姿态下难以触及 + 模拟从未验证前哨/反攻

**实测与计算**
- 守城 `barricade.x`：defense-01=200、02=210、03=195、04=185；固守线 `holdX = barricade.x - 6`（`combat.ts:56-61`），defense-01 为 194。
- 干扰车生成在 `jammerX=350`（`stages.ts` 四关一致），速度 `5 px/s`（`units.ts:479`），窗口仅 `12s`（`counterAttack.windowSeconds=12`）→ 窗口内最远只能移动到 `x=290`。
- 固守时射程 ×1.1：`def_guard` 48→52.8、`def_mp` 60→66、`def_swc` 64→70.4、`def_mortar` 130→143、`def_apc` 92→101.2、`def_jang` 100→110。距固守线 194：
  - 迫击炮射程 143，需干扰车走到 337（约 2.6s 后）才够得到；
  - 张泰玩 110 需车到 304（约 9.2s 后，剩余不到 3s）；
  - 装甲车 101 需车到 295（约 11s 后，仅约 1s）；
  - 步兵/特战兵射程 52–70，若保持固守**整场窗口都打不到**。
- 引导文案 `world.ts:314` 说「按 Z 转冲锋反攻」，但 `world.ts:693-699` 的反攻教程世界消息又提示「切换冲锋或派下道突击兵击毁它」，容易被理解为「保持固守、派下道突击兵即可」：固守下新派出的地面突击兵同样停在 194 线，无法接近 290+ 的干扰车；只有切冲锋、空降落到前排或用 E/R 技能才打得到。
- 官方 `npm run sim`：4 策略 × 4 守城关，defense-01/02/03 反攻次数全部为 0；defense-04 仅 balanced=2、infantry/armor/raider=1/1/0；**四策略所有守城关拆前哨均为 0**。平衡机器人从不切冲锋、不瞄准施放 E/R，因此守城两大主动目标实际上没有被模拟验证。

**修复方案**
1. **可玩性**：三选一或组合
   - 干扰车出场 x 从 350 前移（如 300–320）或速度 5→9 px/s；窗口 12s→14–15s；
   - 反攻窗口期间允许固守单位前压到中线/自动向干扰车推进（规则型「反攻窗口」特权）；或让干扰车在窗口内主动沿路靠近固守线开火（现在它移动太慢）；
   - 延长远火/英雄射程或明确教玩家「按 Z 转冲锋 / 用 E/R 技能打干扰车」；修正「派下道突击兵」的误导文案。
2. **模拟器**：为 `balanceSim.ts` 增加防守动作策略——窗口激活时切 `charge` 并在窗口结束后切回 `fortify`；用 `castSkill('e', jammer.x)` / `castSkill('r', jammer.x)` 集火干扰车；有冲锋窗口时尝试拆前哨。输出中同时打印目标达成率。
3. **测试**：新增单测/模拟断言「干扰车在合理操作下可击毁」「四关守城模拟至少一关能拆前哨或有明确说明为何不可拆」。

**验收**
- 模拟报告守城四关反攻/前哨数据非全 0，并保持四策略 4/4 通关（或说明调整后的难度变化）。
- 实机固守下按引导操作（Z 冲锋或 E/R 瞄准干扰车）可在窗口内击毁至少 520HP 干扰车。

---

## 五、P2 级问题详述

### P2-1 图鉴解锁只在最终关落盘 + 无「继续战役」

**实测/根因**
- `setupBattle` 会把每关 `introDialogue` 与 `bossPortrait` 加入 `runPortraits`（`main.ts:621-622`），但 `recordStageProgress`（`saveSystem.ts:228-246`）只保存 `clearedStages/tutorialSeen/defenseTutorialSeen`，不合并图鉴；只有 `recordStageClear`（`saveSystem.ts:203`，仅最终关调用）才写 `codex`。
- 实测只通关第一关后：标题显示「已攻克 1 关」，打开操作说明，图鉴 9 格全部显示「？」（未解锁剪影）。
- 玩家若在 1–5 关后返回标题/刷新，或决赛失败，已遇到角色不会永久解锁；且标题「开始战役」始终从第 1 关开始，没有继续已攻克进度的入口，必须一口气打通六关才能拿到图鉴。

**修复建议**
- 扩展 `recordStageProgress(current, stageId, portraits)` 合并 `codex` 去重并落盘；`main.ts:903` 传入 `[...runPortraits]`（或本关新增肖像集合）；终关继续由 `recordStageClear` 统一。
- 可选：在存档中记录 `campaignProgress`（当前关卡 index）并在标题提供「继续战役 · 第 N 关」，或在 `clearedStages` 基础上推断并明确提示重开；至少在文档中说明图鉴/进度规则。
- 回归：`recordStageProgress` 解锁肖像、去重、旧存档兼容。

---

### P2-2 守城 2–4 关兜底对话无视「仅首次」模式且无 BGM

- `main.ts:675-681` 只要 `save.cutsceneMode !== 'off'` 就弹出 `dialogue.open(stage.introDialogue, ...)`，没有检查 `unseen` 是否已看过；而 v0.4 过场在 `unseen` 模式会跳过已看内容，导致「仅首次」体验不一致（守城 2–4 关每次重打都弹对话）。
- 兜底对话期间 `battle.state.running === false`，帧循环 `music.setActive(false)`，没有 `tension` 等过场 BGM，与 v0.4 电影化体验割裂。

**修复建议**
- 复用 `shouldPlayCutscene` 的 seen 机制：为对白记录 `seenDialogues`（或在 `seenCutscenes` 中使用 `dialogue:defense-02` 键），播放/跳过后写入；`unseen`/`all`/`off` 三档行为与过场一致。
- 对话打开期间为 `dialogue` 增加 BGM 锁轨（如 `tension`）或直接将守城 2–4 关升级为短过场；对话关闭/跳过后交还。

---

### P2-3 战斗/过场缺少暂停菜单与「返回片库 / 重开本关」入口

- 一旦开始战役/守城/无尽/每日，标题页隐藏，顶栏只有 CRT/音效/缩放/操作说明；除胜利/失败结算的号外按钮外没有 `returnToTitle()` 入口（仅在 `main.ts:201,401,437,467,502` 等结算/回放/标题流程调用）。
- 无尽模式没有胜利结算，想主动结束只能等基地被毁或刷新页面；每日挑战想重开同样只能刷新。

**修复建议**
- 顶栏或 HUD 增加「返回片库」（带确认弹窗/二次点击），或 `Esc` 在非过场/非瞄准状态打开暂停菜单：继续 / 重开本关 / 返回片库；暂停时冻结战斗、急电读秒、BGM。
- 返回时清理 `battle`、暂停状态、瞄准、telegram、对话/升级/号外弹窗与音乐，复用 `returnToTitle()`。

---

### P2-4 无尽中后期补给过强、节奏过密，官方模拟截断掩盖终局

**证据**
- 官方 `npm run sim`：balanced / infantry / armor 三策略在 420s 上限内均到 **第 87 波** 且仍存活（耗时约 413s），raider 第 70 波阵亡；29 次政策提示中只有前 6 次是真实卡牌，其余 23 次触发「寒夜补给：阵地回血 6% · 资金 +60 · 指挥点 +2」。
- 我用同配置把上限延长到 1200s 复跑（三流派优先队列）：  
  - 装甲线：99 波 / 472s 阵亡 / 33 次提示（27 次补给）  
  - 特战线：112 波 / 522s 阵亡 / 37 次提示（31 次补给）  
  - 舆论/均衡线：73 波 / 364s 阵亡 / 24 次提示（18 次补给）
- 即：无尽一局约 6–9 分钟内打 73–112 波（平均每 4.7s 一波，含每 5 波 Boss），且中后期主要靠 18–31 次固定补给维持，`ENDLESS_STAGE.endless` 的线性成长（HP +5%/波、伤害 +3%/波）跟不上补给累积；`balanceSim.ts:393` 420s 硬上限使「仍存活」成为常态，无法验收真实难度曲线。

**修复建议**
- 模拟器：无尽模拟跑至阵亡或 1200s，硬护栏改为「至少一策略能活过 N 波且最终阵亡」；同时记录平均波间隔与补给次数。
- 数值：将寒夜补给改为有限次数/递增成本或削弱（如回血 3–4%、资金 +30、指挥点 +1）；缩短波次密度或让 `waveInterval` 下限抬高；敌人数值成长改为随波次加速（分段或指数），并在 15/20 波后加入组合压力。
- 目标：让无尽存活时长/波数形成可读的难度曲线（例如多数策略 30–60 波、高手 80+ 波），而不是 4.7s 一波的补给刷屏。

---

### P2-5 toast / warning 互相覆盖，自动代选覆盖效果说明

- `HudBridge.toast` 只有一个 `toastBox` 和 2.2s 计时器：开战守城提示、变体生效、预选确认、技能提示、急电反馈等连续出现时后者直接覆盖前者；`warning()` 的 `setTimeout` 也没有保存句柄，连续两次警告时第一次的定时器会提前隐藏第二条。
- `world.ts:1030-1042` 急电逾期自动代选时，`answerTelegram` 内部 `applyTelegramEffect` 已经 `toast(effect.toast)` 显示具体效果，但紧接着外层又 `toast('急电逾期：参谋部按军心优先自动代选...')`，玩家只能看到结果标题，看不到选项效果（如“强硬施压”具体数值/到账时间）。
- 建议：toast 改为最多 2–3 条优先级队列/堆叠（或关键消息延长停留），warning 保存 timer ID 并重置；自动代选 toast 合并文案 `急电逾期：代选 [A] xxx —— 效果说明`。

---

### P2-6 禁用按钮点击无反馈，抢修费用不透明

- `hudBridge.ts:294-298` 单位卡在冷却 >0.4s 且未满员时直接 `disabled=true`；`hudBridge.ts:320` 技能卡指挥点不足/冷却中直接 `disabled=true`。浏览器对 disabled 按钮不触发 click，鼠标玩家点击没有 toast/title 反馈（键盘快捷键 `Q/W/E/R` 或 `requestDeploy` 却有原因 toast），鼠标/键盘反馈不一致。
- 抢修按钮文案只有 `F 抢修`，`title` 也只写“消耗政治资金”，未显示 `repairCost - repairDiscount` 实际金额；政治资金不足时按钮仍可点（点击才 toast 缺钱）。
- 建议：保持视觉禁用但允许点击走统一原因提示（`aria-disabled` + handler 判定），或在按钮内显示冷却秒数/所需指挥点；抢修按钮显示费用（如 `F 抢修 -70`）并在资金不足时变色。

---

### P2-7 急电条无障碍播报与暂停冻结

- `index.html:96` 整个 `#telegramBar` 为 `role="status" aria-live="polite"`，而 `telegram.update` 每 6 帧（约 10Hz）重写 `#tgCd` 秒数，读屏会被倒计时高频打断；建议把 `aria-live` 移到标题+正文（事件出现时播报一次），倒计时/按钮区设置 `aria-live="off"` 或 `aria-atomic="false"`。
- `main.ts:1244-1245` 暂停键在急电期间可用，`world.update` 在 `paused` 时提前返回，急电计时冻结；玩家可以按空格无限思考急电。若设计允许暂停思考需在文档说明；否则建议急电计时与暂停分离或暂停时遮罩提示。

---

### P2-8 过场微交互细节

- **标题卡不可快进**：`CutscenePlayer.advance()` 只在存在 `caption`/`phoneDuel` 时生效（`cutscene.ts:522-548`）；前 2.2s 标题卡、走位/镜头阶段按 Space/Enter/点击完全无反应，新玩家会以为推进坏了。建议在非文本等待步骤中支持 `advance()` 跳过或把当前步 duration 直接收敛到完成。
- **触屏提示**：手机/平板窄屏仍显示 `[SPACE / 点击继续]`，建议按指针类型/宽度显示 `[点击继续]`。
- **跳过即记已读**：`finishCutscene(true)` 仍 `markCutsceneSeen`；配合 P1-4 的误触热区导致误跳后永久错过。建议跳过确认或仅完整播放/手动完成才记已读，或在剧情模式说明中注明。
- **兜底对话静音**：见 P2-2。

---

### P2-9 死数据、文档与工程卫生

- **过场关卡的 `introDialogue` 永不展示**：`beginBattle` 在 `preScript` 存在时只播过场不再弹 `dialogue`（设计上避免重复），但 `stages.ts` 六关正传 + defense-01 的 `introDialogue` 仍保留，其中第五关卢泰愚“桥面窄，别让步兵在桥头挤成一团”等战术提示永远不会出现。建议：把关键战术提示并入过场字幕/战后简报/局内提示，或清理死字段避免后续维护误读。
- **`AGENTS.md:4` 文档路径失效**：其要求先读的 `docs/02_ART_CONSISTENCY_BIBLE.md` 与 `docs/01_ARCHITECTURE_AND_VITE_SETUP.md` 实际位于 `docs/v0.1/`（`CLAUDE.md` 已写对），建议修正路径避免新协作者的 Agent 找不到规则。
- **调试接口/参数细节**：
  - `auto=1` 不只跳过战前过场，也跳过战后/结局过场（`main.ts:648, 675, 910`），`/?start=coup&auto=1&stage=5` 看不到 `ending_main`；建议拆成 `auto=1`（仅跳过战前/对话）与 `fast=1`（全部跳过），或文档写明。
  - `?cutscene=post_stage_1` / `ending_main` 播放结束后会 `battle.begin()` 直接开对应关卡战斗，而非进入升级/结算/标题；`replayCutsceneById` 重播战前过场期间 `getScene()` 返回 `cutscene_post` 而非 `cutscene_pre`，调试验收时易困惑。
  - `debugApi.fastForward` 不消费 `notices/sfx/decalOps`、不触发 `handleOutcome`，与真实循环行为不一致；建议让调试步进复用主循环的推进/结算函数。
- **测试脚本**：`package.json` 的 `npm test` 只显式列出 `tests/gameplay.test.cjs tests/cutscene.test.cjs`；新增 v0.4.5 测试文件时记得同步脚本与 README/CLAUDE 的测试组数描述。

---

## 六、平衡模拟数据与 v0.4.5 调参建议

### 当前 `npm run sim`（v0.4.0）

| 模式 | 策略结果 |
| :--- | :--- |
| 正传六关 | 均衡 6/6 · 14:14 · 损 246；步兵 6/6 · 17:58 · 损 379；装甲 6/6 · 11:09 · 损 152；特战 6/6 · 11:00 · 损 185 |
| 守城四关 | 全 4/4；损 169 / 264 / 172 / 200；总反攻 2 / 1 / 1 / 1；**总拆前哨 0 / 0 / 0 / 0**；耗时 9:00–9:15 |
| 无尽 420s | 均衡/步兵/装甲 均第 87 波 · 413s · **仍存活**；特战 第 70 波 · 343s 阵亡 |
| 每日样例 | 2026-12-15 胜 196.0s · 损 84；2026-12-16 败 111.2s · 损 77 |

### 解读与目标

- **正传 S 门槛已很紧**：装甲线总战损 152 距离 S 级上限 150 仅差 2；特战 185、均衡 246、步兵 379 均为 A/B。整体有区分度，可维持，不必在 0.4.5 大改。
- **守城评级与目标脱节**：四策略总战损 169–264 全部落在 B 级（>110），且反攻/前哨两项目标在模拟里几乎没被执行；在修复 P1-9 后需重新观察守城战损与 S/A/B 分布，再决定是否放宽 `DEFENSE_S_RANK_LOSSES=60` 或下调敌方输出。
- **每日样例**：胜局 196s / 损 84 落在 B，说明单关变体不轻松；修复每日结算后建议把样例日期扩展为一周，观察 S/A/B 占比。
- **无尽**：见 P2-4，需延长模拟并把「首次阵亡波数/耗时/补给次数」作为验收指标；在 `ENDLESS_STAGE.endless` 中集中调 `hpGrowthPerWave / dmgGrowthPerWave / waveInterval / minInterval / intervalDecay / maxCount`，在 `main.ts` 寒夜补给数值随调整同步（最好抽到 `data/tuning.ts` 或 `data/endless.ts` 单一事实源，避免 main 与 sim 两处手写重复）。

---

## 七、自动化测试补强清单

### 7.1 纯逻辑/数据单测（加入 `npm test`）

| 文件 | 新增断言 |
| :--- | :--- |
| `tests/cutscene.test.cjs` | ① `moveActor` 水平位移方向与 `actor.facing` 一致（`pre_stage_2` 回归）；② 所有 pre 过场标题卡时间与 `stage.clock` 一致；③ `advance()` 在标题卡/非文本步骤的行为符合新规格（若实现快进） |
| `tests/gameplay.test.cjs` | ① `cycleDeployLane` / 车道方向映射（`auto + ↑ = upper`、`auto + ↓ = lower` 等）；② `canCastSkill` 在暂停时返回明确 `reason: 'inactive'`；③ `recordStageProgress` 合并图鉴；④ `recordEndlessResult` 不污染 `defenseTutorialSeen`；⑤ 无尽引导数据：无 `counterAttack` 的无尽关不再触发反攻/前哨提示（可抽 `defenseTutorialText(stage)` 纯函数测试） |
| `tests/newspaper.test.cjs`（新） | 把 `finishRun` 的结算 payload 构造抽成纯函数后断言：无尽 `wave/bestWave/newRecord` 映射；每日变体只出现一次、失败 `statRank='挑战失败'`；正传/守城/每日/无尽按钮显隐与文案 |

### 7.2 无头浏览器 e2e（可用 Node + CDP/Playwright 或现有验收脚本）

| 场景 | 断言 |
| :--- | :--- |
| 过场 + 手册 | 过场中打开手册 3s，`scene` 仍为 `cutscene_pre`、`cutscene.time` 不增长；关手册可继续；过场中回放按钮禁用或安全回放 |
| 跳过热区 | 在画布右上非按钮区域点击不跳过；点击 `#cutsceneSkipBtn` 或 Esc 才跳过 |
| 瞄准 + 暂停 | E 进入瞄准 → Space 暂停 → 点击公路：不静默丢失，给反馈且状态一致 |
| 车道键 | 派发 ArrowUp/ArrowDown 断言 HUD `aria-pressed` 与实际 `deployLane` |
| 结算页 | 强制结算无尽/每日/守城/正传终局，读取号外 DOM 文本断言波数、变体去重、失败文案、按钮状态 |
| 响应式 | `390×844`（全解锁+今日最佳）标题 `.cover-copy` 完整在 `.screen` 内且不溢出；`1366×768`、`1280×720` 战斗页 `scrollHeight <= innerHeight + 1`、单位/技能卡完整可点 |
| 无控制台错误 | 全流程 `Runtime.exceptionThrown` / `console.error` 计数为 0 |

### 7.3 模拟器

- 延长无尽至阵亡或 1200s；守城机器人增加切冲锋/瞄准技能逻辑并打印「反攻窗口成功数、前哨摧毁数」；硬护栏从「能通关」扩展到「守城四关全通」「无尽至少一策略突破 30 波且所有策略最终阵亡（或触达上限有说明）」。

---

## 八、v0.4.5 PR 拆分任务卡

| PR | 分支建议 | 范围 | 验收关键点 |
| :--- | :--- | :--- | :--- |
| **PR #1（P0）** | `fix/v045-result-payloads` | 无尽/每日《汉城号外》payload 修复；`NewspaperView` 去重与失败文案；抽纯函数并补 `newspaper.test.cjs` | 无尽第 12 波显示 12；每日变体单行；失败显示挑战失败；测试通过 |
| **PR #2（P0）** | `fix/v045-cutscene-manual-state` | 手册打开时冻结过场/战斗；过场中禁用/安全处理胶片回放；替换 `activeCutscene` 不得丢完成回调 | 过场开手册不开战；回放不软锁；战斗手册暂停正常；e2e 覆盖 |
| **PR #3（P1）** | `fix/v045-cutscene-data` | `pre_stage_2` facing；`pre_stage_1/4/5/6`、`pre_ng_plus` 时间戳对齐 `stages.ts`；补数据断言 | 演员朝向正确；标题卡时间与关卡时钟一致；测试通过 |
| **PR #4（P1）** | `fix/v045-input-and-responsive` | 车道键方向；瞄准+暂停保护；移除过场画布隐形跳过热区；窄屏标题 2 列按钮/自适应；1366×768/1280×720 紧凑布局 | 方向键/hot zone/aim 回归；390/1366/1280 实测无裁切溢出 |
| **PR #5（P1）** | `fix/v045-endless-defense-guidance` | 无尽独立微引导与手册拆分；`recordEndlessResult` 标记清理；干扰车窗口可打性调整；sim 机器人加冲锋/瞄准并延长无尽模拟 | 无尽不再提示反攻/前哨；守城模拟反攻/前哨有数据；四策略仍通关 |
| **PR #6（P2）** | `chore/v045-polish-and-docs` | 图鉴随关卡落盘（+可选继续战役）；守城对话 seen 化/BGM；中途返回入口；toast/warning 队列；toast 合并；按钮反馈与抢修费用；aria-live；调试接口/AGENTS 路径/README/CLAUDE/版本号 `0.4.5` 与验收记录 | `npm run verify`、`npm test`、`npm run sim` 通过；手册/README 与实现一致；人工走查清单打勾 |

> 建议 PR #1–#4 为 0.4.5 必合项；#5 若调参风险大，可先合引导/标记修复 + 模拟器补强，把数值改动放到独立小提交并附前后 sim 对比；#6 可按时间拆成多个小 PR。

---

## 九、v0.4.5 验收清单

### 9.1 命令验收

```text
npm run typecheck   → 0 errors
npm run verify      → typecheck + build 成功
npm test            → 原 20 组 + 新增用例全部通过
npm run sim         → 正传 4 策略数据、守城反攻/前哨非全 0、无尽真实终局、每日样例均输出
```

### 9.2 实机走查清单（桌面 1366×768 / 1440×900，移动 390×844）

- [ ] 清空存档 / 已解锁存档两种标题页均无按钮或档案行被裁切；三档「剧情演出」可点且刷新后保持。
- [ ] `?start=coup&auto=1` 战斗页在 1366×768、1280×720 无纵向滚动，6 单位卡 + 4 技能卡 + HUD 全部首屏可见。
- [ ] `?start=coup` 首次进入：过场 → 跳过/推进/播完 → 开战；右上非按钮区域点击不会跳过；`pre_stage_2` 士兵面向移动方向；标题卡时间与关卡时钟一致。
- [ ] 过场中打开操作说明：过场暂停；胶片回放不可用或安全结束；关闭手册后过场/战斗正常。
- [ ] 战斗：`↑` 从自动选上道、`↓` 选下道；E/R 瞄准中按空格后点击有明确反馈且不静默丢技能；2x 速度急电读秒仍按真实时间。
- [ ] 过场结束跳过/播完写入 `seenCutscenes`，二次进入「仅首次」自动略过；守城 2–4 关兜底对话同样遵守「仅首次」。
- [ ] 第一关胜利后：战后过场 → 三选一 → 第二关；图鉴解锁并持久化；回标题可见「已攻克 1 关」且图鉴已亮。
- [ ] 终局六关：`ending_main` → 号外（S/A/B 评级、新纪录、解锁二周目/无尽提示）。
- [ ] 每日挑战胜/负：号外只有一行变体；失败评级显示「挑战失败」；今日最佳记录正确覆盖。
- [ ] 无尽模式：首次进入只提示路障固守/抢修，不提前哨/干扰车；失败号外显示真实波数/最佳波数/新纪录；无尽卡池满后补给节奏可接受。
- [ ] 守城四关：A/B/C 评级、反攻窗口击毁干扰车 -15s、摧毁前哨 -30s 均可在实机/模拟中复现；手册 F 说明与模式一致。
- [ ] 全流程无 `console.error` / 未捕获异常；`prefers-reduced-motion` 下雪/飘字/动画仍降级正常。

### 9.3 文档与版本收尾

- [ ] `package.json` / `README.md` / `index.html` 标题 / `CLAUDE.md` 版本与测试组数更新到 `0.4.5`；
- [ ] 新增 `docs/v0.4.5/01-implementation-report.md` 记录实际修复映射、命令输出与走查截图；
- [ ] `AGENTS.md` 的必读文档路径改为 `docs/v0.1/...`（或恢复对应文件）。

---

## 十、附录：本次审查复现入口

- 正传：`/?start=coup`、`/?start=coup&auto=1`、`/?start=coup&auto=1&stage=5`
- 守城/无尽：`/?start=defense&auto=1`、`/?start=endless&auto=1`
- 每日：`/?daily=1&auto=1`
- 过场：`/?cutscene=pre_stage_2`、`/?cutscene=pre_stage_6`、`/?cutscene=demo`
- 调试：`window.__seoul1979.getBattle() / getScene() / getCutscene() / cutsceneStep(seconds) / cutsceneSkip() / startRun('endless') / startDaily() / fastForward(seconds)`
- 本次审查的 6 个关键实测片段：
  1. 强制无尽 `wave=12` 失败 → 号外 `statRank='第 0 波'`、正文 `第 0 波`，复盘 `第 12 波`；
  2. `pre_stage_1` 播放中打开 `#manual` → `cutsceneStep(30)` 后 `manual.open=true, scene='battle', running=true`；
  3. 过场中开手册点已解锁胶片 → 回放结束后 `scene='battle', running=false, 单位卡全 disabled`；
  4. 过场中在 `gameCanvas` 世界坐标 `(460,20)` 点击 → `cutscene_pre → battle (running=true)`；
  5. 初始 `auto` 按 `ArrowUp` → `deployLane='lower'`，按 `ArrowDown` → `'upper'`；
  6. E 瞄准 → 空格暂停 → 点击公路 → `aimHidden=true, commandPoints=2, cooldownE=0, paused=true`。

> **修复原则提醒**：延续 `AGENTS.md` 铁律——逻辑与渲染分离、`540×230` 锁画布、只用 `pixelPen` 绘制像素（若新增返回/暂停按钮 UI 尽量走外壳 DOM 与现有 token，不引入外部图片/字体/框架）、数据契约先行、提交前 `npm run verify` + `npm test` 零错误。
