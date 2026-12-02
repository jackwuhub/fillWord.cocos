import { _decorator, Component, Node, Label, Button, Graphics, Color, Tween } from 'cc';
const { ccclass } = _decorator;
import { RES, COLORS } from '../../config/GameConfig';
import { SPEC } from '../../config/UISpec';
import {
  addLabel, addSpriteBlock, addSpriteContain, addSprite, makeNode, place, HALF_H, hexColor,
} from '../UIUtil';
import { addPillBlock, addRoundBtnBlock, addStickerBlock, addBreathTween, addSweepHighlight } from '../UIBlocks';
import { showToast } from '../Toast';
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

/** 主页：资源栏 + Logo/横幅 + 主角与梗贴纸 + 开始挑战（不展示技能卡、不设商店） */
@ccclass('HomePage')
export class HomePage extends Component {
  private coinLabel: Label | null = null;
  private energyLabel: Label | null = null;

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
      icon: RES.ui.coin, text: `${state.coins}`, fontSize: S.coinPill.font ?? 17, iconSize: S.coinPill.icon?.size ?? 24,
    });
    this.coinLabel = coin.label;

    const energy = addPillBlock(root, 'EnergyPill', S.energyPill, {
      icon: RES.ui.heart, text: `${state.energy}`, fontSize: S.energyPill.font ?? 17, iconSize: S.energyPill.icon?.size ?? 24,
    });
    this.energyLabel = energy.label;

    // 加体力：真正的正圆（Graphics.circle），白描边在底色之上
    const plus = makeNode(root, 'EnergyAdd', S.energyAdd.w, S.energyAdd.h);
    place(plus, S.energyAdd);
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

    // 右上：设置 / 收藏（收藏一期置灰提示）
    addRoundBtnBlock(root, 'BtnSettings', S.btnSettings, {
      glyph: 'gear', iconSize: S.btnSettings.icon?.size ?? 24, labelText: '设置',
      labelDy: -(Math.min(S.btnSettings.w, S.btnSettings.h) / 2 + 15), labelFont: 17,
      onClick: () => { audio.playSfx(RES.audio.click); pages.show('settings'); },
    });
    addRoundBtnBlock(root, 'BtnBank', S.btnBank, {
      glyph: 'book', iconSize: S.btnBank.icon?.size ?? 24, labelText: '收藏',
      labelDy: -(Math.min(S.btnBank.w, S.btnBank.h) / 2 + 15), labelFont: 17,
      onClick: () => {
        audio.playSfx(RES.audio.click);
        showToast(this.node.parent ?? root, '收藏一期开放中，先来闯关吧');
      },
    });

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
    // 开始钮醒目引导：脉冲缩放 1.0↔1.05（半周期 0.35s）+ 高光斜条每 2.2s 扫过；纯 transform/opacity
    addBreathTween(start, { scaleFrom: 1, scaleTo: 1.05, duration: 0.35 });
    addSweepHighlight(start, { w: S.btnStart.w, h: S.btnStart.h, period: 2.2, radius: S.btnStart.h / 2 });
    start.on(Button.EventType.CLICK, () => {
      audio.playSfx(RES.audio.click);
      if (state.energy <= 0) pages.openOverlay('energy');
      else pages.show('levels');
    }, start);

    const slogan = addLabel(root, 'Slogan', S.slogan.text ?? '', {
      fontSize: S.slogan.font ?? 15, color: COLORS.white, width: S.slogan.w, height: S.slogan.h,
    });
    slogan.overflow = Label.Overflow.NONE;
    place(slogan.node, S.slogan);
  }

  private refresh = (): void => {
    if (this.coinLabel && this.coinLabel.isValid) this.coinLabel.string = `${state.coins}`;
    if (this.energyLabel && this.energyLabel.isValid) this.energyLabel.string = `${state.energy}`;
  };
}
