import { sys } from 'cc';

/**
 * 平台适配层：存档 / 广告 / 分享 / 震动 / 登录。
 * 业务逻辑只依赖本层接口，不直接耦合微信 / 抖音 SDK；双端分别在此实现。
 * 一期：本地存档 + 占位广告/分享回调；广告与分享在阶段 9 接入真实 SDK。
 */

const PREFIX = 'wsgw_';

export interface AdResult {
  /** 是否看完并发放奖励 */
  rewarded: boolean;
}

class PlatformBridge {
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

  // ---------- 激励视频广告（占位，阶段 9 接双端 SDK） ----------
  showRewardedAd(_scene: string, cb: (result: AdResult) => void): void {
    // TODO(阶段9): 微信 wx.createRewardedVideoAd / 抖音 tt 激励视频；未接入前默认发放奖励便于原型走通。
    console.warn('[Platform] rewarded ad placeholder:', _scene);
    cb({ rewarded: true });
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
