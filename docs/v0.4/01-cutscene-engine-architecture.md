# 《1979：汉城冬夜》v0.4 过场剧情动画引擎技术设计（TDD）

> **架构红线**：严格沿用本项目的零依赖与分层契约——`src/engine/cutscene.ts` **绝不接触 DOM 或 Canvas**，仅以 60Hz 固定步长更新纯数据状态，输出只读快照给 `cutsceneRenderer.ts`、`textOverlay.ts` 与 `MusicSequencer` / `SoundSynth`。

---

## 一、主流程状态机改造（`src/main.ts`）

将当前分散的布尔标志（`battle === null`、`resolved`、`dialogue.open`）收敛为清晰的顶层场景枚举，让过场能够自由插在 **战前、战后、结局** 任意节点：

```ts
export type AppScene =
  | 'title'
  | 'cutscene_pre'    // 战前过场（播完无缝进入 battle）
  | 'battle'
  | 'cutscene_post'   // 战后/结局过场（播完进入 upgrade 或 newspaper）
  | 'upgrade'
  | 'newspaper';
```

### 无缝衔接开战（Seamless Handoff）的关键设计
- 战前过场（`cutscene_pre`）开始前，先创建 `battle = new Battle(...)`（保持 `running = false`）以便复用该关的 `paletteIndex`、城景缓存与初始地图参数。
- 过场最后一拍执行 `fadeLetterboxOut`（黑边从 14px 收回 0px），同时在 `onComplete` 回调中立刻调用 `battle.begin()` 并切入 `appScene = 'battle'`、解锁 HUD 渐入。玩家看到的是一气呵成的“演员站定 → 黑边撤去 → 枪声打响”。

---

## 二、声明式过场脚本契约（`src/data/cutscenes.ts`）

受 `src/engine/director.ts` 声明式时间轴启发，但将其升级为**支持“自动定时步进”与“等待玩家点击推进”混合模式**的 `CutsceneScript`：

```ts
export interface CutsceneCamera {
  x: number;        // 镜头焦点中心 X (0..540)
  y: number;        // 镜头焦点中心 Y (0..230)
  zoom: number;     // 缩放倍率 (1.0 ~ 1.45)
}

export interface CutsceneActor {
  id: string;
  spriteKey: string; // 直接复用 spritePainter.ts 的兵种/Boss/车辆键名
  side: 'player' | 'enemy';
  x: number;
  y: number;         // 公路 y 范围 194..218
  facing: 1 | -1;
  pose?: 'idle' | 'walk' | 'salute' | 'aim' | 'recoil' | 'parachute';
  hidden?: boolean;
}

export type CutsceneStep =
  // 1. 章节时间地点卡（纯黑/暗幕 + 复古电报打字机）
  | { type: 'titleCard'; timestamp: string; location: string; subtitle?: string; duration: number }
  // 2. 画面淡入/淡出（黑幕或白闪）
  | { type: 'fade'; toAlpha: number; color?: '#000000' | '#ffffff'; duration: number }
  // 3. 虚拟相机推拉摇移（自动平滑缓动）
  | { type: 'camera'; x: number; y: number; zoom: number; duration: number; ease?: 'linear' | 'easeOut' | 'easeInOut' }
  // 4. 演员进场 / 走位 / 动作（复用 spritePainter）
  | { type: 'spawnActor'; actor: CutsceneActor }
  | { type: 'moveActor'; id: string; toX: number; toY?: number; duration: number; pose?: CutsceneActor['pose'] }
  | { type: 'actorPose'; id: string; pose: CutsceneActor['pose']; facing?: 1 | -1 }
  // 5. 电影底部字幕（可自动走完或等待按键）
  | { type: 'caption'; speaker?: string; text: string; portrait?: string; waitForClick?: boolean; minDuration?: number }
  // 6. 招牌镜头：双人电话对峙分屏（左右头像 + 电话脉冲线）
  | { type: 'phoneDuel'; leftPortrait: string; rightPortrait: string; activeSide: 'left' | 'right'; speaker: string; tag: string; text: string; waitForClick?: boolean }
  // 7. 场景特效与音频（复用现有粒子/照明弹/震屏/BGM）
  | { type: 'fx'; kind: 'flare' | 'shake' | 'gunshotFlash' | 'snowGust' | 'searchlight'; x?: number; y?: number; intensity?: number }
  | { type: 'audio'; bgm?: 'tension' | 'epilogue' | 'patrol' | 'silence'; sfx?: 'phoneRing' | 'phoneHangup' | 'typewriter' | 'gunshot' | 'siren' | 'shutter' }
  // 8. 纯等待停顿（支持并行组 parallel）
  | { type: 'wait'; duration: number }
  | { type: 'parallel'; steps: CutsceneStep[] };

export interface CutsceneScript {
  id: string;
  stageId: string;
  timing: 'pre' | 'post' | 'ending';
  paletteIndex: number; // 复用 cityPainter 0..3
  skippable: boolean;
  steps: CutsceneStep[];
}
```

### `CutscenePlayer`（`src/engine/cutscene.ts`）核心状态机
- 维护 `stepIndex`、`stepElapsed`、`actors: Map<string, CutsceneActor>`、`camera: CutsceneCamera`、`fadeAlpha`、`letterboxHeight`（默认平滑开至 `16px`）、`activeDialogue`（含 `charCount` 打字机进度）、`phoneDuelState`、`finished`。
- **交互响应接口**：
  - `advance()`：若当前步骤是打字机未播完的 `caption` / `phoneDuel`，则**瞬间补全整句文字**；若已播完，则立刻推进到下一步。
  - `skip()`：触发 0.18s 快速黑幕淡出，直接将 `finished = true` 并清空残余音效队列。

---

## 三、`540×230` 城景虚拟相机：零黑边推拉摇镜方案

由于 `src/art/cityPainter.ts` 烘焙的城景是精确 `540×230` 离屏画布，直接做横向平移会露出边缘黑底。v0.4 采用 **Zoom-Clamped 虚拟相机**，零改动现有城景尺寸即可拍出电影级运镜：

```ts
// 相机边界钳制公式（保证可见区域永远在 [0, 540] x [0, 230] 内）
const halfW = (540 / camera.zoom) * 0.5;
const halfH = (230 / camera.zoom) * 0.5;
const clampedX = Math.max(halfW, Math.min(540 - halfW, camera.x));
const clampedY = Math.max(halfH, Math.min(230 - halfH, camera.y));

ctx.save();
ctx.translate(270, 115);
ctx.scale(camera.zoom, camera.zoom);
ctx.translate(-Math.round(clampedX), -Math.round(clampedY));
// 依次绘制：L0 城景 -> 雪花/探照灯 -> 过场演员精灵 -> 过场粒子
ctx.restore();
// 相机外层（不受缩放影响）：16px 电影黑边、双人电话分屏框、全屏淡入淡出遮罩
```

- **推荐运镜参数**：
  - `zoom = 1.0`：全景定场（展示整条汉城冬夜街道）。
  - `zoom = 1.22`：中景横摇（可自由横向平移约 `98px`，足够从左侧车队摇到右侧路障，且像素清晰度依然极佳）。
  - `zoom = 1.38`：紧张特写（聚焦官邸门口对峙或汉江大桥岗哨）。

---

## 四、立绘微动画与高清文本层复用

### 1. `src/art/portraitPainter.ts` 轻量 2 帧活起来
不需要重画 9 张 `56×56` 头像！在缓存基础帧之上，新增极简的**像素级口型与眨眼覆盖层**：
- 为 9 位角色各定义 2 个坐标锚点：`eyeRect: [x, y, w, h]` 与 `mouthRect: [x, y, w, h]`（仅约 30 行配置表）。
- **眨眼**：每隔 `3.2 ~ 4.8s` 用肤色覆盖 `eyeRect` 持续 `0.12s`。
- **说话口型**：当过场 `charCount` 正在打字机递增时，按 `Math.floor(time * 10) % 2` 在 `mouthRect` 绘制 1–2px 深色张口像素块；打字结束立刻闭嘴。配合 `synth.ts` 说话声纹，表现力瞬间接近经典像素叙事名作。

### 2. `src/render/textOverlay.ts` 扩展 2 个渲染通道
继续保持“低分画布只画像素、高清叠加层只画清晰文字”的 v0.2 黄金架构，在 `TextFrame` 中新增：
- `titleCard` 通道：屏幕居中渲染大号时间戳（等宽琥珀色）+ 地点主标题（纯白）+ 闪烁光标块 `█`。
- `phoneDialogue` 通道：在左右立绘内侧安全区渲染说话人名牌、电报标签与自动换行台词，以及右下角脉冲提示 `[SPACE / 点击继续]`，彻底告别 v0.1–v0.3 的模态 DOM 对话框割裂感。

---

## 五、音频与 BGM 过场扩展（`src/audio/`）

### 1. `src/audio/sequencer.ts` 新增手动锁轨与 2 条过场轨
- 新增 `setTrackOverride(track: TrackName | null)`：过场播放期间由 `CutscenePlayer` 锁定轨道并保持 `music.setActive(true)`；过场结束调用 `setTrackOverride(null)` 无缝交还战斗自动强度控制。
- **新轨道 `tension`（冬夜密谋 / 电话对峙）**：BPM 88，极简低音三角波半音心跳 + 稀疏高音风声/电报点状脉冲，不抢台词风头，肃杀感拉满。
- **新轨道 `epilogue`（汉城破晓 / 结局余韵）**：BPM 76，慢板小调方波主旋律 + 低沉长音和弦，用于第 6 关终局与二周目收尾。

### 2. `src/audio/synth.ts` 新增 4 组低成本演出音效
- **角色说话声纹 `playVoiceBlip(pitchHz)`**：每打印 2 个非标点汉字触发一次 `18ms` 极短柔和脉冲；不同角色分配专属音高（如全斗焕偏低沉 `165Hz`、张泰玩偏刚烈 `210Hz`、卢载铉偏急促 `260Hz`、电台女播音员 `340Hz`）。
- **`phoneRing` / `phoneHangup`**：1979 年老式双频转盘电话振铃 + 重重摔下听筒的闷响。
- **`shutter`**：切换镜头或弹出章节卡时的胶片快门/电报继电器“咔哒”声。
- **`siren`**：远方警笛或空袭警报低频扫频（用于汉江大桥与中央厅对峙）。
