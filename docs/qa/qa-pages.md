# 普通页整改记录 · 2026-12-02

范围：HomePage、LevelsPage、SettingsPage、SplashPage。已阅读 AGENT.md 和 DEV-STANDARDS.md；对照 render-home/settings/levels/splash 与既有历史截图。未修改素材。

## 修改

- 四页构建前先移出并销毁旧子节点，避免 removeAllChildren 仅脱离父节点留下组件、贴图引用与动画。
- 首页人物改读取 SPEC.hero.asset（现有半身 hero-cheer-bust），在已登记人物框等比居中；底部文案走 place 统一适配。
- 设置标题复用 addPlank 木纹贴图，减少独立平面木牌实现；图标底、链接按钮加入下缘投影及白色高光边；开关描边和旋钮投影。尺寸引用生成的 QA_STYLE，列表与开关基准位置不变。
- 选关锁尺寸读取 SPEC.icon.size（主控已将 24 改为 32）；移除直接写 window 的滑动调试计数，保留翻页操作。
- 启动页新增加载代次标记，隐藏后取消调度并忽略过期异步资源进度，避免重入旧回调更新新节点；副标题和版本使用统一 place 定位。

## 验证

- `tsc -p game/tsconfig.json --noEmit --pretty false --skipLibCheck --lib ES2017,DOM` 通过。TypeScript 使用 Cocos 内置编译器。
- `git -C game diff --check` 通过。
- 原始 tsconfig 检查包含引擎声明缺失 WebGPU/TypedArray 等及 ES lib 缺少 padStart/includes；上述兼容参数用于只检查业务源码，不宣称双端构建通过。
- 当前 localhost:7456 与 MCP 23997 均不可连接；默认 Node 17 未启用 fetch，使用 --experimental-fetch 后仍连接失败。因此没有新运行截图、点击回归或布局像素验收，视觉修改均待主控启动 Cocos 后复拍确认。

## 复验路径

启动真实加载阶段截图 → 首页人物与贴纸/体力/入口 → 设置逐开关及链接 Toast → 返回 → 选关锁大小/分页/滑动 → 返回；重复 20 轮，核对文字、旧节点与动画释放、控制台。首页新胸像取景及设置木牌需和原稿并排审核，不能仅以类型检查视为视觉完成。

## 首页人物终审退回

主控在真实预览中发现宽幅通关胸像放入首页 232×374 纵向框后人物严重偏小。查证 `hero-cheer-bust` 的 spriteFrame rect 为1754×1272，contain已按实际rect处理，宽度约束后可见高仅168，不是透明留白计算错误。按高度填满会使人物宽约516，双臂超屏，不能通过拉伸或裁断补救。

已恢复首页纵构图 `ui/hero-cheer`，保留232×374主体占位，撤回本轮不合适的素材替换。精确匹配渲染稿仍需专用首页半身纵构图素材：拳头在胸侧、拇指在胸前，非通关举臂姿态。该项标记为视觉未完成，不能称首页1:1通过。
