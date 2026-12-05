import {
  Node, UITransform, Label, Sprite, SpriteFrame, Button, Graphics, Widget, UIOpacity,
  Color, Vec3, Size, resources, HorizontalTextAlignment, VerticalTextAlignment,
  view, sys, Rect,
} from 'cc';
import { COLORS, DESIGN_SIZE } from '../config/GameConfig';
import { QA_STYLE } from '../config/UISpec';
import type { SpecBlock } from '../config/UISpec';

/** 规范坐标块（左上原点，390×844）；anchor 可选覆盖自动顶/底判定 */
export type Block = Pick<SpecBlock, 'x' | 'y' | 'w' | 'h'> & Partial<SpecBlock> & {
  anchor?: 'top' | 'bottom' | 'middle';
};

/** 贴图帧缓存：预载过的贴图可同步取到，避免页面重建瞬间缺图 */
const sfCache = new Map<string, SpriteFrame>();
/** 在途加载去重：同一路径并发请求共享一次 resources.load，避免竞态重复回调 */
const sfInFlight = new Map<string, Array<(err: Error | null, sf: SpriteFrame | null) => void>>();

/** 图标统一尺寸档（L2/N4）：技能卡 40 / 行内 24 / 装饰 22 */
export const ICON_SIZE = { skill: 40, inline: 24, deco: 22 } as const;

/**
 * 资源数值缩写：≥1 万转「万」单位（保留 1 位小数、整万去小数），避免胶囊被长数字撑爆。
 * 例：9999→"9999"、10000→"1万"、12345→"1.2万"、100000→"10万"。体力不缩写。
 */
export function formatCount(n: number): string {
  if (!Number.isFinite(n)) return '0';
  if (n < 10000) return String(Math.max(0, Math.floor(n)));
  const wan = n / 10000;
  if (wan >= 100) return `${Math.round(wan)}万`;
  const s = wan.toFixed(1);
  return `${s.endsWith('.0') ? s.slice(0, -2) : s}万`;
}

// ---- 动态视口（L5 / R3-ADAPT）：fitWidth 下按实际帧宽高换算可见设计高度 + 安全区 ----
let viewW = DESIGN_SIZE.width;
let viewH = DESIGN_SIZE.height;
let safeTop = 0;
let safeBottom = 0;

/** 设计基准半宽（fitWidth 下恒为 195）；命名保留，向后兼容旧引用 */
export let HALF_W = viewW / 2;
/** 实际可见视口半高（非 844 机型随帧高换算）；命名保留，向后兼容旧引用 */
export let HALF_H = viewH / 2;

/** 视口/安全区变化后的重排回调（页面管理器注册，触发当前页重建落位） */
const relayoutListeners: Array<() => void> = [];
let resizeBound = false;

/** 读取实际视口与安全区，刷新 HALF_W/HALF_H；页面首次 place 时自动调用 */
export function refreshViewport(): void {
  try {
    // 引擎上报的可见设计尺寸（fitWidth 下宽恒为设计宽，高随机型可视高度）
    const vis = view.getVisibleSize();
    if (vis.width > 0 && vis.height > 0) {
      viewW = vis.width;
      viewH = vis.height;
    }
    // sys.getSafeAreaRect 返回设计分辨率单位安全区；Web/预览下可能给残缺矩形，
    // 覆盖率不足一半视口时视为无效，按全屏处理，避免顶部被错误下压。
    let safe: Rect | null = null;
    try { safe = sys.getSafeAreaRect(); } catch { safe = null; }
    if (safe && safe.width > 0 && safe.height > 0
      && safe.height >= viewH * 0.5 && safe.width >= viewW * 0.5) {
      // 安全区矩形基于当前可见设计分辨率（非 844 基准），上下 inset 均按 viewH 换算
      safeTop = Math.max(0, viewH - safe.y - safe.height);
      safeBottom = Math.max(0, safe.y);
    } else {
      safeTop = 0;
      safeBottom = 0;
    }
  } catch {
    // 取不到视口时回退设计基准值，不阻断布局
  }
  // 微信右上角胶囊不在系统 safeArea 内。以其实际底边作为顶部内容起点，
  // 避免 iPhone 12/13 上金币/体力胶囊与微信菜单重合。
  try {
    const wxApi = (globalThis as unknown as { wx?: {
      getMenuButtonBoundingClientRect?: () => { bottom: number };
      getWindowInfo?: () => { windowWidth: number };
      getSystemInfoSync?: () => { windowWidth: number };
    } }).wx;
    const menu = wxApi?.getMenuButtonBoundingClientRect?.();
    const width = wxApi?.getWindowInfo?.()?.windowWidth ?? wxApi?.getSystemInfoSync?.()?.windowWidth;
    if (menu && width && width > 0 && Number.isFinite(menu.bottom)) {
      safeTop = Math.max(safeTop, menu.bottom * viewW / width + QA_STYLE.runtimeLayout.menuBottomGap);
    }
  } catch { /* 非微信平台或菜单坐标暂不可用 */ }
  // 安全区 inset 不得侵占过多可视高度（异常矩形兜底）
  const maxInset = viewH * 0.4;
  safeTop = Math.min(safeTop, maxInset);
  safeBottom = Math.min(safeBottom, maxInset);
  HALF_W = viewW / 2;
  HALF_H = viewH / 2;
}

/** 安全区内边距（设计单位）：顶部 ≥ 18 + safeTop，底部贴 safeBottom */
export function getSafeArea(): { top: number; bottom: number } {
  refreshViewport();
  return { top: safeTop, bottom: safeBottom };
}

/**
 * 微信右上角菜单胶囊的垂直中心（设计单位，自顶向下）。非微信平台返回 null。
 * 用于把首页资源栏摆到与系统胶囊同一行。
 */
export function wechatMenuCenterY(): number | null {
  refreshViewport();
  try {
    const wxApi = (globalThis as unknown as { wx?: {
      getMenuButtonBoundingClientRect?: () => { top: number; height: number };
      getWindowInfo?: () => { windowWidth: number };
      getSystemInfoSync?: () => { windowWidth: number };
    } }).wx;
    const menu = wxApi?.getMenuButtonBoundingClientRect?.();
    const width = wxApi?.getWindowInfo?.()?.windowWidth ?? wxApi?.getSystemInfoSync?.()?.windowWidth;
    if (menu && width && width > 0 && Number.isFinite(menu.top) && Number.isFinite(menu.height)) {
      return (menu.top + menu.height / 2) * viewW / width;
    }
  } catch { /* 非微信平台 */ }
  return null;
}

/** 微信右上系统胶囊底边（设计单位，自顶向下），用于与页面内容计算均分间距。 */
export function wechatMenuBottomY(): number | null {
  refreshViewport();
  try {
    const wxApi = (globalThis as unknown as { wx?: {
      getMenuButtonBoundingClientRect?: () => { bottom: number };
      getWindowInfo?: () => { windowWidth: number };
      getSystemInfoSync?: () => { windowWidth: number };
    } }).wx;
    const menu = wxApi?.getMenuButtonBoundingClientRect?.();
    const width = wxApi?.getWindowInfo?.()?.windowWidth ?? wxApi?.getSystemInfoSync?.()?.windowWidth;
    if (menu && width && width > 0 && Number.isFinite(menu.bottom)) return menu.bottom * HALF_W * 2 / width;
  } catch { /* 非微信平台 */ }
  return null;
}

/**
 * 注册视口重排回调：canvas 尺寸 / 安全区变化时触发（横竖屏切换、小程序前后台、
 * 可视区变化）。返回注销函数。页面管理器用它在变化后重建当前页落位。
 */
export function onViewportRelayout(fn: () => void): () => void {
  relayoutListeners.push(fn);
  return () => {
    const i = relayoutListeners.indexOf(fn);
    if (i >= 0) relayoutListeners.splice(i, 1);
  };
}

/** 绑定引擎 canvas-resize 与浏览器 resize；只绑一次 */
function bindResize(): void {
  if (resizeBound) return;
  resizeBound = true;
  const handler = (): void => {
    refreshViewport();
    for (const fn of relayoutListeners) {
      try { fn(); } catch (err) { console.warn('[UI] relayout failed', err); }
    }
  };
  try { view.on('canvas-resize', handler); } catch { /* 引擎事件不可用时退化为 window resize */ }
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('resize', handler);
  }
}

/** [临时探针] 视口/安全区内部缓存与 sys 身份，调试用，发布前移除 */
export function debugViewport(): Record<string, unknown> {
  refreshViewport();
  let safe: Record<string, unknown> = { err: 'unavailable' };
  try {
    const r = sys.getSafeAreaRect();
    safe = { x: r.x, y: r.y, w: r.width, h: r.height };
  } catch (e) { safe = { err: String(e) }; }
  return {
    viewW, viewH, safeTop, safeBottom, safe,
    sameGlobal: typeof globalThis !== 'undefined' && (globalThis as Record<string, unknown>).cc
      ? sys === ((globalThis as Record<string, unknown>).cc as Record<string, unknown>).sys
      : null,
    ownMethod: sys.hasOwnProperty('getSafeAreaRect'),
  };
}

refreshViewport();
bindResize();


/**
 * 取贴图帧：命中缓存直接同步回调，否则异步加载并缓存。
 * 所有 UI 贴图统一走这里，保证页面重建时首帧就有图（不闪黑、不跳尺寸）。
 */
export function loadSpriteFrame(
  resPath: string, cb: (err: Error | null, sf: SpriteFrame | null) => void,
): void {
  let sf = sfCache.get(resPath);
  if (!sf || !sf.isValid) {
    sf = resources.get(resPath + '/spriteFrame', SpriteFrame);
    if (sf) sfCache.set(resPath, sf);
  }
  if (sf) { cb(null, sf); return; }
  // 在途去重：并发请求共享一次加载
  if (sfInFlight.has(resPath)) {
    sfInFlight.get(resPath)!.push(cb);
    return;
  }
  const path = resPath + '/spriteFrame';
  const cbs: Array<(err: Error | null, sf: SpriteFrame | null) => void> = [cb];
  sfInFlight.set(resPath, cbs);
  const done = (err: Error | null, loaded: SpriteFrame | null): void => {
    sfInFlight.delete(resPath);
    for (const c of cbs) c(err, loaded);
  };
  const run = (attempt: number): void => {
    resources.load(path, SpriteFrame, (err, loaded) => {
      if (!err && loaded) {
        sfCache.set(resPath, loaded);
        done(null, loaded);
        return;
      }
      // 冷启动竞态：纹理已就绪而 spriteFrame 子资源尚未实例化，短暂等待后重试一次，
      // 仅在最终仍缺失时回传 err/null，避免 transient 状态误报 missing 告警。
      if (attempt < 1) {
        setTimeout(() => run(attempt + 1), 160);
        return;
      }
      done(err ?? new Error('spriteFrame missing: ' + resPath), loaded ?? null);
    });
  };
  run(0);
}

/** 创建基础节点（带 UITransform，锚点居中） */
export function makeNode(parent: Node, name: string, width = 0, height = 0): Node {
  const node = new Node(name);
  node.parent = parent;
  const ut = node.addComponent(UITransform);
  ut.setContentSize(new Size(width, height));
  return node;
}

/** Detach immediately and destroy renderers/listeners at the end of this frame. */
export function destroyChildren(parent: Node): void {
  for (const child of [...parent.children]) {
    child.removeFromParent();
    child.destroy();
  }
}

/** 铺满父节点的 Widget */
export function fillWidget(node: Node, left = 0, right = 0, top = 0, bottom = 0): Widget {
  const w = node.addComponent(Widget);
  w.isAlignTop = true; w.isAlignBottom = true; w.isAlignLeft = true; w.isAlignRight = true;
  w.top = top; w.bottom = bottom; w.left = left; w.right = right;
  w.alignMode = Widget.AlignMode.ALWAYS;
  return w;
}

/** 按规范块 y 位置判定锚点：顶部带 / 底部带 / 中部；可用 b.anchor 显式覆盖 */
function anchorOf(b: Block): 'top' | 'bottom' | 'middle' {
  if (b.anchor) return b.anchor;
  // 近全屏的背景/遮罩块保持居中，不参与顶/底吸附
  if (b.w >= DESIGN_SIZE.width - 10 && b.h >= DESIGN_SIZE.height - 40) return 'middle';
  if (b.y + b.h <= 120) return 'top';
  // 按底边贴近屏底判定，避免卡片上沿略高于阈值时被误判为中部
  if (b.y + b.h >= DESIGN_SIZE.height - 140) return 'bottom';
  return 'middle';
}

/**
 * 安全带：顶部 safeTop 之下、底部 safeBottom 之上的可视区域（设计单位，左上原点）。
 * 顶栏组锚定带上沿、底部组锚定带下沿，中部组按设计坐标线性映射进带内弹性分布，
 * 避免顶/底组随安全区移动时与中部组重叠。
 */
function safeBand(): { top: number; bottom: number; height: number } {
  const top = safeTop;
  const bottom = Math.max(top + 1, viewH - safeBottom);
  return { top, bottom, height: bottom - top };
}

/** 规范块中心 → 父节点局部坐标（已按实际视口高度与安全区换算） */
function blockCenter(b: Block, screenCoordinates = true): Vec3 {
  refreshViewport();
  if (!screenCoordinates) {
    return new Vec3(b.x + b.w / 2 - DESIGN_SIZE.width / 2,
      DESIGN_SIZE.height / 2 - b.y - b.h / 2, 0);
  }
  const ax = b.x + b.w / 2 - HALF_W;
  const scale = shortViewportScale();
  if (scale < 1 && !isFullScreenBlock(b)) {
    const cy = b.y + b.h / 2;
    const top = safeTop + (viewH - safeTop - safeBottom - DESIGN_SIZE.height * scale) / 2;
    return new Vec3((b.x + b.w / 2 - DESIGN_SIZE.width / 2) * scale,
      HALF_H - top - cy * scale, 0);
  }
  const a = anchorOf(b);
  let ay: number;
  if (a === 'bottom') {
    // 贴实际屏底：保留规范中距设计底边的距离，再加底部安全区；再回推到块中心
    ay = -HALF_H + safeBottom + (DESIGN_SIZE.height - (b.y + b.h)) + b.h / 2;
  } else if (a === 'top') {
    // 顶部元素下移安全区，保证 y ≥ 18 + safeTop
    ay = HALF_H - safeTop - (b.y + b.h / 2);
  } else {
    // 中部：设计纵向坐标线性映射进安全带；无安全区/844 基准时映射恒等，几何不变
    const cy = b.y + b.h / 2;
    const band = safeBand();
    const cyInBand = band.top + (cy / DESIGN_SIZE.height) * band.height;
    ay = HALF_H - cyInBand;
  }
  return new Vec3(ax, ay, 0);
}

/** 按规范左上坐标把节点放到父节点（父节点须为设计尺寸居中） */
export function place(node: Node, b: Block, anchor?: 'top' | 'bottom' | 'middle'): Node {
  if (node.parent?.name.startsWith('Page_') && isFullScreenBlock(b)) {
    refreshViewport();
    node.getComponent(UITransform)?.setContentSize(viewW, viewH);
    node.setPosition(0, 0, 0);
    return node;
  }
  const a = anchor ?? anchorOf(b);
  const screenCoordinates = !!(node.parent?.name.startsWith('Page_') || node.parent?.name.endsWith('_Mask'));
  node.setPosition(blockCenter({ ...b, anchor: a }, screenCoordinates));
  // A narrow WeChat viewport needs the *entire* authored layout scaled together.
  // Compressing centers alone made fixed-size key rows overlap the skill cards.
  if ((node.parent?.name.startsWith('Page_') || node.parent?.name.endsWith('_Mask')) && !isFullScreenBlock(b)) {
    const scale = shortViewportScale();
    node.setScale(scale, scale, 1);
  }
  return node;
}

function isFullScreenBlock(b: Block): boolean {
  return b.w >= DESIGN_SIZE.width - 10 && b.h >= DESIGN_SIZE.height - 40;
}

function shortViewportScale(): number {
  return Math.min(1, Math.max(0.5, (viewH - safeTop - safeBottom) / DESIGN_SIZE.height));
}

/** 规范坐标转父节点局部坐标（父节点按规范块放置时用） */
export function specPos(block: Block, b: Block): { x: number; y: number } {
  return {
    x: (b.x + b.w / 2) - (block.x + block.w / 2),
    y: (block.y + block.h / 2) - (b.y + b.h / 2),
  };
}

/**
 * 把规范绝对坐标转换为「父块」的局部块，使 place() 落点正好是相对父块的偏移。
 * 用于弹窗内元素：toLocalBlock(dialogBlock, childBlock) 后交给各类 add* 组件。
 */
export function toLocalBlock(parentB: Block, b: Block): Block {
  const p = specPos(parentB, b);
  return {
    x: p.x + DESIGN_SIZE.width / 2 - b.w / 2,
    y: DESIGN_SIZE.height / 2 - p.y - b.h / 2,
    w: b.w, h: b.h,
  };
}

/** 父节点局部块坐标（左上原点，尺寸取父节点 UITransform） */
function localPoint(parent: Node, x: number, y: number, w: number, h: number): Vec3 {
  const ut = parent.getComponent(UITransform);
  const pw = ut ? ut.contentSize.width : DESIGN_SIZE.width;
  const ph = ut ? ut.contentSize.height : DESIGN_SIZE.height;
  return new Vec3(x + w / 2 - pw / 2, ph / 2 - (y + h / 2), 0);
}

/** 在父节点内按「局部左上坐标」放贴图 */
export function addSpriteLocal(
  parent: Node, name: string, resPath: string, x: number, y: number, w: number, h: number,
): Sprite {
  const sprite = addSprite(parent, name, resPath, w, h);
  sprite.node.setPosition(localPoint(parent, x, y, w, h));
  return sprite;
}

/** 在父节点中心（0,0）等比装图：任何图都保持原始比例、以自身中心落位 */
export function addSpriteCenterContain(
  parent: Node, name: string, resPath: string, w: number, h: number, scale = 1,
): Sprite {
  const sprite = addSprite(parent, name, '', w, h);
  sprite.node.setPosition(0, 0);
  const node = sprite.node;
  loadSpriteFrame(resPath, (err, sf) => {
    if (err || !sf || !node.isValid) {
      if (!sf) console.warn('[UI] sprite missing:', resPath);
      return;
    }
    const r = sf.rect;
    const sw = r.width || sf.originalSize.width;
    const sh = r.height || sf.originalSize.height;
    if (!sw || !sh) return;
    const k = Math.min(w / sw, h / sh) * scale;
    sprite.spriteFrame = sf;
    node.getComponent(UITransform)!.setContentSize(sw * k, sh * k);
  });
  return sprite;
}

/** 在父节点内按「局部左上坐标」等比装图（不拉伸，居中） */
export function addSpriteLocalContain(
  parent: Node, name: string, resPath: string, x: number, y: number, w: number, h: number,
  scale = 1,
): Sprite {
  const sprite = addSprite(parent, name, '', w, h);
  sprite.node.setPosition(localPoint(parent, x, y, w, h));
  const node = sprite.node;
  loadSpriteFrame(resPath, (err, sf) => {
    if (err || !sf || !node.isValid) {
      if (!sf) console.warn('[UI] sprite missing:', resPath);
      return;
    }
    const r = sf.rect;
    const sw = r.width || sf.originalSize.width;
    const sh = r.height || sf.originalSize.height;
    if (!sw || !sh) return;
    const k = Math.min(w / sw, h / sh) * scale;
    sprite.spriteFrame = sf;
    node.getComponent(UITransform)!.setContentSize(sw * k, sh * k);
  });
  return sprite;
}

/** 在父节点内按「局部左上坐标」放圆角底板（与 addPanel 同风格，但坐标相对父节点） */
export function addPanelLocal(
  parent: Node, name: string, x: number, y: number, w: number, h: number,
  color: Color, radius = 16, opts: { shadow?: Color; shadowOffset?: number; border?: Color; borderWidth?: number } = {},
): Node {
  const node = makeNode(parent, name, w, h);
  node.setPosition(localPoint(parent, x, y, w, h));
  if (opts.shadow) {
    const sh = makeNode(node, 'Shadow', w, h);
    sh.setPosition(0, -(opts.shadowOffset ?? 5));
    const g = sh.addComponent(Graphics);
    g.fillColor = opts.shadow;
    g.roundRect(-w / 2, -h / 2, w, h, radius);
    g.fill();
  }
  addRoundRect(node, 'Bg', w, h, color, radius);
  // 描边必须画在底色之上，否则会被底色整片盖住（之前所有带 border 的控件都丢了描边）
  if (opts.border && opts.borderWidth) {
    const bd = makeNode(node, 'Border', w, h);
    const g = bd.addComponent(Graphics);
    g.strokeColor = opts.border;
    g.lineWidth = opts.borderWidth;
    g.roundRect(-w / 2, -h / 2, w, h, radius);
    g.stroke();
  }
  return node;
}

/** 十六进制颜色解析（兼容 #RRGGBB / rgba(...)） */
export function hexColor(value: string, alpha = 255): Color {
  const v = (value ?? '').trim();
  if (v.startsWith('#')) {
    const hex = v.slice(1);
    const n = parseInt(hex.length === 3
      ? hex.split('').map((c) => c + c).join('')
      : hex, 16);
    return new Color((n >> 16) & 255, (n >> 8) & 255, n & 255, alpha);
  }
  const m = v.match(/rgba?\(([^)]+)\)/);
  if (m) {
    const p = m[1].split(',').map((s) => parseFloat(s.trim()));
    const a = p.length > 3 ? p[3] : 1;
    return new Color(p[0], p[1], p[2], Math.round(a * 255));
  }
  return COLORS.ink;
}

export interface LabelOpts {
  fontSize?: number;
  color?: Color;
  bold?: boolean;
  align?: HorizontalTextAlignment;
  width?: number;
  height?: number;
  lineHeight?: number;
  outline?: Color;
  /** 多行文案：按 width 自动换行并纵向自适应 */
  wrap?: boolean;
}

/** 添加文字 Label（默认居中、粗体、深棕） */
export function addLabel(parent: Node, name: string, text: string, opts: LabelOpts = {}): Label {
  const fontSize = opts.fontSize ?? 24;
  const h = opts.height ?? (opts.lineHeight ?? fontSize + 6);
  const node = makeNode(parent, name, opts.width ?? 200, h);
  const label = node.addComponent(Label);
  label.string = text;
  label.fontSize = fontSize;
  label.lineHeight = opts.lineHeight ?? fontSize + 6;
  label.color = opts.color ?? COLORS.ink;
  label.isBold = opts.bold ?? true;
  label.horizontalAlign = opts.align ?? HorizontalTextAlignment.CENTER;
  label.verticalAlign = VerticalTextAlignment.CENTER;
  // NONE avoids the shared fixed-size CHAR atlas filling across repeated page/ad returns.
  label.cacheMode = Label.CacheMode.NONE;
  if (opts.wrap) {
    label.enableWrapText = true;
    label.overflow = Label.Overflow.RESIZE_HEIGHT;
  }
  if (opts.outline) {
    label.enableOutline = true;
    label.outlineColor = opts.outline;
    label.outlineWidth = 2;
  }
  return label;
}

/** 设置 Sprite 贴图（resources 路径，不含扩展名）——走同步缓存，页面重建不闪图 */
export function setSprite(sprite: Sprite, resPath: string): void {
  loadSpriteFrame(resPath, (err, sf) => {
    if (err || !sf) {
      console.warn('[UI] sprite missing:', resPath);
      return;
    }
    if (sprite.node.isValid) sprite.spriteFrame = sf;
  });
}

/** 添加 Sprite 节点并异步贴图 */
export function addSprite(parent: Node, name: string, resPath: string, width: number, height: number): Sprite {
  const node = makeNode(parent, name, width, height);
  const sprite = node.addComponent(Sprite);
  sprite.sizeMode = Sprite.SizeMode.CUSTOM;
  if (resPath) setSprite(sprite, resPath);
  return sprite;
}

/** 按规范块添加贴图（尺寸取自 w/h，没有贴图时退化为同尺寸空节点） */
export function addSpriteBlock(parent: Node, name: string, b: Block, resPath: string): Sprite {
  const sprite = addSprite(parent, name, resPath, b.w, b.h);
  place(sprite.node, b);
  return sprite;
}

/**
 * 等比装入：贴图按自身宽高比缩放到恰好放进 box，居中，绝不拉伸变形。
 * 用于 Logo、主角、各类图标（透明留白按裁剪后的实际像素计算，天然居中）。
 */
export function addSpriteContain(
  parent: Node, name: string, b: Block, resPath: string, opts: { scale?: number } = {},
): Sprite {
  const sprite = addSprite(parent, name, '', b.w, b.h);
  place(sprite.node, b);
  const node = sprite.node;
  const boxW = b.w;
  const boxH = b.h;
  const k0 = opts.scale ?? 1;
  loadSpriteFrame(resPath, (err, sf) => {
    if (err || !sf || !node.isValid) {
      if (!sf) console.warn('[UI] sprite missing:', resPath);
      return;
    }
    const r = sf.rect;
    const sw = r.width || sf.originalSize.width;
    const sh = r.height || sf.originalSize.height;
    if (!sw || !sh) return;
    const k = Math.min(boxW / sw, boxH / sh) * k0;
    sprite.spriteFrame = sf;
    node.getComponent(UITransform)!.setContentSize(sw * k, sh * k);
  });
  return sprite;
}

/** 把已有 Sprite 等比缩放到 box 内（居中），不改变节点中心位置 */
export function fitSpriteNode(sprite: Sprite, boxW: number, boxH: number, scale = 1): void {
  const apply = (sf: SpriteFrame): void => {
    if (!sprite.node.isValid) return;
    const r = sf.rect;
    const sw = r.width || sf.originalSize.width;
    const sh = r.height || sf.originalSize.height;
    if (!sw || !sh) return;
    const k = Math.min(boxW / sw, boxH / sh) * scale;
    sprite.spriteFrame = sf;
    sprite.node.getComponent(UITransform)!.setContentSize(sw * k, sh * k);
  };
  if (sprite.spriteFrame) apply(sprite.spriteFrame);
}

/** 在父节点局部坐标中添加贴图（x/y 为相对父节点中心的中心点） */
export function addSpriteAt(
  parent: Node, name: string, resPath: string, x: number, y: number, w: number, h: number,
): Sprite {
  const sprite = addSprite(parent, name, resPath, w, h);
  sprite.node.setPosition(x, y);
  return sprite;
}

/** 纯色圆角矩形（节点与绘制都在父节点局部坐标中居中） */
export function addRoundRect(
  parent: Node, name: string, width: number, height: number,
  color: Color, radius = 16,
): Graphics {
  const node = makeNode(parent, name, width, height);
  const g = node.addComponent(Graphics);
  g.fillColor = color;
  g.roundRect(-width / 2, -height / 2, width, height, radius);
  g.fill();
  return g;
}

/** 圆角矩形底板：可选描边 + 下方投影（卡通按压质感） */
export function addPanel(
  parent: Node, name: string, b: Block,
  color: Color, radius = 16, opts: { shadow?: Color; shadowOffset?: number; border?: Color; borderWidth?: number } = {},
): Node {
  const node = makeNode(parent, name, b.w, b.h);
  place(node, b);
  if (opts.shadow) {
    const sh = makeNode(node, 'Shadow', b.w, b.h);
    sh.setPosition(0, -(opts.shadowOffset ?? 5));
    const g = sh.addComponent(Graphics);
    g.fillColor = opts.shadow;
    g.roundRect(-b.w / 2, -b.h / 2, b.w, b.h, radius);
    g.fill();
  }
  const g = addRoundRect(node, 'Bg', b.w, b.h, color, radius);
  // 描边必须画在底色之后，否则会被底色整片盖住
  if (opts.border && opts.borderWidth) {
    const bd = makeNode(node, 'Border', b.w, b.h);
    const bg = bd.addComponent(Graphics);
    bg.strokeColor = opts.border;
    bg.lineWidth = opts.borderWidth;
    bg.roundRect(-b.w / 2, -b.h / 2, b.w, b.h, radius);
    bg.stroke();
  }
  return node;
}

/** 设置节点透明度（0~255） */
export function setNodeOpacity(node: Node, opacity: number): void {
  let ui = node.getComponent(UIOpacity);
  if (!ui) ui = node.addComponent(UIOpacity);
  ui.opacity = opacity;
}

/** 规范块内取相对坐标 */
export function localPos(b: Block): Vec3 {
  return blockCenter(b);
}

/**
 * 引擎实测文字渲染宽度（L1）：临时探针 Label 取 UITransform 宽，禁止再按字符数估宽。
 * 探针加入父节点以继承字体环境，测完即毁；返回值为设计单位 px。
 */
export function measureTextWidth(parent: Node, text: string, fontSize: number, bold = true): number {
  if (!text) return 0;
  const probe = makeNode(parent, '__measure__', 0, 0);
  const label = probe.addComponent(Label);
  label.string = text;
  label.fontSize = fontSize;
  label.isBold = bold;
  label.horizontalAlign = HorizontalTextAlignment.CENTER;
  label.verticalAlign = VerticalTextAlignment.CENTER;
  // NONE avoids the shared fixed-size CHAR atlas filling across repeated page/ad returns.
  label.cacheMode = Label.CacheMode.NONE;
  label.overflow = Label.Overflow.NONE;
  label.enableWrapText = false;
  try {
    // New NONE labels have no assembler until a forced flush; measure synchronously.
    label.updateRenderData(true);
    const w = probe.getComponent(UITransform)!.contentSize.width;
    if (!(w > 0) || !Number.isFinite(w)) {
      throw new Error('[UI] text measurement failed: ' + text);
    }
    return w;
  } finally {
    probe.removeFromParent();
    probe.destroy();
  }
}
