import {
  _decorator, BlockInputEvents, Button, Color, Component, Graphics, Label, Mask,
  Node, Sprite, tween, UITransform, UIOpacity, Vec3, assetManager, ImageAsset, SpriteFrame, view,
} from 'cc';
import { BALANCE, COLORS, RES } from '../../config/GameConfig';
import { getLevel, LevelConfig } from '../../config/Levels';
import { SPEC, QA_STYLE } from '../../config/UISpec';
import { audio } from '../../core/AudioManager';
import { state } from '../../core/GameState';
import { platform } from '../../platform/PlatformBridge';
import { pages } from '../PageManager';
import {
  addLabel, addPanel, addPanelLocal, addSprite, addSpriteBlock, addSpriteCenterContain,
  Block, loadSpriteFrame, makeNode, measureTextWidth, place, toLocalBlock, ICON_SIZE, hexColor, formatCount,
  fitSpriteNode,
  HALF_H, wechatMenuCenterY,
} from '../UIUtil';
import {
  addPillBlock, addRoundBtnBlock, addKeyBlock, addTimerBar, addPlank, addButtonBlock,
} from '../UIBlocks';
import { showToast } from '../Toast';

const { ccclass } = _decorator;
const S = SPEC.game;
const COLUMN_COUNT = 4;
const QUESTION_INK = new Color(90, 38, 20);
const GOLD_FRAME = new Color(0xE8, 0xB4, 0x5A);

const SKILLS = [
  { kind: 'erase', block: S.skillErase, card: RES.ui.cardBlue, icon: RES.ui.skillErase, name: '消字', sound: RES.audio.erase, ink: new Color(14, 60, 117) },
  { kind: 'fill', block: S.skillFill, card: RES.ui.cardOrange, icon: RES.ui.skillFill, name: '填字', sound: RES.audio.skillFill, ink: new Color(141, 47, 17) },
  { kind: 'time', block: S.skillTime, card: RES.ui.cardPurple, icon: RES.ui.skillTime, name: '加时', sound: RES.audio.time, ink: new Color(60, 31, 121) },
] as const;

type Skill = typeof SKILLS[number]['kind'];

interface Key {
  char: string;
  erased: boolean;
  selected: boolean;
  shade: Node;
  label: Label;
  button: Button;
}

interface ParsedQuestionHint {
  parts: string[];
  slotAnswerIndices: number[];
}

/** `{}` marks one answer slot. */
function parseQuestionHint(hint: string): ParsedQuestionHint {
  const parts = String(hint ?? '').split('{}').map((part) => part.trim());
  const slotAnswerIndices: number[] = [];
  let answerIndex = 0;
  parts.forEach((part, index) => {
    answerIndex += Array.from(part).length;
    if (index < parts.length - 1) {
      slotAnswerIndices.push(answerIndex);
      answerIndex++;
    }
  });
  return { parts, slotAnswerIndices };
}

function blockNode(parent: Node, name: string, block: Block): Node {
  return place(makeNode(parent, name, block.w, block.h), block);
}

function textIn(parent: Node, name: string, text: string, width: number, height: number, size: number, ink: Color): Label {
  const label = addLabel(parent, name, text, { width, height, fontSize: size, lineHeight: size + 2, color: ink });
  label.enableWrapText = false;
  label.overflow = Label.Overflow.CLAMP;
  return label;
}

@ccclass('GamePage')
export class GamePage extends Component {
  private loadToken = 0;
  private cfg: LevelConfig | null = null;
  private running = false;
  /** 结算幂等标记（I3）：答对/超时/退出只允许结算一次 */
  private settled = false;
  /** 技能补给弹窗打开期间暂停倒计时，关闭后恢复 */
  private paused = false;
  private timeLeft = 0;
  private remainingFraction = 0;
  private keys: Key[] = [];
  private slots: Array<number | null> = [];
  private slotAnswerIndices: number[] = [];
  private questionParts: string[] = [''];
  private slotLabels: Label[] = [];
  private skillCounts = new Map<Skill, Label>();
  private timerSetRatio: ((ratio: number, warn?: boolean) => void) | null = null;
  private timerNum: Label | null = null;
  private timerFocusNodes: Node[] = [];
  private skillFeedbackId = 0;
  private penaltyFeedbackId = 0;
  /** 计时探针（调试采样用，不影响玩法）：整秒边界帧时刻与漂移、tick 请求时刻 */
  tickProbe = { bounds: [] as Array<{ n: number; now: number }>, reqs: [] as number[] };
  private probeT0 = 0;
  /** 上一次已播 tick 的整秒，防止同一秒内重复触发 */
  private lastTickedSecond = -1;

  onShow(data?: unknown): void {
    this.unscheduleAllCallbacks();
    this.running = false;
    this.settled = false;
    this.paused = false;
    const level = (data as { level?: number } | undefined)?.level ?? state.currentLevel;
    // free=true：通关后「下一关」连续闯关，不消耗体力；仅主页/选关开局与失败重试扣 1 点
    const free = (data as { free?: boolean } | undefined)?.free === true;
    const cfg = getLevel(level);
    if (!cfg) { pages.show('levels'); return; }
    this.startRound(level, cfg, !free);
  }

  private startRound(level: number, cfg: LevelConfig, consumeEnergy: boolean): void {
    if (consumeEnergy && !state.consumeEnergy()) { pages.show('levels'); pages.openOverlay('energy'); return; }
    let energyRefunded = false;
    const refundEnergy = (): void => {
      if (!consumeEnergy || energyRefunded) return;
      energyRefunded = true;
      state.addEnergy(1);
    };
    const token = ++this.loadToken;
    state.setCurrentLevel(level);
    this.cfg = cfg;
    this.running = false;
    this.settled = false;
    this.paused = false;
    this.unscheduleAllCallbacks();
    for (const child of [...this.node.children]) { child.removeFromParent(); child.destroy(); }
    const cover = this.makeCloudCover();
    Promise.all([this.loadMeme(cfg.memeImage), this.closeCloud(cover)]).then(([image]) => {
      if (token !== this.loadToken || !this.node.isValid) return;
      this.probeT0 = performance.now(); this.tickProbe = { bounds: [], reqs: [] }; this.lastTickedSecond = -1;
      this.timeLeft = cfg.timeLimit; this.remainingFraction = 0; this.keys = [];
      const questionHint = parseQuestionHint(cfg.hint);
      this.slotAnswerIndices = questionHint.slotAnswerIndices;
      this.questionParts = questionHint.parts;
      this.slots = this.slotAnswerIndices.map(() => null); this.slotLabels = []; this.skillCounts.clear();
      this.build(image);
      cover.setSiblingIndex(this.node.children.length - 1);
      this.openCloud(cover);
      this.running = true;
      audio.playBgm(RES.audio.bgmGame); audio.playSfx(RES.audio.card); audio.warm(RES.audio.tick);
    }).catch((error) => {
      // 即使玩家在请求失败前离开关卡，也要返还本次已扣除的体力。
      refundEnergy();
      if (token !== this.loadToken || !this.node.isValid) return;
      console.error('[game] current level image load failed:', level, error);
      pages.openOverlay('loaderror', {
        message: '本关图片加载失败，已返还 1 点体力。',
        onReturn: () => pages.show('levels'),
      });
    });
  }

  private loadMeme(path: string): Promise<SpriteFrame> {
    if (!path) return Promise.reject(new Error('missing image URL'));
    if (!/^https?:\/\//i.test(path)) return new Promise((resolve, reject) => loadSpriteFrame(path, (err, sf) => err || !sf ? reject(err ?? new Error('empty image')) : resolve(sf)));
    const ext = /\.(jpe?g|webp|png)(?:[?#]|$)/i.exec(path)?.[1];
    return new Promise((resolve, reject) => {
      let settled = false;
      const timeout = setTimeout(() => {
        if (settled) return;
        settled = true;
        reject(new Error('image request timed out'));
      }, 20000);
      assetManager.loadRemote<ImageAsset>(path, { ext: ext ? `.${ext}` : '.png' }, (err, img) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        if (err || !img) reject(err ?? new Error('empty image'));
        else resolve(SpriteFrame.createWithImage(img));
      });
    });
  }

  private makeCloudCover(): Node {
    const cover = new Node('CloudCover'); cover.parent = this.node;
    const visible = view.getVisibleSize();
    const width = Math.max(390, visible.width + 80);
    const height = Math.max(900, visible.height + 80);
    const sky = new Node('CloudSky'); sky.parent = cover;
    sky.addComponent(UITransform).setContentSize(width, height);
    const skyGraphics = sky.addComponent(Graphics);
    skyGraphics.fillColor = new Color(170, 222, 248, 255);
    skyGraphics.fillRect(-width / 2, -height / 2, width, height);
    for (const side of [-1, 1]) {
      const n = new Node(side < 0 ? 'LeftCloud' : 'RightCloud'); n.parent = cover; n.setPosition(side * width * 0.75, 0);
      n.addComponent(UITransform).setContentSize(width * 0.5, height);
      const g = n.addComponent(Graphics); g.fillColor = new Color(255, 250, 237, 255);
      g.fillRect(-width * 0.25, -height / 2, width * 0.5, height);
      for (let y = -height / 2 + 55; y <= height / 2; y += 125) {
        g.circle(side < 0 ? width * 0.25 : -width * 0.25, y, 82); g.fill();
        g.circle(side < 0 ? width * 0.25 - 55 : -width * 0.25 + 55, y + 38, 58); g.fill();
      }
    }
    const loading = addLabel(cover, 'CloudLoading', '正在穿过云层…', {
      fontSize: 20, lineHeight: 25, color: new Color(71, 105, 128), width: Math.min(280, width - 48), height: 36,
    });
    loading.node.setPosition(0, 0);
    return cover;
  }

  private closeCloud(cover: Node): Promise<void> {
    const target = view.getVisibleSize().width + 80;
    return Promise.all([-1, 1].map((side) => new Promise<void>((resolve) => {
      const cloud = cover.getChildByName(side < 0 ? 'LeftCloud' : 'RightCloud');
      if (!cloud) { resolve(); return; }
      tween(cloud).to(0.32, { position: new Vec3(side * target * 0.25, 0, 0) }, { easing: 'sineInOut' }).call(() => resolve()).start();
    }))).then(() => undefined);
  }

  private openCloud(cover: Node): void {
    const distance = Math.max(430, view.getVisibleSize().width * 1.2);
    tween(cover.getChildByName('LeftCloud')!).to(0.55, { position: new Vec3(-distance, 0, 0) }, { easing: 'sineInOut' }).start();
    tween(cover.getChildByName('RightCloud')!).to(0.55, { position: new Vec3(distance, 0, 0) }, { easing: 'sineInOut' }).call(() => cover.destroy()).start();
  }

  onHide(): void {
    this.loadToken++;
    this.running = false;
    this.settled = false;
    this.paused = false;
    this.unscheduleAllCallbacks();
    this.cfg = null;
  }

  update(dt: number): void {
    if (!this.running || this.settled || this.paused) return;
    this.remainingFraction += dt;
    const seconds = Math.floor(this.remainingFraction);
    if (!seconds) return;
    this.remainingFraction -= seconds;
    const before = this.timeLeft;
    this.timeLeft = Math.max(0, this.timeLeft - seconds);
    this.drawTimer();
    if (this.tickProbe) {
      const now = performance.now();
      if (this.timeLeft !== before) {
        this.tickProbe.bounds.push({ n: this.timeLeft, now });
      }
    }
    if (!this.timeLeft) {
      this.settleTimeout();
    } else if (this.timeLeft <= BALANCE.warnSeconds) {
      // 仅在进入新的整秒时触发，同一秒内不重复播
      if (this.timeLeft !== this.lastTickedSecond) {
        this.lastTickedSecond = this.timeLeft;
        if (this.tickProbe) this.tickProbe.reqs.push(performance.now());
        audio.playSfx(RES.audio.tick);
        platform.vibrate(state.settings.vibrate);
      }
    }
  }

  private build(memeImage: SpriteFrame): void {
    const root = this.node;
    addSpriteBlock(root, 'Bg', S.bg, 'ui/' + (S.bg.asset ?? 'bg-game'));

    const back = addRoundBtnBlock(root, 'BtnBack', S.btnBack, {
      glyph: 'arrowLeft', iconSize: S.btnBack.icon?.size ?? 28,
      onClick: () => this.confirmQuit(),
    });

    const sign = this.buildSign();
    const coin = addPillBlock(root, 'CoinPill', S.coinPill, {
      icon: RES.ui.coin, text: formatCount(state.coins),
      fontSize: S.coinPill.font ?? 16, iconSize: S.coinPill.icon?.size ?? 24,
    });
    const energy = addPillBlock(root, 'EnergyPill', S.energyPill, {
      icon: RES.ui.heart, text: String(state.energy),
      fontSize: S.energyPill.font ?? 16, iconSize: S.energyPill.icon?.size ?? 24,
    });
    const menuCenterY = wechatMenuCenterY();
    if (menuCenterY !== null) {
      const y = HALF_H - menuCenterY;
      back.setPosition(back.position.x, y, back.position.z);
      sign.setPosition(sign.position.x, y, sign.position.z);
      const signBottomY = y - this.visualHeight(sign) / 2;
      const resourceHeight = Math.max(this.visualHeight(coin.node), this.visualHeight(energy.node));
      const resourceY = signBottomY - QA_STYLE.runtimeLayout.headerResourceGap - resourceHeight / 2;
      coin.node.setPosition(coin.node.position.x, resourceY, coin.node.position.z);
      energy.node.setPosition(energy.node.position.x, resourceY, energy.node.position.z);
    }

    // 计时行：秒表图标 + 进度条 + 秒数胶囊
    const timerIcon = addSpriteCenterContain(root, 'TimerIcon', RES.ui.timer, S.timerIcon.w, S.timerIcon.h);
    place(timerIcon.node, S.timerIcon);
    const timer = addTimerBar(root, 'TimerBar', S.timerBar);
    this.timerSetRatio = timer.setRatio;
    const numPanel = addPanel(root, 'TimerNum', S.timerNum, COLORS.capsule, S.timerNum.h / 2);
    this.timerNum = addLabel(numPanel, 'Text', '', {
      fontSize: S.timerNum.font ?? 16, color: COLORS.white, width: S.timerNum.w, height: S.timerNum.h,
    });
    const timerNodes = [timerIcon.node, timer.node, numPanel];
    this.timerFocusNodes = timerNodes;
    if (menuCenterY !== null) {
      const pillBottomY = Math.min(
        coin.node.position.y - this.visualHeight(coin.node) / 2,
        energy.node.position.y - this.visualHeight(energy.node) / 2,
      );
      const rowHeight = Math.max(...timerNodes.map((node) => this.visualHeight(node)));
      const rowCenterY = pillBottomY - QA_STYLE.game.resourceTimerGap - rowHeight / 2;
      timerNodes.forEach((node) => node.setPosition(node.position.x, rowCenterY, node.position.z));
    }
    this.drawTimer();

    const memeFrame = this.buildMeme(memeImage);
    const question = this.buildQuestion();
    this.layoutMemeBetween(memeFrame, question, timerNodes);
    this.buildKeys();
    this.buildSkills();
  }

  private visualHeight(node: Node): number {
    return (node.getComponent(UITransform)?.contentSize.height ?? 0) * Math.abs(node.scale.y);
  }

  /** 运行时按实际安全区和微信菜单位置，把梗图居中放进计时行与题干之间。 */
  private layoutMemeBetween(frame: Node, question: Node, timerNodes: Node[]): void {
    const timerBottomY = Math.min(...timerNodes.map((node) => node.position.y - this.visualHeight(node) / 2));
    const questionTopY = question.position.y + this.visualHeight(question) / 2;
    const available = Math.max(0, timerBottomY - questionTopY);
    const originalScale = frame.scale.clone();
    const originalHeight = this.visualHeight(frame);
    const fitHeight = Math.max(0, available - QA_STYLE.game.memeGap * 2);
    const factor = originalHeight > 0 ? Math.min(1, fitHeight / originalHeight) : 1;
    frame.setScale(originalScale.x * factor, originalScale.y * factor, originalScale.z);
    frame.setPosition(frame.position.x, (timerBottomY + questionTopY) / 2, frame.position.z);
  }

  /**
   * 顶部木牌：木纹底 + 「第」美术字 + 动态关号 + 「关」美术字。
   * 逐位按统一可见高度等比缩放（宽度取源图实测宽高比，不 contain 进固定方框），
   * 整组实测宽水平居中；位数多导致超宽时整组等比缩小到木牌内宽，兼容 1~4 位。
   */
  private buildSign(): Node {
    const sign = addPlank(this.node, 'Sign', S.sign, '', { font: S.sign.font ?? 40 });
    const level = String(this.cfg!.level);
    const artH = S.sign.h - 20;
    const gap = 6;
    const innerW = S.sign.w - 24;

    const parts: Array<{ name: string; res: string }> = [{ name: 'Di', res: RES.ui.artDi }];
    Array.from(level).forEach((ch, i) => {
      const num = RES.ui.artNums[Number(ch)];
      if (num) parts.push({ name: 'Num' + i, res: num });
    });
    parts.push({ name: 'Guan', res: RES.ui.artGuan });

    const slots = parts.map((p) => {
      const sprite = addSprite(sign, p.name, '', 0, 0);
      return { sprite, res: p.res, w: 0, h: artH };
    });

    const relayout = (): void => {
      if (!sign.isValid) return;
      // 先按统一高度 artH 实测各部件自然宽（源图宽高比不一，不能套固定方框宽）
      let naturalW = 0;
      slots.forEach((n, idx) => {
        const sf = n.sprite.spriteFrame;
        let sw = 0, sh = 0;
        if (sf) {
          const r = sf.rect;
          sw = r.width || sf.originalSize.width;
          sh = r.height || sf.originalSize.height;
        }
        if (sw && sh) {
          n.w = (sw / sh) * artH;
          n.h = artH;
        } else {
          n.w = artH * 0.72;
          n.h = artH;
        }
        naturalW += n.w + (idx > 0 ? gap : 0);
      });
      // 位数多超宽：整组等比缩小（组内各位高度仍保持一致）
      const fit = Math.min(1, innerW / naturalW);
      let x = (-naturalW * fit) / 2;
      slots.forEach((n, idx) => {
        if (idx > 0) x += gap * fit;
        const w = n.w * fit;
        const h = n.h * fit;
        n.sprite.node.setPosition(x + w / 2, 0);
        n.sprite.node.getComponent(UITransform)!.setContentSize(w, h);
        x += w;
      });
    };

    let pending = slots.length;
    slots.forEach((n) => {
      loadSpriteFrame(n.res, (err, sf) => {
        if (!err && sf && n.sprite.node.isValid) n.sprite.spriteFrame = sf;
        pending -= 1;
        if (pending <= 0) relayout();
      });
    });
    relayout();
    return sign;
  }

  /** 正方形梗图画框：金色圆角边框 + 模板遮罩内嵌梗图 */
  private buildMeme(image: SpriteFrame): Node {
    const frame = blockNode(this.node, 'MemeFrame', S.memeFrame);
    const fb = S.memeFrame;
    addPanelLocal(frame, 'FrameShadow', 0, 0, fb.w, fb.h, new Color(0xAC, 0x74, 0x2A), fb.radius ?? 22,
      { shadow: new Color(80, 50, 18, 70), shadowOffset: 4 });
    addPanelLocal(frame, 'FrameBg', 0, 0, fb.w, fb.h, GOLD_FRAME, fb.radius ?? 22,
      { border: new Color(255, 241, 172), borderWidth: 2 });
    const bevel = fb.w * 0.018;
    addPanelLocal(frame, 'FrameBevel', bevel, bevel, fb.w - bevel * 2, fb.h - bevel * 2, GOLD_FRAME, Math.max(0, (fb.radius ?? 22) - bevel),
      { border: new Color(0xAC, 0x74, 0x2A), borderWidth: 1 });
    const c = S.memeContent;
    const photo = makeNode(frame, 'Meme', c.w, c.h);
    photo.setPosition(
      c.x + c.w / 2 - (S.memeFrame.x + S.memeFrame.w / 2),
      (S.memeFrame.y + S.memeFrame.h / 2) - (c.y + c.h / 2),
    );
    const mask = photo.addComponent(Mask);
    mask.type = Mask.Type.GRAPHICS_STENCIL;
    const shape = photo.getComponent(Graphics)!;
    shape.clear();
    shape.fillColor = COLORS.white;
    shape.roundRect(-c.w / 2, -c.h / 2, c.w, c.h, c.radius ?? 16);
    shape.fill();
    const ill = addSprite(photo, 'Illustration', '', c.w, c.h);
    ill.spriteFrame = image;
    fitSpriteNode(ill, c.w, c.h);
    return frame;
  }

  private drawTimer(): void {
    if (!this.cfg || !this.timerNum) return;
    const ratio = Math.min(1, this.timeLeft / this.cfg.timeLimit);
    const warn = this.timeLeft <= BALANCE.warnSeconds;
    if (this.timerSetRatio) this.timerSetRatio(ratio, warn);
    this.timerNum.color = warn ? COLORS.red : COLORS.white;
    this.timerNum.string = String(this.timeLeft).padStart(2, '0') + '秒';
  }

  /** 题目胶囊：文案与空格槽按引擎实测宽度整组水平居中（L1），禁止字符数估宽 */
  private buildQuestion(): Node {
    const b = S.questionPill;
    const pill = blockNode(this.node, 'QuestionPill', b);
    addPanelLocal(pill, 'Bg', 0, 0, b.w, b.h, COLORS.cream2, b.radius ?? 20);

    const parts = this.questionParts;
    let font: number = b.font ?? 31;
    const available = b.w - QA_STYLE.game.questionInset * 2;
    let laid = this.layoutQuestion(pill, parts, font, available);
    // 超宽则按比例缩字号后重排，直至放得下或到达最小字号
    while (!laid.ok && font > QA_STYLE.game.minQuestionFont) {
      font = Math.max(QA_STYLE.game.minQuestionFont, font - 2);
      laid = this.layoutQuestion(pill, parts, font, available);
    }
    // 题库后续若加入更长提示，最后仍把整组缩到胶囊内，不能留下空题干。
    if (!laid.ok) this.layoutQuestion(pill, parts, font, available, true);
    return pill;
  }

  private layoutQuestion(
    pill: Node, parts: string[], font: number, maxW: number, forceFit = false,
  ): { ok: boolean; groupW: number } {
    // 清掉上一轮排布的片段与槽位
    for (const child of [...pill.children]) {
      if (child.name === 'QuestionContent') {
        child.removeFromParent();
        child.destroy();
      }
    }
    this.slotLabels = [];

    const slotW = S.slot.w;
    const gap = QA_STYLE.game.questionPartGap;
    const segWidths = parts.map((p) => (p ? Math.ceil(measureTextWidth(pill, p, font, true)) + QA_STYLE.game.segmentPad : 0));
    const groupW = segWidths.reduce((n, w) => n + w, 0) + this.slots.length * slotW
      + Math.max(0, parts.length - 1) * gap * 2;
    if (groupW > maxW && !forceFit) return { ok: false, groupW };

    const content = makeNode(pill, 'QuestionContent', S.questionPill.w, S.questionPill.h);
    const fit = Math.min(1, maxW / groupW);
    content.setScale(fit, fit, 1);

    let x = -groupW / 2;
    parts.forEach((part, i) => {
      const w = segWidths[i];
      if (part) {
        const segment = textIn(content, 'Segment' + i, part, w, S.questionPill.h, font, hexColor(QA_STYLE.typography.questionInk));
        segment.enableOutline = false;
        segment.node.setPosition(x + w / 2, 0);
      }
      x += w;
      if (i >= this.slots.length) return;
      x += gap;
      const slot = makeNode(content, 'Slot' + i, S.slot.w, S.slot.h);
      slot.setPosition(x + slotW / 2, 0);
      addSprite(slot, 'Face', 'ui/icon-game-slot', S.slot.w, S.slot.h);
      const char = textIn(slot, 'Char', '?', S.slot.w, S.slot.h, Math.min(29, S.slot.h - 4), COLORS.white);
      char.node.setPosition(0, 0);
      this.slotLabels.push(char);
      const btn = slot.addComponent(Button);
      btn.transition = Button.Transition.SCALE;
      slot.on(Button.EventType.CLICK, () => this.withdrawSlot(i), slot);
      x += slotW + gap;
    });
    return { ok: true, groupW };
  }

  private buildKeys(): void {
    const order = this.cfg!.candidates.slice();
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    const grid = S.keyGrid;
    const { w, h, font, radius } = S.key;
    const dx = (grid.w - w) / (COLUMN_COUNT - 1);
    const dy = (grid.h - h) / (Math.ceil(order.length / COLUMN_COUNT) - 1);
    order.forEach((char, i) => {
      const b: Block = {
        x: grid.x + (i % COLUMN_COUNT) * dx, y: grid.y + Math.floor(i / COLUMN_COUNT) * dy, w, h,
      };
      const { node, label } = addKeyBlock(this.node, 'Key' + i, b, char, () => this.pickKey(i));
      label.fontSize = font;
      label.lineHeight = font + 2;
      label.color = hexColor(S.key.color ?? '#1D3550');
      label.enableOutline = false;
      const shade = addPanelLocal(node, 'Used', 1.5, 1.5, w - 3, h - 3,
        new Color(70, 79, 91, 108), radius);
      shade.active = false;
      const action = node.getComponent(Button)!;
      this.keys.push({ char, label, shade, button: action, selected: false, erased: false });
    });
  }

  private buildSkills(): void {
    SKILLS.forEach((skill) => {
      const node = blockNode(this.node, 'Skill_' + skill.kind, skill.block);
      // 卡片底板：纯渐变圆角面板（九宫格，不含图标）；图标/名称/数量胶囊由 live 层渲染
      const face = addSprite(node, 'Card', skill.card, skill.block.w, skill.block.h);
      face.type = Sprite.Type.SLICED;
      // 图标：40 尺寸档，contain 居中（L2）
      addSpriteCenterContain(node, 'Icon', skill.icon, ICON_SIZE.skill, ICON_SIZE.skill)
        .node.setPosition(S.skillIcon.x + S.skillIcon.w / 2 - skill.block.w / 2,
          skill.block.h / 2 - (S.skillIcon.y + S.skillIcon.h / 2));
      // 2 字名称，白色粗体居中
      const name = addLabel(node, 'Name', skill.name, {
        fontSize: S.skillName.font ?? 18, color: COLORS.white,
        width: S.skillName.w, height: S.skillName.h,
      });
      name.node.setPosition(S.skillName.x + S.skillName.w / 2 - skill.block.w / 2,
        skill.block.h / 2 - (S.skillName.y + S.skillName.h / 2));
      // 数量胶囊：白色半透明底 + ×N
      const pill = addPanelLocal(node, 'CountPill', S.skillCount.x, S.skillCount.y,
        S.skillCount.w, S.skillCount.h, new Color(255, 255, 255, 220), S.skillCount.h / 2);
      const count = addLabel(pill, 'Count', '×' + state.skills[skill.kind], {
        fontSize: S.skillCount.font ?? 16, color: skill.ink, width: S.skillCount.w, height: S.skillCount.h,
      });
      this.skillCounts.set(skill.kind, count);
      const btn = node.addComponent(Button);
      btn.transition = Button.Transition.SCALE;
      btn.zoomScale = 0.94;
      node.on(Button.EventType.CLICK, () => this.useSkill(skill.kind), node);
    });
  }

  private refreshKey(index: number): void {
    const key = this.keys[index];
    // 已填入的字仍保持原样；同一个候选字可重复填入答案中的多个相同字位。
    key.shade.active = key.erased;
    key.label.node.active = !key.erased;
    key.button.interactable = !key.erased;
  }

  private fillSlot(slot: number, keyIndex: number): void {
    const previous = this.slots[slot];
    if (previous !== null) {
      if (!this.slots.some((index, i) => i !== slot && index === previous)) this.keys[previous].selected = false;
      this.refreshKey(previous);
    }
    this.slots[slot] = keyIndex;
    this.keys[keyIndex].selected = true;
    this.refreshKey(keyIndex);
    this.slotLabels[slot].string = this.keys[keyIndex].char;
    this.slotLabels[slot].color = COLORS.white;
  }

  private pickKey(index: number): void {
    const key = this.keys[index];
    if (!this.running || this.settled || !key || key.erased) return;
    const slot = this.slots.indexOf(null);
    if (slot < 0) return;
    this.fillSlot(slot, index);
    audio.playSfx(RES.audio.fill);
    this.judge();
  }

  private withdrawSlot(slot: number): void {
    const index = this.slots[slot];
    if (!this.running || this.settled || index == null) return;
    this.slots[slot] = null;
    if (!this.slots.some((other) => other === index)) this.keys[index].selected = false;
    this.refreshKey(index);
    this.slotLabels[slot].string = '?';
    this.slotLabels[slot].color = COLORS.white;
    audio.playSfx(RES.audio.undo);
  }

  /** 答对结算：settled 保护，发奖/解锁/开窗只执行一次（I3） */
  private judge(): void {
    if (this.settled) return;
    if (!this.running || this.slots.some((i) => i === null)) return;
    const answerChars = Array.from(this.cfg!.answer);
    this.slots.forEach((keyIndex, slotIndex) => {
      answerChars[this.slotAnswerIndices[slotIndex]] = this.keys[keyIndex!].char;
    });
    const answer = answerChars.join('');
    if (answer === this.cfg!.answer) {
      this.settled = true;
      this.running = false;
      const { level, reward } = this.cfg!;
      const firstClear = state.isFirstClear(level);
      state.completeLevel(level);
      // 重复通关不刷金币：仅首通发奖
      if (firstClear) state.addCoins(reward);
      audio.playSfx(RES.audio.correct);
      this.scheduleOnce(() => {
        if (this.node.isValid) pages.openOverlay('win', { reward, firstClear });
      }, 0.4);
      return;
    }
    audio.playSfx(RES.audio.wrong);
    this.timeLeft = Math.max(0, this.timeLeft - BALANCE.wrongAnswerPenalty);
    this.drawTimer();
    this.showWrongPenalty();
    for (const label of this.slotLabels) {
      label.color = new Color(124, 12, 11);
      tween(label.node).to(0.055, { position: new Vec3(-3, 0, 0) })
        .to(0.08, { position: new Vec3(3, 0, 0) }).to(0.055, { position: Vec3.ZERO }).start();
    }
    if (this.timeLeft <= 0) this.settleTimeout();
  }

  /** 扣时反馈：在计时条上方显示红色 -10s 并向上淡出。 */
  private showWrongPenalty(): void {
    const block = S.wrongPenalty;
    const label = addLabel(this.node, `WrongPenalty${++this.penaltyFeedbackId}`, '-10s', {
      width: block.w, height: block.h, fontSize: block.font ?? 16,
      color: hexColor(block.color ?? '#FF5A5A'), lineHeight: (block.font ?? 16) + 2,
    });
    place(label.node, block);
    const opacity = label.node.addComponent(UIOpacity);
    const current = label.node.position;
    const target = new Vec3(current.x, current.y + 16, current.z);
    tween(label.node).to(0.7, { position: target }, { easing: 'sineOut' })
      .call(() => label.node.isValid && label.node.destroy()).start();
    tween(opacity).to(0.7, { opacity: 0 }, { easing: 'sineIn' }).start();
  }

  /** 超时结算：同样受 settled 保护，只进一次 fail 弹窗 */
  private settleTimeout(): void {
    if (this.settled) return;
    this.settled = true;
    this.running = false;
    audio.playSfx(RES.audio.fail);
    pages.openOverlay('fail');
  }

  private useSkill(kind: Skill): void {
    if (!this.running || this.settled || !this.cfg) return;
    const answer = Array.from(this.cfg.answer);
    const candidates = this.keys.map((key, index) => ({ key, index }));
    const wrong = candidates.filter(({ key }) => !key.erased && !key.selected && !answer.includes(key.char));
    const slot = this.slots.findIndex((index) => index === null);
    const match = candidates.find(({ key }) => slot >= 0 && !key.erased && key.char === answer[this.slotAnswerIndices[slot]]);
    if ((kind === 'fill' && !match) || (kind === 'erase' && !wrong.length)) return;
    if (!state.useSkill(kind)) {
      // 技能用尽：暂停倒计时，打开「看广告补技能」弹窗
      this.paused = true;
      audio.playSfx(RES.audio.wrong);
      pages.openOverlay('skillad', { kind });
      return;
    }

    audio.playSfx(SKILLS.find((skill) => skill.kind === kind)!.sound);
    this.skillCounts.get(kind)!.string = '×' + state.skills[kind];
    if (kind === 'fill') {
      this.showFillSkillFeedback(slot, match!.index);
    } else if (kind === 'erase') {
      this.showEraseSkillFeedback(wrong.slice(0, BALANCE.eraseCount).map(({ index }) => index));
    } else {
      this.timeLeft += BALANCE.timeAdd;
      this.drawTimer();
      this.showTimeSkillFeedback();
    }
  }

  /** 消字卡：同时聚焦全部错误字，多张迷你蓝卡同步飞出并一起撞击。 */
  private showEraseSkillFeedback(indices: number[]): void {
    const fx = QA_STYLE.game.eraseSkillFeedback;
    if (!fx || this.paused || this.settled || !indices.length) return;
    const focus = this.createSkillFocusLayer('EraseSkill', fx.dim);
    const source = this.node.getChildByName('Skill_erase')?.position.clone() ?? Vec3.ZERO.clone();
    const targets = indices.filter((index) => !!this.keys[index]).map((index) => ({
      index,
      key: this.keys[index],
      focus: this.createSkillFocusKey(focus.layer, index, fx.highlightPadding, fx.highlightColor),
    }));
    if (!targets.length) { this.finishSkillFocusLayer(focus); return; }

    for (const { focus: target } of targets) {
      target.setScale(0.86, 0.86, 1);
      tween(target).to(fx.focusInDuration, { scale: Vec3.ONE }, { easing: 'backOut' }).start();
    }

    // 先让全部目标一起亮起，再从技能卡位置同时发出一张卡命中一个目标。
    tween(this.node).delay(fx.focusInDuration).call(() => {
      if (!this.node.isValid || focus.id !== this.skillFeedbackId) return;
      let impacted = 0;
      const finishImpact = (): void => {
        impacted++;
        if (impacted !== targets.length) return;
        for (const { index } of targets) {
          const key = this.keys[index];
          if (!key) continue;
          key.erased = true;
          this.refreshKey(index);
        }
        this.finishSkillFocusLayer(focus);
      };

      for (const { index, key, focus: target } of targets) {
        const card = this.createMiniSkillCard(focus.layer, 'erase', fx.cardWidth, fx.cardHeight,
          fx.cardIconSize, fx.cardIconY, fx.cardNameFont, fx.cardNameY);
        card.setPosition(source);
        card.setScale(0.62, 0.62, 1);
        const end = key.button.node.position.clone();
        const flightArc = fx.cardArcHeight + (index % 2 === 0 ? 0 : 12);
        const rotation = fx.cardRotation * (index % 2 === 0 ? 1 : -1);
        this.flySkillNode(card, source, end, fx.cardFlightDuration, flightArc,
          rotation, fx.cardArrivalScale, 0.62, () => {
            tween(card).to(fx.impactDuration, {
              scale: new Vec3(fx.cardArrivalScale * 1.15, fx.cardArrivalScale * 0.72, 1),
            }, { easing: 'backIn' }).start();
            tween(target).to(fx.impactDuration, {
              scale: new Vec3(0.08, 0.08, 1), angle: -14,
            }, { easing: 'backIn' }).call(() => {
              if (card.isValid) card.destroy();
              if (target.isValid) target.destroy();
              finishImpact();
            }).start();
          });
      }
    }).start();
  }

  /** 填字卡：突出候选字与空格，字形沿弧线飞入后再提交答案。 */
  private showFillSkillFeedback(slot: number, keyIndex: number): void {
    const fx = QA_STYLE.game.fillSkillFeedback;
    if (!fx || this.paused || this.settled) return;
    const key = this.keys[keyIndex];
    const slotLabel = this.slotLabels[slot];
    if (!key || !slotLabel) return;

    const focus = this.createSkillFocusLayer('FillSkill', fx.dim);
    const source = key.button.node.position.clone();
    const slotNode = slotLabel.node.parent!;
    const slotWorld = slotNode.worldPosition.clone();
    const target = this.node.inverseTransformPoint(new Vec3(), slotWorld);
    const sourceTile = this.createSkillFocusKey(focus.layer, keyIndex, fx.highlightPadding, fx.highlightColor);
    const slotSize = slotNode.getComponent(UITransform)!.contentSize;
    const slotFocus = this.createSkillFocusRect(focus.layer, 'FocusSlot', target,
      slotSize.width + fx.highlightPadding * 2, slotSize.height + fx.highlightPadding * 2,
      fx.highlightColor, 12);
    slotFocus.setScale(0.86, 0.86, 1);
    tween(slotFocus).to(fx.focusInDuration, { scale: new Vec3(1.08, 1.08, 1) }, { easing: 'backOut' })
      .to(fx.settleDuration, { scale: Vec3.ONE }, { easing: 'sineOut' }).start();

    const glyph = makeNode(focus.layer, 'FlyingAnswerGlyph', 48, 52);
    glyph.setPosition(source);
    addPanelLocal(glyph, 'Glow', 0, 0, 48, 52, new Color(255, 245, 211, 255), 14,
      { shadow: new Color(133, 89, 32, 150), shadowOffset: 3,
        border: hexColor(fx.highlightColor), borderWidth: 2.5 });
    addLabel(glyph, 'Character', key.char, {
      fontSize: S.key.font ?? 32, lineHeight: (S.key.font ?? 32) + 2,
      color: hexColor(S.key.color ?? '#1D3550'), width: 44, height: 50,
    }).node.setPosition(0, 0);
    glyph.setScale(0.9, 0.9, 1);

    sourceTile.setScale(0.9, 0.9, 1);
    tween(sourceTile).to(fx.focusInDuration, { scale: Vec3.ONE }, { easing: 'backOut' })
      .call(() => this.flySkillNode(glyph, source, target, fx.flightDuration, fx.arcHeight, 0,
        fx.arrivalScale, 0.9, () => {
          if (glyph.isValid) glyph.destroy();
          this.finishSkillFocusLayer(focus, () => {
            this.fillSlot(slot, keyIndex);
            this.judge();
          });
        })).start();
  }

  /** 创建遮罩和动画层；层内坐标与游戏页面同原点，便于对准候选字/空格。 */
  private createSkillFocusLayer(name: string, dimColor: string): { id: number; dim: Node; layer: Node } {
    this.paused = true;
    const id = ++this.skillFeedbackId;
    const visible = view.getVisibleSize();
    const dim = makeNode(this.node, `${name}Dim${id}`, visible.width + 40, visible.height + 40);
    dim.setPosition(0, 0);
    dim.addComponent(BlockInputEvents);
    const graphics = dim.addComponent(Graphics);
    graphics.fillColor = hexColor(dimColor);
    graphics.fillRect(-visible.width / 2 - 20, -visible.height / 2 - 20,
      visible.width + 40, visible.height + 40);

    const layer = new Node(`${name}Animation${id}`);
    layer.parent = this.node;
    layer.addComponent(UITransform).setContentSize(visible.width, visible.height);
    layer.addComponent(BlockInputEvents);
    return { id, dim, layer };
  }

  private finishSkillFocusLayer(
    focus: { id: number; dim: Node; layer: Node }, afterCleanup?: () => void,
  ): void {
    if (focus.layer.isValid) focus.layer.destroy();
    if (focus.dim.isValid) focus.dim.destroy();
    if (!this.node.isValid || focus.id !== this.skillFeedbackId || this.settled) return;
    this.paused = false;
    afterCleanup?.();
  }

  /** 用原候选字的尺寸和字形创建亮色副本，供遮罩之上逐个聚焦。 */
  private createSkillFocusKey(parent: Node, index: number, padding: number, color: string): Node {
    const key = this.keys[index];
    const width = S.key.w + padding * 2;
    const height = S.key.h + padding * 2;
    const tile = makeNode(parent, `FocusKey${index}`, width, height);
    tile.setPosition(key.button.node.position);
    addPanelLocal(tile, 'Face', 0, 0, width, height, COLORS.white, S.key.radius ?? 16,
      { shadow: new Color(128, 101, 48, 210), shadowOffset: 4,
        border: hexColor(color), borderWidth: 3 });
    addLabel(tile, 'Character', key.char, {
      fontSize: S.key.font ?? 32, lineHeight: (S.key.font ?? 32) + 2,
      color: hexColor(S.key.color ?? '#1D3550'), width: width - 6, height,
    }).node.setPosition(0, 0);
    return tile;
  }

  private createSkillFocusRect(
    parent: Node, name: string, position: Vec3, width: number, height: number, color: string, radius: number,
  ): Node {
    const rect = makeNode(parent, name, width, height);
    rect.setPosition(position);
    addPanelLocal(rect, 'Face', 0, 0, width, height, new Color(255, 245, 211, 245), radius,
      { shadow: new Color(128, 101, 48, 190), shadowOffset: 3,
        border: hexColor(color), borderWidth: 3 });
    return rect;
  }

  private createMiniSkillCard(
    parent: Node, kind: 'erase' | 'fill', width: number, height: number,
    iconSize: number, iconY: number, nameFont: number, nameY: number,
  ): Node {
    const skill = SKILLS.find((item) => item.kind === kind)!;
    const card = makeNode(parent, `MiniSkillCard_${kind}`, width, height);
    const face = addSprite(card, 'Face', skill.card, width, height);
    face.type = Sprite.Type.SLICED;
    addSpriteCenterContain(card, 'Icon', skill.icon, iconSize, iconSize).node.setPosition(0, iconY);
    addLabel(card, 'Name', skill.name, {
      fontSize: nameFont, lineHeight: nameFont + 2, color: COLORS.white,
      width: width - 4, height: 13,
    }).node.setPosition(0, nameY);
    return card;
  }

  /** 页面局部二次贝塞尔轨迹，用于卡片撞字与字形填槽。 */
  private flySkillNode(
    node: Node, start: Vec3, end: Vec3, duration: number, arcHeight: number,
    rotation: number, arrivalScale: number, startScale: number, onComplete: () => void,
  ): void {
    const controlX = (start.x + end.x) / 2;
    const controlY = (start.y + end.y) / 2 + arcHeight;
    const flight = { progress: 0 };
    tween(flight).to(duration, { progress: 1 }, {
      easing: 'cubicIn',
      onUpdate: (_target, ratio) => {
        if (!node.isValid) return;
        const t = ratio ?? flight.progress;
        const inverse = 1 - t;
        node.setPosition(
          inverse * inverse * start.x + 2 * inverse * t * controlX + t * t * end.x,
          inverse * inverse * start.y + 2 * inverse * t * controlY + t * t * end.y,
          0,
        );
        const scale = startScale + (arrivalScale - startScale) * t;
        node.setScale(scale, scale, 1);
        node.angle = rotation * t;
      },
    }).call(onComplete).start();
  }

  /** 加时卡反馈：计时行保持金框高亮；卡片先 Q 弹，再沿弧线飞入进度条。 */
  private showTimeSkillFeedback(): void {
    const fx = QA_STYLE.game.timeSkillFeedback;
    if (!fx || this.paused || this.settled) return;
    this.paused = true;
    const id = ++this.skillFeedbackId;
    const visible = view.getVisibleSize();
    const dim = makeNode(this.node, `TimeSkillDim${id}`, visible.width + 40, visible.height + 40);
    dim.setPosition(0, 0);
    dim.addComponent(BlockInputEvents);
    const dimGraphics = dim.addComponent(Graphics);
    dimGraphics.fillColor = hexColor(fx.dim);
    dimGraphics.fillRect(-visible.width / 2 - 20, -visible.height / 2 - 20, visible.width + 40, visible.height + 40);

    // 把原计时行放到灰幕上方，保留真实进度与秒数显示。
    this.timerFocusNodes.forEach((node) => node.isValid && node.setSiblingIndex(this.node.children.length - 1));
    const layer = new Node(`TimeSkillAnimation${id}`);
    layer.parent = this.node;
    layer.addComponent(UITransform).setContentSize(visible.width, visible.height);
    layer.addComponent(BlockInputEvents);

    const timerRects = this.timerFocusNodes.map((node) => {
      const size = node.getComponent(UITransform)!.contentSize;
      return { left: node.position.x - size.width / 2, right: node.position.x + size.width / 2,
        bottom: node.position.y - size.height / 2, top: node.position.y + size.height / 2 };
    });
    const timerLeft = Math.min(...timerRects.map((rect) => rect.left));
    const timerRight = Math.max(...timerRects.map((rect) => rect.right));
    const timerBottom = Math.min(...timerRects.map((rect) => rect.bottom));
    const timerTop = Math.max(...timerRects.map((rect) => rect.top));
    const timerCenterX = (timerLeft + timerRight) / 2;
    const timerCenterY = (timerBottom + timerTop) / 2;
    const glow = addPanelLocal(layer, 'TimerGlow', 0, 0,
      timerRight - timerLeft + fx.timerGlowPadding * 2,
      timerTop - timerBottom + fx.timerGlowPadding * 2, new Color(255, 212, 90, 34), 12,
      { border: hexColor(fx.timerGlowColor), borderWidth: 3 });
    glow.setPosition(timerCenterX, timerCenterY, 0);

    const keyNodes = this.keys.map((key) => key.button.node);
    const keyCenterX = keyNodes.reduce((sum, node) => sum + node.position.x, 0) / keyNodes.length;
    const keyCenterY = keyNodes.reduce((sum, node) => sum + node.position.y, 0) / keyNodes.length;
    const badge = addPanelLocal(layer, 'TimeSkillBadge', 0, 0, fx.candidateBadgeWidth, fx.candidateBadgeHeight,
      new Color(109, 72, 174, 245), 20, { shadow: new Color(56, 35, 93, 255), shadowOffset: 4,
        border: new Color(226, 207, 255), borderWidth: 2 });
    badge.setPosition(keyCenterX, keyCenterY, 0);
    addSpriteCenterContain(badge, 'Clock', RES.ui.timer, 28, 28).node.setPosition(-42, 0);
    addLabel(badge, 'AddedTime', `+${BALANCE.timeAdd}秒`, {
      fontSize: 20, lineHeight: 22, color: COLORS.white, width: 82, height: 34,
    }).node.setPosition(18, 0);
    badge.setScale(fx.badgeStartScale, fx.badgeStartScale, 1);
    tween(badge).to(fx.badgePopDuration, { scale: new Vec3(fx.badgeOvershootScale, fx.badgeOvershootScale, 1) }, { easing: 'backOut' })
      .to(fx.badgeSettleDuration, { scale: Vec3.ONE }).start();

    const skillNode = this.node.getChildByName('Skill_time');
    const sourceX = skillNode?.position.x ?? 0;
    const sourceY = skillNode?.position.y ?? 0;
    const card = new Node('FlyingTimeCard'); card.parent = layer;
    card.addComponent(UITransform).setContentSize(fx.cardWidth, fx.cardHeight);
    const startX = sourceX + fx.cardStartOffsetX;
    const startY = sourceY + fx.cardStartOffsetY;
    card.setPosition(startX, startY);
    const cardSprite = card.addComponent(Sprite);
    cardSprite.type = Sprite.Type.SIMPLE;
    cardSprite.sizeMode = Sprite.SizeMode.CUSTOM;
    loadSpriteFrame(RES.ui.cardPurple, (err, sf) => {
      if (!err && sf && card.isValid) { cardSprite.spriteFrame = sf; fitSpriteNode(cardSprite, fx.cardWidth, fx.cardHeight); }
    });
    addSpriteCenterContain(card, 'Clock', RES.ui.skillTime, fx.cardIconSize, fx.cardIconSize).node.setPosition(0, fx.cardIconY);
    addLabel(card, 'Name', '加时', { fontSize: fx.cardNameFont, lineHeight: fx.cardNameFont + 2, color: COLORS.white, width: 50, height: 20 })
      .node.setPosition(0, fx.cardNameY);
    badge.setSiblingIndex(layer.children.length - 1);
    const targetX = timerCenterX;
    const targetY = timerCenterY;
    const bounceDuration = fx.cardBounceUpDuration + fx.cardBounceDownDuration
      + fx.cardBounceSettleDuration + fx.cardBounceReturnDuration;
    const animationTime = fx.cardDrawDelay + bounceDuration + fx.cardFlightDuration;
    const cleanup = (): void => {
      if (layer.isValid) layer.destroy();
      if (dim.isValid) dim.destroy();
      if (this.node.isValid && id === this.skillFeedbackId && !this.settled) this.paused = false;
    };
    const flight = { progress: 0 };
    tween(card).delay(fx.cardDrawDelay)
      .to(fx.cardBounceUpDuration, {
        position: new Vec3(startX, startY + fx.cardBounceLift, 0),
        scale: new Vec3(fx.cardBouncePeakScaleX, fx.cardBouncePeakScaleY, 1),
      }, { easing: 'backOut' })
      .to(fx.cardBounceDownDuration, {
        position: new Vec3(startX, startY - fx.cardBounceLift * 0.12, 0),
        scale: new Vec3(fx.cardBounceSquashScaleX, fx.cardBounceSquashScaleY, 1),
      }, { easing: 'sineIn' })
      .to(fx.cardBounceSettleDuration, {
        position: new Vec3(startX, startY + fx.cardBounceLift * 0.14, 0),
        scale: new Vec3(fx.cardBounceSettleScaleX, fx.cardBounceSettleScaleY, 1),
      }, { easing: 'backOut' })
      .to(fx.cardBounceReturnDuration, {
        position: new Vec3(startX, startY, 0), scale: Vec3.ONE,
      }, { easing: 'sineOut' })
      .call(() => {
        const controlX = (startX + targetX) / 2 + fx.cardArcOffsetX;
        const controlY = (startY + targetY) / 2 + fx.cardArcHeight;
        tween(flight).to(fx.cardFlightDuration, { progress: 1 }, {
          easing: 'cubicIn',
          onUpdate: (_target, ratio) => {
            if (!card.isValid) return;
            const t = ratio ?? flight.progress;
            const inv = 1 - t;
            const x = inv * inv * startX + 2 * inv * t * controlX + t * t * targetX;
            const y = inv * inv * startY + 2 * inv * t * controlY + t * t * targetY;
            const scale = 1 + (fx.cardArrivalScale - 1) * t;
            card.setPosition(x, y, 0);
            card.setScale(scale, scale, 1);
            card.angle = fx.cardRotation * t;
          },
        }).delay(Math.max(0, fx.duration - animationTime)).call(cleanup).start();
      }).start();
  }

  /** 技能补给弹窗关闭后恢复倒计时（已结算 / 页面销毁则不恢复） */
  resumeFromDialog(): void {
    if (this.node.isValid && !this.settled) this.paused = false;
  }

  /** 广告补给成功后刷新技能数量角标 */
  refreshSkillCount(kind: string): void {
    const label = this.skillCounts.get(kind as Skill);
    if (label && label.isValid) label.string = '×' + state.skills[kind as Skill];
  }

  private confirmQuit(): void {
    // 结算窗口期：禁止退出，给「结算中」表现（B4/I3）
    if (this.settled) {
      showToast(this.node, '结算中…');
      return;
    }
    if (!this.running) return;
    this.running = false;
    audio.playSfx(RES.audio.click);

    const cover = blockNode(this.node, 'QuitConfirm_Mask', S.quitMask);
    cover.addComponent(BlockInputEvents);
    const visible = cover.getComponent(UITransform)!.contentSize;
    addPanelLocal(cover, 'Shade', 0, 0, visible.width, visible.height,
      hexColor(S.quitMask.color ?? 'rgba(29,33,41,.62)'), 0);

    const dialog = addPanel(cover, 'Dialog', S.quitDialog, COLORS.cream, S.quitDialog.radius ?? 22);
    const title = textIn(dialog, 'Title', S.quitTitle.text ?? '退出本局？',
      S.quitTitle.w, S.quitTitle.h, S.quitTitle.font ?? 27, QUESTION_INK);
    title.node.setPosition(toLocalCenter(S.quitDialog, S.quitTitle));
    const hint = textIn(dialog, 'Hint', S.quitHint.text ?? '本局答题进度将清空',
      S.quitHint.w, S.quitHint.h, S.quitHint.font ?? 17, COLORS.ink2);
    hint.node.setPosition(toLocalCenter(S.quitDialog, S.quitHint));

    addButtonBlock(dialog, 'BtnCancel', toLocalBlock(S.quitDialog, S.quitBtnCancel), {
      bg: COLORS.blue, shadow: COLORS.blueDark, text: S.quitBtnCancel.text ?? '继续答题',
      fontSize: S.quitBtnCancel.font ?? 19, radius: 14,
      onClick: () => {
        audio.playSfx(RES.audio.click);
        cover.destroy();
        this.running = true;
      },
    });
    addButtonBlock(dialog, 'BtnQuit', toLocalBlock(S.quitDialog, S.quitBtnQuit), {
      bg: COLORS.orange, shadow: COLORS.orangeDark, text: S.quitBtnQuit.text ?? '退出对局',
      fontSize: S.quitBtnQuit.font ?? 19, radius: 14,
      onClick: () => {
        audio.playSfx(RES.audio.click);
        pages.show('levels');
      },
    });
  }
}

/** 弹窗内规范块 → 父节点局部中心点坐标 */
function toLocalCenter(dialog: Block, b: Block): Vec3 {
  return new Vec3(
    b.x + b.w / 2 - (dialog.x + dialog.w / 2),
    (dialog.y + dialog.h / 2) - (b.y + b.h / 2),
    0,
  );
}
