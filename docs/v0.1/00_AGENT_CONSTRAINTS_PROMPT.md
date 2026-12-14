# 00. AI 编程助手约束 Prompt 模板包



---

## 一、通用系统约束

```text
你正在开发独立 Vite + TypeScript 像素风 RTS 游戏 `seoul-1979-rts`。
在写任何代码之前，请先完整阅读 `AGENTS.md`、`docs/02_ART_CONSISTENCY_BIBLE.md` 和 `src/art/` 下的全部文件。

你必须严格遵守以下不可违背的约束：
1. 【美术绝对一致】逻辑画布锁定 540×230，imageSmoothingEnabled = false。所有新绘制内容必须使用 `src/art/pixelPen.ts` 的 rect/line/poly 整数像素原语。
2. 【禁用清单】严禁使用 ctx.arc/ellipse 画平滑圆弧，严禁 shadowBlur，严禁高饱和霓虹色（如 #ff0000/#00ff00/#00ffff），严禁在弹窗中混入未定义的外部 CSS 框架类名。
3. 【色板与细节】严格复用 `src/art/palettes.ts` 的低饱和冬夜色板；精灵外轮廓用 #26323c，头像用 #303944；所有车辆/路障/建筑顶部必须加 1-2px 当前关卡 `p.snow` 积雪高光，底部加接地阴影。
4. 【架构解耦】`src/engine/` 不碰 DOM/Canvas，`src/art/` 不改游戏状态；新内容全部通过 `src/data/schemas.ts` 数据驱动配置。
5. 【自检闭环】每次修改完成后，必须对照 `docs/02_ART_CONSISTENCY_BIBLE.md` 第 4 节的 Art QA Checklist 逐项自检，并运行 `npm run typecheck` 确保零报错。
```

---

## 二、分阶段任务派发 Prompt

### Milestone 2：公路主战场、持久化战痕与核心战斗
```text
请基于 `docs/03_GAMEPLAY_DEPTH_DESIGN.md` 和 `docs/05_MIGRATION_ROADMAP.md` 实现 Milestone 2：
1. 创建 `src/engine/world.ts` 与 `src/engine/combat.ts`，实现 1/60s 固定时间步长仿真，将单位战斗区全面移至公路三车道（上道 194-200 / 中道 203-211 / 下道 213-218），重型装甲走中道。
2. 接入已写好的 `src/art/decalLayer.ts`：坦克/装甲车移动留履带印、迫击炮与主炮留弹坑、步兵开火抛出的弹壳落地定格、重型载具阵亡留冒烟残骸（最多4具），每4秒由暴雪极低透明度像素缓慢掩埋。
3. 放缓战斗节奏（移速降 28%、血量升 40%），实装三段式战术姿态（全军冲锋 / 路障固守 / 掩护后撤）与兵种软克制。
4. 将左右指挥官像素头像框调整至监视器画面上方，确保完全不遮挡公路交火区。
5. 严格遵守 `AGENTS.md` 美术红线，完成后执行 `npm run typecheck` 与 `npm run build`。
```

### Milestone 3：声明式导演系统与五共玩梗扩充
```text
请基于 `docs/04_EXTENSIBILITY_DATA_SCHEMAS.md` 实现 Milestone 3：
1. 创建 `src/engine/director.ts`，完整解析 `ScriptedEventDef` 时间轴（14px 电影感黑边、慢动作、1979 广播字幕条、照明弹、路障撞碎、炮击落点像素准星 `[ + ]`）。
2. 创建 `src/art/fxPainter.ts`，用纯 `pixelPen` 实现 Q 技能左侧切屏特写（全斗焕拿听筒+额头星芒）、W 技能步兵立正敬礼帧、E 技能西冰库聚光灯、R 技能地平线白马车队剪影与斜向炮火。
3. 在 `src/data/stages.ts` 中为 4 关配置差异化中场要害与专属战中剧情演出，在 `src/data/events.ts` 中实现战中不强制暂停的顶部二选一「急电抉择」电报条。
4. 所有新增特效严禁使用平滑矢量圆弧和高饱和纯色，完成后执行 `npm run typecheck`。
```

### Milestone 4：动态音轨、存档与二周目逆向模式
```text
请完成 Milestone 4：
1. 创建 `src/audio/synth.ts` 与 `src/audio/sequencer.ts`，实现三轨动态 8-bit Web Audio BGM（常规巡逻 / 前线激烈交火 / Boss 红温急板自动切轨）。
2. 创建 `src/engine/saveSystem.ts`，使用 LocalStorage 持久化保存通关进度、历史最高评级与角色像素图鉴。
3. 基于同一套 `src/data/` Schema，增加二周目解锁的「首都警备司令部视角」（扮演张泰玩/郑柄宙死守汉城）入口。
```
