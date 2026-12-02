import { sys } from 'cc';
import { AD_UNITS } from '../config/GameConfig';

/**
 * 平台适配层：存档 / 广告 / 分享 / 震动 / 登录。
 * 业务逻辑只依赖本层接口，不直接耦合微信 / 抖音 SDK；双端分别在此实现。
 * 激励视频：微信 wx.createRewardedVideoAd / 抖音 tt.createRewardedVideoAd，单例缓存；
 * 广告位尚未配置时明确模拟广告完成；配置正式 ID 后使用真实广告完成回调。
 * 分享与短震动调用平台能力；客服暂为占位。
 */

const PREFIX = 'wsgw_';

export interface AdResult {
  /** 是否看完并发放奖励 */
  rewarded: boolean;
  /** cancel=中途关闭/未看完；error=加载或播放失败；fallback=开发兜底模拟成功 */
  reason?: 'cancel' | 'error' | 'fallback';
}

type AdPlatform = 'wechat' | 'douyin' | 'web';

interface RewardedEntry {
  instance: {
    onLoad: (cb: () => void) => void;
    onError: (cb: (err: unknown) => void) => void;
    onClose: (cb: (res: { isEnded?: boolean } | null) => void) => void;
    load: () => Promise<unknown> | unknown;
    show: () => Promise<unknown> | unknown;
  };
  loaded: boolean;
  failed: boolean;
  pending: Array<(result: AdResult) => void>;
}

class PlatformBridge {
  /** 广告实例按广告位 ID 单例缓存（同一广告位复用组件，避免重复 create） */
  private adCache = new Map<string, RewardedEntry>();
  /** 兜底 toast 钩子（由 Bootstrap 注入页面根节点；未注入时降级为 console.warn） */
  private toastFn: ((msg: string) => void) | null = null;
  /** 一个主动分享动作至多结算一次，避免快速连点叠加奖励。 */
  private sharePending = false;

  setToastHandler(fn: ((msg: string) => void) | null): void {
    this.toastFn = fn;
  }

  private toast(msg: string): void {
    if (this.toastFn) this.toastFn(msg);
    else console.warn('[Platform]', msg);
  }

  // ---------- 本地存档 ----------
  save(key: string, value: unknown): void {
    try {
      sys.localStorage.setItem(PREFIX + key, JSON.stringify(value));
    } catch (e) {
      console.warn('[Platform] save failed', key, e);
    }
  }

  load<T>(key: string, fallback: T): T {
    try {
      const raw = sys.localStorage.getItem(PREFIX + key);
      return raw ? (JSON.parse(raw) as T) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  remove(key: string): void {
    sys.localStorage.removeItem(PREFIX + key);
  }

  // ---------- 平台探测 ----------
  private detectPlatform(): AdPlatform {
    const g = globalThis as Record<string, unknown>;
    if (g.wx) return 'wechat';
    if (g.tt) return 'douyin';
    return 'web';
  }

  private platformApi(platform: AdPlatform): { createRewardedVideoAd?: (opts: { adUnitId: string }) => RewardedEntry['instance'] } | undefined {
    const g = globalThis as Record<string, unknown>;
    return platform === 'wechat' ? (g.wx as never) : platform === 'douyin' ? (g.tt as never) : undefined;
  }

  // ---------- 激励视频广告（双端真实 API + 开发兜底） ----------
  showRewardedAd(scene: string, cb: (result: AdResult) => void): void {
    const platform = this.detectPlatform();
    const unitId = platform === 'wechat' ? AD_UNITS.wechat : platform === 'douyin' ? AD_UNITS.douyin : '';
    const api = this.platformApi(platform);

    // 用户确认广告位尚未配置时先模拟观看完成；正式 ID 配好后走 SDK。
    if (platform === 'web' || !unitId) {
      console.warn('[Platform] rewarded ad simulated:', scene, 'platform=', platform, 'unitId=', unitId || '(empty)');
      this.toast('广告测试模式：模拟观看成功');
      cb({ rewarded: true, reason: 'fallback' });
      return;
    }
    if (!api || typeof api.createRewardedVideoAd !== 'function') {
      console.warn('[Platform] rewarded ad unavailable:', scene, 'platform=', platform);
      this.toast('广告位未配置，请稍后再试');
      cb({ rewarded: false, reason: 'error' });
      return;
    }

    const entry = this.obtainRewardedAd(unitId, api);
    // 同一条激励视频只能结算一次；快速连点不能把多个发奖回调挂到同一视频上。
    if (entry.pending.length > 0) {
      cb({ rewarded: false, reason: 'error' });
      return;
    }
    entry.pending.push(cb);

    const failPending = (reason: 'error') => {
      const pending = entry.pending.splice(0);
      pending.forEach((c) => c({ rewarded: false, reason }));
    };

    // show 失败先 load 再重试一次；仍失败则回调不发奖
    const retryShow = () => {
      const loadP = entry.instance.load();
      const afterLoad = loadP && typeof (loadP as Promise<unknown>).then === 'function'
        ? (loadP as Promise<unknown>) : Promise.resolve();
      afterLoad
        .then(() => entry.instance.show())
        .catch((err: unknown) => {
          console.warn('[Platform] rewarded ad load/show retry failed', scene, err);
          this.toast('广告播放失败，请稍后再试');
          failPending('error');
        });
    };

    if (entry.failed) {
      entry.failed = false;
      entry.instance.load();
    }
    const showP = entry.instance.show();
    if (showP && typeof (showP as Promise<unknown>).catch === 'function') {
      (showP as Promise<unknown>).catch(() => retryShow());
    }
  }

  /** 按广告位 ID 取/建单例激励视频组件，只绑定一次 onLoad/onError/onClose */
  private obtainRewardedAd(
    unitId: string,
    api: { createRewardedVideoAd?: (opts: { adUnitId: string }) => RewardedEntry['instance'] },
  ): RewardedEntry {
    const cached = this.adCache.get(unitId);
    if (cached) return cached;

    const instance = api.createRewardedVideoAd!({ adUnitId: unitId });
    const entry: RewardedEntry = { instance, loaded: false, failed: false, pending: [] };

    instance.onLoad(() => {
      entry.loaded = true;
      entry.failed = false;
    });
    instance.onError((err) => {
      entry.failed = true;
      entry.loaded = false;
      console.warn('[Platform] rewarded ad onError', unitId, err);
      this.toast('广告加载失败，请稍后再试');
      const pending = entry.pending.splice(0);
      pending.forEach((c) => c({ rewarded: false, reason: 'error' }));
    });
    instance.onClose((res) => {
      // 仅完整播放（isEnded=true）才发奖；中途关闭 / 未看完不发奖
      const rewarded = !!(res && res.isEnded);
      const pending = entry.pending.splice(0);
      pending.forEach((c) => c({ rewarded, reason: rewarded ? undefined : 'cancel' }));
    });

    this.adCache.set(unitId, entry);
    return entry;
  }

  // ---------- 主动分享 ----------
  share(payload: { title: string; imageUrl?: string }, cb: (ok: boolean) => void): void {
    const g = globalThis as Record<string, unknown>;
    type ShareOptions = { title: string; imageUrl?: string; success: () => void; fail: (error?: unknown) => void };
    const wx = g.wx as { shareAppMessage?: (opts: ShareOptions) => void } | undefined;
    const tt = g.tt as { shareAppMessage?: (opts: ShareOptions) => void } | undefined;
    const api = typeof wx?.shareAppMessage === 'function' ? wx : tt;
    if (!api?.shareAppMessage) {
      this.toast('当前环境暂不支持分享');
      cb(false);
      return;
    }
    if (this.sharePending) {
      this.toast('分享正在进行中');
      cb(false);
      return;
    }
    this.sharePending = true;
    // 微信部分基础库不会触发主动分享的 success。优先用 success/fail，
    // 返回游戏前台时兜底结算；未收到任何生命周期事件时有界超时兜底。
    // 平台不能证明好友实际收到，取消时也可能触发兜底成功。
    const wxShare = api === wx;
    const wxLifecycle = wx as (typeof wx & {
      onHide?: (fn: () => void) => void;
      onShow?: (fn: () => void) => void;
      offHide?: (fn: () => void) => void;
      offShow?: (fn: () => void) => void;
    }) | undefined;
    const lifecycleSupported = wxShare && !!wxLifecycle?.onHide && !!wxLifecycle?.onShow
      && !!wxLifecycle?.offHide && !!wxLifecycle?.offShow;
    let hidden = false;
    let completed = false;
    let fallbackTimer: ReturnType<typeof setTimeout> | null = null;
    const onHide = (): void => { hidden = true; };
    const onShow = (): void => { if (hidden) finish(true); };
    const finish = (ok: boolean): void => {
      if (completed) return;
      completed = true;
      this.sharePending = false;
      if (fallbackTimer !== null) clearTimeout(fallbackTimer);
      if (lifecycleSupported) {
        wxLifecycle?.offHide?.(onHide);
        wxLifecycle?.offShow?.(onShow);
      }
      cb(ok);
    };
    try {
      if (lifecycleSupported) {
        wxLifecycle?.onHide?.(onHide);
        wxLifecycle?.onShow?.(onShow);
      }
      api.shareAppMessage({
        title: payload.title,
        ...(payload.imageUrl ? { imageUrl: payload.imageUrl } : {}),
        success: () => finish(true),
        fail: (err) => { console.warn('[Platform] share failed', err); finish(false); },
      });
      if (wxShare && !completed) fallbackTimer = setTimeout(() => finish(true), 3000);
    } catch (err) {
      console.warn('[Platform] share unavailable', err);
      finish(false);
    }
  }

  // ---------- 短震动 ----------
  vibrate(enabled = true): void {
    if (!enabled) return;
    const g = globalThis as Record<string, unknown>;
    const wx = g.wx as { vibrateShort?: (opts: { type: 'light' }) => void } | undefined;
    const tt = g.tt as { vibrateShort?: (opts: Record<string, never>) => void } | undefined;
    try {
      if (typeof wx?.vibrateShort === 'function') wx.vibrateShort({ type: 'light' });
      else if (typeof tt?.vibrateShort === 'function') tt.vibrateShort({});
      else if (typeof navigator !== 'undefined') navigator.vibrate?.(20);
    } catch (err) {
      console.warn('[Platform] vibrate unavailable', err);
    }
  }

  // ---------- 清除缓存 ----------
  clearCache(cb?: () => void): void {
    // 只清业务存档，不动系统与平台登录态；设置项保留
    this.remove('save');
    console.warn('[Platform] clear cache done');
    cb?.();
  }

  // ---------- 客服入口（占位，双端各自跳转客服会话） ----------
  service(cb?: () => void): void {
    // TODO(阶段9): 微信 wx.openCustomerServiceChat / 抖音客服入口
    console.warn('[Platform] service placeholder');
    cb?.();
  }
}

export const platform = new PlatformBridge();
