/** 轻量事件总线：页面/系统间解耦通信 */
type Handler = (payload?: any) => void;

class EventBus {
  private map = new Map<string, Set<Handler>>();

  on(event: string, handler: Handler, _target?: unknown): void {
    if (!this.map.has(event)) this.map.set(event, new Set());
    this.map.get(event)!.add(handler);
  }

  off(event: string, handler: Handler, _target?: unknown): void {
    this.map.get(event)?.delete(handler);
  }

  emit(event: string, payload?: any): void {
    this.map.get(event)?.forEach((h) => {
      try {
        h(payload);
      } catch (e) {
        console.error(`[EventBus] ${event} handler error`, e);
      }
    });
  }

  clear(): void {
    this.map.clear();
  }
}

export const bus = new EventBus();

/** 全局事件名常量 */
export const EV = {
  COIN_CHANGED: 'coin-changed',
  ENERGY_CHANGED: 'energy-changed',
  SKILL_CHANGED: 'skill-changed',
  PROGRESS_CHANGED: 'progress-changed',
  SETTING_CHANGED: 'setting-changed',
} as const;
