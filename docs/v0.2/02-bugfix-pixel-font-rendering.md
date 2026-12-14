# P0 技术专项：游戏过程像素字体“毛边 / 模糊观感”根因定位与修复方案

> **问题现象**：游戏整体采用 540×230 锐利像素风绘制，但战斗过程中的飘字、切屏台词、横幅、电影黑边字幕、角色路牌台词以及背景建筑韩文招牌（如 `title.png` 中的 `다방`、`약국`）存在明显的灰边毛边、发虚与笔画破碎现象，与周围 `pixelPen` 绘制的像素建筑产生强烈视觉割裂。

---

## 一、精准根因定位（已核对仓库源码）

经过对 `index.html`、`src/styles/`、`src/render/` 与 `src/art/` 的逐行排查，该 Bug 由 **4 个叠加原因** 共同导致：

### 1. 在 540×230 低分辨率 Canvas 上直接用 `ctx.fillText()` 渲染 7–10px 系统矢量字体（主因）
- **受影响文件与具体位置**：
  - `src/art/fxPainter.ts`
    - `drawCutIn`（约第 33–38 行）：`ctx.font = '700 8px "Noto Sans SC", monospace'` / `'900 10px "Noto Sans SC", monospace'`
    - `drawBanner`（约第 48–52 行）：`ctx.font = '900 10px "Noto Sans SC", "Malgun Gothic", monospace'`
    - `drawLetterbox`（约第 62–66 行）：`ctx.font = 'bold 9px "Noto Sans SC", monospace'`
    - `drawFloatingTexts`（约第 128–137 行）：`ctx.font = 'bold 8px "Noto Sans SC", "Microsoft YaHei", monospace'`（叠加 `globalAlpha` 衰减与 1px `#26323c` 阴影）
  - `src/art/streetPainter.ts`（约第 198–199 行）：
    - `ctx.font = 'bold 7px sans-serif'; ctx.fillText('卢部长：先去美军司令部！', x + 2, y - 19);`
  - `src/art/cityPainter.ts`（约第 172、176 行）：
    - `c.font = 'bold 9px "Noto Sans CJK KR",sans-serif'; c.fillText(ch, x + 6, y + 10 + i * 10);`
- **底层机制**：`src/render/battleRenderer.ts:44` 与 `src/art/cityPainter.ts:19` 虽然设置了 `ctx.imageSmoothingEnabled = false`，但该属性**仅作用于 `drawImage()`，对 `ctx.fillText()` 完全无效**。浏览器光栅化 7–10px 矢量中日韩汉字时必然启用灰度/次像素抗锯齿，产生大量半透明灰边；随后画布被 CSS `image-rendering: pixelated` 最近邻放大，这些半透明灰边被直接放大成丑陋的彩色/灰色毛边块。

### 2. 项目未加载任何点阵 / 像素字体
- `index.html` 与 `src/styles/tokens.css` 均未通过 `@font-face` 引入开源像素字体，仅使用系统矢量字体栈（`--mono`、`--sans`、`--serif`）。

### 3. CSS 非整数倍缩放导致像素笔画畸变
- `src/styles/monitor.css`（约第 25、54 行）设置了：
  ```css
  canvas { image-rendering: pixelated; }
  .frame > canvas { width: 100%; height: auto; aspect-ratio: 540 / 230; }
  ```
- 外层 `.shell` 最大宽度 `1250px`，使 `540px` 逻辑画布在桌面端常被拉伸至 `1250 / 540 ≈ 2.31x` 这样的**非整数倍**。结果 1px 笔画被交替渲染成 2px 和 3px 宽，小字号文字笔画严重变形。

### 4. `textAlign = 'center'` 触发亚像素偏移
- `fxPainter.ts` 中横幅、字幕、飘字使用 `ctx.textAlign = 'center'`，当文本宽度为奇数像素或中心坐标非整数时，起笔 X 落在 `.5` 亚像素，进一步加重横向抗锯齿发糊。

---

## 二、三层治本修复方案（推荐组合落地）

为了在不破坏“轻量零依赖/极简打包”理念的前提下彻底消除毛边，建议按文字用途拆分为**三层策略**同时落地：

### 策略 A：动态战斗文字抽离至「高清对齐文本叠加层」（解决 `fxPainter.ts` 与 `streetPainter.ts`）

将**飘字、横幅、切屏大字、电影黑边字幕、角色气泡台词**从 540×230 像素画布中抽离，改为渲染在紧贴 Canvas 上方、同坐标映射的 **高清文本层**（推荐使用独立的高 DPR `<canvas class="text-overlay">` 或轻量 DOM 叠加层，禁用鼠标事件 `pointer-events: none`）：

1. **坐标精准映射**：
   - 保持 `engine/` 完全不变，引擎依然输出逻辑坐标 `(x, y)`（范围 `0..540`, `0..230`）。
   - 叠加层根据当前画布实际 CSS 尺寸与 `window.devicePixelRatio` 计算缩放比 `scale = rect.width / 540`。
   - 渲染文字时以 `Math.round(x * scale)`、`Math.round(y * scale)` 整数对齐绘制，字体字号乘以 `scale`（例如逻辑 8px 在 2x 屏幕下以 16px 清晰渲染）。
2. **接入开源像素字体（统一美术语言）**：
   - 引入 **Ark Pixel（方舟像素字体，10px/12px，OFL-1.1 开源协议，完美支持简中/繁中/韩文/日文/拉丁字母）** 或 **Zpix（最像素）**，仅打包游戏中实际用到的字符子集（Subset，体积可压至 **30–80 KB**，通过 `fonttools` / `pyftsubset` 在构建前生成 `.woff2`）。
   - 在 `src/styles/tokens.css` 注册 `@font-face`，并应用于高清文本层及 CRT 监视器内的 HUD 关键数字/标题，彻底消除现代无衬线字体与复古 CRT 壳体的混搭感。
3. **硬边像素阴影替代模糊透明阴影**：
   - 取消飘字与横幅的半透明阴影，统一使用 `1px`（按整数倍缩放为 `scale` px）纯黑/深炭色 `#121820` 硬偏移描边（下右 1px 或四向 1px），保证在雪地与夜空背景下都具备极高可读性。

### 策略 B：城景静态霓虹招牌采用「离屏二值化点阵烘焙」（解决 `cityPainter.ts`）

`cityPainter.ts` 第 172–176 行的建筑韩文招牌（`다방`、`약국` 等）属于场景像素美术本身，必须在 540×230 像素画布内与建筑融为一体。由于它们仅在关卡初始化时烘焙一次（非每帧重绘），采用 **Alpha 硬阈值二值化（Alpha Thresholding）** 是零成本的完美解法：

```ts
// src/art/pixelTextBake.ts（新增工具函数）
export function drawCrispPixelText(
  targetCtx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  font: string,
  colorHex: string,
  alphaThreshold = 135
): void {
  const pad = 4;
  const off = document.createElement('canvas');
  const octx = off.getContext('2d', { willReadFrequently: true })!;
  octx.font = font;
  const metrics = octx.measureText(text);
  const w = Math.ceil(metrics.width) + pad * 2;
  const h = 20; // 覆盖 8~12px 字号行高
  off.width = Math.max(1, w);
  off.height = h;

  octx.font = font;
  octx.textBaseline = 'top';
  octx.textAlign = 'left';
  octx.fillStyle = '#ffffff';
  octx.fillText(text, pad, pad);

  const img = octx.getImageData(0, 0, off.width, off.height);
  const d = img.data;
  const r = parseInt(colorHex.slice(1, 3), 16);
  const g = parseInt(colorHex.slice(3, 5), 16);
  const b = parseInt(colorHex.slice(5, 7), 16);

  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] >= alphaThreshold) {
      d[i] = r;
      d[i + 1] = g;
      d[i + 2] = b;
      d[i + 3] = 255; // 强制纯不透明像素，彻底消灭灰边毛边
    } else {
      d[i + 3] = 0;   // 强制完全透明
    }
  }
  octx.putImageData(img, 0, 0);

  // 整数坐标贴回目标像素画布
  targetCtx.drawImage(off, Math.round(x - pad), Math.round(y - pad));
}
```

- **效果**：把 `cityPainter.ts` 中的 `c.fillText(ch, ...)` 替换为 `drawCrispPixelText(...)` 后，每个韩文招牌字符都将变成 100% 纯色硬边像素点阵，零灰边、零晕染，且只需约 35 行代码，不增加任何外部资源负担。
- **进阶建议**：如果 `cityPainter.ts` 中出现的招牌字符是固定的几个韩文词，也可以把字号从 `9px` 微调至 `10px` 配合 `Ark Pixel 10px` 字体再做二值化，笔画结构会比系统矢量字体端正得多。

### 策略 C：修复 CSS 非整数倍缩放与亚像素对齐（`monitor.css` & `fxPainter.ts`）

1. **桌面端优先整数倍缩放（Integer Scaling）**：
   - 在 `src/styles/monitor.css` 中，将 `.shell` 容器的最大宽度从 `1250px` 调整为与 `540px` 呈整数倍关系的阶梯宽度：
     - 主流 1080p / 1440p 桌面端：`540 × 2 = 1080px`（加上壳体边框 padding 后设定 `.shell` 匹配内部画布精确 `1080px × 460px`）。
     - 4K 超宽屏：`540 × 3 = 1620px`（通过 `@media (min-width: 1800px)` 触发）。
     - 窄屏/移动端：保留 `width: 100%; aspect-ratio: 540 / 230;` 自适应回退。
   - 在设置栏中可选增加「画面缩放：整数像素 / 铺满」开关（默认整数像素）。
2. **消除 `textAlign = 'center'` 亚像素偏移**：
   - 所有居中文字先计算宽度：`const tx = Math.round(centerX - ctx.measureText(text).width / 2);`，再使用 `textAlign = 'left'` 在整数坐标 `(tx, Math.round(y))` 绘制。

---

## 三、改动范围与 QA 验收标准

| 改动文件 | 改动内容 | 风险评估 |
| :--- | :--- | :--- |
| `src/styles/tokens.css` + `public/fonts/` | 引入子集化开源像素字体（Ark Pixel 10/12px `.woff2`） | 低（需确保 `document.fonts.ready` 后再烘焙城景） |
| `src/styles/monitor.css` | 桌面端画布精确锁定 `1080×460`（2x 整数倍），增加高清文本层叠放样式 | 低（需检查 `responsive.css` 小屏断点） |
| `src/art/pixelTextBake.ts`（新增） | 实现 `drawCrispPixelText` Alpha 二值化烘焙 | 极低（纯函数，无副作用） |
| `src/art/cityPainter.ts` | 招牌文字切换为 `drawCrispPixelText` | 低（注意等待像素字体加载完成或降级回退） |
| `src/render/battleRenderer.ts` & `src/art/fxPainter.ts` & `src/art/streetPainter.ts` | 飘字、切屏、横幅、字幕、路人台词迁至高清文本层并整数坐标对齐 | 中（需验证 1x/2x 倍速、暂停、窗口 Resize 时的坐标同步） |

### QA 验收清单
- [ ] 在 `1920×1080`（100% 与 125% 系统缩放）和 Retina 2x 屏幕下，截图放大 400% 检查城景韩文招牌，**不存在任何半透明灰边像素**。
- [ ] 战斗飘字（伤害、回血、要害提示）在移动与淡出过程中笔画锐利，无闪烁抖动（无亚像素跳变）。
- [ ] 开启/关闭 CRT 扫描线时，文字对比度与清晰度均保持良好，无摩尔纹糊字。
- [ ] 浏览器窗口缩放（Resize）后，高清文本层与 540×230 游戏画布的坐标锚点（如单位头顶飘字、路人台词气泡）完全对齐，无漂移。
