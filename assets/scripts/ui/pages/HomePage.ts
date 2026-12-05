import { _decorator, Component, Node, Label, Button, Graphics, Color, Tween, UITransform } from 'cc';
const { ccclass } = _decorator;
import { RES, COLORS } from '../../config/GameConfig';
import { SPEC } from '../../config/UISpec';
import {
  addLabel, addSpriteBlock, addSpriteContain, addSprite, makeNode, place, HALF_H, hexColor, formatCount, wechatMenuCenterY,
} from '../UIUtil';
import { addButtonBlock, addPillBlock, addRoundBtnBlock, addStickerBlock, addBreathTween } from '../UIBlocks';
import { pages } from '../PageManager';
import { state } from '../../core/GameState';
import { bus, EV } from '../../core/EventBus';
import { audio } from '../../core/AudioManager';

const S = SPEC.home;
const STICKERS = [
  { b: S.sticker1 },
  { b: S.sticker2 },
  { b: S.sticker3 },
  { b: S.sticker4 },
];
/** 贴纸呼吸：峰值缩放 / 全周期(s) / 相位延迟(s)；四张周期与相位错开，纯 transform */
const STICKER_BREATH = [
  { scaleTo: 1.06, period: 1.6, phase: 0 },
  { scaleTo: 1.06, period: 1.9, phase: 0.45 },
  { scaleTo: 1.06, period: 2.2, phase: 0.9 },
  { scaleTo: 1.06, period: 1.8, phase: 1.35 },
];

/** 主页：资源栏 + Logo/横幅 + 主角与梗贴纸 + 开始挑战 + 设置/背包 */
@ccclass('HomePage')
export class HomePage extends Component {
  private coinLabel: Label | null = null;
  private energyLabel: Label | null = null;
  private setCoinText: ((value: string) => void) | null = null;
  private setEnergyText: ((value: string) => void) | null = null;

  update(): void {
    state.applyNaturalRecovery();
    if (this.energyLabel?.isValid) this.refreshEnergy();
  }

  private energyDisplay(): string {
    if (state.energy > 0 || state.energyRecoveryAt <= 0) return `${state.energy}`;
    const left = Math.max(0, state.energyRecoveryAt - Date.now());
    const seconds = Math.ceil(left / 1000);
    return `${Math.floor(seconds / 60).toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`;
  }

  private refreshEnergy(): void {
    this.setEnergyText?.(this.energyDisplay());
  }

  onShow(): void {
    this.build();
    this.refresh();
    audio.playBgm(RES.audio.bgmHome);
    bus.on(EV.COIN_CHANGED, this.refresh, this);
    bus.on(EV.ENERGY_CHANGED, this.refresh, this);
  }

  onHide(): void {
    bus.off(EV.COIN_CHANGED, this.refresh, this);
    bus.off(EV.ENERGY_CHANGED, this.refresh, this);
    // 离开主页时停掉所有呼吸/扫光 tween，避免隐藏节点上的循环 tween 残留
    const stopAll = (n: Node): void => {
      Tween.stopAllByTarget(n);
      n.children.forEach(stopAll);
    };
    this.node.children.forEach(stopAll);
  }

  private build(): void {
    const root = this.node;
    for (const child of [...root.children]) { child.removeFromParent(); child.destroy(); }

    addSpriteBlock(root, 'Bg', S.bg, RES.ui.bgHome);

    // 左上：金币 / 体力胶囊 + 加体力小钮
    const coin = addPillBlock(root, 'CoinPill', S.coinPill, {
      icon: RES.ui.coin, text: formatCount(state.coins), fontSize: S.coinPill.font ?? 17, iconSize: S.coinPill.icon?.size ?? 24,
    });
    this.coinLabel = coin.label;
    this.setCoinText = coin.setText;

    const energy = addPillBlock(root, 'EnergyPill', S.energyPill, {
      icon: RES.ui.heart, text: this.energyDisplay(), fontSize: S.energyPill.font ?? 17, iconSize: S.energyPill.icon?.size ?? 24,
      // 右端加号钮占位：数字居中于图标与加号之间，不被加号压住
      reserveRight: S.energyAdd.w + 4,
    });
    this.energyLabel = energy.label;
    this.setEnergyText = energy.setText;
    this.setEnergyText(`${state.energy}`);
    this.refreshEnergy();

    // 横排：金币 + 体力同一行，且该行与微信右上角系统胶囊垂直居中对齐
    const rowCenter = wechatMenuCenterY() ?? 60;
    const cs = coin.node.scale.x;
    const coinW = coin.node.getComponent(UITransform)!.contentSize.width * cs;
    const coinCx = coin.node.position.x;
    coin.node.setPosition(coinCx, HALF_H - rowCenter);
    const enW = energy.node.getComponent(UITransform)!.contentSize.width * cs;
    energy.node.setPosition(coinCx + coinW / 2 + 16 + enW / 2, HALF_H - rowCenter);

    // 加体力：挂在体力胶囊右端帽位（随胶囊自适应宽度始终贴右端，与左端图标镜像）
    const plus = makeNode(energy.node, 'EnergyAdd', S.energyAdd.w, S.energyAdd.h);
    const pillW = energy.node.getComponent(UITransform)!.contentSize.width;
    plus.setPosition(pillW / 2 - S.energyAdd.w / 2, 0);
    const pr = Math.min(S.energyAdd.w, S.energyAdd.h) / 2;
    // 单 Graphics 顺序绘制：投影圆 → 主体圆 → 白描边（禁止二次 addComponent(Graphics)）
    const plusG = plus.addComponent(Graphics);
    plusG.fillColor = COLORS.blueDark;
    plusG.circle(0, -2, pr);
    plusG.fill();
    plusG.fillColor = COLORS.blue;
    plusG.circle(0, 0, pr - 1);
    plusG.fill();
    plusG.lineWidth = 3;
    plusG.strokeColor = COLORS.white;
    plusG.circle(0, 0, pr - 1.5);
    plusG.stroke();
    addLabel(plus, 'Plus', '+', { fontSize: 22, color: COLORS.white, width: S.energyAdd.w, height: S.energyAdd.h });
    const plusBtn = plus.addComponent(Button);
    plusBtn.transition = Button.Transition.SCALE;
    plus.on(Button.EventType.CLICK, () => {
      audio.playSfx(RES.audio.click);
      pages.openOverlay('energy');
    }, plus);

    // 中上：Logo（素材自带皇冠，等比装入，不横向拉伸）
    addSpriteContain(root, 'Logo', S.logo, RES.ui.logoTitle);

    // 副标题木牌：整面贴图（浅木底板 + 螺丝 + 深棕文案 + 西瓜片）
    const banner = makeNode(root, 'Banner', S.banner.w, S.banner.h);
    place(banner, S.banner);
    const bsh = makeNode(banner, 'Shadow', S.banner.w, S.banner.h);
    bsh.setPosition(0, -5);
    const bsg = bsh.addComponent(Graphics);
    bsg.fillColor = new Color(90, 45, 12, 40);
    bsg.roundRect(-S.banner.w / 2, -S.banner.h / 2, S.banner.w, S.banner.h, 12);
    bsg.fill();
    addSprite(banner, 'Face', RES.ui.artBanner, S.banner.w, S.banner.h);

    // 中央主角 + 梗词贴纸
    // 首页人物框为纵向主视觉；使用对应纵构图素材，避免宽幅通关胸像被 contain 缩成小图。
    addSpriteContain(root, 'Hero', S.hero, S.hero.asset ?? RES.ui.heroCheer);
    STICKERS.forEach((s, i) => {
      const b = s.b as { text?: string; rotate?: number; font?: number; color?: string };
      const node = addStickerBlock(root, `Sticker${i + 1}`, s.b, b.text ?? '', b.rotate ?? 0, b.font ?? 18);
      if (b.color) {
        const label = node.getChildByName('Text')?.getComponent(Label);
        if (label) label.color = hexColor(b.color);
      }
      // 贴纸缩放呼吸：1.0↔1.06，周期 1.6~2.2s，相位错开；纯 transform，不改 SPEC 几何
      const anim = STICKER_BREATH[i];
      addBreathTween(node, { scaleFrom: 1, scaleTo: anim.scaleTo, duration: anim.period / 2, delay: anim.phase });
    });

    // 底部：开始挑战（整面贴图：橙黄渐变胶囊 + 高光 + 三角 + 文案）
    const start = makeNode(root, 'BtnStart', S.btnStart.w, S.btnStart.h);
    place(start, S.btnStart);
    const ssh = makeNode(start, 'Shadow', S.btnStart.w, S.btnStart.h);
    ssh.setPosition(0, -6);
    const ssg = ssh.addComponent(Graphics);
    ssg.fillColor = COLORS.orangeDark;
    ssg.roundRect(-S.btnStart.w / 2, -S.btnStart.h / 2, S.btnStart.w, S.btnStart.h, S.btnStart.h / 2);
    ssg.fill();
    addSprite(start, 'Face', RES.ui.artStart, S.btnStart.w, S.btnStart.h);
    const startBtn = start.addComponent(Button);
    startBtn.transition = Button.Transition.SCALE;
    startBtn.zoomScale = 0.94;
    // 贴图已有柔和高光，保留轻微呼吸即可，避免白条扫过遮挡文字。
    addBreathTween(start, { scaleFrom: 1, scaleTo: 1.025, duration: 0.8 });
    start.on(Button.EventType.CLICK, () => {
      audio.playSfx(RES.audio.click);
      if (state.energy <= 0) pages.openOverlay('energy');
      else pages.show('levels');
    }, start);

    // 开始挑战下方的入口组：两按钮同高，间隔 12px，组合宽度与主按钮完全一致。
    addRoundBtnBlock(root, 'BtnSettings', S.btnSettings, {
      glyph: 'gear', iconSize: S.btnSettings.icon?.size ?? 24,
      onClick: () => { audio.playSfx(RES.audio.click); pages.show('settings'); },
    });
    addButtonBlock(root, 'BtnBank', S.btnBank, {
      bg: COLORS.blue, shadow: COLORS.blueDark, text: S.btnBank.text ?? '背包', fontSize: S.btnBank.font ?? 20,
      textColor: COLORS.white, radius: S.btnBank.h / 2,
      onClick: () => {
        audio.playSfx(RES.audio.click);
        pages.openOverlay('backpack');
      },
    });

    const slogan = addLabel(root, 'Slogan', S.slogan.text ?? '', {
      fontSize: S.slogan.font ?? 15, color: hexColor(S.slogan.color ?? '#FFD45A'), width: S.slogan.w, height: S.slogan.h,
      outline: COLORS.brown,
    });
    slogan.overflow = Label.Overflow.NONE;
    place(slogan.node, S.slogan);
  }

  private refresh = (): void => {
    if (this.coinLabel && this.coinLabel.isValid) this.setCoinText?.(formatCount(state.coins));
    if (this.energyLabel && this.energyLabel.isValid) this.refreshEnergy();
  };
}
