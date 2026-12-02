import {
  Node, Label, Sprite, SpriteFrame, Button, Graphics, Color, UITransform, Size, tween, Vec3, BlockInputEvents,
  UIOpacity, resources, Mask, view,
} from 'cc';
import { COLORS, DESIGN_SIZE, RES } from '../config/GameConfig';
import { Block, Block as BlockT, addLabel, addPanel, addPanelLocal, addRoundRect, addSprite, addSpriteBlock, addSpriteLocalContain, addSpriteCenterContain, makeNode, place, setSprite, hexColor, HALF_W, HALF_H, loadSpriteFrame, measureTextWidth, toLocalBlock } from './UIUtil';
import { QA_STYLE } from '../config/UISpec';

/** 资源胶囊：深色底 + 图标 + 数值；宽度按内容自适应（数字多时自动加长，文字永不压边） */
export function addPillBlock(
  parent: Node, name: string, b: Block,
  opts: { icon: string; text: string; fontSize?: number; iconSize?: number; reserveRight?: number },
): { node: Node; label: Label; setText: (value: string) => void } {
  const em = opts.fontSize ?? Math.round(b.h * 0.66);
  // 端帽式：图标贴胶囊左端帽位（与右端加号镜像），高度≈胶囊高、允许微超圆角边界
  const ih = Math.min(opts.iconSize ?? b.h, b.h + 2);
  // 右端被加号等控件占用时预留宽度，数字不压到控件下
  const reserveRight = opts.reserveRight ?? 0;
  const { gap, padR } = QA_STYLE.resourcePill;
  // Use the same font renderer as the visible label.
  const textW = measureTextWidth(parent, opts.text, em);
  const need = Math.ceil(ih + gap + textW + padR + reserveRight);
  const w = Math.max(b.w, need);
  // 右上资源栏扩宽时保持原右边界；左侧资源栏保持原左边界。
  const x = b.x >= DESIGN_SIZE.width / 2 ? b.x + b.w - w : b.x;
  const node = addPanel(parent, name, { x, y: b.y, w, h: b.h }, COLORS.capsule, b.h / 2);
  const content = makeNode(node, 'Content', w, b.h);
  const icon = addSpriteCenterContain(content, 'Icon', opts.icon, ih, ih).node;
  const label = addLabel(content, 'Text', opts.text, {
    fontSize: em, color: COLORS.white, width: Math.max(20, textW + 6), height: b.h,
  });
  const setText = (value: string): void => {
    if (!node.isValid) return;
    label.string = value;
    const width = measureTextWidth(parent, value, em);
    label.node.getComponent(UITransform)!.setContentSize(Math.max(20, width + 6), b.h);
    // 图标贴左端帽位（左缘与胶囊左缘齐平、可微超圆角），数字紧随 gap 左对齐排布。
    icon.setPosition(-w / 2 + ih / 2, 0);
    label.node.setPosition(-w / 2 + ih + gap + width / 2, 0);
  };
  setText(opts.text);
  return { node, label, setText };
}

/** 木质牌：深棕投影 + 木色底 + 3px 深棕描边 + 米白粗体字 */
export function addWoodSignBlock(
  parent: Node, name: string, b: Block, text: string,
  opts: { fontSize?: number; color?: Color } = {},
): Node {
  const node = addPanel(parent, name, b, COLORS.wood, Math.min(18, b.h / 2), {
    shadow: COLORS.wood2, shadowOffset: 5, border: COLORS.wood2, borderWidth: 3,
  });
  addLabel(node, 'Text', text, {
    fontSize: opts.fontSize ?? 22, color: opts.color ?? COLORS.cream, width: b.w - 12, height: b.h,
  });
  return node;
}

/** 主按钮：圆角底 + 深一档投影 + 可选前置图标 + 纯文字（不放 emoji，避免缺字） */
export function addButtonBlock(
  parent: Node, name: string, b: Block,
  opts: {
    bg: Color; shadow: Color; text: string; fontSize?: number; textColor?: Color;
    radius?: number; icon?: string; iconSize?: number; textWidth?: number; onClick: () => void;
  },
): Node {
  const node = addPanel(parent, name, b, opts.bg, opts.radius ?? 18, {
    shadow: opts.shadow, shadowOffset: 6,
  });
  if (opts.icon) {
    const size = opts.iconSize ?? Math.round(b.h * 0.5);
    const gap = 6;
    // Measure the complete icon/text group with the engine.
    const em = opts.fontSize ?? 18;
    const textW = measureTextWidth(parent, opts.text, em);
    const groupW = size + gap + textW;
    const left = -groupW / 2;
    addSpriteLocalContain(node, 'Icon', opts.icon, left + b.w / 2 - size * 0 + 0, (b.h - size) / 2, size, size);
    const icon = node.getChildByName('Icon')!;
    icon.setPosition(left + size / 2, 0);
    const label = addLabel(node, 'Label', opts.text, {
      fontSize: em, color: opts.textColor ?? COLORS.white,
      width: Math.max(textW + 12, 20), height: b.h,
    });
    label.node.setPosition(left + size + gap + textW / 2, 0);
    const btn2 = node.addComponent(Button);
    btn2.transition = Button.Transition.SCALE;
    btn2.zoomScale = 0.94;
    node.on(Button.EventType.CLICK, opts.onClick, node);
    return node;
  }
  const label = addLabel(node, 'Label', opts.text, {
    fontSize: opts.fontSize ?? 18, color: opts.textColor ?? COLORS.white,
    width: Math.max(20, b.w - 8), height: b.h,
  });
  label.node.setPosition(0, 0);

  const btn = node.addComponent(Button);
  btn.transition = Button.Transition.SCALE;
  btn.zoomScale = 0.94;
  node.on(Button.EventType.CLICK, opts.onClick, node);
  return node;
}

export interface PillButtonOpts {
  bg: Color;
  shadow: Color;
  onClick: () => void;
  /** ghost 白描边钮：3px 不透明白边；默认实心钮：2px 白边 110α */
  outlined?: boolean;
  radius?: number;
  zoomScale?: number;
}

/**
 * 统一胶囊按钮（N3 共用组件单一实现 / I5 按钮事件规范）。
 * 圆角 = 高/2，下方 3px 投影厚边，白色内描边；Button.EventType.CLICK + SCALE 按压，
 * 触摸滑出按钮不触发（CLICK 自带取消保护），不再使用 TOUCH_END。
 *
 * 坐标 b 为父节点局部中心块 { x, y, w, h }，与 FailDialog / EnergyDialog 旧私有
 * pillButton 签名一致，弹窗切换时只需把 `this.pillButton(parent, name, b, bg, shadow, cb)`
 * 替换为 `addPillButton(parent, name, b, { bg, shadow, onClick: cb, outlined })`。
 */
export function addPillButton(
  parent: Node, name: string, b: { x: number; y: number; w: number; h: number }, opts: PillButtonOpts,
): Node {
  const node = makeNode(parent, name, b.w, b.h);
  node.setPosition(b.x, b.y);
  const radius = opts.radius ?? b.h / 2;
  // 单 Graphics 顺序绘制：投影厚边 → 底色 → 内描边（每节点仅允许一个可渲染组件，禁止二次 addComponent(Graphics)）
  const g = node.addComponent(Graphics);
  g.fillColor = opts.shadow;
  g.roundRect(-b.w / 2, -b.h / 2 - 3, b.w, b.h, radius);
  g.fill();
  g.fillColor = opts.bg;
  g.roundRect(-b.w / 2, -b.h / 2, b.w, b.h, radius);
  g.fill();
  // 白色内描边：ghost 3px 不透明；实心 2px 110α
  g.lineWidth = opts.outlined ? 3 : 2;
  g.strokeColor = opts.outlined ? new Color(255, 255, 255, 255) : new Color(255, 255, 255, 110);
  const inset = opts.outlined ? 2 : 1;
  g.roundRect(-b.w / 2 + inset, -b.h / 2 + inset, b.w - inset * 2, b.h - inset * 2, Math.max(0, radius - inset));
  g.stroke();
  g.fillColor = new Color(255, 255, 255, opts.outlined ? 35 : 45);
  g.roundRect(-b.w / 2 + inset * 2, 0, b.w - inset * 4, b.h / 2 - inset * 2, Math.max(0, radius / 2));
  g.fill();
  const btn = node.addComponent(Button);
  btn.transition = Button.Transition.SCALE;
  btn.zoomScale = opts.zoomScale ?? 0.94;
  node.on(Button.EventType.CLICK, opts.onClick, node);
  return node;
}

/** 圆形入口钮：蓝底 + 投影 + 图标（图片或内置图形） + 下方文字标签 */
export function addRoundBtnBlock(
  parent: Node, name: string, b: Block,
  opts: {
    icon?: string; glyph?: 'book' | 'gear' | 'arrowLeft'; onClick: () => void; labelText?: string;
    bg?: Color; shadow?: Color; iconInset?: number; iconSize?: number;
    labelColor?: Color; labelOutline?: Color; labelFont?: number; labelDy?: number; flipX?: boolean;
  },
): Node {
  // 圆盘直径取短边（正圆不被拉成椭圆）；节点 UITransform 仍按 SPEC 块 w×h，
  // 保证热区与布局命中 SPEC 块高度（entry 钮下方还要容纳文字标签），圆盘在块内水平/垂直居中。
  const size = Math.min(b.w, b.h);
  const node = makeNode(parent, name, b.w, b.h);
  place(node, b);
  const disc = node.addComponent(Graphics);
  // 单 Graphics 顺序绘制：投影圆盘 → 主体圆盘（禁止二次 addComponent(Graphics)）
  disc.fillColor = opts.shadow ?? COLORS.blueDark;
  disc.circle(0, -3, size / 2);
  disc.fill();
  disc.fillColor = opts.bg ?? COLORS.blue;
  disc.circle(0, 0, size / 2 - 0.5);
  disc.fill();
  const inset = opts.iconInset ?? 8;
  const iconSize = opts.iconSize ?? (size - inset * 2);
  if (opts.glyph === 'book') {
    addBookGlyph(node, iconSize, opts.bg ?? COLORS.blue);
  } else if (opts.glyph === 'gear') {
    addGearGlyph(node, iconSize, opts.bg ?? COLORS.blue);
  } else if (opts.glyph === 'arrowLeft') {
    const ar = addArrowGlyph(node, iconSize);
    if (opts.flipX) ar.setScale(-1, 1, 1);
  } else if (opts.icon) {
    // 图标以圆形按钮中心为原点等比装入（素材已裁掉透明留白，天然同心）
    const ic = addSpriteCenterContain(node, 'Icon', opts.icon, iconSize, iconSize);
    if (opts.flipX) ic.node.setScale(-1, 1, 1);
  }
  const btn = node.addComponent(Button);
  btn.transition = Button.Transition.SCALE;
  btn.zoomScale = 0.92;
  node.on(Button.EventType.CLICK, opts.onClick, node);
  if (opts.labelText) {
    addLabel(node, 'Tag', opts.labelText, {
      fontSize: opts.labelFont ?? 13, color: opts.labelColor ?? COLORS.white, width: 80, height: 20,
      outline: opts.labelOutline ?? COLORS.blueDark,
    }).node.setPosition(0, opts.labelDy ?? -size * 0.34);
  }
  return node;
}

  /** 内置左箭头：几何绘制，水平/垂直都严格居中（不依赖素材透明留白） */
export function addArrowGlyph(parent: Node, size: number): Node {
  const node = makeNode(parent, 'ArrowGlyph', size, size);
  const g = node.addComponent(Graphics);
  const w = size * 0.72;
  const h = size * 0.52;
  const shaftH = h * 0.30;
  g.fillColor = new Color(255, 255, 255, 255);
  // 杆
  g.roundRect(-w / 2 + h * 0.30, -shaftH / 2, w - h * 0.28, shaftH, shaftH / 2);
  g.fill();
  // 箭头三角
  g.moveTo(-w / 2, 0);
  g.lineTo(-w / 2 + h * 0.62, h / 2);
  g.lineTo(-w / 2 + h * 0.62, -h / 2);
  g.close();
  g.fill();
  return node;
}

/** 内置齿轮图形：白色齿盘 + 中心镂空（镂空用按钮底色填，保证任何底色都干净） */
export function addGearGlyph(parent: Node, size: number, hole: Color = COLORS.blue): Node {
  const node = makeNode(parent, 'GearGlyph', size, size);
  const g = node.addComponent(Graphics);
  const teeth = 10;
  const rOut = size * 0.5;
  const rBody = size * 0.39;
  g.fillColor = new Color(255, 255, 255, 255);
  g.circle(0, 0, rBody);
  g.fill();
  for (let i = 0; i < teeth; i++) {
    const a = (Math.PI * 2 / teeth) * i;
    const half = (Math.PI * 2 / teeth) * 0.30;
    const r1 = rBody * 0.96;
    const r2 = rOut;
    const px = (ang: number, r: number) => Math.cos(ang) * r;
    const py = (ang: number, r: number) => Math.sin(ang) * r;
    g.moveTo(px(a - half, r1), py(a - half, r1));
    g.lineTo(px(a - half * 0.72, r2), py(a - half * 0.72, r2));
    g.lineTo(px(a + half * 0.72, r2), py(a + half * 0.72, r2));
    g.lineTo(px(a + half, r1), py(a + half, r1));
    g.close();
    g.fill();
  }
  g.fillColor = hole;
  g.circle(0, 0, size * 0.165);
  g.fill();
  g.strokeColor = new Color(255, 255, 255, 255);
  g.lineWidth = Math.max(1.5, size * 0.07);
  g.circle(0, 0, size * 0.215);
  g.stroke();
  return node;
}

/** 内置书本图形（翻开的书）：左右两页各自独立节点绘制，避免 Graphics 路径累积串形 */
export function addBookGlyph(parent: Node, size: number, ink: Color = COLORS.blueDark): Node {
  const node = makeNode(parent, 'BookGlyph', size, size);
  const w = size * 0.86;
  const h = size * 0.60;
  const gap = size * 0.035;

  // 每一页用独立的 Graphics 节点，形状互不干扰
  const page = (dir: 1 | -1) => {
    const n = makeNode(node, dir < 0 ? 'PageL' : 'PageR', size, size);
    const g = n.addComponent(Graphics);
    g.lineWidth = Math.max(2, size * 0.05);
    g.strokeColor = ink;
    g.fillColor = new Color(255, 255, 255, 255);
    g.moveTo(dir * gap, h * 0.34);
    g.lineTo(dir * w / 2, h * 0.52);
    g.lineTo(dir * w / 2, -h * 0.52);
    g.lineTo(dir * gap, -h * 0.34);
    g.close();
    g.fill();
    g.stroke();
    return n;
  };
  page(-1);
  page(1);

  // 页面书写线：独立节点，浅色细线
  const lines = makeNode(node, 'Lines', size, size);
  const lg = lines.addComponent(Graphics);
  lg.lineWidth = Math.max(1.2, size * 0.032);
  lg.strokeColor = new Color(ink.r, ink.g, ink.b, 120);
  for (let i = 0; i < 3; i++) {
    const y = h * 0.20 - i * h * 0.22;
    lg.moveTo(-w / 2 + size * 0.09, y + h * 0.06);
    lg.lineTo(-gap - size * 0.03, y);
    lg.moveTo(w / 2 - size * 0.09, y + h * 0.06);
    lg.lineTo(gap + size * 0.03, y);
  }
  lg.stroke();
  return node;
}

/** 候选字钮：白底 + 米黄描边 + 米黄投影厚边 */
export function addKeyBlock(
  parent: Node, name: string, b: Block, char: string,
  onClick: () => void,
): { node: Node; label: Label } {
  const radius = b.radius ?? 16;
  const node = addPanel(parent, name, b, COLORS.white, radius, {
    shadow: new Color(190, 207, 224), shadowOffset: 4,
    border: new Color(220, 230, 239), borderWidth: 1.5,
  });
  // Vector bevel fills the complete key box, without texture trim or upscaling artifacts.
  const highlight = makeNode(node, 'Highlight', b.w, b.h).addComponent(Graphics);
  highlight.strokeColor = new Color(255, 255, 255, 230);
  highlight.lineWidth = 2;
  highlight.roundRect(-b.w / 2 + 2, -b.h / 2 + 2, b.w - 4, b.h - 4, Math.max(0, radius - 2));
  highlight.stroke();
  const label = addLabel(node, 'Char', char, {
    fontSize: b.font ?? 24, color: b.color ? hexColor(b.color) : COLORS.ink, width: b.w - 6, height: b.h,
  });
  const btn = node.addComponent(Button);
  btn.transition = Button.Transition.SCALE;
  btn.zoomScale = 0.93;
  node.on(Button.EventType.CLICK, onClick, node);
  return { node, label };
}

/** 梗词贴纸：白底 + 深棕描边 + 圆角 14 + 轻微旋转 */
export function addStickerBlock(
  parent: Node, name: string, b: Block, text: string, angle: number, fontSize = 18,
): Node {
  const node = makeNode(parent, name, b.w, b.h);
  place(node, b);
  node.angle = angle;
  const bg = makeNode(node, 'Bg', b.w, b.h);
  const g = bg.addComponent(Graphics);
  g.fillColor = COLORS.white;
  g.strokeColor = COLORS.ink;
  g.lineWidth = 2;
  g.roundRect(-b.w / 2, -b.h / 2, b.w, b.h, 14);
  g.fill();
  g.stroke();
  // 气泡小尾巴：底边中间向下的小三角，与主体同色同描边，做出“说话”感
  const tailW = Math.min(18, b.w * 0.22);
  const tailH = Math.min(10, b.h * 0.26);
  g.moveTo(-tailW / 2, -b.h / 2 + 1);
  g.lineTo(0, -b.h / 2 - tailH);
  g.lineTo(tailW / 2, -b.h / 2 + 1);
  g.close();
  g.fill();
  g.moveTo(-tailW / 2, -b.h / 2 + 1);
  g.lineTo(0, -b.h / 2 - tailH);
  g.lineTo(tailW / 2, -b.h / 2 + 1);
  g.stroke();
  addLabel(node, 'Text', text, {
    fontSize, color: COLORS.ink, width: b.w - 12, height: b.h,
  });
  return node;
}

/** 弹窗外壳：纯色压暗遮罩 + 米黄木边底板 + 可选右上关闭钮 + 木牌标题 */
export function addDialogShell(
  parent: Node, name: string,
  mask: Block, dialog: Block,
  opts: { closable?: boolean; close?: Block; title?: Block; titleText?: string; titleFont?: number; onClose?: () => void; maskColor?: Color },
): { maskNode: Node; dialogNode: Node } {
  const maskNode = makeNode(parent, name + '_Mask', mask.w, mask.h);
  const visible = view.getVisibleSize();
  const maskW = visible.width > 0 ? visible.width : mask.w;
  const maskH = visible.height > 0 ? visible.height : mask.h;
  maskNode.getComponent(UITransform)!.setContentSize(maskW, maskH);
  maskNode.setPosition(0, 0);
  // 遮罩颜色优先级：opts.maskColor 显式覆盖 > SPEC mask.color > 中性灰兜底 rgba(40,40,40,.6)（向后兼容）
  const maskColor = opts.maskColor ?? (mask.color ? hexColor(mask.color) : new Color(40, 40, 40, 153));
  const mg = maskNode.addComponent(Graphics);
  mg.fillColor = maskColor;
  mg.fillRect(-maskW / 2, -maskH / 2, maskW, maskH);
  // 遮罩拦截所有触摸，避免点击穿透到底层页面的按钮
  maskNode.addComponent(BlockInputEvents);

  // 木质外框：外层木色描边 + 内层阴影，中间是米黄羊皮纸
  const dialogNode = addPanelLocal(maskNode, name + '_Dialog',
    dialog.x - mask.x, dialog.y - mask.y, dialog.w, dialog.h,
    COLORS.wood, 26, { shadow: COLORS.wood2, shadowOffset: 8 });
  place(dialogNode, dialog);
  // 木框内圈深色收边，做出厚度感
  addPanelLocal(dialogNode, 'FrameEdge', 6, 6, dialog.w - 12, dialog.h - 12, COLORS.wood2, 20);
  // 羊皮纸内容区
  const paper = addPanelLocal(dialogNode, 'Inner', 10, 10, dialog.w - 20, dialog.h - 20, COLORS.cream, 17);
  // Subtle deterministic parchment grain; a separate decoration node owns one renderer.
  const grain = makeNode(paper, 'PaperGrain', dialog.w - 20, dialog.h - 20).addComponent(Graphics);
  grain.strokeColor = new Color(185, 137, 73, 12);
  grain.lineWidth = 0.6;
  const pw = dialog.w - 20, ph = dialog.h - 20;
  for (let y = -ph / 2 + 20; y < ph / 2 - 20; y += 11) {
    grain.moveTo(-pw / 2 + 18, y);
    grain.bezierCurveTo(-pw / 4, y + 1.5, pw / 4, y - 1.5, pw / 2 - 18, y);
    grain.stroke();
  }
  const rim = makeNode(dialogNode, 'WoodGrain', dialog.w, dialog.h).addComponent(Graphics);
  rim.lineWidth = 0.8;
  rim.strokeColor = new Color(105, 58, 24, 95);
  for (const inset of [2, 4]) {
    rim.roundRect(-dialog.w / 2 + inset, -dialog.h / 2 + inset, dialog.w - inset * 2, dialog.h - inset * 2, 26 - inset);
    rim.stroke();
  }

  if (opts.closable && opts.close) {
    const closeB = opts.close;
    const size = closeB.w;
    // 关闭钮按规范绝对坐标落位（渲染稿里它压在木框右上角的转角上）
    const lx = closeB.x - dialog.x;
    const ly = closeB.y - dialog.y;
    const close = addPanelLocal(dialogNode, name + '_Close', lx, ly, size, closeB.h,
      new Color(0x8a, 0x62, 0x42), size / 2, { border: COLORS.white, borderWidth: 3 });
    addLabel(close, 'X', '✕', { fontSize: 17, color: COLORS.white, width: size, height: closeB.h });
    const btn = close.addComponent(Button);
    btn.transition = Button.Transition.SCALE;
    close.on(Button.EventType.CLICK, () => opts.onClose?.(), close);
  }

  if (opts.title && opts.titleText) {
    addWoodSignBlock(dialogNode, name + '_Title', toLocalBlock(dialog, opts.title),
      opts.titleText, { fontSize: opts.titleFont ?? 22, color: COLORS.cream });
  }
  return { maskNode, dialogNode };
}

/** 木牌：木纹贴图（九宫格）+ 居中文字，替代纯色圆角矩形，与渲染稿的木板一致 */
/** 美术字贴图（透明 PNG），按 contain 装入给定框，可选偏移 */
export function addArtText(parent: Node, name: string, resPath: string, w: number, h: number, dx = 0, dy = 0): void {
  const sp = addSpriteCenterContain(parent, name, resPath, w, h);
  sp.node.setPosition(dx, dy);
}

export function addPlank(parent: Node, name: string, b: Block, text: string, opt: { font?: number; color?: Color; padX?: number } = {}): Node {
  const node = makeNode(parent, name, b.w, b.h);
  place(node, b);
  // 投影
  const sh = makeNode(node, 'Shadow', b.w, b.h);
  sh.setPosition(0, -5);
  const sg = sh.addComponent(Graphics);
  sg.fillColor = new Color(90, 45, 12, 40);
  sg.roundRect(-b.w / 2, -b.h / 2, b.w, b.h, 12);
  sg.fill();
  const face = addSprite(node, 'Face', '', b.w, b.h);
  face.sizeMode = Sprite.SizeMode.CUSTOM;
  loadSpriteFrame(RES.ui.plank, (err, sf) => {
    if (err || !sf || !face.node.isValid) return;
    sf.insetLeft = 22; sf.insetRight = 22; sf.insetTop = 14; sf.insetBottom = 14;
    face.spriteFrame = sf;
    face.type = Sprite.Type.SLICED;
  });
  const padX = opt.padX ?? 26;
  const lb = addLabel(node, 'Text', text, {
    fontSize: opt.font ?? 32, color: opt.color ?? COLORS.cream, width: b.w - padX * 2, height: b.h,
  });
  lb.overflow = Label.Overflow.NONE;
  lb.enableWrapText = false;
  return node;
}

/** 计时条：金色外框 + 内嵌槽 + 橙黄填充（低时间转红由页面改 fillColor） */
export function addTimerBar(parent: Node, name: string, b: Block): { node: Node; setRatio: (ratio: number, warn?: boolean) => void } {
  // 外框：米白金框；内部深棕药丸槽；填充是一张亮金渐变贴图（九宫格），宽度随时间收缩
  const node = addPanel(parent, name, b, COLORS.cream2, b.h / 2, {
    border: COLORS.orangeDark, borderWidth: 3,
  });
  const slotH = b.h - 8;
  addPanelLocal(node, 'Slot', 4, 4, b.w - 8, slotH, COLORS.wood2, slotH / 2);

  const pad = 5;
  const innerW = b.w - pad * 2;
  const innerH = b.h - pad * 2;
  const fill = makeNode(node, 'Fill', innerW, innerH);
  const sp = fill.addComponent(Sprite);
  sp.sizeMode = Sprite.SizeMode.CUSTOM;
  sp.type = Sprite.Type.SLICED;
  const setRatio = (ratio: number, warn = false): void => {
    loadSpriteFrame(RES.ui.barFill, (err, sf) => {
      if (!err && sf && fill.isValid) {
        sf.insetLeft = 12; sf.insetRight = 12;
        sp.spriteFrame = sf;
      }
    });
    const r = Math.min(1, Math.max(0, ratio));
    const w = Math.max(innerH + 2, innerW * r);
    fill.getComponent(UITransform)!.setContentSize(w, innerH);
    fill.setPosition(-innerW / 2 + w / 2, 0);
    sp.color = warn ? new Color(0xFF, 0x6A, 0x4A) : Color.WHITE;
  };
  setRatio(1);
  return { node, setRatio };
}

/** 弹出动画：scale .9→1 */
export function popIn(node: Node, duration = 0.28): void {
  const base = node.scale.clone();
  node.setScale(base.x * 0.9, base.y * 0.9, base.z);
  tween(node)
    .to(duration, { scale: base }, { easing: 'backOut' })
    .start();
}

/**
 * 呼吸缩放循环 tween（纯 transform，不改节点几何/热区）。
 * scaleFrom ↔ scaleTo 正弦往返；duration 为半周期（一上一下为一个全周期）；
 * delay 用于多个同位元素相位错开。返回 tween 句柄，便于页面隐藏时统一停止。
 */
export function addBreathTween(
  node: Node,
  opts: { scaleFrom?: number; scaleTo?: number; duration?: number; delay?: number },
) {
  const from = opts.scaleFrom ?? 1;
  const to = opts.scaleTo ?? 1.06;
  const dur = opts.duration ?? 0.9;
  const delay = opts.delay ?? 0;
  const base = node.scale.clone();
  const tw = tween(node)
    .delay(delay)
    .to(dur, { scale: new Vec3(base.x * to, base.y * to, base.z) }, { easing: 'sineInOut' })
    .to(dur, { scale: new Vec3(base.x * from, base.y * from, base.z) }, { easing: 'sineInOut' })
    .union()
    .repeatForever();
  tw.start();
  return tw;
}

/**
 * 高光扫过：一条半透明白色斜光在父节点范围内横向循环扫过（纯 transform/opacity，不改底板几何）。
 * period 为一轮间隔（含停留）；barW 为光条宽。光条常量低透明度，不做闪烁。
 * 光条被圆角矩形 Mask（GRAPHICS_STENCIL）裁剪在按钮轮廓内，扫动时不会溢出按钮边界。
 */
export function addSweepHighlight(
  parent: Node,
  opts: { w: number; h: number; period?: number; delay?: number; barW?: number; alpha?: number; radius?: number },
): Node {
  const period = opts.period ?? 2.2;
  const barW = opts.barW ?? opts.w * 0.22;
  const barH = opts.h * 1.15;
  const radius = opts.radius ?? Math.min(opts.w, opts.h) / 2;
  // 裁剪容器：与按钮同尺寸，圆角 stencil；子节点（光条）只在轮廓内可见
  const clip = makeNode(parent, 'SweepClip', opts.w, opts.h);
  const mask = clip.addComponent(Mask);
  mask.type = Mask.Type.GRAPHICS_STENCIL;
  const mg = clip.addComponent(Graphics);
  mg.fillColor = Color.WHITE;
  mg.roundRect(-opts.w / 2, -opts.h / 2, opts.w, opts.h, radius);
  mg.fill();
  const bar = makeNode(clip, 'Sweep', barW, barH);
  const g = bar.addComponent(Graphics);
  g.fillColor = new Color(255, 255, 255, opts.alpha ?? 55);
  g.roundRect(-barW / 2, -barH / 2, barW, barH, barW / 2);
  g.fill();
  bar.angle = -18;
  const op = bar.addComponent(UIOpacity);
  op.opacity = 0;
  const x0 = -opts.w / 2 - barW;
  const x1 = opts.w / 2 + barW;
  const delay = opts.delay ?? 0;
  const fadeIn = 0.25;
  const travel = Math.max(0.5, period * 0.45);
  // 位置：入场淡入后横移出场；透明度：独立 tween 同步淡入淡出
  tween(bar)
    .delay(delay)
    .to(fadeIn, { position: new Vec3(x0 + (x1 - x0) * 0.25, 0, 0) }, { easing: 'sineOut' })
    .to(travel, { position: new Vec3(x1, 0, 0) }, { easing: 'sineIn' })
    .delay(Math.max(0.2, period - fadeIn - travel))
    .union()
    .repeatForever()
    .start();
  tween(op)
    .delay(delay)
    .to(fadeIn, { opacity: opts.alpha ?? 55 })
    .to(travel, { opacity: 0 })
    .delay(Math.max(0.2, period - fadeIn - travel))
    .union()
    .repeatForever()
    .start();
  return clip;
}
