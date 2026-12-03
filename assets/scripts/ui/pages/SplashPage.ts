import { _decorator, Color, Component, Node, Graphics, Size, resources, SpriteFrame, Label } from 'cc';
const { ccclass } = _decorator;
import { RES, COLORS } from '../../config/GameConfig';
import { SPEC } from '../../config/UISpec';
import { addLabel, addSpriteBlock, addPanel, makeNode, hexColor, place } from '../UIUtil';
import { pages } from '../PageManager';
import { audio } from '../../core/AudioManager';

const S = SPEC.splash;

/** 启动页：Logo + 副标题 + 真实加载进度，进度满且不早于 2s 后进主页 */
@ccclass('SplashPage')
export class SplashPage extends Component {
  private fill: Graphics | null = null;
  private ratio = 0;
  private uiReady = false;
  private minWaitDone = false;
  private levelsReady = false;
  private loadGeneration = 0;

  onShow(): void {
    this.unscheduleAllCallbacks();
    this.loadGeneration++;
    this.build();
    this.uiReady = false;
    this.minWaitDone = false;
    this.levelsReady = false;
    this.preload();
    this.scheduleOnce(() => { this.minWaitDone = true; this.enterHome(); }, 2.2);
    // 兜底：贴图异常时最多再等 2s，避免卡在启动页
    this.scheduleOnce(() => { this.uiReady = true; this.enterHome(); }, 4.2);
  }

  onHide(): void {
    this.loadGeneration++;
    this.unscheduleAllCallbacks();
  }

  /** 贴图全部进缓存且最短展示时间到，才切首页（避免首页/选关页首帧缺图闪烁） */
  private enterHome(): void {
    if (!this.node.active || !this.uiReady || !this.minWaitDone || !this.levelsReady) return;
    pages.show('home');
    audio.playBgm(RES.audio.bgmHome);
  }

  /** 全量关卡 JSON 加载成功后才允许结束启动页。 */
  setLevelsReady(): void {
    this.levelsReady = true;
    this.enterHome();
  }

  private build(): void {
    const root = this.node;
    for (const child of [...root.children]) { child.removeFromParent(); child.destroy(); }
    this.ratio = 0;

    addSpriteBlock(root, 'Bg', S.bg, RES.ui.bgGame);
    addSpriteBlock(root, 'Logo', S.logo, RES.ui.logoTitle);

    const sub = addLabel(root, 'Sub', S.sub.text ?? '', {
      fontSize: S.sub.font ?? 20, color: hexColor(S.sub.color ?? '#FFD45A'), width: S.sub.w, height: S.sub.h, outline: COLORS.brown,
    });
    sub.overflow = Label.Overflow.NONE;
    place(sub.node, S.sub);

    // 深棕轨道衬托主题黄色填充，在蓝天和浅色街景上都清晰。
    const track = addPanel(root, 'Track', S.loadingTrack, hexColor(S.loadingTrack.color ?? 'rgba(91,58,34,0.86)'), 10);
    // 填充与轨道共用同一个缩放坐标系，短屏/安全区变化时不会偏离或溢出。
    const fillNode = makeNode(track, 'Fill', S.loadingFill.w, S.loadingFill.h);
    this.fill = fillNode.addComponent(Graphics);
    this.drawFill(S.loadingFill.w * 0.15);

    const ver = addLabel(root, 'Ver', S.version.text ?? 'v1.0.0', {
      fontSize: S.version.font ?? 14, color: hexColor(S.version.color ?? '#FFD45A'), width: S.version.w, height: S.version.h, outline: COLORS.brown,
    });
    ver.overflow = Label.Overflow.NONE;
    place(ver.node, S.version);
  }

  private drawFill(width: number): void {
    if (!this.fill || !this.fill.isValid) return;
    const w = Math.max(4, Math.min(S.loadingFill.w, width));
    const h = S.loadingFill.h;
    this.fill.clear();
    this.fill.fillColor = hexColor(S.loadingFill.color ?? '#FFD45A');
    this.fill.roundRect(-w / 2, -h / 2, w, h, h / 2);
    this.fill.fill();
    // 左端对齐轨道内侧
    const left = S.loadingTrack.x + 3;
    this.fill.node.setPosition(left - S.loadingTrack.x - S.loadingTrack.w / 2 + w / 2,
      (S.loadingTrack.y + S.loadingTrack.h / 2) - (S.loadingFill.y + S.loadingFill.h / 2));
  }

  private setRatio(r: number): void {
    this.ratio = Math.max(this.ratio, Math.min(1, r));
    this.drawFill(S.loadingFill.w * (0.15 + 0.85 * this.ratio));
  }

  /** 预载 UI 图集，进度驱动进度条；失败也继续（各页面自行兜底加载） */
  private preload(): void {
    // 逐个按路径预载到 resources 缓存，后续页面 resources.get 可同步拿到贴图（无闪现）
    const generation = this.loadGeneration;
    const current = () => this.isValid && this.node.activeInHierarchy && generation === this.loadGeneration;
    const uiMap = RES.ui as unknown as Record<string, unknown>;
    const paths = Object.keys(uiMap)
      .map((k) => uiMap[k])
      .filter((v): v is string => typeof v === 'string');
    let done = 0;
    paths.forEach((p) => {
      resources.load(p + '/spriteFrame', SpriteFrame, () => {
        if (!current()) return;
        done++;
        this.setRatio(done / paths.length);
        if (done >= paths.length) { this.uiReady = true; this.enterHome(); }
      });
    });
    resources.loadDir('ui', SpriteFrame, (finished: number, total: number) => {
      if (current()) this.setRatio(total > 0 ? finished / total : 1);
    }, () => { if (current()) this.setRatio(1); });
    this.scheduleOnce(() => this.setRatio(0.6), 0.3);
  }
}
