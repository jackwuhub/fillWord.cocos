import { _decorator, Component, Node, Label, Button, Graphics, Color, Vec3, tween, Tween, NodeEventType, input, Input, EventTouch } from 'cc';
const { ccclass } = _decorator;
import { RES, COLORS } from '../../config/GameConfig';
import { SPEC } from '../../config/UISpec';
import { addSpriteBlock, addSpriteCenterContain, addSprite, addLabel, addPanel, makeNode, place, setNodeOpacity, loadSpriteFrame, measureTextWidth } from '../UIUtil';
import { resources, Sprite, SpriteFrame } from 'cc';
import { addPillBlock, addRoundBtnBlock, addBreathTween } from '../UIBlocks';
import { pages } from '../PageManager';
import { state } from '../../core/GameState';
import { totalLevels } from '../../config/Levels';
import { audio } from '../../core/AudioManager';

const S = SPEC.levels;
const COLS = 5;

/** 关卡选择页：5 列宫格，已通关(橙) / 当前(蓝+白环) / 锁定(灰+锁)；每页 20 关，底部翻页 */
@ccclass('LevelsPage')
export class LevelsPage extends Component {
  private coinLabel: Label | null = null;
  private energyLabel: Label | null = null;
  private pageLabel: Label | null = null;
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

    addSpriteBlock(root, 'Bg', S.bg, RES.ui.bgLevels);

    addRoundBtnBlock(root, 'BtnBack', S.btnBack, {
      glyph: 'arrowLeft', iconSize: S.btnBack.icon?.size ?? 26,
      onClick: () => { audio.playSfx(RES.audio.click); pages.show('home'); },
    });

    // 标题卷轴木牌：整面贴图（两端卷轴 + 木板 + 深棕文案）
    const signNode = makeNode(root, 'Sign', S.sign.w, S.sign.h);
    place(signNode, S.sign);
    addSprite(signNode, 'Face', RES.ui.artSignLevels, S.sign.w, S.sign.h);

    const coin = addPillBlock(root, 'CoinPill', S.coinPill, {
      icon: RES.ui.coin, text: `${state.coins}`, fontSize: S.coinPill.font ?? 15, iconSize: S.coinPill.icon?.size ?? 20,
    });
    this.coinLabel = coin.label;
    const energy = addPillBlock(root, 'EnergyPill', S.energyPill, {
      icon: RES.ui.heart, text: `${state.energy}`, fontSize: S.energyPill.font ?? 15, iconSize: S.energyPill.icon?.size ?? 20,
    });
    this.energyLabel = energy.label;

    this.pageCount = Math.max(1, Math.ceil(totalLevels() / this.pageSize));

    this.buildGrid();
    this.buildPager();
    this.bindSwipe();
  }

  private buildGrid(): void {
    const grid = S.levelGrid;
    const cell = S.levelCellDone;
    const cw = cell.w || 58;
    const ch = cell.h || 60;
    const rows = this.pageSize / COLS;
    const gapX = (grid.w - COLS * cw) / (COLS - 1);
    const gapY = rows > 1 ? (grid.h - rows * ch) / (rows - 1) : 0;
    const total = totalLevels();
    const start = this.page * this.pageSize;

    for (let i = 0; i < this.pageSize; i++) {
      const level = start + i + 1;
      const col = i % COLS;
      const row = Math.floor(i / COLS);
      // 超出题库的格子仍然占位，但置灰不可点，保证宫格对齐
      const inBank = level <= total;
      const done = inBank && level < state.unlockedLevel;
      const current = inBank && level === state.unlockedLevel;
      const unlocked = inBank && level <= state.unlockedLevel;

      const b = {
        x: grid.x + col * (cw + gapX),
        y: grid.y + row * (ch + gapY),
        w: cw, h: ch,
      };
      // 关卡格：九宫格贴图（渐变 + 上缘高光 + 底部压暗 + 内描边），与渲染稿同一套材质
      const node = makeNode(this.node, `Lv${level}`, cw, ch);
      place(node, b);
      const shadowN = makeNode(node, 'Shadow', cw, ch);
      shadowN.setPosition(0, -4);
      const shg = shadowN.addComponent(Graphics);
      shg.fillColor = new Color(0, 0, 0, 40);
      shg.roundRect(-cw / 2, -ch / 2, cw, ch, 12);
      shg.fill();
      const cellRes = done ? RES.ui.cellDone : current ? RES.ui.cellCurrent : RES.ui.cellLocked;
      const face = addSprite(node, 'Face', '', cw, ch);
      face.sizeMode = Sprite.SizeMode.CUSTOM;
      face.type = Sprite.Type.SIMPLE;
      loadSpriteFrame(cellRes, (err, sf) => {
        if (err || !sf || !face.node.isValid) return;
        face.spriteFrame = sf;
      });

      // 当前关：白色描边光环（画在色面之上、格边之内）
      if (current) {
        const ring = makeNode(node, 'Ring', cw - 1, ch - 1);
        const rg = ring.addComponent(Graphics);
        rg.strokeColor = COLORS.white;
        rg.lineWidth = 4;
        rg.roundRect(-(cw - 1) / 2 + 2, -(ch - 1) / 2 + 2, cw - 5, ch - 5, 14);
        rg.stroke();
        tween(node).to(0.9, { scale: new Vec3(1.03, 1.03, 1) }, { easing: 'sineInOut' })
          .to(0.9, { scale: new Vec3(1, 1, 1) }, { easing: 'sineInOut' })
          .union().repeatForever().start();
      }

      if (unlocked) {
        // 关卡数字：渲染稿是大号白色数字，几乎占满格子。
        // 多位关号（兼容 1~4 位）按引擎实测宽回缩字号，逐位等比、整组居中，禁止按字符数估宽。
        const text = `${level}`;
        const padX = 10;
        let fs = S.levelCellDone.font ?? 36;
        while (fs > 16 && measureTextWidth(node, text, fs) > cw - padX) fs -= 2;
        const label = addLabel(node, 'Num', text, {
          fontSize: fs, width: cw, height: ch,
          color: done || current ? COLORS.white : COLORS.ink,
        });
        // 已通关格数字轻微脉冲呼吸，按列/行相位错开；当前关沿用整格白环呼吸，不叠加双层缩放
        if (done) {
          addBreathTween(label.node, {
            scaleFrom: 1, scaleTo: 1.05, duration: 0.45,
            delay: (col % COLS) * 0.12 + row * 0.08,
          });
        }
      } else {
        const lockSize = S.levelCellLocked.icon?.size ?? 24;
        addSpriteCenterContain(node, 'Lock', RES.ui.lock, lockSize, lockSize);
      }
      if (unlocked) {
        const btn = node.addComponent(Button);
        btn.transition = Button.Transition.SCALE;
        btn.zoomScale = 0.93;
        node.on(Button.EventType.CLICK, () => {
          audio.playSfx(RES.audio.click);
          state.setCurrentLevel(level);
          pages.show('game', { level });
        }, node);
      }
    }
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
    this.build();
  }
}
