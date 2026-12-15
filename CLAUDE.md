# CLAUDE.md

请严格遵循根目录 `AGENTS.md` 的全部开发铁律，并在修改渲染或新增资产前查阅 `docs/v0.1/02_ART_CONSISTENCY_BIBLE.md`。

常用命令：
- `npm run dev` — 启动本地开发预览
- `npm run typecheck` — TypeScript 严格类型检查
- `npm run build` — 类型检查并构建生产包
- `npm test` — 规则与过场回归测试（29 组：v0.3/v0.4.5 规则 16 组 + v0.4.5 过场/镜头 10 组 + v0.4.5 号外 3 组，Node 内置测试运行器）
- `npm run sim` — 无头平衡模拟（正传/守城/无尽/每日）
- `npm run verify` — typecheck + build

当前工程已完成 **v0.4.5《冬夜胶片》全方位修复**（包含 v0.4 过场引擎与音频升级），并保留全部 v0.3 战术内容：
- `src/engine/cutscene.ts` + `src/data/cutscenes.ts`：DOM-free `CutscenePlayer`（12 种声明式步骤 + parallel）、Zoom-Clamped 虚拟相机、v0.4.5 新增 `focusActors` 人物聚焦跟拍镜头；正传 6 关战前 / 第一关战后 / 终章破晓 / 二周目开篇共 9 段胶片 + demo；`main.ts` 顶层 `AppScene` 状态机无缝衔接战斗与号外。
- `src/render/cutsceneRenderer.ts` / `textFrame.ts` / `textOverlay.ts`：章节时间地点卡、公路小人默片、双人红蓝电话对峙分屏、电影黑边与高清文字通道；触屏提示与标题卡/走位快进。
- `src/art/portraitPainter.ts`：立绘眨眼与说话口型微动画；`src/audio/`：六轨五层动态 BGM（新增 `tension` / `epilogue` 过场轨与锁轨）、角色声纹、电话/挂断/打字机/快门/警笛音效与总线压缩。
- `saveSystem.ts`：`seenCutscenes`、`cutsceneMode: 'all' | 'unseen' | 'off'`、`endlessTutorialSeen` 与图鉴随关卡进度落盘；`src/data/newspaperPayload.ts`：号外结算纯函数；`hudBridge.ts`：toast 队列/关键反馈置顶、按钮 `aria-disabled` 可点击原因提示与抢修费用显示。
- `main.ts`：手册/暂停菜单全局冻结守卫、安全过场替换与胶片回放锁、暂停菜单（继续/重开本关/返回片库）、`auto=1` 与 `fast=1` 调试参数拆分、`fastForward` 复用主循环结算。
- `src/engine/world.ts` + `combat.ts` + `aiController.ts`：v0.3 固定步长、三车道、守城/无尽/每日/政策/急电全部数据驱动；v0.4.5 守城干扰车前移提速、前哨可拆性、无尽分段成长曲线与共享 `ENDLESS_SUPPLY` 补给。
- `docs/v0.3/`、`docs/v0.4/`、`docs/v0.4.5/`：设计文档与实装验收报告（v0.4.5 见 `01-implementation-report.md`）。
- 新内容扩展顺序：先补 `src/data/schemas.ts` 契约 → 在 `src/data/` 配置 → 引擎消费 → 渲染/UI 读取 → `npm test` / `npm run verify`。
