# 整改审核记录 · 2026-12-02

## 当前结论
代码整改及静态检查完成；运行抽查通过，整体验收未通过。不得据此声称八屏1:1或真实广告已闭环。

## 运行证据（主控 CUA，本机 Chrome / Cocos 3.8.8）
- 初始预览为 Untitled 空场景，__fw=false。编辑器打开 Main.scene 并重新预览后 __fw=true。
- 广告占位按钮 CLICK：体力0→1，随后settings页所有文字目视可见，Label cacheModes=[0]。
- 重复20轮home→energy→广告CLICK→settings；结束levels。新捕获的非placeholder warn/error=[]，活动文字cacheMode均0。该测试不含真实SDK广告/后台恢复，也未逐轮检查每个字形纹理。
- 三技能库存3/5/2→2/4/1；填字通关，coins3150→3200；win活动文字包含+50和完整奖励说明，业务新增logs=[]。
- 发现并退回两项回归：题干误读背景色#FFE9BD；首页横向胸像contain后过小。前者改为独立typography.questionInk，重新编译运行确认90/38/20；后者恢复原纵向角色。
- 原纹理键帽被退回：实拍锯齿/可见尺寸缩小。已恢复矢量完整尺寸键帽，编译后节点为Shadow/Bg/Border/Highlight/Char/Used。
- Cocos编译缓存曾使刷新页面仍加载前一版本。通过编辑器“开发者→缓存→清除代码缓存”重新编译后确认最新节点及颜色。
- 两次控制台诊断脚本错误（cc.UITransform未导出、零体力时读取不存在的Key0）属于测试脚本错误，未计入业务错误，但也未隐瞒控制台曾有错误。

## 静态检查
- Cocos自带tsc -p game/tsconfig.json --noEmit --skipLibCheck --lib ES2017,DOM：通过。
- git diff --check：通过。
- 原始tsc仍有既有引擎声明依赖和旧ES库错误；以上不能代替双端构建。

## 尚未完成的验收/视觉差异
- 首页专用纵向半身角色、贴纸装饰、渲染稿细腻材质仍未精确还原；本轮无新素材生产。
- 八屏同版本完整截图/几何逐项±1px、三档真适配、触摸滑出取消、完整I7核心链路尚未全部完成。
- 广告取消/失败/真实平台前后台、Toast逐字视觉、离线体力恢复、微信/抖音构建与真机仍待验证。
- 编辑器历史场景加载/ENOENT/MaxListeners错误不能凭本轮业务抽查认定全部清零。

规范源：项目根.agents/design/ui-spec.json v2.1.0；先修改JSON，再生成UISpec.ts、UI-SPEC.md、ui-spec.html。根.agents/design/docs/tools在game仓库之外，需保留整个项目才能复现生成链。
