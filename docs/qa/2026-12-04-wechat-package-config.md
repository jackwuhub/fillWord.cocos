# 微信主包体积与分包配置 · 2026-12-04

## 现象与定位

检查 2026-12-04 01:16 Cocos 输出的 `wechat/`，当前构建任务 `bundleConfigs` 为空且 `useSplashScreen` 为 `true`。生成的 `wechat/src/settings.json` 为 2,569,775 字节，其中 `splashScreen.background` 的 Base64 配置为 2,567,882 字符；同时输出目录含 1,925,894 字节的 `background.png`。因此开屏图被重复写入主包，占用约 4.3 MB。按文件字节静态遍历，当前主包（排除 `subpackages/`）为 7,846,645 字节。

同一产物仍将 `resources` 的 `config/import/native` 放在 `assets/resources`，`game.json` 只声明 `main` 分包。这说明实际 Build 面板任务没有应用资源分包设置；仅在 `assets/resources.meta` 标记 Bundle 不足以保证当前面板任务正确输出。

## 已修正

- 上一轮只改 profile/预设但没有改变 Build 面板当前内存中的旧任务；用户再次打包后，日志仍显示 `useSplashScreen=true`、`bundleConfigs=[]`。这是上次配置修复未生效的原因。
- 后处理现会将 resources 数据移入分包，并从 `src/settings.json` 移除重复的开屏 Base64；保留 `background.png` 和 `first-screen.js` 的定制启动画面。
- 自动监视器负责每次构建后调用上述后处理；根目录两个构建预设仍保留正确的 native Asset Bundle 配置。
- 根目录 `buildConfig_wechatgame.json` 和 `buildConfig_fixed.json` 同步同一配置，便于复用。
- 更新 `.agents/memory/OPERATIONS.md`、`tools/README.md`、`game/AGENTS.md`，将普通 Cocos Build 面板构建设为默认流程；旧 Python 后处理仅作为不符合新配置的旧包修复手段。

## 修复与验证

- 直接修改本次 `wechat/` 产物：资源 bundle 从主包移到 `subpackages/resources`；清除 `settings.json` 中重复的开屏背景 Base64；保留供 `first-screen.js` 加载的 `background.png`。
- 修正 `tools/auto-subpackage.sh` 的稳定等待，要求 `game.js`、`game.json`、`background.png`、`settings.json` 与资源文件全部静置 10 秒后才处理，避免碰到构建中间态。
- 重启既有 LaunchAgent，确保其实际加载新脚本；自动日志记录 `main=3693KB resources=1147KB total=4841KB`。
- 后处理后独立遍历 `wechat/`：主包 **3,782,108 字节（3.61 MiB）**，资源分包 **1,175,568 字节**，总计 **4,957,676 字节**；主包低于 4 MiB。
- 静态结构复核：`game.json` 与 `src/settings.json` 都包含 `resources` 分包；资源配置位于分包、主包不再有 `assets/resources/config.json`；启动背景存在（1,925,894 字节）；启动脚本仍注册 resources Bundle。

## 尚未验收

- 微信开发者工具上传/编译、启动页实际显示与真机启动仍待验证。自动后处理通常在 Cocos 输出稳定约 10 秒后完成；应打开最终已处理的 `wechat/`。
