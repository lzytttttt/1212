# 01. Vite 工程化与系统架构蓝图

## 技术栈选型
- **构建与语言**：`Vite 6 + TypeScript (Strict Mode)`，零重型游戏引擎依赖，保持原版轻量级 Canvas 2D 与 Web Audio 原生性能。
- **UI 层**：保留原版纯语义化 HTML + CSS 变量构建的复古监视器外壳（Monitor Shell），使用轻量级状态订阅同步 HUD，避免框架重渲染拖慢 Canvas 帧率。
- **核心解耦原则**：**逻辑仿真（Simulation）与像素渲染（Renderer）彻底分离**。仿真层采用 `1/60s` 固定时间步长（Fixed Timestep），不依赖 DOM 和 Canvas API；渲染层只读取只读快照进行绘制。

## 目录结构

```text
seoul-1979-rts/
├── docs/                          # 设计文档、美术圣经与 Agent 约束 Prompt
├── src/
│   ├── main.ts                    # 入口：挂载 Monitor UI 与 GameLoop
│   ├── styles/
│   │   ├── tokens.css             # 锁定定稿色板与字体变量
│   │   ├── monitor.css            # 电视监视器框架、CRT、报纸弹窗样式
│   │   └── responsive.css         # 桌面/移动端自适应布局
│   ├── art/                       # 【美术一致性核心模块】
│   │   ├── constants.ts           # 画布尺寸、车道坐标、全局墨线常量
│   │   ├── pixelPen.ts            # 唯一允许的底层像素画笔（rect/line/poly + 像素椭圆/准星）
│   │   ├── palettes.ts            # 四套冬夜色板及扩展校验
│   │   ├── cityPainter.ts         # 540×230 城景离屏生成器
│   │   ├── decalLayer.ts          # 公路战痕离屏层（履带/弹坑/弹壳/残骸/积雪覆盖）
│   │   ├── portraitPainter.ts     # 56×56 像素头像板生成与缓存
│   │   ├── spritePainter.ts       # 兵种、载具、技能图标像素精灵库
│   │   ├── streetPainter.ts       # 街道设施、路障、中场要害与冬夜氛围
│   │   └── fxPainter.ts           # 切屏特写、聚光灯、电话波纹、车队、黑边字幕、飘字
│   ├── render/
│   │   └── battleRenderer.ts      # L0–L8 渲染管线编排（只读 GameState 快照）
│   ├── engine/                    # 【纯逻辑仿真层】
│   │   ├── types.ts               # 仿真实体与只读状态类型
│   │   ├── world.ts               # 核心状态机、固定步长更新循环、部署/技能/经济
│   │   ├── combat.ts              # 车道站位、克制系数、掩体减伤、抛物线弹道
│   │   ├── director.ts            # 战中剧情导演系统（黑边/慢动作/急电事件调度）
│   │   ├── aiController.ts        # 敌军波次编排与 BOSS 多阶段行为树
│   │   ├── fx.ts                  # 战痕指令、粒子、飘字、音效与提示队列
│   │   └── saveSystem.ts          # LocalStorage 战役进度、图鉴与战绩存档
│   ├── data/                      # 【数据驱动扩展层】
│   │   ├── schemas.ts             # TypeScript 数据契约
│   │   ├── units.ts               # 我方/敌方兵种配置表
│   │   ├── stages.ts              # 关卡配置、中场要害与战中剧本
│   │   ├── skills.ts              # 指挥官技能配置
│   │   ├── policies.ts            # 战间强化卡 / 政策树配置
│   │   └── events.ts              # 五共名场面突发急电库
│   ├── audio/
│   │   ├── synth.ts               # Web Audio 8-bit 音效合成器
│   │   └── sequencer.ts           # 多轨动态 BGM
│   └── ui/
│       ├── hudBridge.ts           # 节流同步资源、血条、冷却、对话气泡
│       ├── telegramModal.ts       # 战中二选一急电条
│       ├── newspaperView.ts       # 复古《汉城号外》战报生成器
│       ├── dialogueModal.ts       # 开场剧情对话框
│       ├── upgradeModal.ts        # 战间三选一政策强化
│       └── codexView.ts           # 56×56 角色像素图鉴
└── vite.config.ts
```
