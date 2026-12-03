import {
  _decorator, Button, Color, Component, HorizontalTextAlignment, Label, Mask, Node,
  ScrollView,
} from 'cc';
const { ccclass } = _decorator;
import { BALANCE, COLORS, RES } from '../../config/GameConfig';
import { QA_STYLE, SPEC } from '../../config/UISpec';
import { bus, EV } from '../../core/EventBus';
import { state, SkillBag } from '../../core/GameState';
import { platform } from '../../platform/PlatformBridge';
import {
  addLabel, addPanelLocal, addSpriteCenterContain, formatCount, hexColor, makeNode,
} from '../UIUtil';
import { addDialogShell, addPillButton, popIn } from '../UIBlocks';
import { pages } from '../PageManager';
import { audio } from '../../core/AudioManager';
import { showToast } from '../Toast';

const S = SPEC.backpack;
type SkillKind = keyof SkillBag;

/** 技能目录按数组动态生成；增项时同步登记技能状态和玩法配置，列表会自动延展并支持滚动。 */
const SKILLS: Array<{
  kind: SkillKind;
  name: string;
  icon: string;
  color: Color;
  description: string;
}> = [
  { kind: 'erase', name: '消字', icon: RES.ui.skillErase, color: COLORS.blue, description: `消除最多 ${BALANCE.eraseCount} 个错误候选字。` },
  { kind: 'fill', name: '填字', icon: RES.ui.skillFill, color: COLORS.orange, description: '自动将一个空格填入正确汉字。' },
  { kind: 'time', name: '加时', icon: RES.ui.skillTime, color: COLORS.purple, description: `立即增加 ${BALANCE.timeAdd} 秒答题时间。` },
];

/** 主页技能背包：可滚动库存列表与独立技能详情弹窗。 */
@ccclass('BackpackDialog')
export class BackpackDialog extends Component {
  private built = false;
  private maskNode: Node | null = null;
  private detailMask: Node | null = null;
  private detailKind: SkillKind = 'erase';
  private adPending = false;
  private coinLabel: Label | null = null;
  private detailCountLabel: Label | null = null;
  private detailAdButton: Node | null = null;
  private countLabels = new Map<SkillKind, Label>();

  onShow(): void {
    if (!this.built) {
      this.build();
      this.built = true;
    }
    this.refreshCoins();
    this.refreshSkills();
    bus.on(EV.COIN_CHANGED, this.refreshCoins, this);
    bus.on(EV.SKILL_CHANGED, this.refreshSkills, this);
    audio.playSfx(RES.audio.popup);
  }

  onHide(): void {
    bus.off(EV.COIN_CHANGED, this.refreshCoins, this);
    bus.off(EV.SKILL_CHANGED, this.refreshSkills, this);
    this.adPending = false;
    this.closeSkillDetail();
  }

  private build(): void {
    const root = this.node;
    for (const child of [...root.children]) { child.removeFromParent(); child.destroy(); }
    this.countLabels.clear();

    const D = S.dialog;
    const shell = addDialogShell(root, 'Backpack', S.mask, D, {
      closable: true,
      close: S.close,
      onClose: () => { audio.playSfx(RES.audio.click); pages.closeOverlay('backpack'); },
    });
    this.maskNode = shell.maskNode;
    popIn(shell.dialogNode);

    const C = (b: { x: number; y: number; w: number; h: number }) => ({
      x: b.x + b.w / 2 - (D.x + D.w / 2),
      y: D.y + D.h / 2 - (b.y + b.h / 2),
      w: b.w, h: b.h,
    });

    this.buildTitle(shell.dialogNode, C(S.title));
    this.buildCoinBalance(shell.dialogNode, C(S.coins));
    const hint = addLabel(shell.dialogNode, 'Hint', S.hint.text ?? '点击技能卡查看详情', {
      fontSize: S.hint.font ?? 14, color: hexColor(S.hint.color ?? '#9A7E63'),
      width: S.hint.w, height: S.hint.h,
    });
    hint.node.setPosition(C(S.hint).x, C(S.hint).y);
    this.buildSkillList(shell.dialogNode, C(S.list));
  }

  private buildTitle(parent: Node, b: { x: number; y: number; w: number; h: number }): void {
    const title = makeNode(parent, 'Title', b.w, b.h);
    title.setPosition(b.x, b.y);
    addPanelLocal(title, 'Bg', 0, 0, b.w, b.h, COLORS.wood, b.h / 2, {
      shadow: COLORS.wood2, shadowOffset: 4, border: COLORS.wood2, borderWidth: 2,
    });
    addLabel(title, 'Text', S.title.text ?? '技能背包', {
      fontSize: S.title.font ?? 25, color: COLORS.cream, width: b.w - 12, height: b.h,
    });
  }

  private buildCoinBalance(parent: Node, b: { x: number; y: number; w: number; h: number }): void {
    const panel = makeNode(parent, 'CoinBalance', b.w, b.h);
    panel.setPosition(b.x, b.y);
    addPanelLocal(panel, 'Bg', 0, 0, b.w, b.h, COLORS.capsule, b.h / 2);
    const iconSize = S.coins.icon?.size ?? 24;
    const iconX = -b.w / 2 + iconSize / 2 + QA_STYLE.backpack.coinIconInset;
    addSpriteCenterContain(panel, 'CoinIcon', RES.ui.coin, iconSize, iconSize).node.setPosition(iconX, 0);
    const textW = b.w - iconSize - S.coins.gap - QA_STYLE.backpack.coinIconInset - QA_STYLE.backpack.coinRightInset;
    this.coinLabel = addLabel(panel, 'CoinValue', '', {
      fontSize: S.coins.font ?? 18, color: COLORS.white, width: textW, height: b.h,
    });
    this.coinLabel.node.setPosition(iconX + iconSize / 2 + S.coins.gap + textW / 2, 0);
  }

  private buildSkillList(parent: Node, b: { x: number; y: number; w: number; h: number }): void {
    const scrollNode = makeNode(parent, 'SkillListScroll', b.w, b.h);
    scrollNode.setPosition(b.x, b.y);
    const scroll = scrollNode.addComponent(ScrollView);
    scroll.vertical = true;
    scroll.horizontal = false;
    scroll.inertia = true;
    scroll.elastic = true;
    scroll.cancelInnerEvents = true;

    const viewport = makeNode(scrollNode, 'SkillListViewport', b.w, b.h);
    viewport.setPosition(0, 0);
    const mask = viewport.addComponent(Mask);
    mask.type = Mask.Type.RECT;

    const row = S.skillRow;
    const gap = row.gap ?? 12;
    const contentHeight = Math.max(b.h, SKILLS.length * row.h + (SKILLS.length + 1) * gap);
    const content = makeNode(viewport, 'SkillListContent', b.w, contentHeight);
    scroll.content = content;
    SKILLS.forEach((skill, index) => {
      const card = makeNode(content, `Skill_${skill.kind}`, row.w, row.h);
      const step = row.h + gap;
      card.setPosition(0, contentHeight / 2 - gap - row.h / 2 - index * step);
      addPanelLocal(card, 'Bg', 0, 0, row.w, row.h, COLORS.white, row.radius ?? 18, {
        border: COLORS.line, borderWidth: 2,
      });
      this.buildSkillRowContents(card, row, skill);
      const button = card.addComponent(Button);
      button.transition = Button.Transition.SCALE;
      button.zoomScale = 0.98;
      card.on(Button.EventType.CLICK, () => {
        audio.playSfx(RES.audio.click);
        this.openSkillDetail(skill.kind);
      }, card);
    });
    this.scheduleOnce(() => {
      if (scroll.isValid) scroll.scrollToTop(0);
    }, 0);
  }

  private buildSkillRowContents(
    card: Node,
    row: { w: number; h: number },
    skill: typeof SKILLS[number],
  ): void {
    const toCenter = (b: { x: number; y: number; w: number; h: number }) => ({
      x: b.x + b.w / 2 - row.w / 2,
      y: row.h / 2 - b.y - b.h / 2,
    });
    const badgeB = S.skillBadge;
    const badge = makeNode(card, 'Badge', badgeB.w, badgeB.h);
    const badgePos = toCenter(badgeB);
    badge.setPosition(badgePos.x, badgePos.y);
    addPanelLocal(badge, 'Bg', 0, 0, badgeB.w, badgeB.h, skill.color, badgeB.radius ?? 16);

    const iconB = S.skillIcon;
    const iconPos = toCenter(iconB);
    addSpriteCenterContain(card, 'SkillIcon', skill.icon, iconB.w, iconB.h)
      .node.setPosition(iconPos.x, iconPos.y);

    const nameB = S.skillName;
    const namePos = toCenter(nameB);
    addLabel(card, 'Name', skill.name, {
      fontSize: nameB.font ?? 18, color: COLORS.ink, width: nameB.w, height: nameB.h,
    }).node.setPosition(namePos.x, namePos.y);

    const countB = S.skillCount;
    const countPos = toCenter(countB);
    const count = addLabel(card, 'Count', '', {
      fontSize: countB.font ?? 15, color: COLORS.ink2, width: countB.w, height: countB.h,
      align: HorizontalTextAlignment.LEFT,
    });
    count.node.setPosition(countPos.x, countPos.y);
    this.countLabels.set(skill.kind, count);

    const arrowB = S.skillArrow;
    const arrowPos = toCenter(arrowB);
    addLabel(card, 'Arrow', arrowB.text ?? '›', {
      fontSize: arrowB.font ?? 30, color: hexColor(arrowB.color ?? '#3E5A86'),
      width: arrowB.w, height: arrowB.h,
    }).node.setPosition(arrowPos.x, arrowPos.y);
  }

  private openSkillDetail(kind: SkillKind): void {
    if (!this.maskNode || !this.maskNode.isValid) return;
    this.closeSkillDetail();
    const skill = SKILLS.find((item) => item.kind === kind);
    if (!skill) return;
    this.detailKind = kind;

    const shell = addDialogShell(this.maskNode, 'SkillDetail', S.detailMask, S.detailDialog, {
      closable: true,
      close: S.detailClose,
      onClose: () => { audio.playSfx(RES.audio.click); this.closeSkillDetail(); },
    });
    this.detailMask = shell.maskNode;
    popIn(shell.dialogNode);

    const D = S.detailDialog;
    const C = (b: { x: number; y: number; w: number; h: number }) => ({
      x: b.x + b.w / 2 - (D.x + D.w / 2),
      y: D.y + D.h / 2 - (b.y + b.h / 2),
      w: b.w, h: b.h,
    });
    this.buildDetailTitle(shell.dialogNode, C(S.detailTitle), skill.name);

    const iconB = C(S.detailIcon);
    addSpriteCenterContain(shell.dialogNode, 'SkillIcon', skill.icon, iconB.w, iconB.h)
      .node.setPosition(iconB.x, iconB.y);

    const descB = C(S.detailDescription);
    const description = addLabel(shell.dialogNode, 'Description', skill.description, {
      fontSize: S.detailDescription.font ?? 16,
      color: hexColor(S.detailDescription.color ?? '#5A3E2B'),
      width: descB.w, height: descB.h,
    });
    description.node.setPosition(descB.x, descB.y);
    description.enableWrapText = true;
    description.lineHeight = (S.detailDescription.font ?? 16) + 6;
    description.overflow = Label.Overflow.CLAMP;

    const countB = C(S.detailCount);
    this.detailCountLabel = addLabel(shell.dialogNode, 'Count', '', {
      fontSize: S.detailCount.font ?? 15,
      color: hexColor(S.detailCount.color ?? '#9A7E63'),
      width: countB.w, height: countB.h,
    });
    this.detailCountLabel.node.setPosition(countB.x, countB.y);

    const exchangeB = C(S.detailExchange);
    const price = BALANCE.skillExchangePrice[kind];
    const exchange = addPillButton(shell.dialogNode, 'Exchange', exchangeB, {
      bg: COLORS.orange, shadow: COLORS.orangeDark,
      onClick: () => this.exchangeSkill(kind),
    });
    addLabel(exchange, 'Text', `金币兑换 ${price}金币`, {
      fontSize: S.detailExchange.font ?? 17, color: COLORS.white,
      width: exchangeB.w - 12, height: exchangeB.h,
    });

    const adB = C(S.detailAd);
    const ad = addPillButton(shell.dialogNode, 'WatchAd', adB, {
      bg: COLORS.purple, shadow: COLORS.purpleDark,
      onClick: () => this.watchAdForSkill(kind),
    });
    this.detailAdButton = ad;
    const adIconSize = S.detailAd.icon?.size ?? 22;
    addSpriteCenterContain(ad, 'AdIcon', RES.ui.ad, adIconSize, adIconSize)
      .node.setPosition(-adB.w / 2 + adIconSize / 2 + 18, 0);
    addLabel(ad, 'Text', S.detailAd.text ?? '看广告获取 +1', {
      fontSize: S.detailAd.font ?? 17, color: COLORS.white,
      width: adB.w - adIconSize - 42, height: adB.h,
    }).node.setPosition(12, 0);
    this.refreshSkills();
  }

  private buildDetailTitle(
    parent: Node,
    b: { x: number; y: number; w: number; h: number },
    name: string,
  ): void {
    const title = makeNode(parent, 'Title', b.w, b.h);
    title.setPosition(b.x, b.y);
    addPanelLocal(title, 'Bg', 0, 0, b.w, b.h, COLORS.wood, b.h / 2, {
      shadow: COLORS.wood2, shadowOffset: 4, border: COLORS.wood2, borderWidth: 2,
    });
    addLabel(title, 'Text', name, {
      fontSize: S.detailTitle.font ?? 23, color: COLORS.cream, width: b.w - 12, height: b.h,
    });
  }

  private closeSkillDetail(): void {
    if (this.detailMask?.isValid) {
      this.detailMask.removeFromParent();
      this.detailMask.destroy();
    }
    this.detailMask = null;
    this.detailCountLabel = null;
    this.detailAdButton = null;
  }

  private refreshCoins = (): void => {
    if (this.coinLabel?.isValid) this.coinLabel.string = `金币：${formatCount(state.coins)}`;
  };

  private refreshSkills = (): void => {
    this.countLabels.forEach((label, kind) => {
      if (label.isValid) label.string = `库存：${state.skills[kind]} 次`;
    });
    if (this.detailCountLabel?.isValid) {
      this.detailCountLabel.string = `当前持有：${state.skills[this.detailKind]} 次`;
    }
  };

  private exchangeSkill(kind: SkillKind): void {
    audio.playSfx(RES.audio.click);
    if (!state.exchangeSkill(kind)) {
      showToast(this.node.parent ?? this.node, '金币不足，暂不能兑换');
      return;
    }
    const skill = SKILLS.find((item) => item.kind === kind)!;
    showToast(this.node.parent ?? this.node, `已兑换 1 次${skill.name}`);
  }

  private watchAdForSkill(kind: SkillKind): void {
    if (this.adPending) return;
    audio.playSfx(RES.audio.click);
    this.adPending = true;
    const button = this.detailAdButton?.getComponent(Button);
    if (button) button.interactable = false;
    platform.showRewardedAd(`backpack-skill-${kind}`, (result) => {
      this.adPending = false;
      if (button?.isValid) button.interactable = true;
      if (result.rewarded) {
        state.addSkill(kind, 1);
        const skill = SKILLS.find((item) => item.kind === kind)!;
        showToast(this.node.parent ?? this.node, `已获得 1 次${skill.name}`);
      } else {
        showToast(this.node.parent ?? this.node, result.reason === 'cancel'
          ? '已取消，未获得技能' : '广告未完成，未获得技能');
      }
    });
  }
}
