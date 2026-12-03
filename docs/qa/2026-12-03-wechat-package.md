# 微信主包超限整改 · 2026-12-03

## 复现与原因

用户在微信开发者工具代码依赖分析中看到主包 4.26 MB（214 文件），无法上传；`cocos-js/_virtual_cc-DHC_07Vl.js` 约 2.15 MB，`assets/resources` 约 1.43 MB，另有未用 Spine WASM 约 200 KB。当前面板任务输出目录为根目录 `wechat/`，而旧自动分包脚本只监视 `build/`；因此资源仍留在主包。

## 处理

1. `game/settings/v2/packages/engine.json` 关闭项目未用的 Spine、DragonBones、2D 物理、粒子、瓦片图、视频、WebView、RichText、Profiler、WebGL2，保留 UI/图形/Mask/Tween/音频等使用中的模块。
2. `tools/auto-subpackage.sh` 同时监视实际输出 `wechat/` 与旧预设 `build/`，等待资源写入稳定后再运行既有后处理。
3. 先在 `/tmp/fillword-package-audit-20261203/snapshot` 副本验证，随后对用户当前 `wechat/` 构建执行 `python3 tools/make-wechat-subpackage.py wechat`。临时原样快照保存在 `/tmp/fillword-package-audit-20261203/snapshot`（该副本也做过分包后处理，非未修改备份）。

## 验证等级

- **静态/包结构通过**：脚本输出 `main=2898KB resources=1462KB total=4362KB`。独立遍历得到主包 2,967,076 字节（约 2.83 MiB），低于 4 MiB；`game.json` 声明 `main` 和 `resources` 两分包，各有 `game.js`，主包保留 `assets/resources/index.js` 且启动脚本注册该资源包。
- **源码检查通过**：`bash -n tools/auto-subpackage.sh`、Cocos 内置 TypeScript 5.8.2 使用 `--lib ES2019,DOM` 类型检查、`git -C game diff --check`。
- **未运行**：本机 Cocos CLI 在独立临时工程启动即退出码 134，因此新版引擎裁剪尚无可归因的构建体积或启动证据。微信开发者工具上传、编译及真机启动尚未验证，需刷新/重新导入已处理的 `wechat/` 目录确认。旧版 `--lib ES2017,DOM` 因现有 `flatMap` 用法报错，与本次配置无关。

## 构建覆盖后的再次处理

本轮处理中 Cocos 面板于 21:36 重新输出到 `wechat/`，覆盖了首次后处理。对该最新产物再次运行 `python3 tools/make-wechat-subpackage.py wechat`，主包复测仍为 2,967,076 字节、资源分包约 1462 KiB。用户级 LaunchAgent 正在运行，但无法通过当前受限会话重启它加载已更新的 `auto-subpackage.sh`（`launchctl kickstart` 返回 `Operation not permitted`）；下一次构建后务必手动执行一次后处理，直到 LaunchAgent 重新加载并验证自动处理生效。
