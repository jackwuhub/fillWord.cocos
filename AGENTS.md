# Cocos 源工程说明

本目录是《猜梗填词》的 Cocos Creator 3.8.8 / TypeScript 源工程，也是一个独立 Git 仓库。完整工作区的通用入口位于上层 AGENTS.md；直接克隆本仓库时，本文件仍提供 Cocos 子项目的基本入口和约束，但上层 UI 规范、源素材、工具及产品文档不包含在这个 Git 仓库中。

## 工程目录职责

- `assets/scenes/`: 启动场景。`Main.scene` 上的 `GameBootstrap` 注册并启动运行时页面。
- `assets/scripts/`: 游戏代码。`core/` 管状态与音频，`platform/` 管平台桥接，`config/` 管配置，`ui/` 管页面、共享组件、布局与提示。
- `assets/resources/ui/`、`assets/resources/audio/`: Cocos 运行资源。上层 `assets/` 是登记源；同步资源时保持 manifest、文件名、`.meta` UUID 及资源键一致。
- `assets/resources/data/`: 运行所需结构配置。`level-schema.json` 是当前题库字段编辑规则；远端题库不应无意打入游戏包。
- `settings/v2/packages/`: Cocos 工程设置。`project.json` 保存设计分辨率与适配设置；平台构建面板配置在 `builder.json`。
- 微信 Build 面板任务预设见工作区根目录 `buildConfig_wechatgame.json`。实际面板可能保留旧任务参数；构建完成后由上层 `tools/auto-subpackage.sh` 监视器调用后处理，需确保 LaunchAgent 已加载。
- `docs/qa/`: 本仓库的 QA 与验收记录。上层 `docs/TEST-ACCEPTANCE.md` 提供入口。
- `library/`、`temp/`、`profiles/`: Cocos 生成或本机状态目录。不要手工整理它们来代替编辑源文件。

## 开发约束

- 页面与业务行为先检查现有状态管理、页面路由和平台桥接，避免添加第二套状态或直接写死页面跳转。
- UI 规范数值由上层 `.agents/design/ui-spec.json` 提供；改坐标、尺寸、文案、配色或页面元素时按上层 UI Skill 同步并重新生成 `assets/scripts/config/UISpec.ts`。
- 改 Cocos 资源时保留 `.meta` 与 UUID；删除/改名之前先检查场景、预制体、代码和构建配置引用。
- `GameConfig.ts` 与实际工程配置决定当前运行行为；上层旧版计划和本目录历史 QA 只作背景资料。
- 不要覆盖已有未提交修改。提交前检查 `git status` 和 diff；只提交本次已审阅、用户要求上传的内容，不带系统杂项。

## 相关入口

- 通用开发流程：`../.agents/skills/development/SKILL.md`
- UI 流程：`../.agents/skills/UI/SKILL.md`
- 测试流程：`../.agents/skills/testing/SKILL.md`
- 当前功能目标：`../.agents/memory/PROJECT.md`
- UI 唯一机读规范：`../.agents/design/ui-spec.json`
- 当前 QA：本目录 `docs/qa/` 与上层 `../docs/TEST-ACCEPTANCE.md`
