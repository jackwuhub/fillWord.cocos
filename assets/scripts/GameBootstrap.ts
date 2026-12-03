import { _decorator, Component } from 'cc';
import { pages } from './ui/PageManager';
import { state } from './core/GameState';
import { audio } from './core/AudioManager';
import { platform } from './platform/PlatformBridge';
import { getLevel, totalLevels, loadRemoteLevels } from './config/Levels';
import { CDN_BASE_URL, LEVELS_JSON_PATH } from './config/GameConfig';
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
import { BackpackDialog } from './ui/pages/BackpackDialog';
import { SettingsPage } from './ui/pages/SettingsPage';
import { LoadErrorDialog } from './ui/pages/LoadErrorDialog';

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
    pages.register('backpack', BackpackDialog, true);
    pages.register('loaderror', LoadErrorDialog, true);

    // 启动只拉取一次全量关卡 JSON；图片由 GamePage 按当前关单独加载。
    pages.show('splash');
    const loadLevels = (): void => { loadRemoteLevels(CDN_BASE_URL + LEVELS_JSON_PATH).then((ok) => {
      if (ok) {
        console.info('[Boot] loaded remote levels:', totalLevels());
        pages.getPage<SplashPage>('splash')?.setLevelsReady();
      }
      else console.warn('[Boot] levels unavailable; check JSON URL and platform domain allowlist');
      refreshViewport();
      if (!ok) pages.openOverlay('loaderror', {
        message: '关卡数据加载失败，请返回关卡选择界面。',
        onReturn: () => pages.show('levels'),
      });
    }); };
    loadLevels();

    // 开发期调试钩子：便于自动化逐屏自查（预览/调试包里可用，正式包请在发布前移除）
    if (typeof window !== 'undefined') {
      (window as unknown as Record<string, unknown>).__fw = { pages, state, audio, platform, levels: { getLevel, totalLevels }, ui: { debugViewport } };
    }
  }
}
