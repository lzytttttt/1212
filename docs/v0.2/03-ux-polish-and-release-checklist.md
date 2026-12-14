# 《1979：汉城冬夜》v0.2 UX 抛光、音频增强与工程发版清单

> **实装状态（v0.2.0）**：本清单的 UX 抛光、音频增强、文档一致性与 GitHub Pages 工作流均已落地；逐项验收见 [`04-implementation-report.md`](./04-implementation-report.md)。

---

## 一、HUD 与新手引导 UX 抛光（零打断原则）

独立策略游戏最忌讳“开局弹 5 页文字说明书”。v0.2 遵循**“在战场中自然学会”**原则，做以下轻量打磨：

1. **首关 30 秒非侵入式微引导（仅第 1 关首次游玩触发）**
   - 第 1 批步兵踏入上道 `coverZones` 时，在掩体上方弹出 2 秒小字提示：`上道掩体 -20% 伤害`。
   - 首次部署坦克后，后方 26px 虚线光环闪亮并提示：`坦克掩护后方友军`。
   - 首次触发 10 秒急电时，轻微压暗战场边缘亮度并高亮 `A / B` 快捷键，强化“不暂停紧迫感”。
2. **场上容量（16 人上限）主动预警**
   - 当我方在场人数达到 `14/16` 时，HUD 兵力计数变为琥珀色；达到 `16/16` 时变为红色并轻微脉冲，同时单位卡底部角标变为 `预选`（联动 v0.2 出兵预输入队列），消除误触挫败感。
3. **快捷键视觉提示统一**
   - 在底部卡片左上角用极简像素键帽标出 `1–6`、`Q/W/E/R`、`Z/X/C`，同时在悬停卡片的 Tooltip 中一行说清“克制关系 + 推荐车道”。

---

## 二、Web Audio 合成器听感增强建议（`src/audio/`）

项目已具备纯 Web Audio 8-bit 音效与三轨动态 BGM，v0.2 可用极低代码量进一步拉高“上头程度”：

- **材质差异化受击音（`synth.ts`）**：
  - 命中处于 `coverZones` 掩体或坦克装甲的单位时，叠加入一小段高频金属/沙袋闷响（带通滤波白噪），与普通命中形成听觉区分。
- **经济与队列提示音**：
  - 预输入队列自动出兵时播放极短的无线电按键音（1200Hz 脉冲 30ms），给玩家“指令已执行”的笃定反馈。
  - 10 秒急电最后 3 秒每秒叠加 1 声滴答电报提示音，制造紧迫情绪。
- **士气驱动 BGM 变奏（`sequencer.ts`）**：
  - 士气 `≥ 75` 时解锁 BGM 高音领奏轨或提升 5% BPM；守城模式最后 20 秒提高节奏紧迫度。

---

## 三、已知文档与数值一致性清理

在本次审查中发现一处早期漂移，建议在 v0.2 一并修正：
- **`README.md` vs `src/engine/world.ts`**：`README.md` 标注初始资金为 `140`，但 `Battle` 构造函数实际初始值为 `155`。建议确认最终平衡值（建议保留 `155` 以改善首波开局节奏），同步更新 `README.md` 与 `docs/`。

---

## 四、GitHub Pages 自动部署（让所有人一键在线试玩）

当前仓库缺少在线试玩链接，会直接劝退 90% 不愿本地 `git clone && npm run dev` 的玩家与独立游戏同好。建议在 v0.2 立刻接入 GitHub Actions 自动部署：

1. 在 `vite.config.ts` 中配置相对路径或仓库基路径：`base: '/1212/'`。
2. 新增 `.github/workflows/deploy-pages.yml`（使用 `actions/checkout@v4`、`actions/setup-node@v4`、`npm ci && npm run build`、`actions/upload-pages-artifact@v3`、`actions/deploy-pages@v4`）。
3. 在 GitHub 仓库 Settings → Pages 中将 Source 设为 **GitHub Actions**，并将生成的 `https://lzytttttt.github.io/1212/` 填入仓库 **About 栏 Website** 以及 **`README.md` 顶部显眼按钮**。

---

## 五、面向开发 / AI 编程助手的 v0.2 PR 拆分任务卡

考虑到仓库内配有 `AGENTS.md` 与 `CLAUDE.md`，强烈建议按以下 **4 个独立 PR** 顺序推进，保证每次提交均可独立运行与验收，不破坏 `engine/` 与 `render/` 的干净分层：

| PR 序号 | 分支建议 | 核心范围 | 验收关键点 |
| :--- | :--- | :--- | :--- |
| **PR #1（P0）** | `fix/pixel-font-crisp` | 像素字体毛边彻底修复（子集像素字体 + `pixelTextBake.ts` 二值化 + 高清文本层 + `monitor.css` 整数倍缩放）+ 修正 README 初始资金说明 | 400% 放大无灰边毛边；窗口缩放坐标无漂移；`npm run build` 零 TS 报错 |
| **PR #2（P1）** | `feat/battle-readability-and-queue` | 三车道视觉锚点、掩体/坦克掩护/固守防线标尺、出兵预输入队列（Queue Buffer）、16 人容量预警 | 无需看文档即可看懂掩体/掩护/固守线；满员点卡可预选并自动出兵 |
| **PR #3（P1-P2）** | `feat/lane-select-and-morale` | 主动车道指派（上/中/下）、微顿帧与迫击炮落点预警、电台士气系统（与急电及 BGM 联动）、步坦协同 & 炮兵校射 | 切道切后排可实测生效；士气高低能触发 BGM 与战斗表现变化 |
| **PR #4（P2）** | `feat/policy-branch-defense-and-pages` | 战后政策二选一流派构筑、二周目可抢修路障与反攻窗口、GitHub Pages CI 自动部署 | 双周目通关流畅；线上 Pages 链接可直接试玩无 404 资源错误 |
