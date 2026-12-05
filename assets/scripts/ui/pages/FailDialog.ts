import { _decorator, Component, Label, Color, Graphics, Node, UITransform } from 'cc';
const { ccclass } = _decorator;
import { RES, COLORS, BALANCE } from '../../config/GameConfig';
import { SPEC, QA_STYLE } from '../../config/UISpec';
import { addSprite, destroyChildren, addLabel, addPanelLocal, addSpriteCenterContain, addSpriteLocalContain, makeNode, measureTextWidth } from '../UIUtil';
import { addArtText, addPillButton, addDialogShell, popIn } from '../UIBlocks';
import { pages } from '../PageManager';
import { state } from '../../core/GameState';
import { platform } from '../../platform/PlatformBridge';
import { audio } from '../../core/AudioManager';
import { showToast } from '../Toast';

const S = SPEC.fail;

/**
 * 失败弹窗（严格按 render-fail.png 布局）：
 * 苦恼主角 → 木牌「挑战失败」→ 提示行 → 再来一次 → 体力胶囊 → 分享 / 看广告（各 +1）
 */
@ccclass('FailDialog')
export class FailDialog extends Component {
  private pillLabel: Label | null = null;

  update(): void {
    state.applyNaturalRecovery();
    this.refreshPill();
  }

  onShow(): void {
    this.build();
    audio.playSfx(RES.audio.fail);
  }

  private build(): void {
    const root = this.node;
    destroyChildren(root);
    const D = S.dialog;

    const close = () => {
      pages.closeOverlay('fail');
      pages.show('levels');
    };

    const { dialogNode } = addDialogShell(root, 'Fail', S.mask, D, {
      closable: true, close: S.close, onClose: close,
    });
    popIn(dialogNode);

    const C = (b: { x: number; y: number; w: number; h: number }) => ({
      x: b.x + b.w / 2 - (D.x + D.w / 2),
      y: (D.y + D.h / 2) - (b.y + b.h / 2), w: b.w, h: b.h,
    });
    const P = (b: { x: number; y: number; w: number; h: number }) => ({
      x: b.x - D.x, y: b.y - D.y, w: b.w, h: b.h,
    });

    // 主角：透明 PNG 等比装入
    addSpriteLocalContain(dialogNode, 'Hero', RES.ui.heroSad, P(S.hero).x, P(S.hero).y, S.hero.w, S.hero.h);

    // 木牌「挑战失败」
    const bannerC = C(S.banner);
    const banner = makeNode(dialogNode, 'Banner', S.banner.w, S.banner.h);
    banner.setPosition(bannerC.x, bannerC.y);
    addSprite(banner, 'Wood', S.banner.asset, S.banner.w, S.banner.h);
    // 复用既有标题内容内边距，浅纸面与深棕字保持对比。
    addPanelLocal(banner, 'Paper', 8, 6, S.banner.w - 16, S.banner.h - 12, COLORS.cream, 14);
    addLabel(banner, 'Text', S.banner.text, {
      fontSize: S.banner.font, color: COLORS.brown, width: S.banner.w - 24, height: S.banner.h,
    });

    // 提示行：⏰ + 文案，文字宽度按引擎实测，整组水平居中
    const hintC = C(S.hint);
    const text = S.hint.text ?? '时间到，未填入正确词语';
    const font = S.hint.font ?? 20;
    const iconW = S.hint.icon?.size ?? 24;
    const gap = S.hint.gap ?? 6;
    const hint = addLabel(dialogNode, 'Hint', text, {
      fontSize: font, color: COLORS.ink, height: S.hint.h, bold: true,
    });
    hint.overflow = Label.Overflow.NONE;
    hint.enableWrapText = false;
    hint.updateRenderData(true);
    const tw = hint.node.getComponent(UITransform)!.contentSize.width;
    const groupW = iconW + gap + tw;
    addSpriteCenterContain(dialogNode, 'HintIcon', RES.ui.timer, iconW, iconW)
      .node.setPosition(hintC.x - groupW / 2 + iconW / 2, hintC.y);
    hint.node.setPosition(hintC.x - groupW / 2 + iconW + gap + tw / 2, hintC.y);

    // 再来一次
    const retryC = C(S.btnRetry);
    const retry = addPillButton(dialogNode, 'BtnRetry', retryC, {
      bg: COLORS.blue, shadow: COLORS.blueDark,
      onClick: () => {
        audio.playSfx(RES.audio.click);
        pages.closeOverlay('fail');
        if (state.energy > 0) pages.show('game', { level: state.currentLevel });
        else pages.openOverlay('energy', { source: 'fail' });
      },
    });
    this.refreshGlyph(retry, S.btnRetry.icon?.size ?? 30, -retryC.w / 2 + 36);
    addArtText(retry, 'Art', RES.ui.artFailRetry, 140, 36, 22, 0);

    // 体力胶囊：心形 + 数值整组居中
    const epP = P(S.energyPill);
    const ep = addPanelLocal(dialogNode, 'EnergyPill', epP.x, epP.y, epP.w, epP.h, COLORS.brown, epP.h / 2, {
      border: new Color(0x8a, 0x5a, 0x33), borderWidth: 2,
    });
    const heartSize = S.energyPill.icon?.size ?? 18;
    const pillGap = S.energyPill.gap ?? 8;
    this.pillLabel = addLabel(ep, 'Text', `${state.energy}`, {
      fontSize: S.energyPill.font ?? 18, color: COLORS.white, width: 48, height: epP.h,
    });
    this.pillLabel.overflow = Label.Overflow.NONE;
    this.pillLabel.enableWrapText = false;
    this.pillLabel.updateRenderData(true);
    const pw = 48;
    const pillGroupW = heartSize + pillGap + pw;
    addSpriteCenterContain(ep, 'Icon', RES.ui.heart, heartSize, heartSize)
      .node.setPosition(-pillGroupW / 2 + heartSize / 2, 0);
    this.pillLabel.node.setPosition(-pillGroupW / 2 + heartSize + pillGap + pw / 2, 0);

    // 分享好友 / 看广告：两行，图标在左
    const shareC = C(S.btnShare);
    const share = addPillButton(dialogNode, 'BtnShare', shareC, {
      bg: COLORS.green, shadow: COLORS.greenDark,
      onClick: () => {
        audio.playSfx(RES.audio.click);
        platform.share({ title: '我在玩《猜梗填词》，快来猜梗！' }, (ok) => {
          if (ok) { state.addEnergy(BALANCE.recoverByShare); this.refreshPill(); }
          else showToast(this.node.parent ?? this.node, '分享未完成，未获得体力');
        });
      },
    });
    this.rewardButtonContent(share, shareC.w, S.btnShare.icon?.size ?? 24,
      RES.ui.share, '分享好友', BALANCE.recoverByShare, S.btnShare.font ?? 20);

    const adC = C(S.btnAd);
    const ad = addPillButton(dialogNode, 'BtnAd', adC, {
      bg: COLORS.purple, shadow: COLORS.purpleDark,
      onClick: () => {
        audio.playSfx(RES.audio.click);
        platform.showRewardedAd('fail-recover', (r) => {
          if (r.rewarded) { state.addEnergy(BALANCE.recoverByAd); this.refreshPill(); }
          else showToast(this.node.parent ?? this.node, r.reason === 'cancel' ? '已取消，未获得体力' : '广告未完成，未获得体力');
        });
      },
    });
    this.rewardButtonContent(ad, adC.w, S.btnAd.icon?.size ?? 24,
      RES.ui.ad, '看广告', BALANCE.recoverByAd, S.btnAd.font ?? 20);
  }

  /** 两个补给按钮共用同一条水平基准线，避免手写偏移造成图标和文字歪斜。 */
  private rewardButtonContent(btn: Node, width: number, iconSize: number,
    icon: string, title: string, reward: number, font: number): void {
    const style = QA_STYLE.failRewardButton;
    const iconX = -width / 2 + style.iconInset + iconSize / 2;
    addSpriteCenterContain(btn, 'Icon', icon, iconSize, iconSize).node.setPosition(iconX, 0);
    const left = iconX + iconSize / 2 + style.textGap;
    const right = width / 2 - style.padR;
    const center = (left + right) / 2;
    let titleFont = font;
    while (titleFont > 16 && measureTextWidth(btn, title, titleFont, true) > right - left) titleFont--;
    addLabel(btn, 'Line1', title, {
      fontSize: titleFont, color: COLORS.white, width: right - left, height: 24,
    }).node.setPosition(center, style.titleY);
    const rewardText = `+${reward}心`;
    const textW = Math.ceil(measureTextWidth(btn, rewardText, 15, true)) + 2;
    const groupW = style.rewardIcon + style.rewardGap + textW;
    addSpriteCenterContain(btn, 'Heart2', RES.ui.heart, style.rewardIcon, style.rewardIcon)
      .node.setPosition(center - groupW / 2 + style.rewardIcon / 2, style.rewardY);
    addLabel(btn, 'Line2', rewardText, {
      fontSize: 15, color: COLORS.white, width: textW, height: 18,
    }).node.setPosition(center - groupW / 2 + style.rewardIcon + style.rewardGap + textW / 2, style.rewardY);
  }

  /** 重开图标：环形箭头（圆弧 + 箭头三角），白色矢量图形 */
  private refreshGlyph(node: Node, size: number, x: number): void {
    const g = makeNode(node, 'Glyph', size, size);
    g.setPosition(x, 0);
    const gr = g.addComponent(Graphics);
    gr.lineWidth = 3;
    gr.strokeColor = COLORS.white;
    gr.arc(0, 0, size / 2 - 3, Math.PI * 0.35, Math.PI * 1.85, false);
    gr.stroke();
    gr.fillColor = COLORS.white;
    const r = size / 2 - 3;
    const a = Math.PI * 0.35;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    gr.moveTo(px - 5, py + 4);
    gr.lineTo(px + 5, py + 4);
    gr.lineTo(px, py - 5);
    gr.close();
    gr.fill();
  }

  private refreshPill(): void {
    if (this.pillLabel && this.pillLabel.isValid) {
      if (state.energy <= 0 && state.energyRecoveryAt > 0) {
        const seconds = Math.ceil(Math.max(0, state.energyRecoveryAt - Date.now()) / 1000);
        this.pillLabel.string = `${Math.floor(seconds / 60).toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`;
        this.pillLabel.fontSize = 15;
        this.pillLabel.lineHeight = 17;
      } else {
        this.pillLabel.string = `${state.energy}`;
        this.pillLabel.fontSize = S.energyPill.font ?? 18;
        this.pillLabel.lineHeight = 24;
      }
    }
  }

}
