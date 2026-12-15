# CLAUDE.md

请严格遵循根目录 `AGENTS.md` 的全部开发铁律，并在修改渲染或新增资产前查阅 `docs/v0.1/02_ART_CONSISTENCY_BIBLE.md`。

常用命令：
- `npm run dev` — 启动本地开发预览
- `npm run typecheck` — TypeScript 严格类型检查
- `npm run build` — 类型检查并构建生产包
- `npm test` — v0.3 规则回归测试（12 组，Node 内置测试运行器）
- `npm run sim` — 无头平衡模拟（正传/守城/无尽/每日）
- `npm run verify` — typecheck + build

当前工程已完成 **v0.3（战术闭环、守城重做与寒夜无尽）**：
- `src/engine/world.ts` + `combat.ts`：1/60s 固定步长、公路三车道、掩体/姿态/软克制、后撤优先、坦克掩护确定性、守城干扰车反攻窗口/可拆前哨/受击压制抢修、指挥点与 E/R 落点。
- `src/engine/aiController.ts`：敌情预告、适应波次、无尽波次/Boss/变体。
- `src/data/`：正传 6 关 + 二周目守城 4 关 + 无尽 `ENDLESS_STAGE` + 每日挑战 + 5 个变体、三流派三选一政策、5 个急电事件，全部数据驱动。
- `src/render/` / `src/art/`：真实半径炮击预警、敌情车道标记、通讯干扰车精灵、E/R 瞄准预瞄。
- `docs/v0.3/`：产品文档、迭代规格书、实装验收报告。
- 新内容扩展顺序：先补 `src/data/schemas.ts` 契约 → 在 `src/data/` 配置 → 引擎消费 → 渲染/UI 读取 → `npm test` / `npm run verify`。
