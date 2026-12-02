import { _decorator, Component, Color, Node, Graphics } from 'cc';
const { ccclass } = _decorator;
import { RES, COLORS, BALANCE } from '../../config/GameConfig';
import { SPEC } from '../../config/UISpec';
import { addSprite, destroyChildren, addLabel, addSpriteCenterContain, makeNode, hexColor } from '../UIUtil';
import { addPillButton, addDialogShell, popIn } from '../UIBlocks';
import { pages } from '../PageManager';
import { state } from '../../core/GameState';
import { platform } from '../../platform/PlatformBridge';
import { audio } from '../../core/AudioManager';
import { showToast } from '../Toast';
import type { GamePage } from './GamePage';

const S = SPEC.skillad;

/** 技能 kind → 2 字名称（与 GamePage SKILLS 保持一致） */
const SKILL_NAMES: Record<string, string> = { erase: '消字', fill: '填字', time: '加时' };

/**
 * 技能补给弹窗：技能次数用尽后点击技能卡弹出。
 * 看激励视频成功 → +BALANCE.skillAdReward 次对应技能；取消 / 未看完 / 失败不发奖。
 * 弹窗打开期间答题页倒计时暂停，关闭（无论发奖与否）后恢复。
 */
@ccclass('SkillAdDialog')
export class SkillAdDialog extends Component {
  private kind = 'erase';

  onShow(data?: unknown): void {
    const kind = (data as { kind?: string } | undefined)?.kind;
    if (kind && SKILL_NAMES[kind]) this.kind = kind;
    this.build();
    audio.playSfx(RES.audio.popup);
  }

  private build(): void {
    const root = this.node;
    destroyChildren(root);
    const D = S.dialog;
    const name = SKILL_NAMES[this.kind] ?? '';

    const close = () => this.closeAndResume();

    const { dialogNode } = addDialogShell(root, 'SkillAd', S.mask, D, {
      closable: !!S.close,
      close: S.close,
      onClose: close,
    });
    popIn(dialogNode);

    const C = (b: { x: number; y: number; w: number; h: number }) => ({
      x: b.x + b.w / 2 - (D.x + D.w / 2),
      y: (D.y + D.h / 2) - (b.y + b.h / 2), w: b.w, h: b.h,
    });

    // 木牌标题
    const bannerC = C(S.banner);
    const banner = makeNode(dialogNode, 'Banner', S.banner.w, S.banner.h);
    banner.setPosition(bannerC.x, bannerC.y);
    addSprite(banner, 'Wood', S.banner.asset, S.banner.w, S.banner.h);
    addLabel(banner, 'Text', S.banner.text ?? '技能补给', {
      fontSize: S.banner.font ?? 30, color: COLORS.cream, width: S.banner.w - 24, height: S.banner.h,
    });

    // 说明：看广告可获得 +N 次××
    const descC = C(S.desc);
    addLabel(dialogNode, 'Desc', `看广告可获得 +${BALANCE.skillAdReward} 次${name}`, {
      fontSize: S.desc.font ?? 18, color: hexColor(S.desc.color ?? '#5A3E2B'),
      width: S.desc.w, height: S.desc.h, bold: true,
    }).node.setPosition(descC.x, descC.y);

    // 看广告（紫）
    const adC = C(S.btnAd);
    const ad = addPillButton(dialogNode, 'BtnAd', adC, {
      bg: COLORS.purple, shadow: COLORS.purpleDark,
      onClick: () => this.onWatchAd(),
    });
    const adIcon = S.btnAd.icon?.size ?? 26;
    addSpriteCenterContain(ad, 'Icon', RES.ui.ad, adIcon, adIcon)
      .node.setPosition(-adC.w / 2 + 18 + adIcon / 2, 0);
    this.playGlyph(ad, adC.w / 2 - 18 - 11, 0, S.btnAd.rightIcon?.size ?? 22, COLORS.white);
    addLabel(ad, 'Text', `看广告 +${BALANCE.skillAdReward} 次`, {
      fontSize: S.btnAd.font ?? 20, color: COLORS.white, width: adC.w - 90, height: adC.h,
    });
  }

  /** 右侧播放三角（内置矢量，与 energy 广告钮一致） */
  private playGlyph(btn: Node, x: number, y: number, size: number, color: Color): void {
    const node = makeNode(btn, 'RightGlyph', size, size);
    node.setPosition(x, y);
    const g = node.addComponent(Graphics);
    g.fillColor = color;
    const w = size * 0.62, h = size * 0.72;
    g.moveTo(-w / 2, h / 2);
    g.lineTo(w / 2, 0);
    g.lineTo(-w / 2, -h / 2);
    g.close();
    g.fill();
  }

  private onWatchAd(): void {
    audio.playSfx(RES.audio.click);
    platform.showRewardedAd('skill-' + this.kind, (r) => {
      if (r.rewarded) {
        state.addSkill(this.kind as keyof typeof state.skills, BALANCE.skillAdReward);
        const game = pages.getPage<GamePage>('game');
        game?.refreshSkillCount(this.kind);
        showToast(this.node.parent ?? this.node, `+${BALANCE.skillAdReward} 次${SKILL_NAMES[this.kind]}`);
        this.closeAndResume();
      } else {
        showToast(this.node.parent ?? this.node, r.reason === 'cancel' ? '已取消，未获得技能' : '广告未完成，未获得技能');
      }
    });
  }

  /** 关闭弹窗并恢复答题页倒计时 */
  private closeAndResume(): void {
    pages.closeOverlay('skillad');
    const game = pages.getPage<GamePage>('game');
    game?.resumeFromDialog();
  }
}
