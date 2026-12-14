# 05. 分阶段迭代路线图与验收标准

## Milestone 1：Vite 骨架与 1:1 视觉零回归迁移（✅ 已完成）
- 初始化 `Vite 6 + TypeScript` 工程，拆分 `src/styles/` 与 `src/art/`。
- 完整保留 4 幅冬夜城景、9 份像素头像、全兵种精灵、监视器片库预览与离屏战痕层基础类。
- **验收标准**：`npm run typecheck` 与 `npm run build` 零报错；4 幅片库预览与定稿版像素级一致。

## Milestone 2：公路主战场、战痕图层与核心战斗深化（✅ 已完成）
- 落地 `src/engine/world.ts` 与 `src/engine/combat.ts`（1/60s 固定步长）。
- 战斗全面下移至公路三车道（`y = 194~218`），接入 `DecalLayer` 持久化战痕与暴雪缓慢掩埋。
- 实现三段式战术姿态、软克制与放缓后的拉锯节奏。

## Milestone 3：声明式导演系统与五共玩梗扩充（✅ 已完成）
- 落地 `src/engine/director.ts` 与 `src/art/fxPainter.ts`。
- 实装 4 关专属战中剧情演出、技能切屏特写（Cut-in）、步兵敬礼帧与顶部二选一「急电抉择」。

## Milestone 4：动态音轨、二周目逆向模式与存档系统（✅ 已完成）
- 落地 `src/audio/synth.ts` 与三轨动态 `sequencer.ts`。
- 落地 LocalStorage 存档、角色像素图鉴与二周目「首都警备司令部视角」。

> v0.1 实装验收：`npm run typecheck` 与 `npm run build` 零报错；正传 4 关 + 二周目 4 关可完整通关，
> 急电/导演时间轴/存档解锁链路已通过无头浏览器回归。6 关完整时间线与无尽死守模式调整为 v0.3 及以后的候选内容；v0.2 聚焦战术可读性、微操、军心、政策与发版基建。
