import { _decorator, Component, Label, UITransform } from 'cc';
const { ccclass } = _decorator;
import { RES, COLORS } from '../../config/GameConfig';
import { SPEC } from '../../config/UISpec';
import { makeNode, addSprite, destroyChildren, addLabel, addSpriteLocalContain, addSpriteCenterContain, hexColor, measureTextWidth } from '../UIUtil';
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
  /** 是否首通；非首通隐藏金币奖励行，改显「非首次通关，无奖励」 */
  private firstClear = true;
  onShow(data?: unknown): void {
    // 重开通关窗（例如关闭体力弹窗）时保留本局实际奖励与首通标记。
    const d = data as { reward?: number; firstClear?: boolean } | undefined;
    this.reward = d?.reward ?? this.reward;
    this.firstClear = d?.firstClear ?? this.firstClear;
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

    // 主角 + 两枚金币飞溅（金币位置由 hero 块推导；非首通不展示金币飞溅）
    addSpriteLocalContain(dialogNode, 'Hero', RES.ui.heroCheerBust, P(S.hero).x, P(S.hero).y, S.hero.w, S.hero.h);
    if (this.firstClear) {
      addSpriteLocalContain(dialogNode, 'CoinL', RES.ui.coin, S.hero.x - 6 - D.x, S.hero.y + 24 - D.y, 30, 30);
      addSpriteLocalContain(dialogNode, 'CoinR', RES.ui.coin, S.hero.x + S.hero.w - 24 - D.x, S.hero.y + 34 - D.y, 30, 30);
    }

    // 横幅「恭喜过关！」
    const bannerC = C(S.banner);
    const banner = makeNode(dialogNode, 'Banner', S.banner.w, S.banner.h);
    banner.setPosition(bannerC.x, bannerC.y);
    addSprite(banner, 'Wood', S.banner.asset, S.banner.w, S.banner.h);
    addLabel(banner, 'Text', S.banner.text, {
      fontSize: S.banner.font, color: COLORS.cream, width: S.banner.w - 24, height: S.banner.h,
    });

    if (this.firstClear) {
      // 奖励行：金币 + 实测宽度数字，整组在弹窗内水平居中
      const rc = C(S.reward);
      const iconSize = S.reward.icon?.size ?? 30;
      const gap = S.reward.gap ?? 12;
      const rewardText = `+${reward}`;
      const fontSize = S.reward.font ?? 42;
      const tw = Math.min(S.reward.w - iconSize - gap,
        Math.ceil(measureTextWidth(dialogNode, rewardText, fontSize, true)) + 4);
      const label = addLabel(dialogNode, 'Reward', `+${reward}`, {
        fontSize, color: hexColor(S.reward.color ?? '#FFC24B'),
        width: tw, height: S.reward.h, outline: COLORS.wood2,
      });
      label.overflow = Label.Overflow.CLAMP;
      label.enableWrapText = false;
      label.node.getComponent(UITransform)!.setContentSize(tw, S.reward.h);
      const groupW = iconSize + gap + tw;
      addSpriteCenterContain(dialogNode, 'RewardCoin', RES.ui.coin, iconSize, iconSize)
        .node.setPosition(rc.x - groupW / 2 + iconSize / 2, rc.y);
      label.node.setPosition(rc.x - groupW / 2 + iconSize + gap + tw / 2, rc.y);

      const tc = C(S.tip);
      addLabel(dialogNode, 'Tip', S.tip.text ?? '收集金币可以兑换梗指南', {
        fontSize: S.tip.font ?? 16, color: hexColor(S.tip.color ?? '#9A7E63'),
        width: S.tip.w, height: S.tip.h, bold: false,
      }).node.setPosition(tc.x, tc.y);

    } else {
      // 非首通：无奖励文案替代金币奖励行
      const nc = C(S.noReward);
      addLabel(dialogNode, 'NoReward', S.noReward.text ?? '非首次通关，无奖励', {
        fontSize: S.noReward.font ?? 20, color: hexColor(S.noReward.color ?? '#9A7E63'),
        width: S.noReward.w, height: S.noReward.h, bold: false, wrap: true,
      }).node.setPosition(nc.x, nc.y);
    }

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

  /** 下一关：通关后连续闯关不消耗体力（AGENT §11.1），体力 0 也可继续；仅判关卡上限 */
  private onNext(): void {
    audio.playSfx(RES.audio.click);
    pages.closeOverlay('win');
    const next = state.currentLevel + 1;
    if (next > totalLevels()) {
      pages.show('levels');
      showToast(this.node.parent ?? this.node, '本批关卡已全部通关');
      return;
    }
    state.setCurrentLevel(next);
    pages.show('game', { level: next, free: true });
  }

}
