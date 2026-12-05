import { _decorator, Component, Node, Label, Button, Graphics, Color, Vec3, tween, Tween, input, Input, EventTouch, Sprite, UITransform } from 'cc';
const { ccclass } = _decorator;
import { RES, COLORS } from '../../config/GameConfig';
import { SPEC } from '../../config/UISpec';
import { addSpriteBlock, addSpriteCenterContain, addSprite, addLabel, addPanel, makeNode, place, setNodeOpacity, loadSpriteFrame, measureTextWidth, hexColor, HALF_H, wechatMenuCenterY, wechatMenuBottomY } from '../UIUtil';
import { addRoundBtnBlock, addBreathTween } from '../UIBlocks';
import { pages } from '../PageManager';
import { state } from '../../core/GameState';
import { totalLevels } from '../../config/Levels';
import { audio } from '../../core/AudioManager';

const S = SPEC.levels;
const COLS = 5;
interface CellSlot {
  node: Node;
  face: Sprite;
  ring: Node;
  number: Label;
  lock: Node;
  button: Button;
  level: number;
  faceKey: string;
  baseScale: Vec3;
}

/** 关卡选择页：5 列宫格，已通关(橙) / 当前(蓝+白环) / 锁定(灰+锁)；每页 20 关，底部翻页 */
@ccclass('LevelsPage')
export class LevelsPage extends Component {
  private pageLabel: Label | null = null;
  private progressFill: Node | null = null;
  private progressLabel: Label | null = null;
  private slots: CellSlot[] = [];
  private readonly widthCache = new Map<string, number>();
  private page = 0;
  private pageCount = 1;
  /** 滑动翻页的起止记录 */
  private swipeX = 0;
  private swipeY = 0;
  private swipeAt = 0;
  private pageInited = false;
  private swipeBound = false;
  private swipeHandlers: ((e: EventTouch) => void)[] = [];

  onDestroy(): void {
    if (this.swipeBound) {
      input.off(Input.EventType.TOUCH_START, this.swipeHandlers[0]);
      input.off(Input.EventType.TOUCH_END, this.swipeHandlers[1]);
      this.swipeBound = false;
    }
  }

  /** 递归停止节点子树所有循环 tween，避免翻页/隐藏后残留 */
  private stopTweens(n: Node): void {
    Tween.stopAllByTarget(n);
    n.children.forEach((c) => this.stopTweens(c));
  }

  onHide(): void {
    this.node.children.forEach((c) => this.stopTweens(c));
  }

  onShow(): void {
    // 选关页与首页同属「村里」场景，切回来必须把 BGM 换回首页曲，避免停在答题曲上
    audio.playBgm(RES.audio.bgmHome);
    // 打开时定位到当前关所在页；翻页调用 build() 时不能重置页码
    if (!this.pageInited) {
      this.pageCount = Math.max(1, Math.ceil(totalLevels() / this.pageSize));
      this.page = Math.min(this.pageCount - 1, Math.floor((state.unlockedLevel - 1) / this.pageSize));
      this.pageInited = true;
    }
    this.build();
  }

  private get pageSize(): number {
    return COLS * 4;
  }

  private build(): void {
    const root = this.node;
    for (const child of [...root.children]) { this.stopTweens(child); child.removeFromParent(); child.destroy(); }
    this.slots = [];

    addSpriteBlock(root, 'Bg', S.bg, RES.ui.bgGame);

    const back = addRoundBtnBlock(root, 'BtnBack', S.btnBack, {
      glyph: 'arrowLeft', iconSize: S.btnBack.icon?.size ?? 26,
      onClick: () => { audio.playSfx(RES.audio.click); pages.show('home'); },
    });

    // 标题卷轴木牌：整面贴图（两端卷轴 + 木板 + 深棕文案），居中并与返回钮同一行
    const signNode = makeNode(root, 'Sign', S.sign.w, S.sign.h);
    place(signNode, S.sign);
    addSprite(signNode, 'Face', RES.ui.artSignLevels, S.sign.w, S.sign.h);
    const menuCenterY = wechatMenuCenterY();
    if (menuCenterY !== null) {
      const y = HALF_H - menuCenterY;
      back.setPosition(back.position.x, y, back.position.z);
      signNode.setPosition(signNode.position.x, y, signNode.position.z);
    }

    this.pageCount = Math.max(1, Math.ceil(totalLevels() / this.pageSize));

    this.buildProgress();
    this.buildGrid();
    this.buildPager();
    this.bindSwipe();
  }

  /** 闯关完成度使用真实首通进度：当前已通关关数 / 总关数。 */
  private buildProgress(): void {
    const b = S.progress;
    const track = makeNode(this.node, 'ProgressTrack', b.w, b.h);
    place(track, b);
    const menuBottom = wechatMenuBottomY();
    if (menuBottom !== null) {
      const y = (menuBottom + S.levelGrid.y - b.h) / 2;
      track.setPosition(track.position.x, HALF_H - y - b.h / 2, track.position.z);
    }
    const g = track.addComponent(Graphics);
    // hexColor 解析失败时会返回共享的 COLORS.ink；必须先克隆再设透明度，
    // 否则选关页会把全局文字色一并改透明。缺少 alpha 配置时保持默认轨道透明度。
    const trackColor = hexColor(b.track).clone();
    trackColor.a = b.trackAlpha ?? 150;
    g.fillColor = trackColor;
    g.roundRect(-b.w / 2, -b.h / 2, b.w, b.h, b.h / 2);
    g.fill();
    g.strokeColor = hexColor('#E8C184');
    g.lineWidth = 1;
    g.roundRect(-b.w / 2 + 0.5, -b.h / 2 + 0.5, b.w - 1, b.h - 1, (b.h - 1) / 2);
    g.stroke();
    this.progressFill = makeNode(track, 'ProgressFill', b.w, b.h);
    const label = addLabel(track, 'ProgressLabel', '', {
      fontSize: b.font, color: COLORS.ink, width: b.w - 12, height: b.h,
      outline: COLORS.cream,
    });
    this.progressLabel = label;
    this.updateProgress();
  }

  private updateProgress(): void {
    if (!this.progressFill?.isValid || !this.progressLabel?.isValid) return;
    const total = Math.max(1, totalLevels());
    const cleared = Math.min(total, Math.max(0, state.unlockedLevel - 1));
    const ratio = cleared / total;
    const b = S.progress;
    const g = this.progressFill.getComponent(Graphics) ?? this.progressFill.addComponent(Graphics);
    g.clear();
    if (ratio > 0) {
      // 低进度时保留 10% 的横向胶囊；收窄填充高度，避免端头变成圆点。
      const fillH = b.h * (b.fillHeightRatio ?? 0.6);
      const width = Math.min(b.w, Math.max(b.w * ratio, b.w * (b.minFillRatio ?? 0.1), fillH));
      g.fillColor = hexColor(b.fill);
      g.roundRect(-b.w / 2, -fillH / 2, width, fillH, fillH / 2);
      g.fill();
    }
    this.progressLabel.string = `闯关完成度 ${Math.floor(ratio * 100)}%`;
  }

  private buildGrid(): void {
    const grid = S.levelGrid;
    const cell = S.levelCellDone;
    const cw = cell.w || 58;
    const ch = cell.h || 60;
    const rows = this.pageSize / COLS;
    const gapX = (grid.w - COLS * cw) / (COLS - 1);
    const gapY = rows > 1 ? (grid.h - rows * ch) / (rows - 1) : 0;
    for (let i = 0; i < this.pageSize; i++) {
      const level = i + 1;
      const col = i % COLS;
      const row = Math.floor(i / COLS);
      // 超出题库的格子仍然占位，但置灰不可点，保证宫格对齐

      const b = {
        x: grid.x + col * (cw + gapX),
        y: grid.y + row * (ch + gapY),
        w: cw, h: ch,
      };
      // 关卡格：九宫格贴图（渐变 + 上缘高光 + 底部压暗 + 内描边），与渲染稿同一套材质
      const node = makeNode(this.node, `LvSlot${i}`, cw, ch);
      place(node, b);
      const shadowN = makeNode(node, 'Shadow', cw, ch);
      shadowN.setPosition(0, -4);
      const shg = shadowN.addComponent(Graphics);
      shg.fillColor = new Color(0, 0, 0, 40);
      shg.roundRect(-cw / 2, -ch / 2, cw, ch, 12);
      shg.fill();
      const face = addSprite(node, 'Face', '', cw, ch);
      face.sizeMode = Sprite.SizeMode.CUSTOM;
      face.type = Sprite.Type.SIMPLE;
      const ring = makeNode(node, 'Ring', cw - 1, ch - 1);
      const rg = ring.addComponent(Graphics);
      rg.strokeColor = COLORS.white;
      rg.lineWidth = 4;
      rg.roundRect(-(cw - 1) / 2 + 2, -(ch - 1) / 2 + 2, cw - 5, ch - 5, 14);
      rg.stroke();
      const number = addLabel(node, 'Num', '', {
        fontSize: S.levelCellDone.font ?? 36, width: cw, height: ch, color: COLORS.white,
      });
      const lockSize = S.levelCellLocked.icon?.size ?? 24;
      const lock = addSpriteCenterContain(node, 'Lock', RES.ui.lock, lockSize, lockSize).node;
      const button = node.addComponent(Button);
      button.transition = Button.Transition.SCALE;
      button.zoomScale = 0.93;
      const slot: CellSlot = { node, face, ring, number, lock, button, level, faceKey: '', baseScale: node.scale.clone() };
      node.on(Button.EventType.CLICK, () => {
        if (!slot.button.interactable) return;
        audio.playSfx(RES.audio.click);
        state.setCurrentLevel(slot.level);
        pages.show('game', { level: slot.level });
      }, node);
      this.slots.push(slot);
    }
    this.updateGrid();
  }

  /** 只改 20 个固定关卡格的状态，翻页时不重建整页节点与图片。 */
  private updateGrid(): void {
    const total = totalLevels();
    const start = this.page * this.pageSize;
    this.slots.forEach((slot, i) => {
      const level = start + i + 1;
      const col = i % COLS;
      const row = Math.floor(i / COLS);
      const inBank = level <= total;
      const done = inBank && level < state.unlockedLevel;
      const current = inBank && level === state.unlockedLevel;
      const unlocked = inBank && level <= state.unlockedLevel;
      this.stopTweens(slot.node);
      slot.node.setScale(slot.baseScale);
      slot.number.node.setScale(1, 1, 1);
      slot.level = level;
      slot.node.name = `Lv${level}`;
      const cellRes = done ? RES.ui.cellDone : current ? RES.ui.cellCurrent : RES.ui.cellLocked;
      slot.faceKey = cellRes;
      loadSpriteFrame(cellRes, (err, sf) => {
        if (err || !sf || !slot.face.node.isValid || slot.faceKey !== cellRes) return;
        slot.face.spriteFrame = sf;
      });
      slot.ring.active = current;
      slot.number.node.active = unlocked;
      slot.lock.active = !unlocked;
      slot.button.interactable = unlocked;
      if (current) {
        const base = slot.baseScale;
        tween(slot.node).to(0.9, { scale: new Vec3(base.x * 1.03, base.y * 1.03, base.z) }, { easing: 'sineInOut' })
          .to(0.9, { scale: base.clone() }, { easing: 'sineInOut' })
          .union().repeatForever().start();
      }
      if (unlocked) {
        const text = `${level}`;
        slot.number.string = text;
        slot.number.fontSize = this.fontSizeFor(slot.node, text, slot.node.getComponent(UITransform)?.contentSize.width ?? S.levelCellDone.w);
        slot.number.color = done || current ? COLORS.white : COLORS.ink;
        if (done) addBreathTween(slot.number.node, {
          scaleFrom: 1, scaleTo: 1.05, duration: 0.45,
          delay: col * 0.12 + row * 0.08,
        });
      }
    });
  }

  private fontSizeFor(node: Node, text: string, width: number): number {
    const nominal = S.levelCellDone.font ?? 36;
    const maxWidth = width - 10;
    const measure = (fs: number): number => {
      const key = `${text}:${fs}`;
      let measured = this.widthCache.get(key);
      if (measured === undefined) {
        measured = measureTextWidth(node, text, fs);
        this.widthCache.set(key, measured);
      }
      return measured;
    };
    const nominalWidth = measure(nominal);
    if (nominalWidth <= maxWidth) return nominal;
    // Use one engine measurement to estimate the fitting size, then verify
    // with the engine again. This avoids up to ten temporary Label probes.
    let fs = Math.max(16, Math.min(nominal, Math.floor(nominal * maxWidth / nominalWidth / 2) * 2));
    while (fs > 16 && measure(fs) > maxWidth) fs -= 2;
    while (fs + 2 <= nominal && measure(fs + 2) <= maxWidth) fs += 2;
    return fs;
  }

  /** 底部翻页：上一页 / 页码 / 下一页（只有 1 页时隐藏） */
  private buildPager(): void {
    if (this.pageCount <= 1) return;
    const prev = addRoundBtnBlock(this.node, 'PagePrev', S.pagePrev, {
      glyph: 'arrowLeft', iconSize: S.pagePrev.icon?.size ?? 20,
      onClick: () => this.turn(-1),
    });
    prev.name = 'PagePrev';

    this.pageLabel = addLabel(this.node, 'PageLabel', `${this.page + 1}/${this.pageCount}`, {
      fontSize: S.pageLabel.font ?? 16, color: COLORS.cream, width: S.pageLabel.w, height: S.pageLabel.h,
      outline: COLORS.ink,
    });
    this.pageLabel.overflow = Label.Overflow.NONE;
    place(this.pageLabel.node, S.pageLabel);

    addRoundBtnBlock(this.node, 'PageNext', S.pageNext, {
      glyph: 'arrowLeft', iconSize: S.pageNext.icon?.size ?? 20, flipX: true,
      onClick: () => this.turn(1),
    });
  }

  /** 整页左右滑动翻页：挂在全局 input 上，避免被格子 Button 吞掉触摸 */
  private bindSwipe(): void {
    const onStart = (e: EventTouch): void => {
      if (!this.node.activeInHierarchy) return;
      const p = e.getUILocation();
      this.swipeX = p.x; this.swipeY = p.y; this.swipeAt = Date.now();
    };
    const onEnd = (e: EventTouch): void => {
      if (!this.node.activeInHierarchy) return;
      const p = e.getUILocation();
      const dx = p.x - this.swipeX;
      const dy = p.y - this.swipeY;
      if (Math.abs(dx) < 50 || Math.abs(dy) > 80 || Date.now() - this.swipeAt > 700) return;
      this.turn(dx < 0 ? 1 : -1);
    };
    if (!this.swipeBound) {
      this.swipeBound = true;
      input.on(Input.EventType.TOUCH_START, onStart);
      input.on(Input.EventType.TOUCH_END, onEnd);
      this.swipeHandlers = [onStart, onEnd];
    }
  }

  private turn(delta: number): void {
    const target = this.page + delta;
    if (target < 0 || target >= this.pageCount) {
      audio.playSfx(RES.audio.wrong);
      return;
    }
    audio.playSfx(RES.audio.click);
    this.page = target;
    this.updateGrid();
    if (this.pageLabel?.isValid) this.pageLabel.string = `${this.page + 1}/${this.pageCount}`;
  }
}
