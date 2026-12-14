# CLAUDE.md

请严格遵循根目录 `AGENTS.md` 的全部开发铁律，并在修改渲染或新增资产前查阅 `docs/v0.1/02_ART_CONSISTENCY_BIBLE.md`。

常用命令：
- `npm run dev` — 启动本地开发预览
- `npm run typecheck` — TypeScript 严格类型检查
- `npm run build` — 类型检查并构建生产包

当前工程已完成 **v0.1（Milestone 1–4）**：
- `src/engine/world.ts` + `combat.ts`：1/60s 固定步长、公路三车道、掩体/姿态/软克制、持久化战痕。
- `src/engine/director.ts` + `src/art/fxPainter.ts`：声明式时间轴演出、技能切屏、黑边字幕、像素准星。
- `src/data/`：正传 4 关与二周目 4 关、兵种、技能、政策、急电事件全部数据驱动。
- `src/audio/`：8-bit 音效与三轨动态 BGM；`saveSystem.ts`：LocalStorage 评级/图鉴/二周目解锁。
- 新内容扩展顺序：先补 `src/data/schemas.ts` 契约 → 在 `src/data/` 配置 → 引擎消费 → 渲染/UI 读取。
