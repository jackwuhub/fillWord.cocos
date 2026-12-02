import { _decorator, Component, JsonAsset, resources } from 'cc';
import { pages } from './ui/PageManager';
import { state } from './core/GameState';
import { audio } from './core/AudioManager';
import { platform } from './platform/PlatformBridge';
import { setLevelsFromJson, getLevel, totalLevels } from './config/Levels';
import { showToast } from './ui/Toast';
import { debugViewport, refreshViewport } from './ui/UIUtil';
import { SplashPage } from './ui/pages/SplashPage';
import { HomePage } from './ui/pages/HomePage';
import { LevelsPage } from './ui/pages/LevelsPage';
import { GamePage } from './ui/pages/GamePage';
import { WinDialog } from './ui/pages/WinDialog';
import { FailDialog } from './ui/pages/FailDialog';
import { EnergyDialog } from './ui/pages/EnergyDialog';
import { SkillAdDialog } from './ui/pages/SkillAdDialog';
import { SettingsPage } from './ui/pages/SettingsPage';

const { ccclass } = _decorator;

/** 工程入口：初始化状态/音频/路由，注册全部页面，进入启动页 */
@ccclass('GameBootstrap')
export class GameBootstrap extends Component {
  onLoad(): void {
    state.load();
    audio.init(this.node);
    pages.init(this.node);
    refreshViewport();
    // 广告兜底提示走页面根节点 toast（未注入时 PlatformBridge 降级 console.warn）
    platform.setToastHandler((msg) => showToast(this.node, msg));

    pages.register('splash', SplashPage);
    pages.register('home', HomePage);
    pages.register('levels', LevelsPage);
    pages.register('game', GamePage);
    pages.register('settings', SettingsPage);
    pages.register('win', WinDialog, true);
    pages.register('fail', FailDialog, true);
    pages.register('energy', EnergyDialog, true);
    pages.register('skillad', SkillAdDialog, true);

    // 关卡 JSON 预加载（resources/data/levels.json），灌入薄加载器后再进启动页
    resources.load('data/levels', JsonAsset, (err, asset) => {
      if (err || !asset) {
        console.warn('[Boot] levels json missing, empty level set:', err);
      } else {
        try {
          const text = (asset as unknown as { text?: string }).text;
          const parsed = asset.json ?? (text ? JSON.parse(text) : null);
          setLevelsFromJson(parsed);
        } catch (e) {
          console.warn('[Boot] levels json parse failed:', e);
        }
      }
      refreshViewport();
      pages.show('splash');
    });

    // 开发期调试钩子：便于自动化逐屏自查（预览/调试包里可用，正式包请在发布前移除）
    if (typeof window !== 'undefined') {
      (window as unknown as Record<string, unknown>).__fw = { pages, state, audio, platform, levels: { getLevel, totalLevels }, ui: { debugViewport } };
    }
  }
}
