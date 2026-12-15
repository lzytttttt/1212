# 《1979：汉城冬夜》v0.4 实现与验收报告

> 版本：`0.4.0`  
> 主题：**冬夜胶片（过场动画引擎、演出与音频升级）**  
> 实现依据：`docs/v0.4/00-v0.3-review-and-v0.4-roadmap.md`、`01-cutscene-engine-architecture.md`、`02-storyboard-and-script-pack.md`、`03-ux-skip-testing-and-pr-cards.md`

---

## 一、交付结论

v0.4 的 P0 / P1 / P2 已全部落地，并顺带完成 BGM / 音效升级：

- `npm run typecheck`、`npm run build`、`npm run verify` 零错误；
- `npm test`：20 组回归全部通过（v0.3 规则 13 组 + v0.4 过场 7 组）；
- 无头 Chromium 走查：章节卡打字机、公路演员与推镜、双人电话对峙、跳过回战斗、首次自动播放写档、二次进关自动略过、标题页三档剧情模式、图鉴胶片回放均无控制台错误；
- 严格保持 `540 × 230` 锁分辨率、`pixelPen` 唯一绘图原语、零 `ctx.arc / shadowBlur / 高饱和纯色`、零外部图片/音频资源。

| 优先级 | 文档要求 | 实装结果 |
| :--- | :--- | :--- |
| P0 | 修复 `2x` 急电读秒加速 | `world.ts` 急电 `timer -= realDt`（受暂停控制，不受 `speedMult` / slow 影响）；`gameplay.test.cjs` 新增第 13 组回归断言 |
| P0 | 独立过场引擎 | `src/engine/cutscene.ts` `CutscenePlayer` 纯逻辑 DOM-free，支持全部 12 种声明式步骤与 `parallel`、`advance()`、`skip()`、事件队列 |
| P0 | 过场渲染器 + 虚拟相机 | `src/render/cutsceneRenderer.ts` 复用烘焙城景与 `spritePainter`；`clampCamera()` 保证极端焦点零越界露黑边 |
| P0 | `AppScene` 状态机 | `src/main.ts` 顶层 `title / cutscene_pre / battle / cutscene_post / upgrade / newspaper`，战前过场结束无缝 `battle.begin()` |
| P1 | 三大电影镜头语法 | 章节时间地点卡（黑幕扫描线 + 电报逐字 + 光标）；公路演员走位/瞄准/后坐/伞降；双人红蓝电话对峙分屏（高亮/压暗/脉冲波形/自动 3.2s 兜底） |
| P1 | 立绘口型与眨眼 | `portraitPainter.ts` 9 位角色 `eyeL/eyeR/mouth` 锚点，`isBlinking` 3.2–4.8s 随机相位持续 0.12s，`drawAnimatedFace` 支持 56/40 整数尺寸与压暗 |
| P1 | 高清文本叠加层扩展 | `textFrame.ts` 新增 `titleCard` / `phoneDialogue` / `caption` 文本帧；`textOverlay.ts` 新增通道、自动换行与 `[SPACE / 点击继续]` 脉冲提示 |
| P1 | 过场 BGM 与锁轨 | `sequencer.ts` 新增 `setTrackOverride()`、`tension`（BPM 88 冬夜密谋）与 `epilogue`（BPM 76 汉城破晓）两轨 |
| P1 | 过场演出音效 | `synth.ts` 新增 `playVoiceBlip(pitchHz)`（18ms 柔和脉冲）、`phoneHangup`、`typewriter`、`shutter`、`siren`，强化 `phoneRing` / `gunshot` / `cannon` 等既有音效 |
| P1 | 正传六关 + 二周目剧本 | `src/data/cutscenes.ts`：`pre_stage_1..6`、`post_stage_1`、`ending_main`、`pre_ng_plus` + `demo`；配置过场关卡不再重复弹旧 `dialogueModal` |
| P2 | 防拖沓交互 | `Space / Enter / 点击` 补全或推进；`Esc` / 右上角「跳过 [ESC]」0.18s 淡出跳过；`dialogueModal` 同步升级打字机/声纹/键盘推进 |
| P2 | 存档与三档设置 | `SaveData.seenCutscenes`、`cutsceneMode: 'all' \| 'unseen' \| 'off'`（默认 `unseen`），兼容旧存档；标题页三档切换；图鉴「胶片回放」 |
| P2 | 调试接口与自动化测试 | `window.__seoul1979.cutscene(id)`、`cutsceneSkip()`、`cutsceneStep(seconds)`、`getScene()`、`getCutscene()`；`tests/cutscene.test.cjs` 7 组回归 |

---

## 二、BGM 与音效专项升级

### 1. BGM（`src/audio/sequencer.ts` + `src/audio/synth.ts`）

- 战斗四轨保留原有主题动机并扩为 32 步循环，新增 `harmony` 琶音、`pad` 长音铺底与位掩码鼓组（底鼓 / 军鼓 / 踩镲 / 电报滴答），按战场强度、军心与 Boss 阶段逐层叠加；
- `tension`：BPM 88，半音心跳三角波低音（110 / 103.8 Hz）+ 稀疏高音三角波风声/电报点状脉冲 + 低频长音铺底；
- `epilogue`：BPM 76，慢板小调方波主旋律 + 低沉长音和弦，用于第一关战后与终章破晓；
- `setTrackOverride(track | null)`：过场锁定轨道并保持 `music.setActive(true)`，结束交还战斗自动切轨；过场中的 `audio: { bgm: 'patrol' }` 也通过锁轨实现无爆音预切。

### 2. 音效（`src/audio/synth.ts`）

- 总线新增主增益 + `DynamicsCompressor` 轻量压缩，防止多轨 + 声纹叠加爆音；
- 所有振荡器/噪声统一加入 3–12ms 起音包络与指数衰减；噪声缓冲缓存复用；
- 新增/重做：
  - `playVoiceBlip(pitchHz)`：18ms 三角波 + 倍频正弦软脉冲，不同角色专属音高（全斗焕 165 / 张泰玩 210 / 张泰玩红温 260 / 电台广播 340 等）；
  - `phoneRing`：老式双频转盘电话两段颤铃（980/1210Hz 交替）；
  - `phoneHangup`：带通金属撞响 + 低频闷响 + 听筒回弹；
  - `typewriter`：三连继电器敲击 + 低频底噪；
  - `shutter`：双段胶片快门“咔哒”；
  - `siren`：双段锯齿轮扫频 + 三角波低频底音；
  - 强化 `gunshot`（高频枪口爆裂 + 低频枪托）、`cannon`（低频轰鸣 + 噪声尾音）、`victory`（主旋律 + 低音和弦 + 军鼓）等全部既有 SFX。

---

## 三、主要改动文件

| 文件 | 改动 |
| :--- | :--- |
| `src/data/schemas.ts` | 新增 `CutsceneCamera / Actor / Step / Script` 等 v0.4 数据契约 |
| `src/data/cutscenes.ts` | 9 段剧情胶片 + `demo` 注册表、`cutsceneForPre` / `cutsceneForPost` |
| `src/data/voice.ts` | 角色声纹音高表与电台/旁白兜底 |
| `src/engine/cutscene.ts` | `CutscenePlayer` 状态机、`clampCamera` / `cameraVisibleRect`、事件队列与只读快照 |
| `src/engine/world.ts` | 急电倒计时改为按 `realDt` 扣除（修复 2x 加速 Bug） |
| `src/engine/saveSystem.ts` | `seenCutscenes`、`cutsceneMode`、`markCutsceneSeen`、`setCutsceneMode`、`shouldPlayCutscene` |
| `src/render/cutsceneRenderer.ts` | 虚拟相机城景、演员/探照灯/照明弹/雪暴、电话对峙分屏、字幕条、电影黑边、淡入淡出、跳转黑幕 |
| `src/render/textFrame.ts` / `textOverlay.ts` | 三维文本通道（章节卡 / 电话对峙 / 电影字幕）与高清自动换行渲染 |
| `src/art/portraitPainter.ts` / `spritePainter.ts` | 眨眼与口型锚点/`drawAnimatedFace`；精灵 `facing` 覆盖 |
| `src/audio/sequencer.ts` / `synth.ts` | 六轨五层 BGM + 锁轨；总线和全部 SFX 升级 + 5 类新演出音效 + 声纹 |
| `src/ui/dialogueModal.ts` / `codexView.ts` | 打字机 + 声纹 + 键盘推进；图鉴胶片回放 |
| `src/main.ts` / `index.html` / `styles/*` | `AppScene` 状态机、过场输入与跳过、三档模式、胶片回放入口、跳转按钮/样式、调试接口与 `?cutscene=` 参数 |
| `tests/gameplay.test.cjs` / `tests/cutscene.test.cjs` | 2x 急电回归 + 7 组过场回归（脚本完整性 / 状态机 / skip / 相机 / 存档 / 全脚本无人值守 / 声纹） |
| `package.json` / `README.md` / `CLAUDE.md` / `docs/v0.4/04-implementation-report.md` | 版本号 `0.4.0`、测试脚本、说明与验收报告 |

---

## 四、验收记录

### 4.1 命令验收

```text
npm run typecheck   → 0 errors
npm run build       → 49 modules transformed；dist JS 约 81 KB gzip，CSS 约 7 KB gzip
npm test            → 20 tests / 20 pass / 0 fail
```

### 4.2 浏览器走查

- `/?cutscene=demo`：章节卡逐字打字 → 公路演员走位/推镜 → 枪口闪白 + 照明弹 + 字幕 → 淡出，零控制台错误；
- `window.__seoul1979.cutscene('pre_stage_6')`：装甲列阵推镜 → 电话对峙分屏（张泰玩红框高亮 + 口型 + 脉冲波形 + `[SPACE / 点击继续]`）→ `cutsceneSkip()` 后 `appScene = battle` 且 `battle.state.running = true`、HUD 恢复、跳过按钮隐藏；
- `/?start=coup`：首次进入自动播放 `pre_stage_1`，无人值守播完自动写入 `seenCutscenes: ['pre_stage_1']` 并开战；刷新再次进入直接进入战斗（`unseen` 默认模式）；
- 标题页三档「剧情演出：仅首次 / 完整 / 关闭」状态切换与 `aria-pressed` 同步；操作说明内「胶片回放」仅解锁已看过的 `pre_stage_1`，点击可重播并在结束后返回片库。
