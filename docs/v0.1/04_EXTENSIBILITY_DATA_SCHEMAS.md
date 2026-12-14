# 04. 数据驱动与高扩展性 Schema 规范

所有新兵种、新关卡、新战中演出必须严格符合 `src/data/schemas.ts` 中的 TypeScript 接口定义，禁止在引擎代码中硬编码关卡逻辑。

核心契约已落地于 `src/data/schemas.ts`，包含：
1. `UnitDef`：定义兵种属性、车道偏好（`upper | center | lower | any`）、护甲类型、特性（伞降、抛物线、光环、履带印、残骸）与玩梗台词。
2. `DirectorAction` & `ScriptedEventDef`：声明式时间轴演出指令（电影黑边、慢动作、1979 广播字幕、照明弹、路障撞碎、炮击落点预警）。
3. `StageDef`：绑定城景预设、冬夜色板 ID、差异化中场要害、敌军波次表、开场对话与战中演出剧本。
4. `TelegramEventDef`：定义战中二选一急电事件与正负收益效果。
