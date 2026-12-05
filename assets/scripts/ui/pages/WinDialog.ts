import { _decorator, Component, Label, UITransform, assetManager, ImageAsset, Sprite, SpriteFrame, ScrollView, Mask, Node, Color, Graphics, HorizontalTextAlignment } from 'cc';
const { ccclass } = _decorator;
import { RES, COLORS } from '../../config/GameConfig';
import { SPEC } from '../../config/UISpec';
import { makeNode, addSprite, destroyChildren, addLabel, addPanelLocal, addSpriteLocalContain, addSpriteCenterContain, hexColor, measureTextWidth } from '../UIUtil';
import { addArtText, addDialogShell, addPillButton, popIn } from '../UIBlocks';
import { pages } from '../PageManager';
import { state } from '../../core/GameState';
import { getLevel, LevelConfig, totalLevels } from '../../config/Levels';
import { audio } from '../../core/AudioManager';
import { showToast } from '../Toast';

const S = SPEC.win;
const M = SPEC.memeInfo;

/** 通关弹窗：欢呼主角 + 金币奖励 + 下一关 / 梗指南 */
@ccclass('WinDialog')
export class WinDialog extends Component {
  private reward = 100;
  /** 是否首通；非首通隐藏金币奖励行，改显「非首次通关，无奖励」 */
  private firstClear = true;
  private memeInfoMask: Node | null = null;
  onShow(data?: unknown): void {
    // 重开通关窗（例如关闭体力弹窗）时保留本局实际奖励与首通标记。
    const d = data as { reward?: number; firstClear?: boolean } | undefined;
    this.reward = d?.reward ?? this.reward;
    this.firstClear = d?.firstClear ?? this.firstClear;
    this.closeMemeInfo();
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
      onClick: () => this.openMemeInfo(),
    });
    addLabel(shopBtn, 'Text', S.btnShop.text ?? '梗指南', {
      fontSize: S.btnShop.font ?? 20, color: COLORS.white,
      width: sb.w - 14, height: sb.h,
    });
  }

  /** 显示本关答案、梗图、JSON 解释和来源；关闭后仍留在通关弹窗。 */
  private openMemeInfo(): void {
    const level = getLevel(state.currentLevel);
    if (!level) {
      showToast(this.node.parent ?? this.node, '暂时无法读取本关梗图资料');
      return;
    }
    audio.playSfx(RES.audio.click);
    this.closeMemeInfo();
    const shell = addDialogShell(this.node, 'MemeInfo', M.mask, M.dialog, {
      closable: true,
      close: M.close,
      onClose: () => {
        audio.playSfx(RES.audio.click);
        this.closeMemeInfo();
      },
    });
    this.memeInfoMask = shell.maskNode;
    popIn(shell.dialogNode);

    const D = M.dialog;
    const C = (b: { x: number; y: number; w: number; h: number }) => ({
      x: b.x + b.w / 2 - (D.x + D.w / 2),
      y: D.y + D.h / 2 - (b.y + b.h / 2),
      w: b.w, h: b.h,
    });

    const answer = C(M.answer);
    const answerNode = makeNode(shell.dialogNode, 'Answer', answer.w, answer.h);
    answerNode.setPosition(answer.x, answer.y);
    addPanelLocal(answerNode, 'Wood', 0, 0, answer.w, answer.h, COLORS.wood, 17, {
      shadow: COLORS.wood2, shadowOffset: 4, border: COLORS.wood2, borderWidth: 2,
    });
    addLabel(answerNode, 'Text', level.answer || '答案待补充', {
      fontSize: M.answer.font ?? 24, color: COLORS.cream,
      width: answer.w - 16, height: answer.h,
    });

    const image = C(M.memeImage);
    const imageFrame = makeNode(shell.dialogNode, 'MemeImageFrame', image.w, image.h);
    imageFrame.setPosition(image.x, image.y);
    addPanelLocal(imageFrame, 'Paper', 0, 0, image.w, image.h, COLORS.white, 14, {
      shadow: COLORS.line, shadowOffset: 3, border: COLORS.woodLight, borderWidth: 2,
    });
    const clipNode = makeNode(imageFrame, 'ImageClip', image.w - 8, image.h - 8);
    const imageMask = clipNode.addComponent(Mask);
    imageMask.type = Mask.Type.GRAPHICS_STENCIL;
    const clipShape = clipNode.addComponent(Graphics);
    clipShape.fillColor = Color.WHITE;
    clipShape.roundRect(
      -(image.w - 8) / 2, -(image.h - 8) / 2,
      image.w - 8, image.h - 8, image.radius ?? 10,
    );
    clipShape.fill();
    const spriteNode = makeNode(clipNode, 'Image', image.w - 8, image.h - 8);
    const sprite = spriteNode.addComponent(Sprite);
    sprite.sizeMode = Sprite.SizeMode.CUSTOM;
    sprite.type = Sprite.Type.SIMPLE;
    const fallback = addLabel(imageFrame, 'ImageFallback', level.memeImage ? '梗图加载中…' : '暂无梗图', {
      fontSize: 14, color: COLORS.ink2, width: image.w - 10, height: image.h - 10,
    });
    this.loadMemePreview(level, sprite, fallback);

    const contentBlock = C(M.contentScroll);
    const scrollNode = makeNode(shell.dialogNode, 'ContentScroll', contentBlock.w, contentBlock.h);
    scrollNode.setPosition(contentBlock.x, contentBlock.y);
    const scroll = scrollNode.addComponent(ScrollView);
    scroll.vertical = true;
    scroll.horizontal = false;
    scroll.inertia = true;
    scroll.elastic = true;
    scroll.cancelInnerEvents = true;
    const viewport = makeNode(scrollNode, 'Viewport', contentBlock.w, contentBlock.h);
    viewport.addComponent(Mask).type = Mask.Type.RECT;

    const heading = M.explanationHeading;
    const body = M.explanationText;
    const textWidth = heading.w;
    const explanation = level.source?.trim() || '梗解释待补充';
    const explanationColor = hexColor(body.color ?? '#5A3E2B');
    const indentedExplanation = `　　${explanation}`;
    const bodyMeasure = this.makeWrappedText(viewport, 'ExplanationText', indentedExplanation, textWidth, body.font ?? 15, explanationColor);
    const headingH = heading.h;
    const sectionGap = contentBlock.gap ?? 14;
    const verticalGap = heading.gap ?? 6;
    const pad = contentBlock.padding ?? 8;
    const contentHeight = Math.max(contentBlock.h,
      pad + headingH + verticalGap + bodyMeasure.height + sectionGap + pad);
    const content = makeNode(viewport, 'Content', contentBlock.w, contentHeight);
    scroll.content = content;

    let top = contentHeight / 2 - pad;
    const addSectionTitle = (name: string, text: string, h: number, font: number, color: Color): void => {
      const label = addLabel(content, name, text, {
        fontSize: font, color, width: textWidth, height: h,
      });
      label.node.setPosition(0, top - h / 2);
      top -= h + verticalGap;
    };
    const addBody = (name: string, text: string, font: number, height: number, color: Color): void => {
      const label = addLabel(content, name, text, {
        fontSize: font, color, width: textWidth, height,
        lineHeight: font + 6, wrap: true, align: HorizontalTextAlignment.LEFT,
      });
      label.overflow = Label.Overflow.RESIZE_HEIGHT;
      label.updateRenderData(true);
      label.node.setPosition(0, top - height / 2);
      top -= height;
    };
    addSectionTitle('ExplanationHeading', heading.text ?? '梗解释', headingH,
      heading.font ?? 16, hexColor(heading.color ?? '#8F5A28'));
    top += sectionGap - verticalGap;
    addBody('Explanation', indentedExplanation, body.font ?? 15, bodyMeasure.height, explanationColor);
    this.scheduleOnce(() => { if (scroll.isValid) scroll.scrollToTop(0); }, 0);
  }

  private makeWrappedText(parent: Node, name: string, text: string, width: number, font: number, color: Color): { height: number } {
    const label = addLabel(parent, name, text, { fontSize: font, color, width, height: font + 6, lineHeight: font + 6, wrap: true });
    label.overflow = Label.Overflow.RESIZE_HEIGHT;
    label.updateRenderData(true);
    const height = Math.max(font + 6, label.node.getComponent(UITransform)?.contentSize.height ?? font + 6);
    label.node.removeFromParent();
    label.node.destroy();
    return { height };
  }

  private loadMemePreview(level: LevelConfig, sprite: Sprite, fallback: Label): void {
    const url = level.memeImage;
    if (!url) { fallback.string = '暂无梗图'; return; }
    const ext = /\.(jpe?g|webp|png)(?:[?#]|$)/i.exec(url)?.[1];
    assetManager.loadRemote<ImageAsset>(url, { ext: ext ? `.${ext}` : '.png' }, (err, image) => {
      if (err || !image || !sprite.node.isValid) {
        if (fallback.isValid) fallback.string = '梗图加载失败';
        return;
      }
      sprite.spriteFrame = SpriteFrame.createWithImage(image);
      if (fallback.isValid) fallback.node.active = false;
    });
  }

  private closeMemeInfo(): void {
    if (this.memeInfoMask?.isValid) {
      this.memeInfoMask.removeFromParent();
      this.memeInfoMask.destroy();
    }
    this.memeInfoMask = null;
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
