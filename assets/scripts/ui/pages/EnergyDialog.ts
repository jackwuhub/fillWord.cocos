import { _decorator, Component, Color, Label, Graphics, Node, Vec3 } from 'cc';
const { ccclass } = _decorator;
import { RES, COLORS, BALANCE } from '../../config/GameConfig';
import { SPEC } from '../../config/UISpec';
import { addLabel, addPanelLocal, addSpriteCenterContain, addSpriteLocalContain, makeNode, hexColor } from '../UIUtil';
import { addArtText, addPillButton, addDialogShell, popIn } from '../UIBlocks';
import { pages, DialogSource } from '../PageManager';
import { state } from '../../core/GameState';
import { totalLevels } from '../../config/Levels';
import { platform } from '../../platform/PlatformBridge';
import { audio } from '../../core/AudioManager';

const S = SPEC.energy;

/** 体力不足弹窗：大爱心装饰 + 木牌 + 两行说明 + 看广告 / 分享 / 等待 三枚胶囊 */
@ccclass('EnergyDialog')
export class EnergyDialog extends Component {
  private source: DialogSource = 'home';

  onShow(data?: unknown): void {
    this.source = (data as { source?: DialogSource } | undefined)?.source ?? pages.getSource('energy');
    this.build();
  }

  private build(): void {
    const root = this.node;
    root.removeAllChildren();
    const D = S.dialog;

    const { dialogNode } = addDialogShell(root, 'Energy', S.mask, D, {
      closable: !!S.close,
      close: S.close,
      onClose: () => this.returnToSource(),
    });
    popIn(dialogNode);

    const C = (b: { x: number; y: number; w: number; h: number }) => ({
      x: b.x + b.w / 2 - (D.x + D.w / 2),
      y: (D.y + D.h / 2) - (b.y + b.h / 2), w: b.w, h: b.h,
    });
    const P = (b: { x: number; y: number; w: number; h: number }) => ({
      x: b.x - D.x, y: b.y - D.y, w: b.w, h: b.h,
    });

    // 左上角大爱心（压住弹窗圆角，渲染稿的装饰）
    addSpriteLocalContain(dialogNode, 'HeartDeco', RES.ui.heart, P(S.heart).x, P(S.heart).y, S.heart.w, S.heart.h);

    // 「体力不足」木牌：浅木底 + 深木描边
    const bp = P(S.banner);
    const banner = addPanelLocal(dialogNode, 'Banner', bp.x, bp.y, bp.w, bp.h, new Color(0xE9, 0xC4, 0x8C), 14, {
      shadow: COLORS.wood2, shadowOffset: 4, border: COLORS.wood2, borderWidth: 3,
    });
    addLabel(banner, 'Text', S.banner.text ?? '体力不足', {
      fontSize: S.banner.font ?? 32, color: COLORS.wood2, width: bp.w - 8, height: bp.h, bold: true,
    }).node.active = false;
    addArtText(banner, 'Art', RES.ui.artEnergyTitle, bp.w - 16, bp.h - 12);

    // 说明：两行居中（显式换行，避免 RESIZE_HEIGHT 在 CHAR 缓存下不按宽折行）
    const descC = C(S.desc);
    const descText = (S.desc.text ?? '每开始一局消耗 1 点体力，看广告、分享或等待恢复。').replace('、分享', '、\n分享');
    const desc = addLabel(dialogNode, 'Desc', descText, {
      fontSize: S.desc.font ?? 17, color: hexColor(S.desc.color ?? '#5A3E2B'), width: 300, height: S.desc.h, bold: true,
    });
    desc.overflow = Label.Overflow.NONE;
    desc.enableWrapText = false;
    desc.lineHeight = 24;
    desc.node.setPosition(descC.x, descC.y);

    // 看广告 +1 体力（紫）
    const adC = C(S.btnAd);
    const ad = addPillButton(dialogNode, 'BtnAd', adC, {
      bg: COLORS.purple, shadow: COLORS.purpleDark,
      onClick: () => {
        audio.playSfx(RES.audio.click);
        platform.showRewardedAd('energy-recover', (r) => {
          if (r.rewarded) { state.addEnergy(BALANCE.recoverByAd); this.onReplenished(); }
        });
      },
    });
    this.leftIcon(ad, this.uiAsset(S.btnAd.icon?.asset, RES.ui.ad), S.btnAd.icon?.size ?? 26, adC);
    this.rightGlyph(ad, 'play', S.btnAd.rightIcon?.size ?? 22, adC, COLORS.white);
    addLabel(ad, 'Text', '看广告 +1 体力', {
      fontSize: 20, color: COLORS.white, width: adC.w - 48, height: adC.h,
    }).node.active = false;
    addArtText(ad, 'Art', RES.ui.artEnergyAd, adC.w - 104, 32, 0, 0);

    // 分享好友 +1 体力（绿，左右各一枚图标）
    const shareC = C(S.btnShare);
    const share = addPillButton(dialogNode, 'BtnShare', shareC, {
      bg: COLORS.green, shadow: COLORS.greenDark,
      onClick: () => {
        audio.playSfx(RES.audio.click);
        platform.share({ title: '我在玩《我是梗王》，快来猜梗！' }, (ok) => {
          if (ok) { state.addEnergy(BALANCE.recoverByShare); this.onReplenished(); }
        });
      },
    });
    this.leftIcon(share, this.uiAsset(S.btnShare.icon?.asset, RES.ui.share), S.btnShare.icon?.size ?? 26, shareC);
    this.rightGlyph(share, 'share', S.btnShare.rightIcon?.size ?? 22, shareC, COLORS.white);
    addLabel(share, 'Text', '分享好友 +1 体力', {
      fontSize: 20, color: COLORS.white, width: shareC.w - 48, height: shareC.h,
    }).node.active = false;
    addArtText(share, 'Art', RES.ui.artEnergyShare, shareC.w - 104, 30, 0, 0);

    // 等待自然恢复（半透明白胶囊）
    const waitC = C(S.btnWait);
    const wait = addPillButton(dialogNode, 'BtnWait', waitC, {
      bg: new Color(255, 255, 255, 200), shadow: new Color(0xC9, 0xBE, 0xA8), outlined: true,
      onClick: () => {
        audio.playSfx(RES.audio.click);
        this.returnToSource();
      },
    });
    this.leftGlyph(wait, 'ghost', S.btnWait.icon?.size ?? 24, waitC);
    this.rightGlyph(wait, 'refresh', S.btnWait.rightIcon?.size ?? 22, waitC, new Color(0x9A, 0x8E, 0x7E));
    addLabel(wait, 'Text', '等待自然恢复', {
      fontSize: 20, color: new Color(0x5b, 0x3a, 0x22), width: waitC.w - 60, height: waitC.h,
    }).node.active = false;
    addArtText(wait, 'Art', RES.ui.artEnergyWait, waitC.w - 104, 26, 0, 0);

    // 底部便签
    const noteC = C(S.note);
    addLabel(dialogNode, 'Note', S.note.text ?? '冒险路上，伙伴很重要！', {
      fontSize: S.note.font ?? 15, color: hexColor(S.note.color ?? '#8F5A28'), width: S.note.w, height: S.note.h,
    }).node.setPosition(noteC.x, noteC.y);
  }

  /** SPEC icon.asset 为裸名（如 icon-ad），补 ui/ 前缀；已是全路径则原样返回 */
  private uiAsset(asset: string | undefined, fallback: string): string {
    if (!asset) return fallback;
    return asset.startsWith('ui/') ? asset : 'ui/' + asset;
  }

  /** 左侧贴图图标，贴在按钮左内边距处 */
  private leftIcon(btn: Node, res: string, size: number, b: { w: number }): void {
    addSpriteCenterContain(btn, 'Icon', res, size, size)
      .node.setPosition(-b.w / 2 + 18 + size / 2, 0);
  }

  /** 右侧矢量图标，贴在按钮右内边距处 */
  private rightGlyph(btn: Node, kind: 'play' | 'share' | 'refresh', size: number,
    b: { w: number }, color: Color): void {
    const node = makeNode(btn, 'RightGlyph', size, size);
    node.setPosition(b.w / 2 - 18 - size / 2, 0);
    this.drawGlyph(node, kind, size, color);
  }

  /** 左侧矢量图标（幽灵） */
  private leftGlyph(btn: Node, kind: 'ghost', size: number, b: { w: number }): void {
    const node = makeNode(btn, 'LeftGlyph', size, size);
    node.setPosition(-b.w / 2 + 18 + size / 2, 0);
    this.drawGlyph(node, kind, size, new Color(0xBF, 0xE6, 0xFF));
  }

  private drawGlyph(node: Node, kind: 'play' | 'share' | 'refresh' | 'ghost', size: number, color: Color): void {
    const g = node.addComponent(Graphics);
    if (kind === 'play') {
      g.fillColor = color;
      const w = size * 0.62, h = size * 0.72;
      g.moveTo(-w / 2, h / 2);
      g.lineTo(w / 2, 0);
      g.lineTo(-w / 2, -h / 2);
      g.close();
      g.fill();
    } else if (kind === 'share') {
      g.fillColor = color;
      const r = size * 0.18;
      const pts = [new Vec3(-size * 0.26, size * 0.2, 0), new Vec3(size * 0.26, 0, 0), new Vec3(-size * 0.26, -size * 0.2, 0)];
      g.lineWidth = 2.5;
      g.strokeColor = color;
      g.moveTo(pts[0].x, pts[0].y); g.lineTo(pts[1].x, pts[1].y);
      g.moveTo(pts[0].x, pts[0].y); g.lineTo(pts[2].x, pts[2].y);
      g.stroke();
      for (const p of pts) { g.circle(p.x, p.y, r); g.fill(); }
    } else if (kind === 'refresh') {
      g.lineWidth = 3;
      g.strokeColor = color;
      g.arc(0, 0, size / 2 - 3, Math.PI * 0.2, Math.PI * 1.6, false);
      g.stroke();
      g.arc(0, 0, size / 2 - 3, Math.PI * 1.2, Math.PI * 2.6, false);
      g.stroke();
      g.fillColor = color;
      const r = size / 2 - 3;
      for (const a of [Math.PI * 0.2, Math.PI * 1.2]) {
        const px = Math.cos(a) * r, py = Math.sin(a) * r;
        g.moveTo(px - 4, py + 3); g.lineTo(px + 4, py + 3); g.lineTo(px, py - 4);
        g.close(); g.fill();
      }
    } else {
      // ghost：圆顶 + 波浪底 + 两只眼睛
      g.fillColor = color;
      const w = size * 0.66, h = size * 0.78;
      g.moveTo(-w / 2, -h / 2 + h * 0.25);
      g.lineTo(-w / 2, h * 0.1);
      g.arc(0, h * 0.1, w / 2, Math.PI, 0, false);
      g.lineTo(w / 2, -h / 2 + h * 0.25);
      g.lineTo(w / 4, -h / 2);
      g.lineTo(0, -h / 2 + h * 0.18);
      g.lineTo(-w / 4, -h / 2);
      g.close();
      g.fill();
      g.fillColor = new Color(0x5B, 0x3A, 0x22);
      g.circle(-w * 0.16, h * 0.12, size * 0.07);
      g.circle(w * 0.16, h * 0.12, size * 0.07);
      g.fill();
    }
  }

  /** 补体力成功：按来源返回（I2）——fail 回失败弹窗可重试；win 直达下一关；其余回来源页 */
  private onReplenished(): void {
    pages.closeOverlay('energy');
    switch (this.source) {
      case 'fail':
        pages.openOverlay('fail');
        break;
      case 'win': {
        const next = state.currentLevel + 1;
        if (next <= totalLevels()) {
          state.setCurrentLevel(next);
          pages.show('game', { level: next });
        } else {
          pages.show('levels');
        }
        break;
      }
      case 'game':
        pages.show('game', { level: state.currentLevel });
        break;
      case 'levels':
        pages.show('levels');
        break;
      case 'home':
      default:
        pages.show('home');
        break;
    }
  }

  /** 关闭 / 等待：按来源返回，禁止写死 home（B2） */
  private returnToSource(): void {
    pages.closeOverlay('energy');
    switch (this.source) {
      case 'fail':
        pages.openOverlay('fail');
        break;
      case 'win':
        pages.openOverlay('win');
        break;
      case 'game':
        pages.show('game', { level: state.currentLevel });
        break;
      case 'levels':
        pages.show('levels');
        break;
      case 'home':
      default:
        pages.show('home');
        break;
    }
  }

}
