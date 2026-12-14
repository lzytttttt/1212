# 《1979：汉城冬夜》v0.2 实现与验收报告

> 版本：`0.2.0`  
> 主题：冬夜战术升级与像素锐化  
> 实现依据：`docs/v0.2/00-review-and-roadmap.md`、`01-gameplay-fun-upgrade.md`、`02-bugfix-pixel-font-rendering.md`、`03-ux-polish-and-release-checklist.md`

---

## 一、交付结论

v0.2 的 P0 / P1 / P2 已全部落地，`npm run typecheck` 与 `npm run build` 零错误。正传 4 关 + 二周目 4 关可完整通关；像素文字、主动选道、预输入队列、军心、政策流派、守城路障与反攻窗口均已通过无头 Chromium 回归。

| 优先级 | 文档要求 | 实装结果 |
| :--- | :--- | :--- |
| P0 | 像素字体毛边彻底修复 | 城景招牌二值化烘焙 + 动态文字高清叠加层 + 整数倍缩放锁定 |
| P0 | 统一初始资金文档与源码 | 单一事实源 `STARTING_RESOURCE = 155`，README/index/HUD/引擎一致 |
| P0 | GitHub Pages 在线试玩 | `.github/workflows/deploy-pages.yml`，Vite `base: './'`，README 顶部入口 |
| P1 | 隐形规则可视化 | 三车道导引、掩体盾徽、坦克 26→34px 掩护弧、183.6px 固守防线、后撤箭头、切后准星 |
| P1 | 主动选道 + 预输入队列 | `↑/↓`、点击公路、HUD 四态选道；满员或冷却 ≤0.4s 预选 1 个，自动出兵/取消 |
| P1 | 打击感强化 | 2–3 帧微顿、迫击炮 0.6s 预警圈、差异化飘字、格挡火花与材质音 |
| P2 | 电台士气 / 政治热度 | 0–100 军心、阈值振奋/危机、技能稳阵、四轨 BGM、步坦协同、炮兵校射 |
| P2 | 政策流派构筑 | 装甲铁壁 / 特战突袭 / 舆论情报，各 2 层，每关「深耕 / 转线」二选一 |
| P2 | 二周目守城机制 | 可抢修路障、40 秒反攻窗口、削 15 秒坚守、号外嘉奖 |

---

## 二、像素文字与缩放修复

### 1. 两条文字通道

- **静态城景招牌**（`다방` / `약국` 等）：新增 `src/art/pixelTextBake.ts`，以 3× 超采样渲染系统字体，再按 3×3 Alpha 覆盖率做硬阈值降采样，输出纯色不透明点阵，整数坐标贴回 540×230 画布。缓存后只在关卡首次绘制时烘焙。
- **动态战斗文字**（飘字、切屏、横幅、黑边字幕、卢部长台词）：引擎状态不变，渲染层用 `src/render/textFrame.ts` 收集为只读 `TextFrame`，由 `src/render/textOverlay.ts` 在紧贴画布的高清 `<canvas>` 上按设备像素原生分辨率绘制。逻辑坐标仍为 540×230，字号/坐标按当前缩放比映射到整数设备像素。

### 2. 整数倍缩放

- 桌面端默认 `integer`：`src/ui/screenScaler.ts` 计算 `floor(可用宽度 / 540)`，把屏宽锁定为 540 的整数倍（主流桌面 1080×460，≥1800 CSS px 时 1620×690）；
- 窄屏 / 手动「铺满」：回退 `width: 100% + aspect-ratio`，不产生横向溢出；
- 每次 Resize / DPR 变化都会同步文本叠加层的 backstore（1× DPR 为 1080×460，2× DPR 为 2160×920）。

### 3. QA 结果

- 城景招牌裁切 8× 放大检查：只有纯色像素，Alpha 全为 255，无半透明灰边；
- 切屏标题、横幅、飘字、字幕在 1080×460 实际截图中笔画锐利，无亚像素抖动；
- 2× DPR 下 overlay backstore 2160×920，窄屏 390px / DPR 3 下为 1110×473；
- 未引入任何外部字体/图片/音频素材，保持零素材包与零运行时依赖。

> 说明：文档推荐引入 Ark Pixel / Zpix 子集字体。本次选择「高清原生分辨率叠加 + 二值化烘焙」而非打包外部 woff2，原因是在不联网、不增加字体资产的前提下同样满足“400% 放大无灰边”的验收目标，并延续项目的零依赖美学。若后续需要更“点阵”的字形，可在 `textOverlay.ts` 的 `FONT_STACK` 前追加 Zpix 子集，无需改引擎。

---

## 三、玩法与数值落点

所有新增参数集中在 `src/data/schemas.ts` 与 `src/data/tuning.ts`，引擎不散落魔法数字。

| 系统 | 关键参数 | 实际表现 |
| :--- | :--- | :--- |
| 主动选道 | `DeployLane = auto/upper/center/lower` | 坦克固定中道；玩家选道覆盖兵种默认偏好 |
| 预输入 | `bufferSeconds = 0.4`，最多 1 个待出击 | 满员或冷却最后 0.4s 可预选；空位 + 冷却就绪后扣费出兵 |
| 容量 | 我方 16 / 敌方 18，14 预警 | 14/16 琥珀、16/16 红色脉冲，卡片显示 `NEXT` |
| 军心 | 初始 50，≥75 振奋，≤25 危机 | 振奋移速 +8%、占领 +25%；危机 15s，技能或夺回中场可解 |
| 步坦协同 | 2s、+10% 射速、坦克 +5HP/s | 坦克身后 26px（装甲政策 34px）内触发 |
| 炮兵校射 | 占领中场时装填 -15% | 只在 `captureOwner === 'player'` 时生效 |
| 微顿帧 | 33–50ms | Boss/指挥车阵亡、要害易主、重炮落点 |
| 迫击炮预警 | 0.6s | 落点由大缩小的像素红圈 + 准星 |
| 政策 | 3 流派 × 2 层 | 每关 2 选 1；3 关内任意流派均可走满 2 层 |
| 守城路障 | 1200–1700 HP，抢修 28–32% | `F` 抢修，敌军 58px 内封锁；破后可重建 |
| 反攻窗口 | 每 40s / 12s | 敌攻速 -15%、增援变慢；成功削 15s 坚守并记录嘉奖 |
| 防滚雪球 | 敌方基地 25% | 玩家优势叠加时触发 5 发炮火反扑 + 2 名特战兵 |

---

## 四、主要改动文件

| 文件 | 改动 |
| :--- | :--- |
| `src/data/schemas.ts` / `tuning.ts` / `policies.ts` / `events.ts` / `stages.ts` | v0.2 契约、调参、政策流派、急电军心、守城关卡配置 |
| `src/engine/types.ts` / `world.ts` / `combat.ts` / `aiController.ts` / `saveSystem.ts` / `fx.ts` | 选道、队列、军心、协同、守城、打击感、音效队列、教程标记 |
| `src/art/pixelTextBake.ts` / `tacticalPainter.ts` / `cityPainter.ts` / `streetPainter.ts` / `fxPainter.ts` | 招牌烘焙、战术可视化、移除低分辨率画布文字 |
| `src/render/textFrame.ts` / `textOverlay.ts` / `battleRenderer.ts` | 只读文本帧、高清叠加层、L0–L8 接入 |
| `src/ui/hudBridge.ts` / `screenScaler.ts` / `telegramModal.ts` / `upgradeModal.ts` / `newspaperView.ts` | 军心/容量/车道/守城 HUD、整数缩放、教程高亮、政策卡、号外嘉奖 |
| `src/main.ts` / `src/styles/*` / `index.html` | 输入、缩放、文本层挂载、HUD/响应式/防御面板 |
| `src/audio/synth.ts` / `sequencer.ts` | 无线电/滴答/格挡/抢修音、军心四轨 BGM |
| `.github/workflows/deploy-pages.yml` / `README.md` / `package.json` / `vite.config.ts` | Pages 部署、v0.2 文档、版本与构建配置 |

---

## 五、验收命令与结果

```bash
npm run typecheck   # 零错误
npm run build       # dist/ 构建成功，JS 约 55 KB gzip + CSS 约 6 KB gzip
npm run verify      # typecheck + build
```

无头 Chromium 回归覆盖：

- 开局资源 155、+14/s；HUD 与引擎一致；
- 上道出兵 `y = 196.9`，车道 = `upper`；
- 冷却 0.3s 点卡进入队列，0.6s 后自动出击；
- 16/16 时点卡队列成功，3.2s 后自动补位；
- 军心 20 触发危机，`W` 技能后解除并涨至 49.5；
- 政策二选一开出「装甲铁壁 / 特战突袭」，选择后下一关 `tankScreenRange = 8`、`tankHpMult = 1.25`；
- 二周目第四关路障 1700HP，反攻窗口成功削减 15s，号外统计嘉奖；
- 首关坦克部署后 3 秒掩护弧高亮；敌方基地 20% 时触发 5 发反扑炮击与 2 名特战兵；
- 抢修路障从 300 → 776 HP，冷却 12s，HUD 百分比同步；
- 满屏 `npm run build` 产物可供 Pages 直接部署。

---

## 六、已知边界

- 微顿帧为全局短停顿，而非“局部动画停顿”；在 1/60 固定步长下 2–3 帧，UI 仍可操作。
- 动态文字使用系统字体在高清层渲染，不是严格点阵字形；视觉上已消除灰边，但若要求“每个汉字都落在 1px 网格”，需要追加像素字体子集。
- 二周目政策三层被收敛为两层，以保证三条流派在 3 次战后选择内都能走满，符合「每关 2 选 1」的文档要求。
- GitHub Pages 首次部署需在仓库 Settings → Pages 中把 Source 设为 **GitHub Actions**。
