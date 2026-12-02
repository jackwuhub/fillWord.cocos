import { sys } from 'cc';
import { AD_UNITS } from '../config/GameConfig';

/**
 * 平台适配层：存档 / 广告 / 分享 / 震动 / 登录。
 * 业务逻辑只依赖本层接口，不直接耦合微信 / 抖音 SDK；双端分别在此实现。
 * 激励视频：微信 wx.createRewardedVideoAd / 抖音 tt.createRewardedVideoAd，单例缓存；
 * 广告位 ID 未配置或平台 API 不存在时走开发兜底（模拟成功 + 提示），保证预览可回归。
 * 分享 / 震动 / 客服本轮仍为占位。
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
    const wx = g.wx as { createRewardedVideoAd?: unknown } | undefined;
    const tt = g.tt as { createRewardedVideoAd?: unknown } | undefined;
    if (wx && typeof wx.createRewardedVideoAd === 'function') return 'wechat';
    if (tt && typeof tt.createRewardedVideoAd === 'function') return 'douyin';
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

    // 预览环境 / 广告位未配置 / 平台 API 不存在：开发兜底，模拟看完发奖，不阻断原型链路
    if (platform === 'web' || !unitId || !api || typeof api.createRewardedVideoAd !== 'function') {
      console.warn('[Platform] rewarded ad fallback:', scene, 'platform=', platform, 'unitId=', unitId || '(empty)');
      this.toast('广告位未配置，开发兜底');
      cb({ rewarded: true, reason: 'fallback' });
      return;
    }

    const entry = this.obtainRewardedAd(unitId, api);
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

  // ---------- 分享（占位） ----------
  share(_payload: { title: string; imageUrl?: string }, cb: (ok: boolean) => void): void {
    // TODO(阶段9): 微信 onShareAppMessage / 抖音 shareAppMessage
    console.warn('[Platform] share placeholder');
    cb(true);
  }

  // ---------- 震动反馈（阶段 9 接双端震动 API） ----------
  vibrate(_ms = 20): void {
    // TODO(阶段9): 微信 wx.vibrateShort / 抖音 tt.vibrateShort；当前占位忽略。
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
