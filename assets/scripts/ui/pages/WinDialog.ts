import { _decorator, Component, Label, UITransform } from 'cc';
const { ccclass } = _decorator;
import { RES, COLORS } from '../../config/GameConfig';
import { SPEC } from '../../config/UISpec';
import { makeNode, addSprite, destroyChildren, addLabel, addSpriteLocalContain, addSpriteCenterContain, hexColor } from '../UIUtil';
import { addArtText, addDialogShell, addPillButton, popIn } from '../UIBlocks';
import { pages } from '../PageManager';
import { state } from '../../core/GameState';
import { totalLevels } from '../../config/Levels';
import { audio } from '../../core/AudioManager';
import { showToast } from '../Toast';

const S = SPEC.win;

/** 通关弹窗：欢呼主角 + 金币奖励 + 下一关 / 梗图皮肤 */
@ccclass('WinDialog')
export class WinDialog extends Component {
  private reward = 100;
  onShow(data?: unknown): void {
    // 重开通关窗（例如关闭体力弹窗）时保留本局实际奖励。
    this.reward = (data as { reward?: number } | undefined)?.reward ?? this.reward;
    this.build(this.reward);
    audio.playSfx(RES.audio.win);
  }

  private build(reward: number): void {
    const root = this.node;
    destroyChildren(root);
    const D = S.dialog;

    const close = () => {
      pages.closeOverlay('win');
      pages.show('levels');
    };

    const { dialogNode } = addDialogShell(root, 'Win', S.mask, D, {
      closable: true, close: S.close, onClose: close,
    });
    popIn(dialogNode);

    // 规范绝对块 → 弹窗局部：C 中心块，P 左上块
    const C = (b: { x: number; y: number; w: number; h: number }) => ({
      x: b.x + b.w / 2 - (D.x + D.w / 2),
      y: (D.y + D.h / 2) - (b.y + b.h / 2), w: b.w, h: b.h,
    });
    const P = (b: { x: number; y: number; w: number; h: number }) => ({
      x: b.x - D.x, y: b.y - D.y, w: b.w, h: b.h,
    });

    // 主角 + 两枚金币飞溅（金币位置由 hero 块推导）
    addSpriteLocalContain(dialogNode, 'Hero', RES.ui.heroCheerBust, P(S.hero).x, P(S.hero).y, S.hero.w, S.hero.h);
    addSpriteLocalContain(dialogNode, 'CoinL', RES.ui.coin, S.hero.x - 6 - D.x, S.hero.y + 24 - D.y, 30, 30);
    addSpriteLocalContain(dialogNode, 'CoinR', RES.ui.coin, S.hero.x + S.hero.w - 24 - D.x, S.hero.y + 34 - D.y, 30, 30);

    // 横幅「恭喜过关！」
    const bannerC = C(S.banner);
    const banner = makeNode(dialogNode, 'Banner', S.banner.w, S.banner.h);
    banner.setPosition(bannerC.x, bannerC.y);
    addSprite(banner, 'Wood', S.banner.asset, S.banner.w, S.banner.h);
    addLabel(banner, 'Text', S.banner.text, {
      fontSize: S.banner.font, color: COLORS.cream, width: S.banner.w - 24, height: S.banner.h,
    });

    // 奖励行：金币 + 实测宽度数字，整组在弹窗内水平居中
    const rc = C(S.reward);
    const iconSize = S.reward.icon?.size ?? 30;
    const gap = S.reward.gap ?? 12;
    const label = addLabel(dialogNode, 'Reward', `+${reward}`, {
      fontSize: S.reward.font ?? 42, color: hexColor(S.reward.color ?? '#FFC24B'),
      width: 160, height: S.reward.h, outline: COLORS.wood2,
    });
    label.overflow = Label.Overflow.NONE;
    label.enableWrapText = false;
    label.updateRenderData(true);
    const tw = label.node.getComponent(UITransform)!.contentSize.width;
    const groupW = iconSize + gap + tw;
    addSpriteCenterContain(dialogNode, 'RewardCoin', RES.ui.coin, iconSize, iconSize)
      .node.setPosition(rc.x - groupW / 2 + iconSize / 2, rc.y);
    label.node.setPosition(rc.x - groupW / 2 + iconSize + gap + tw / 2, rc.y);

    const tc = C(S.tip);
    addLabel(dialogNode, 'Tip', S.tip.text ?? '金币可用于兑换梗图片或皮肤', {
      fontSize: S.tip.font ?? 18, color: COLORS.ink2, width: S.tip.w, height: S.tip.h, bold: false, wrap: true,
    }).node.setPosition(tc.x, tc.y);

    // 双按钮（统一胶囊：CLICK+SCALE，底板不含文字，文案用美术字叠加）
    const nb = C(S.btnNext);
    const nextBtn = addPillButton(dialogNode, 'BtnNext', nb, {
      bg: COLORS.blue, shadow: COLORS.blueDark, radius: 16, onClick: () => this.onNext(),
    });
    addArtText(nextBtn, 'Art', RES.ui.artWinNext, 78, 28);

    const sb = C(S.btnShop);
    const shopBtn = addPillButton(dialogNode, 'BtnShop', sb, {
      bg: COLORS.orange, shadow: COLORS.orangeDark, radius: 16,
      onClick: () => {
        audio.playSfx(RES.audio.click);
        showToast(root.parent ?? root, '梗图兑换二期开放');
      },
    });
    addArtText(shopBtn, 'Art', RES.ui.artWinSkin, 86, 26);
  }

  /** 下一关：先判关卡与体力；体力 0 携 source=win 进体力弹窗，成功后直达下一关 */
  private onNext(): void {
    audio.playSfx(RES.audio.click);
    pages.closeOverlay('win');
    const next = state.currentLevel + 1;
    if (next > totalLevels()) {
      pages.show('levels');
      showToast(this.node.parent ?? this.node, '本批关卡已全部通关');
      return;
    }
    if (state.energy <= 0) {
      pages.openOverlay('energy', { source: 'win' });
      return;
    }
    state.setCurrentLevel(next);
    pages.show('game', { level: next });
  }

}
