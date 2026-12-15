# 《1979：汉城冬夜》v0.3 玩法迭代规格书

> 本文件是 v0.3 的实现契约，所有新增规则、字段、数值与验收用例以此为准。  
> 工程纪律遵循根目录 `AGENTS.md` 与 `docs/v0.1/02_ART_CONSISTENCY_BIBLE.md`。

---

## 一、P0 规则修复

### 1.1 掩护后撤（Retreat Stance）

**规则**
- 仍由 `Z / X / C` 切换姿态，`retreat` 时满足 `hp < maxHp * 0.55` 的我方单位与英雄指挥车进入后撤状态。
- **后撤优先于开火**：后撤状态下，只要未到达基地回血区（`x > PLAYER_BASE_X + 18`），单位无视射程内目标，以 `speed * 0.45` 向左脱离。
- 到达回血区后：每 0.8s 跳出绿色 `+`，恢复 `maxHp * 1.8%/s`；若射程内出现敌人，可按正常射速自卫开火（`fireTimer` 逻辑保留）。
- 非重伤单位保持正常作战，承担断后。
- 后撤单位不计入步坦协同 `screenTime`；切回 `Z/X` 立即恢复冲锋/固守。

**验收**
- 构造我方重伤步兵与射程内敌人，`stance='retreat'` 推进若干秒：单位 x 递减并最终到达基地开始回血，期间不因目标在射程内而停步。

### 1.2 守城模式重做（Defense Rework）

#### a. 默认固守与守城防线
- `stage.mode === 'defend'`（含无尽）初始化 `stance = 'fortify'`；正传仍为 `'charge'`。
- 守军开局位于路障后。正传固守停步线为 `TACTICAL_TUNING.fortifyLineX = 183.6`；**守城模式固守线动态贴近路障（`barricade.x - 6`，由 `fortifyHoldX(state)` 计算）**，保证守军射程能够覆盖攻障敌军，战术虚线同步绘制在该位置。
- 攻障敌军的开火触发距离由 `range + 18` 调整为 `max(24, range * 0.8)`：敌军需要逼近路障才能破坏，不再在守军射程外站桩拆障。
- 玩家按 `Z` 可转冲锋越过防线反攻，按 `C` 可后撤回血。

#### b. 反攻窗口 = 击毁通讯干扰车
- 数据结构扩展 `CounterAttackDef`：
  ```ts
  interface CounterAttackDef {
    firstAt: number;
    interval: number;
    windowSeconds: number;
    holdCutSeconds: number;
    jammerUnitId?: string; // 默认 'jammer_van'
    jammerX?: number;      // 默认 356
    jammerHp?: number;     // 默认 560
  }
  ```
- 窗口开启时（`stageTime >= nextAt`）：
  1. 在 `x = jammerX` 生成敌方单位「通讯干扰车」（`role: 'command'`，坦克级血量但不吃坦克掩护，可被下道切后优先锁定）；
  2. 若当前没有可生成的干扰车定义，则回退旧版「压过中线 + 占据要害」判定，保证数据兼容；
  3. 窗口期间保留旧 buff：敌军攻速 ×0.85、增援间隔 ×1.25；
  4. 干扰车缓慢前移（`speed = 5`），带轻火力。
- 窗口结算：
  - **击毁干扰车**（`jammerUid` 对应单位死亡/消失）：`holdReduction += holdCutSeconds`，军心 +10，`stats.counterAttacks++`，屏幕震动、飘字、号外嘉奖；
  - **窗口倒计时归零**：干扰车爆炸退场（不计入击杀/奖励），窗口关闭，`nextAt += interval`；
  - 下一次窗口按 `nextAt` 继续排期。
- HUD 实时显示「反攻 `n`s · 干扰车 `hp/max`」；场上干扰车带像素目标标记（括号 + 箭标，使用 `#d69287`）。
- 单位配置新增 `ATTACKER_UNITS.jammer_van`：
  ```ts
  jammer_van: { name:'通讯干扰车', lane:'center', role:'command', stats:{ hp:560, dmg:14, range:78, speed:5, fireRate:1.3, splash:0, armorClass:'heavy' }, reward:35, isJammer:true, spriteKey:'jammer_van' }
  ```
- 各守城关 `jammerHp`：120 秒关 520 / 135 秒关 580 / 150 秒关 640 / 165 秒关 720；`jammerX = 350`。

#### c. 守城敌方基地 = 可摧毁指挥前哨
- `defend` 非无尽关卡中，敌方基地（`enemyBase.hp`）被击毁时：
  - 仅触发一次（`state.outpostDestroyed`）：`holdReduction += DEFENSE_TUNING.outpostCutSeconds (30)`、`stats.outpostsDestroyed++`、屏幕震动/飘字/提示；
  - 若此时 `surviveRemaining <= 0`，立即判定胜利；
  - 号外在守城胜利时追加「摧毁敌方前哨」嘉奖。
- 无尽模式不触发前哨效果（敌方基地血量视为不可摧毁的后台数值）。

#### d. 路障抢修压制
- 删除 `repairLockRadius` 判定；新增 `DEFENSE_TUNING.repairUnderFireSeconds = 2.5`。
- `BarricadeState` 新增 `lastHitTimer: number`：
  - 敌方单位射击路障、炮击/空袭波及路障时：`lastHitTimer = 2.5`；
  - 每仿真步递减到 0；
  - `repairBarricade()` 在 `lastHitTimer > 0` 时返回 `'blocked'` 并提示「路障正遭受火力压制，稍后再抢修！」。
- HUD 抢修按钮：冷却 > 0 显示 `抢修 Ns`；压制中禁用并显示 `压制中`；完好显示禁用；否则 `F 抢修`。

#### e. 守城微引导
- `SaveData.defenseTutorialSeen`（默认 `false`）。
- 首次进入守城第一关（或首次无尽）启用守城提示：
  - 开场：提示默认固守、按 Z 冲锋反攻、击毁前哨 -30s；
  - 路障首次受损：提示按 F 抢修，受击后 2.5 秒内会被压制；
  - 首次反攻窗口：提示击毁干扰车 -15 秒。
- 完成任一守城关卡后写回 `defenseTutorialSeen = true`。

### 1.3 坦克掩护与步坦协同（确定性）
- `hasTankScreen(state, unit)`：
  - 目标不能是坦克；
  - 同队存活坦克位于目标前方（玩家坦克 `tank.x > unit.x`，敌方坦克 `tank.x < unit.x`）；
  - `|tank.x - unit.x| <= tankScreenRange(state)`；
  - **不再检查 y 坐标 / 车道**。
- `updateSynergy`：
  - 步兵 `screenTime` 直接由 `hasTankScreen` 累积；
  - 坦克回血条件改为：存在同队、非坦克、非炮兵、位于坦克后方 `<= range` 的存活友军（不再检查 y）。
- 渲染层 `screened` 与 `covered` 使用同一判定函数，保证画面上连接点与逻辑一致。

### 1.4 炮击预警公平性
- `drawProjectileWarnings`（迫击炮）与 `drawStrikeMarkers`（导演/技能炮击）：
  - 危险区横向半径 = 真实 `splash`；
  - 以路面中心 `y = 206` 绘制覆盖整条公路的像素椭圆带（横向半径 `splash`，纵向半径 12）；
  - 保留内圈收束动画（半径从 `splash` 缩到 0 表示落地倒计时）与十字准星。
- 伤害判定保持 `|x - targetX| <= splash`（x 轴带判定），与预警图形一致。

### 1.5 流派构筑升级

#### a. 三选一与首轮全开放
- `nextPolicyOffers(bonus)` 返回当前所有可升流派（最多 3 张）：最近流派优先，其余按 `POLICY_BRANCHES` 顺序。
- 首次战后必定出现：`装甲铁壁·履带幕墙`、`特战突袭·空输突击`、`舆论情报·宴会厅筹款`。
- `UpgradeModal` 三列自适应网格；标题注明「三选一」；当前构筑显示在 HUD。

#### b. 规则改变型 TIER 2
| 流派 | 卡牌 | 数值/规则效果 |
| :--- | :--- | :--- |
| 装甲铁壁 T2 | 步坦铁幕 | 固守时 `x <= 固守线 + 4` 的友军视为处于掩体（×0.8，与上道掩体不叠加，迫击炮无视）；固守减伤 +8%、射程 +5%；步坦协同 +12%；坦克回血 +6/s；指挥光环 +25%；吉普造价 -40；R 冷却 -4s |
| 特战突袭 T2 | 汉城夜刃 | 切后伤害再 +30%；**击杀敌方炮兵/指挥/Boss 时全兵种冷却立即 -1.5s**；技能冷却 -20%、威力 +25%；全兵种冷却 -15%；炮兵/突击伤害 +20%；captureSpeed +20% |
| 舆论情报 T2 | 失踪部长通稿 | 军心下限 35；急电正面军心 +10；**急电时限 +5 秒，逾期时参谋部按军心收益优先自动代选**；Q 冷却 -4s、资金 +45、眩晕 +0.5s；敌军移速 -10%；captureSpeed +15% |

#### c. 切后阵营修正
- `damageContext` 的 `flankDmgMult` 仅当 `attacker.team === 'player'` 时生效。
- `pickTarget` 的下道优先锁后排（权重 ×0.55）与目标脚下准星仍对双方生效（敌方下道也会切我方后排），但伤害加成只属于玩家政策。

#### d. HUD 构筑条
- 新增 `#buildStrip` 显示 `构筑：装甲铁壁 Ⅱ · 特战突袭 Ⅰ`（无卡时「构筑：尚未选择政策」）。

### 1.6 小修清单
- `Battle.deploy(unitId, true)`（免费部署）遵守 `maxPlayerField = 16`；满员时返回 `false`，避免空降超员。
- 急电效果字段 `enemySpawnRate` 替换为 `enemySpawnBoost: { seconds: number; mult: number }`：
  - 引擎维护 `enemySpawnBoostTimer` / `enemySpawnBoostMult`，只在计时内乘算到敌方刷兵间隔（与窗口减速叠乘），到期恢复 1；
  - 文案明确「接下来 25 秒敌军增援加快 15%」。
- 急电「先斩后奏」：若当前场上没有敌方 Boss，提示明确为「下一名 Boss 登场时直接狂怒」（沿用 `bossEnraged` 持久标记并在 Boss 登场时套用）。
- 号外生成：
  - 评级依据（耗时/战损阈值）、分项里程碑（反攻次数、摧毁前哨次数、新纪录）；
  - 保存历史最佳耗时/评级比较，新纪录高亮。
- 标题页档案文案改为「已攻克 N 关」，避免把阶段进度误解为整场通关。

---

## 二、P1 战术闭环

### 2.1 敌情预告与适应波次

#### 数据与状态
- `GameState.waveIntel: WaveIntel | null`：
  ```ts
  interface WaveIntel {
    unitId: string;
    name: string;
    lane: LanePreference; // upper/center/lower/any
    adaptive: boolean;    // 是否由针对逻辑选出
    timer: number;        // 距出怪剩余秒
    maxTimer: number;     // 预告提前量（2.6s）
  }
  ```
- 调参 `ADAPTIVE_AI_TUNING`（tuning.ts + schemas.ts）：
  ```ts
  export const ADAPTIVE_AI_TUNING = {
    leadSeconds: 2.6,
    minStageTime: 15,
    minPlayerUnits: 3,
    laneShare: 0.5,
    tankCenterShare: 0.4,
    chance: 0.45
  };
  ```

#### 生成流程
1. 标准波次（正传/守城）刷兵倒计时剩余 ≤ `leadSeconds` 时，若尚无 `waveIntel`，调用 `chooseEnemyUnit()` 预先选定下一只敌方单位并写入 `waveIntel`（含预告倒计时）。
2. 倒计时归零：生成 `waveIntel` 指定单位；清空 `waveIntel`；按 `interval * jitter * 模组/临时增援系数 * 窗口系数` 重置下次倒计时。
3. 若倒计时被直接跨过（例如窗口/变体缩短），则即时调用一次 `chooseEnemyUnit()` 后生成。

#### 适应选择 `chooseEnemyUnit(state, pool, enemyUnits, rand)`
- 仅当 `stageTime >= minStageTime` 且玩家存活非伞降单位 ≥ 3 时评估玩家分布（按 `unit.lane`）：
  - **上道堆积**：上道占比 ≥ 50% 且上道 ≥ 3 → 克制候选 = 敌方 `role === 'artillery'`（正传新增 `enemy_mortar`，守城为 `atk_mortar`）；
  - **中道装甲**：玩家坦克 ≥ 1 且中道占比 ≥ 40% → 克制候选 = 敌方 `role === 'assault'` 且 `lane === 'lower'`；
  - **下道堆积**：下道占比 ≥ 50% 且下道 ≥ 3 → 克制候选 = 敌方 `role === 'shield'`（无则 `infantry`，优先上道）。
- 命中条件时以 `chance = 0.45` 概率选择克制候选（`adaptive = true`），否则从 `wave.pool` 等概率抽取（`adaptive = false`）。
- 克制候选跳过 Boss 定义（`isBoss`）。

#### 敌方新兵种 `ENEMY_UNITS.enemy_mortar`
- 名称「守军迫击炮」，`lane: 'upper'`，`role: 'artillery'`；
- `hp 205 / dmg 34 / range 128 / speed 12 / fireRate 2.2 / splash 28 / armorClass light`；
- `traits: { mortarArc: true, ignoresCover: true }`，`counters: { shield: 1.35, infantry: 1.2, armor: 0.75, boss: 0.9 }`，`spriteKey: 'div9_mortar'`，`reward: 28`。
- 纳入第 2～6 关敌方波次池（见关卡配置）。

#### 表现
- 画布：`drawGroundTactics` 在预告期间于右侧敌方边缘对应车道绘制脉冲括号/箭头（`#d69287`，`withAlpha` 透明度呼吸），`any` 车道显示三道小点。
- HUD：新增 `#intelStrip`：`敌情：上道 · 守军迫击炮 2.1s`；`adaptive` 时追加 `· 针对部署`；若急电增援加速生效追加 `· 增援+15% 18s`。

### 2.2 指挥点与 E/R 瞄准

#### 指挥点（Command Points）
- 调参 `COMMAND_TUNING`：
  ```ts
  export const COMMAND_TUNING: CommandTuning = {
    initial: 2,
    max: 5,
    passiveSeconds: 24,
    killsPerPoint: 8,
    captureGain: 1,
    bossKillGain: 1,
    telegramGain: 1,
    costs: { q: 1, w: 1, e: 1, r: 2 }
  };
  ```
- 获取：占领中场要害 +1；击杀 Boss +1；回答任意急电 +1；每击杀 8 名普通敌人 +1；每 24 秒自然 +1；急电效果 `commandPoints` 可额外给点。
- 消耗：`castSkill()` 先检查冷却与指挥点；不足时 toast「指挥点不足（需要 N 点）」并返回 `false`，不进入冷却、不扣点。
- HUD：
  - 新增 `#commandBox` 显示 `◆◆◇◇◇ 2/5`；
  - 技能卡右上/左下显示消耗 `◆1` / `◆2`；指挥点不足时按钮禁用（tooltip 说明）。

#### E / R 瞄准
- `Battle.castSkill(id, targetX?)` 支持可选落点 x（逻辑坐标 0～540，内部 clamp 到 `[40, 500]`）。
- **E 西冰库传票 / 军法处置**：
  - `targetX` 指定时：聚光灯、爆炸、弹坑、伤害范围（`|x - targetX| <= radius`）、减速、击退全部以该点为中心；
  - 未指定时沿用自动目标启发（高血量 + 靠近己方基地的敌人）。
- **R 白马越界增援 / 首都警备队总反击**：
  - 6 发斜向炮火以落点为中心展开，总跨度 `(count-1)*stepX = 200px`，起点 clamp 在 `[36, WORLD_W-36-span]`；
  - 指定 `targetX` 时以其为炮火中心；未指定时以「当前玩家最前线 + 70px（守城 +60px）」为自动中心；
  - 空降单位仍走 `deploy(unitId, true)`，满员时不再超员。
- **交互（main.ts）**：
  - 按下 E / R 或点击对应技能卡：进入瞄准模式（不暂停战斗），画布显示像素聚光柱/炮火预瞄与十字准星，屏幕下方显示提示条「选择落点：点击公路确认 · 再按同键/Esc 取消」；
  - 鼠标在画布移动时更新 `aimX`；点击画布确认施放；`Esc` 或再次按同键取消；其他操作（切态度/出兵）不取消，但进入瞄准时忽略一次普通选道点击；
  - HUD 技能卡在瞄准中高亮 `aiming` 状态。
- 渲染：`renderBattle` 接收只读 `aim?: { skill: 'e' | 'r'; x: number } | null`，不得修改引擎状态；使用 `pixelPen` 的 rect/line/crosshair 绘制，不使用 `ctx.arc`。

### 2.3 政策构筑深化
见 1.5；HUD 构筑条 + 升级弹窗三选一 + 规则型 TIER 2 效果全部由 `BonusState` 数据字段驱动：
- 新增字段：`fortifyFieldCover: boolean`、`flankKillCdReduce: number`、`telegramTimeBonus: number`、`telegramAutoResolve: boolean`。
- 启用既有字段：`qStunBonus`（媒体 T2 +0.5s）、`rCdReduce`（装甲 T2 -4s）。

### 2.4 急电 2.0

#### 新事件
| 事件 ID | 标题 | A 选项 | B 选项 |
| :--- | :--- | :--- | :--- |
| `press_conference` | 光化门记者招待会 | **电视直播讲话**：军心 +10、指挥点 +1、敌军攻速 -15%（8 秒） | **清场封锁消息**：+90 资金、军心 -8、敌军 25 秒内增援加快 15% |
| `defense_press_conference` | 光化门记者招待会（守城版） | 同上 | 同上 |
| `airborne_petition` | 空输旅请战书 | **批准空投突击**：空投 1 名空输特战旅（守城版为忠义特战兵）、军心 +3、指挥点 +1 | **按兵不动**：+60 资金、军心 -4 |
| `defense_airborne_petition` | 空输旅请战书（守城版） | 同上（`def_swc`） | 同上 |

- `minister_missing` / `defense_minister_missing` 的 B 选项改为 `enemySpawnBoost: { seconds: 25, mult: 0.85 }`，文案同步。
- 关卡 `telegramPool`：第 1 关保留原 3 个入门事件；第 2～6 关/守城 2～4 关混入新事件（见 `stages.ts`）。
- 逾期未选：
  - 普通：照旧空过；
  - 拥有「失踪部长通稿」（`telegramAutoResolve`）：自动从 A/B 中优先选择军心收益更高且资金足够的选项执行，并提示「参谋部已按军心优先自动代选 [A/B]」。

---

## 三、P2 重玩扩展

### 3.1 六关正传时间线
新增两关（`COUP_STAGES` 末尾，顺序 5、6）：

| 字段 | 第五关：汉江大桥封锁战 | 第六关：中央厅最终对峙 |
| :--- | :--- | :--- |
| id / sceneName / clock | `coup-05` / 汉江大桥 / `03:20` | `coup-06` / 中央厅 / `04:40` |
| paletteIndex | 1（冷青） | 3（紫红） |
| playerBaseHp / enemyBase.hp | 1900 / 15500 | 2000 / 16500 |
| 中场要害 | 汉江桥头通信站（+12/s，CD -10%） | 中央厅广播车（+13/s，CD -12%） |
| Boss | `boss_bridge`「汉江守备队·装甲指挥车」（1500HP，坦克 Boss） | `boss_jang_final`「张泰玩·中央厅决战」（2600HP，红温 40%） |
| 特色事件 | 桥头 Boss 出击、桥面炮击覆盖、下道渗透 | Boss 登场切屏、红温全炮兵齐射、最后死守广播 |
| 变体 | 可在每日挑战中随机到 | 可在每日挑战中随机到 |

- 新增敌方 Boss 单位：
  - `boss_bridge`：`isBoss/isTank`，`hp 1500, dmg 40, range 98, speed 12, fireRate 1.7, splash 28`，`armorClass boss`，`enrageAt 0.5 / enrageDmgMult 1.3 / enrageFireRateMult 0.8`，`spriteKey 'enemy_apc'`，`reward 160`，`counters { shield:1.25, assault:1.2, infantry:1.2 }`；
  - `boss_jang_final`：`isBoss/isTank/isJang`，`hp 2600, dmg 62, range 118, speed 11, fireRate 1.7, splash 32`，`armorClass boss`，`enrageAt 0.4 / enrageDmgMult 1.4 / enrageFireRateMult 0.72`，`spriteKey 'boss_jang'`，`reward 260`。
- 解锁与评级：
  - `recordStageClear` 的 `allCoup` 改为读取 `COUP_STAGES` 全部 ID（6 关）；旧存档已 `reverseUnlocked=true` 不受影响；
  - 正传评级阈值：S = `time < 1140s 且 losses <= 150`；B = `losses > 280`；其余 A；失败 C。
  - 二周目评级不变（S = `time < 640s 且 losses <= 60`）。
- 标题页/手册更新为六关正传。

### 3.2 无尽模式「景福宫寒夜」

#### 解锁与入口
- 标题页按钮 `#endlessBtn`「无尽 · 景福宫寒夜」，在 `reverseUnlocked` 后与二周目同时解锁；解锁提示文案同步。
- URL 直达：`/?start=endless&auto=1`（DEV 兼容）。
- 玩家使用 `COUP_ROSTER`（保安司），在光化门阵地死守（`mode: 'defend'`，带可抢修路障，无倒计时胜利），敌方为 `ENEMY_UNITS`。

#### 引擎数据 `StageDef.endless?: EndlessDef`
```ts
export interface EndlessDef {
  firstWaveDelay: number;
  waveInterval: number;
  minInterval: number;
  intervalDecay: number;
  baseCount: number;
  maxCount: number;
  countEveryWaves: number;
  hpGrowthPerWave: number;
  dmgGrowthPerWave: number;
  policyEveryWaves: number;
  bossEveryWaves: number;
  bossIds: string[];
  tiers: Array<{ fromWave: number; pool: string[] }>;
  mutators: Array<{ atWave: number; modifierId: string }>;
}
```
- `ENDLESS_STAGE` 数据要点：
  - 场景：景福宫 / paletteIndex 3 / clock `01:10`；标题「景福宫寒夜 · 无尽死守」；
  - 基地 2000 HP；敌方基地仅作背景 `999999`；
  - 开局守军 2 名 `g30_inf`；路障 `x:190, hp:1500, repairCost:80, repairRatio:0.3, rebuildHpRatio:0.4`；
  - 中场要害：光化门广播车（+13/s，CD -12%）；
  - 波次参数：首波 5s，间隔 8.5s，每波 -0.15s 下限 4.5s；基础 1 只，每 2 波 +1，上限 6；每波敌人 HP +5%、伤害 +3%（线性放大 `1 + wave * growth`，再乘变体倍率）；
  - 兵种池分层：波 1 `[guard, mp_white]`；波 3 +`swc_elite`；波 5 +`enemy_apc, enemy_mortar`；波 8 + 全池（guard/mp_white/swc_elite/enemy_apc/enemy_mortar）；
  - 每 3 波 → 波次生成后置 `policyPromptPending = true`，主循环暂停战斗并弹出三选一政策卡，选择后写回 `BonusState` 并继续；
  - **政策卡池耗尽后**（三流派两层共 6 张全部拿满）：每 3 波改为自动发放一次「寒夜补给」——阵地回血 6%、政治资金 +60、指挥点 +2，并提示玩家；
  - 每 5 波 → Boss 波：从 `['boss_jeong','boss_kim_jg','boss_jbj','boss_kim_or','boss_jang']` 轮换（随波次缩放 HP/伤害），并附带 1 名护卫；
  - 环境变体（`mutators`）：第 5 波「特大暴雪」（`blizzard`）、第 10 波「装甲急行军」（`iron_convoy`）、第 15 波「夜间停电」（`blackout`）、第 20 波「电台干扰」（`radio_jam`），循环叠加/生效提示；
  - 敌人被召唤时为普通敌兵不触发正传 Boss 剧情；Boss 登场可播报 toast/警告。
- 状态 `GameState.endless: EndlessState | null`：
  ```ts
  interface EndlessState {
    wave: number;
    nextWaveTimer: number;
    policyPromptPending: boolean;
    appliedMutators: string[];
    pendingWave: string[] | null;
    pendingBoss: string | null;
  }
  ```
- 敌情预告复用 `waveIntel`：下一波开始前 2.6 秒预告首发单位/Boss；HUD 在 `holdClockText` 显示 `第 N 波`，并展示当前变体。
- 结束：基地 HP ≤ 0 即失败（无尽无「胜利」）；记录 `SaveData.endlessBest = { wave, timeSec, kills }`（取最高波数，其次耗时/击杀）；号外显示「无尽 · 景福宫寒夜」、坚持波数、新纪录、生效变体与历史最佳。

### 3.3 关卡变体与每日挑战

#### 变体数据 `src/data/modifiers.ts`
```ts
export interface ModifierDef {
  id: string;
  name: string;
  desc: string;
  effects: {
    incomeMult?: number;
    enemySpeedMult?: number;
    enemyAttackMult?: number;
    enemyHpMult?: number;
    enemyDmgMult?: number;
    playerCdMult?: number;
    enemySpawnIntervalMult?: number;
    startResourceDelta?: number;
    moraleStartDelta?: number;
  };
}
```
| ID | 名称 | 描述 | 效果 |
| :--- | :--- | :--- | :--- |
| `blizzard` | 特大暴雪 | 全兵种部署冷却 +15%，基础资金 -10% | `playerCdMult 1.15, incomeMult 0.9` |
| `radio_jam` | 电台干扰 | 敌军攻速 +10%，军心初始 -8 | `enemyAttackMult 1.1, moraleStartDelta -8` |
| `white_helm` | 白盔增援 | 敌军生命 +15%，基础资金 +10% | `enemyHpMult 1.15, incomeMult 1.1` |
| `iron_convoy` | 装甲急行军 | 敌军移速 +15%，增援间隔 -10% | `enemySpeedMult 1.15, enemySpawnIntervalMult 0.9` |
| `blackout` | 夜战停电 | 开局资金 +80，敌军伤害 +8% | `startResourceDelta 80, enemyDmgMult 1.08` |

- `StageDef.modifiers?: string[]`；战斗初始化时应用至 `GameState.mods`（见下），HUD 变体条展示名称（tooltip 描述）。
- `GameState.mods`（引擎只读倍率汇总）与 `activeModifiers: string[]`。
- 无尽变体通过同一 `ModifierDef` 在中途写入 `state.mods`。

#### 每日挑战
- 标题页按钮 `#dailyBtn`「每日挑战」常驻。
- `getDailyChallenge(dateKey, dateSeed)`（`src/data/daily.ts`，纯函数、可测试）：
  - 用 `YYYY-MM-DD` 做确定性哈希；
  - 从 `COUP_STAGES`（6 关）选取 1 关，从 `MODIFIERS` 选取 2 个不同变体；
  - 返回该关的克隆 `StageDef`（`id: daily-${dateKey}`，标题前缀 `每日挑战 · `，`modifiers` 写入），不修改原关卡数据。
- 流程：单关一次性挑战（无战后政策），玩家初始 `BonusState`；胜利展示号外并记录 `SaveData.dailyBest[dateKey] = { rank, timeSec, kills }`，失败不覆盖；评级用 `computeDailyRank(timeSec, losses)`：S `time < 190s 且 losses <= 25`；B `losses > 50`；其余 A；失败 C。
- 每日号外追加「今日挑战：<变体名> / 最佳评级」，标题页档案显示今日最佳。

---

## 四、号外与复盘

`NewspaperResult` 扩展：
```ts
interface NewspaperResult {
  won: boolean;
  mode: 'coup' | 'defense' | 'endless' | 'daily';
  timeSec: number; kills: number; losses: number;
  rank: RankId | null;
  sceneIndex: number;
  reverseJustUnlocked: boolean;
  counterAttacks?: number;
  outpostsDestroyed?: number;
  rankCriteria?: string;      // e.g. "S：耗时 < 19:00 且累计战损 ≤ 150"
  performanceNotes?: string[];// 分项说明
  bestNote?: string;          // 历史最佳/新纪录
  modifiers?: string[];
  endless?: { wave: number; bestWave: number; newRecord: boolean };
  daily?: { dateKey: string; bestRank: string | null; newRecord: boolean };
}
```
- 号外模板新增 `#newsBreakdown` 区块展示评级依据、分项说明与最佳记录；守城嘉奖追加反攻次数与前哨摧毁。
- 正传/守城评级新增历史最佳比较（`save.bestTime`），破纪录时显示「新纪录」。
- 存档结构 `SaveData` 兼容扩展（version 1 保持向后兼容，缺失字段由 `loadSave` 补默认值）：
  - `defenseTutorialSeen: boolean`
  - `endlessBest: { wave: number; timeSec: number; kills: number } | null`
  - `dailyBest: Record<string, { rank: string; timeSec: number }>`

---

## 五、渲染与美术新增（遵循 AGENTS.md 红线）

1. **通讯干扰车**（`spritePainter.ts` 中 `type === 'jammer_van'`）：
   - 全部用 `pixelPen` 的 `rect / line / poly`；
   - 底部 `#202b3378` 接地阴影，车顶 `p.snow`（`u.snowColor`）1px 积雪线；
   - 配色限于墨线 `#26323c`、阵营陶土红 `#d69287`/`#cf8263`、米白 `#fff4d1`、冷灰绿 `#57695d` 等既有色。
2. **敌情车道标记**（`tacticalPainter.ts`）：右缘 `#d69287` 括号/箭头点阵，使用 `withAlpha` 呼吸。
3. **干扰车目标框**（`tacticalPainter.ts`）：四角括号 + 顶部菱形标记。
4. **E/R 瞄准**（`battleRenderer.ts`）：竖向像素光柱/落点括号 + `pixelPen.crosshair`，只读 render option。
5. **政策构筑条 / 指挥点 / 敌情条 / 变体条 / 瞄准提示**：HTML/CSS 使用 `tokens.css` 现有变量及新增低饱和变量，不引入高对比现代按钮。

---

## 六、测试与平衡模拟

### 6.1 回归测试 `tests/gameplay.test.cjs`（Node 内置 `node:test`）
必须覆盖：
1. 后撤姿态：重伤单位在敌射程内后撤至基地并回血；非重伤单位仍开火。
2. 守城默认固守；反攻窗口生成干扰车，击毁后 `holdReduction += 15`、`counterAttacks=1`；超时干扰车退场且不奖励。
3. 守城敌方基地击毁触发 `outpostDestroyed` 与 `-30s`；`surviveRemaining` 归零判胜。
4. 路障受击后 2.5s 内抢修被拒绝（`blocked`），等待后成功并回血。
5. 坦克掩护：中道坦克与上/下/任意随机 y 友军均生效；步坦协同计时与回血生效；被掩护单位不减员前不误判。
6. 炮击预警数据与伤害半径一致（至少验证 splash 字段驱动与投射物命中范围）。
7. 切后加成只对玩家生效：敌方下路单位伤害不因玩家 `flankDmgMult` 提升。
8. 政策首轮三选包含三流派；TIER 2 规则字段生效（工事掩体 / 夜刃减 CD / 急电时限 + 代选）。
9. 免费部署满员拒绝；急电临时增援加速到期恢复；急电 B 不再永久生效。
10. 敌情预告存在且与生成单位一致；适应 AI 在上道堆积时选择敌方炮兵（可通过确定性 rand 验证 `chooseEnemyUnit`）。
11. 指挥点：初始 2；点 R 需 2 点；不足拒绝不进入冷却；占领/击杀/自然回复；E/R 指定落点生效（E 伤害中心 x、R 落点约束）。
12. 六关配置完整性（id 连续、boss 单位存在、telegramPool 事件存在、解锁条件 6 关）与每日挑战确定性/不同日期变化；无尽数据与波次/政策触发（快进模拟检查 `policyPromptPending`、波次增长）。
13. 守城/存档兼容：旧存档无新字段可加载。

### 6.2 平衡模拟 `src/sim/balanceSim.ts`（`npm run sim`）
- 无头跑正传 6 关（若干策略：均衡/步兵盾阵/装甲流/特战切后，可配政策选择），输出每关与整场：胜负、耗时、战损、歼敌、军心峰值/危机次数；
- 输出守城 4 关基准结果；
- 输出无尽模式前 N 波/直到失败：到达波数、政策次数、耗时；
- 供人工调参使用，不设硬性胜负断言（防止平衡漂移导致 CI 误报），但若某策略全败/关卡崩溃会打印警告并以非零退出。

### 6.3 构建命令
- `npm run typecheck`：TS 严格检查（含新文件）；
- `npm run build`：生产构建；
- `npm test`：编译工具构建（`tsconfig.tools.json` → `.tools-dist`）后运行 `node --test tests/*.test.cjs`；
- `npm run sim`：编译后运行平衡模拟；
- `npm run verify`：typecheck + build（保持原含义）。

---

## 七、风险与回滚点

| 风险 | 缓解 |
| :--- | :--- |
| 新增守城干扰车/前哨使守城过易 | 干扰车需离开固守线反攻击毁；窗口超时无奖励；无尽变体只增不减难度 |
| 适应 AI 让新手挫败 | 45% 概率 + 15 秒后才启用 + 提前 2.6 秒预告车道/兵种 + HUD「针对部署」提示 |
| 六关评级阈值变化影响老存档 | 旧存档 `reverseUnlocked` 保留；仅新通关记录按新阈值写入 |
| 每日挑战/无尽与主流程状态耦合 | main 内明确 `runKind: 'campaign' | 'endless' | 'daily'`，战斗引擎只读 `StageDef` 扩展字段 |
| 测试构建依赖 Node 版本 | 使用 Node 22 内置 `node:test` + 本地 `tsc`，不新增运行时或第三方依赖 |
