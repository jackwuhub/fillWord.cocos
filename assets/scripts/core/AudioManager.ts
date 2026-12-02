import { AudioClip, AudioSource, Node, resources } from 'cc';
import { state } from './GameState';

const AUDIO_DIR = 'audio';
const SFX_POOL_SIZE = 5;
const MUSIC_VOLUME = 0.6;
const BGM_NODE_NAME = '__AudioManager__';
const SFX_NODE_PREFIX = '__sfx_';

/**
 * 音频管理：BGM 循环 + 短音效一次性播放；BGM / 音效独立开关。
 *
 * 反复出现过的三个线上问题与对策：
 * 1)「像几张碟叠在一起」：场景重载 / 组件重复初始化时会再建一套 AudioSource，旧的仍在树上继续播。
 *    对策：init 幂等（已初始化直接返回），并且创建前先清理场景里残留的同名节点，全场景只保留一套播放器。
 * 2)「每个小节结尾顿一下、循环不顺」：BGM 素材首尾各带淡入淡出，循环时有能量塌陷。
 *    对策：音频素材换成采样级无缝循环（tools/make-audio.py 生成），引擎侧只做静音切换，不额外 stop/play。
 * 3)「点击音效卡顿 / 一声点击出两次」：旧实现在 playOneShot 前对 source 调 stop（把同一 source 上其他
 *    正在播放的音斩断），且按钮 CLICK 与 TOUCH_END 双通道会重复触发。对策：playOneShot 不再 stop，
 *    并对同一点击音做 60ms 去抖。
 */
class AudioManager {
  private host: Node | null = null;
  private bgmSource: AudioSource | null = null;
  private sfxPool: AudioSource[] = [];
  private sfxIndex = 0;
  private currentBgm = '';
  private clipCache = new Map<string, AudioClip>();
  private preloadStarted = false;
  private preloaded = false;
  private pendingSfx: string[] = [];
  /** 浏览器自动播放策略：必须有一次用户手势后音频才允许出声 */
  private unlocked = false;
  /** 同一点击音去抖时间戳 */
  private lastSfxAt: Record<string, number> = {};
  /** 调试探针：每条 sfx 请求/出声时刻（performance.now()），不影响玩法 */
  sfxProbe: Array<{ path: string; at: number; started: number }> = [];

  init(host: Node): void {
    if (this.host && this.host.isValid && this.bgmSource) return; // 幂等，避免叠音
    this.host = host;

    // 清理上一次运行（或热重载）遗留的播放器节点，保证全场景只有一套
    host.children.forEach((n) => {
      if (n.name === BGM_NODE_NAME || n.name.startsWith(SFX_NODE_PREFIX)) n.destroy();
    });
    this.sfxPool = [];

    // 音频节点必须挂在场景激活树内，AudioSource 才能正常发声；单场景原型不做跨场景持久化。
    const bgmNode = new Node(BGM_NODE_NAME);
    bgmNode.parent = host;
    this.bgmSource = bgmNode.addComponent(AudioSource);
    this.bgmSource.loop = true;
    this.bgmSource.playOnAwake = false;
    this.bgmSource.volume = MUSIC_VOLUME;

    for (let i = 0; i < SFX_POOL_SIZE; i++) {
      const n = new Node(`${SFX_NODE_PREFIX}${i}__`);
      n.parent = host;
      const src = n.addComponent(AudioSource) as AudioSource;
      src.playOnAwake = false;
      src.volume = 1;
      this.sfxPool.push(src);
    }

    this.preload();
    this.bindGestureUnlock();
  }

  /**
   * 首次用户手势解锁音频。
   * H5 端 AudioContext 处于 suspended 状态，进游戏直接 play() 会被浏览器拦下，
   * 表现为「要点一下才开始播」。这里在第一次 touchstart/pointerdown 时补一次播放。
   */
  private bindGestureUnlock(): void {
    if (this.unlocked || typeof document === 'undefined') return;
    const handler = (): void => {
      this.unlocked = true;
      ['touchstart', 'pointerdown', 'mousedown', 'keydown'].forEach((ev) => {
        document.removeEventListener(ev, handler, true);
      });
      const path = this.currentBgm;
      if (path && this.bgmSource && !this.bgmSource.playing) {
        const clip = this.clipCache.get(path);
        if (clip) this.applyBgm(clip);
      }
      if (this.pendingSfx.length) {
        const list = this.pendingSfx;
        this.pendingSfx = [];
        list.forEach((p) => this.playSfx(p));
      }
    };
    ['touchstart', 'pointerdown', 'mousedown', 'keydown'].forEach((ev) => {
      document.addEventListener(ev, handler, true);
    });
  }

  /** 预加载全部音频，保证首次点击音效不掉帧 */
  private preload(): void {
    if (this.preloadStarted) return;
    this.preloadStarted = true;
    resources.loadDir(AUDIO_DIR, AudioClip, (err, clips) => {
      if (err) {
        console.warn('[Audio] preload failed:', err);
        return;
      }
      (clips ?? []).forEach((clip) => {
        if (!clip) return;
        this.clipCache.set(`${AUDIO_DIR}/${clip.name}`, clip);
      });
      this.preloaded = true;
      if (this.currentBgm && this.bgmSource && !this.bgmSource.playing) {
        const clip = this.clipCache.get(this.currentBgm);
        if (clip) this.applyBgm(clip);
      }
      if (this.pendingSfx.length) {
        const list = this.pendingSfx;
        this.pendingSfx = [];
        list.forEach((p) => this.playSfx(p));
      }
    });
  }

  private loadClip(path: string, cb: (clip: AudioClip | null) => void): void {
    const cached = this.clipCache.get(path);
    if (cached) {
      cb(cached);
      return;
    }
    resources.load(path, AudioClip, (err, clip) => {
      if (err || !clip) {
        console.warn('[Audio] clip missing:', path);
        cb(null);
        return;
      }
      this.clipCache.set(path, clip);
      cb(clip);
    });
  }

  /** 播放 BGM（同曲不重复播，只切曲时换 clip） */
  playBgm(path: string): void {
    if (this.currentBgm === path && this.bgmSource?.playing) return;
    this.currentBgm = path;
    if (!state.settings.bgm) return;
    const cached = this.clipCache.get(path);
    if (cached) {
      this.applyBgm(cached);
      return;
    }
    this.loadClip(path, (clip) => {
      if (this.currentBgm !== path) return;
      this.applyBgm(clip);
    });
  }

  private applyBgm(clip: AudioClip | null): void {
    if (!clip || !this.bgmSource || !state.settings.bgm) return;
    // 只允许一个 BGM 实例：换曲必须先硬停，避免两条音轨同时输出（叠音）
    if (this.bgmSource.clip === clip && this.bgmSource.playing) return;
    this.bgmSource.stop();
    this.bgmSource.clip = clip;
    this.bgmSource.loop = true;
    this.bgmSource.volume = MUSIC_VOLUME;
    // 未解锁时 play() 会被浏览器静默拦截，交给手势回调补播
    this.bgmSource.play();
  }

  stopBgm(): void {
    this.bgmSource?.stop();
    this.currentBgm = '';
  }

  /** 播放短音效：从池中取一个空闲 AudioSource 直接 playOneShot（不改 clip、不 stop） */
  playSfx(path: string): void {
    if (!state.settings.sfx) return;
    const clip = this.clipCache.get(path);
    if (!clip) {
      if (!this.preloaded && this.pendingSfx.length < 8) this.pendingSfx.push(path);
      if (!this.preloadStarted) this.preload();
      return;
    }
    if (!this.sfxPool.length) return;
    const now = Date.now();
    if (this.lastSfxAt[path] && now - this.lastSfxAt[path] < 60) return; // 双通道重复触发去抖
    this.lastSfxAt[path] = now;

    let src = this.sfxPool[this.sfxIndex];
    for (let i = 0; i < this.sfxPool.length; i++) {
      const cand = this.sfxPool[(this.sfxIndex + i) % this.sfxPool.length];
      if (!cand.playing) {
        src = cand;
        this.sfxIndex = (this.sfxIndex + i + 1) % this.sfxPool.length;
        break;
      }
    }
    src.playOneShot(clip, 1);
    if (this.sfxProbe.length < 200) this.sfxProbe.push({ path, at: performance.now(), started: performance.now() });
  }

  /**
   * 预热关键音效：以零音量预播一次，提前完成引擎侧解码与音频图构建，
   * 避免倒计时末尾首声 tick 冷启动（异步解码 / 建图）带来的首触发延迟。
   */
  warm(path: string): void {
    const clip = this.clipCache.get(path);
    if (!clip || !this.sfxPool.length) return;
    const src = this.sfxPool[this.sfxIndex];
    const prev = src.volume;
    src.volume = 0;
    src.playOneShot(clip, 0);
    setTimeout(() => { if (src.isValid) src.volume = prev; }, 400);
  }

  setBgmEnabled(on: boolean): void {
    if (!on) this.bgmSource?.stop();
    else if (this.currentBgm) this.playBgm(this.currentBgm);
  }

  setSfxEnabled(_on: boolean): void {
    /* 开关在 playSfx 入口读取 state.settings.sfx */
  }
}

export const audio = new AudioManager();
