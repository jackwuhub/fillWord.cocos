import { Node, Component, UITransform, Size } from 'cc';
import { DESIGN_SIZE } from '../config/GameConfig';
import { fillWidget, onViewportRelayout, refreshViewport } from './UIUtil';
import { showToast } from './Toast';

export interface IPage extends Component {
  onShow?(data?: unknown): void;
  onHide?(): void;
}

type PageCtor = new () => IPage;

interface Entry {
  node: Node;
  comp: IPage;
  overlay: boolean;
  /** 最近一次 onShow 入参，视口变化重排时原样回放 */
  lastData?: unknown;
}

/**
 * 页面跳转唯一状态机（I1）：
 * splash→home；home→levels/settings/energy/backpack；levels→game/home；
 * game→win/fail/levels/energy/skillad；win→game/levels/energy；
 * fail→game/energy/levels；energy→来源页（home/levels/game）；
 * skillad→game；settings→home。
 * 弹窗回弹窗（energy→fail/win）由 openOverlay 重开覆盖层，不走 show。
 */
const TRANSITIONS: Record<string, string[]> = {
  splash: ['home'],
  home: ['levels', 'settings', 'energy', 'backpack'],
  backpack: ['home', 'levels', 'settings', 'energy'],
  levels: ['game', 'home'],
  game: ['win', 'fail', 'levels', 'energy', 'skillad'],
  win: ['game', 'levels', 'energy'],
  fail: ['game', 'energy', 'levels'],
  energy: ['home', 'levels', 'game'],
  skillad: ['game'],
  settings: ['home'],
};

/** 合法来源标识：普通页 + 结算 / 补给弹窗 */
export type DialogSource = 'home' | 'levels' | 'game' | 'win' | 'fail' | 'skillad';

/**
 * 页面路由：普通页面切换 + 弹窗覆盖层。
 * 普通页面互斥显示；overlay（弹窗）叠加在当前页面之上，不关闭底层。
 */
class PageManager {
  private root!: Node;
  private entries = new Map<string, Entry>();
  private ctors = new Map<string, { ctor: PageCtor; overlay: boolean }>();
  /** 当前可见的普通页面名（弹窗来源推断用） */
  private plainPage = 'splash';
  /** 各弹窗弹起时的来源（fail/win/home/levels/game） */
  private overlaySource = new Map<string, string>();
  /** 弹窗打开栈：从弹窗开另一弹窗时压栈，被压下的弹窗节点隐藏（保留来源供回程重开），任意时刻至多一层遮罩可见 */
  private overlayStack: string[] = [];
  /** 最近一次弹起的覆盖层（供其关闭后的回程跳转做迁移校验） */
  private lastOverlay: string | null = null;

  init(root: Node): void {
    this.root = root;
    // 视口/安全区变化：刷新缓存后重建当前活跃页与弹窗，按新安全带重新落位
    onViewportRelayout(() => this.relayout());
  }

  /** 视口变化后重排：对所有活跃页面回放最近一次 onShow，触发重建落位 */
  relayout(): void {
    refreshViewport();
    this.entries.forEach((e, key) => {
      if (!e.node.active) return;
      // onShow(game) starts a new round and consumes energy. A viewport event
      // must never replay gameplay or restart the splash timer.
      if (key === 'game' || key === 'splash') return;
      try { e.comp.onShow?.(e.lastData); } catch (err) { this.report(key, err); }
    });
  }

  register(name: string, ctor: PageCtor, overlay = false): void {
    this.ctors.set(name, { ctor, overlay });
  }

  private ensure(name: string): Entry {
    const existing = this.entries.get(name);
    if (existing) return existing;

    const meta = this.ctors.get(name)!;
    const node = new Node(`Page_${name}`);
    node.parent = this.root;
    const ut = node.addComponent(UITransform);
    ut.setContentSize(new Size(DESIGN_SIZE.width, DESIGN_SIZE.height));
    fillWidget(node);
    const comp = node.addComponent(meta.ctor) as IPage;
    const entry: Entry = { node, comp, overlay: meta.overlay };
    this.entries.set(name, entry);
    node.active = false;
    return entry;
  }

  /** 当前处于弹起状态的覆盖层名（无则 null） */
  private activeOverlay(): string | null {
    return this.overlayStack.length ? this.overlayStack[this.overlayStack.length - 1] : null;
  }

  /** 迁移表校验：不在表内的跳转打告警（不阻断，交由主控仲裁）；同页重入不算越界 */
  private checkTransition(from: string, to: string): void {
    if (from === to) return;
    const allowed = TRANSITIONS[from];
    if (!allowed || allowed.indexOf(to) < 0) {
      console.warn(`[nav] 越界跳转 ${from} → ${to}（不在 I1 迁移表内）`);
    }
  }

  /** 显示普通页面（关闭其他普通页面，保留弹窗层） */
  show(name: string, data?: unknown): void {
    // 弹窗触发的回程跳转，迁移表 from 取弹起/刚关闭的覆盖层；否则取当前普通页
    const from = this.activeOverlay() ?? this.lastOverlay ?? this.plainPage;
    this.checkTransition(from, name);
    this.lastOverlay = null;
    const entry = this.ensure(name);
    entry.lastData = data;
    this.bringToFront(entry);
    this.plainPage = name;
    this.entries.forEach((e, key) => {
      if (e.overlay) return;
      const active = key === name;
      e.node.active = active;
      if (active) {
        try { e.comp.onShow?.(data); } catch (err) { this.report(name, err); }
      } else {
        try { e.comp.onHide?.(); } catch (err) { this.report(name, err); }
      }
    });
  }

  /** 显示弹窗覆盖层；data.source 显式指定来源，缺省回退到当前普通页 */
  openOverlay(name: string, data?: unknown): void {
    const src = (data as { source?: string } | undefined)?.source;
    const source = src ?? this.plainPage;
    this.overlaySource.set(name, source);
    this.lastOverlay = name;
    const entry = this.ensure(name);
    entry.lastData = data;
    // 压栈前隐藏其余已打开弹窗节点：避免双层遮罩堆叠压暗背景；来源映射保留供回程重开
    this.entries.forEach((e, key) => {
      if (e.overlay && key !== name) e.node.active = false;
    });
    this.overlayStack = this.overlayStack.filter((k) => k !== name);
    this.overlayStack.push(name);
    this.bringToFront(entry);
    entry.node.active = true;
    try { entry.comp.onShow?.(data); } catch (err) { this.report(name, err); }
  }

  /** 弹窗来源（home/levels/game/win/fail），未记录时回退当前普通页 */
  getSource(name: string): DialogSource {
    const src = this.overlaySource.get(name) ?? this.plainPage;
    const valid: DialogSource[] = ['home', 'levels', 'game', 'win', 'fail', 'skillad'];
    return valid.indexOf(src as DialogSource) >= 0 ? (src as DialogSource) : 'home';
  }

  /** 当前可见普通页面名 */
  getPlainPage(): string {
    return this.plainPage;
  }

  /** 保证目标页/弹窗在渲染与触摸派发顺序上都位于最上层 */
  private bringToFront(entry: Entry): void {
    const siblings = this.root.children.length;
    if (entry.node.getSiblingIndex() !== siblings - 1) entry.node.setSiblingIndex(siblings - 1);
  }

  /** 关闭弹窗；若栈下还有被压下的弹窗（如 fail→energy），恢复其节点并刷新内容 */
  closeOverlay(name: string): void {
    const entry = this.entries.get(name);
    if (entry) {
      entry.node.active = false;
      entry.comp.onHide?.();
    }
    this.overlayStack = this.overlayStack.filter((k) => k !== name);
    this.overlaySource.delete(name);
    const prev = this.overlayStack[this.overlayStack.length - 1];
    if (prev) {
      const pe = this.entries.get(prev);
      if (pe) {
        pe.node.active = true;
        this.bringToFront(pe);
        try { pe.comp.onShow?.(); } catch (err) { this.report(prev, err); }
      }
    }
  }

  closeAllOverlays(): void {
    this.entries.forEach((e) => {
      if (e.overlay) {
        e.node.active = false;
        e.comp.onHide?.();
      }
    });
    this.overlayStack = [];
    this.overlaySource.clear();
    this.lastOverlay = null;
  }

  /** 页面构建异常兜底：控制台 + 屏幕提示，避免白屏无信息 */
  private report(name: string, err: unknown): void {
    const msg = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
    console.error(`[page:${name}]`, err);
    if (this.root && this.root.isValid) showToast(this.root, `ERR ${name} ${msg}`.slice(0, 60), 6);
  }

  getPage<T extends IPage>(name: string): T | null {
    return (this.entries.get(name)?.comp as T) ?? null;
  }
}

export const pages = new PageManager();
