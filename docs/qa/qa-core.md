# 2026-12-02 核心文字与共享组件整改

状态：代码实现与静态检查完成，运行复现和视觉验收待完成。未将历史截图作为本轮通过证据。

## 缺字（P0，候选根因治理）

复现目标：冷启动 → 体力弹窗看广告 → 返回 → 设置 → Toast，连续重复并跨多关；分别覆盖本地占位回调、真实平台成功/取消/失败及切后台。

本轮尝试 `python3 tools/shoot.py boot`，因 `ModuleNotFoundError: websocket` 未进入浏览器；主控同时确认预览服务和 MCP 不可达。故本轮没有获得故障前后运行快照，不能认定已复现或根因闭环。

静态机制：全局 addLabel 与 measureTextWidth 以前强制 CHAR；本机 Cocos 3.8.8 的共享字符图集固定 1024×1024，按字符/字号/颜色/描边区分缓存，空间不足返回 null。页面在同一场景切换，不触发场景清图集。此前最终截图存在通关奖励/说明缺字。

修复点：`UIUtil.ts` 可见 Label 与测量探针均改 NONE，避免共享 CHAR 空间耗尽。测量不再按字符数回退估宽；失败输出明确告警。导出 destroyChildren，供页面重建时 detach + destroy 清理渲染组件和监听。页面侧由对应 agent 迁移。

后续必须：捕获引擎 12100/纹理状态、验证 NONE 下长题干、换行、字重和量宽、真实前后台恢复；不能只确认画面出现文字。

## 字体与材质（P1）

- GamePage 候选文字读取 SPEC.key.color 深蓝，取消棕色填充叠深蓝描边；题干读取 QA_STYLE.typography.questionInk，去额外同色描边。
- addKeyBlock 使用已存在 key-cap 纹理，恢复白色键帽的高光/蓝灰下缘。未新增或修改素材文件。
- 正方形梗图外框加入深金下缘、亮金描边和内倒角，保持规范外框/图片位置。
- addPillBlock、带图标 addButtonBlock 改用引擎实测文宽。
- addPillButton 增加上部柔和高光；弹窗壳增加低对比纸面细纹与木框轮廓。均使用独立渲染节点，单节点仅一个 Graphics。
- 修正 addPanel 原先把 Bg 移到最后导致 Border 被盖住的确定层次错误。
- 圆形按钮移除 TOUCH_END 兜底，统一 Button.CLICK，触摸滑出取消需运行回归。

以上材质为基于渲染稿的工程实现，尚未取得新截图，不能称 1:1 还原通过。木纹精细度、中文圆润程度、技能卡美术差异仍需主控实拍评估。

## 验证

- Cocos 内置 TypeScript：`tsc --noEmit --skipLibCheck --lib ES2017,DOM -p game/tsconfig.json` 通过。
- 原始 `tsc --noEmit -p` 被现有引擎声明缺失 WebGPU/私有类型及原项目 ES 库版本阻断；未把 skipLibCheck 结果冒称引擎构建通过。
- `git diff --check` 通过。
- 动态核心流程、8屏对照、三档适配、控制台新增错误检查：待预览运行环境恢复。

## 主控实拍后第二轮校正

主控通过 CUA 恢复真实预览，发现题干与底板同色。这是本轮误读 SPEC.questionPill.color（该字段是背景色）引入的问题；运行实测题干宽度64.99，并非已证实零宽。最终改读 QA_STYLE.typography.questionInk，运行核对颜色为90/38/20。量宽强制刷新作为初始化加固保留。

- `measureTextWidth` 改 `label.updateRenderData(true)`，强制刷新 assembler/纹理与尺寸；宽度非有限正数立即抛出错误，finally 中 detach+destroy 探针，禁止静默退回 0。
- 题干缩放重排的 Segment/Slot 先 detach 再 destroy，避免同帧旧节点重叠。
- 主控实拍发现 key-cap 因 trim/低分辨率上采样产生锯齿、视觉缩小，已撤销复用纹理。字钮恢复完整 SPEC 框矢量白底、蓝灰 4px 厚投影、细边及白色内高光，保留深蓝实心字。
- 上述修正后 TypeScript 静态检查再次通过，等待主控重载实拍回归。
