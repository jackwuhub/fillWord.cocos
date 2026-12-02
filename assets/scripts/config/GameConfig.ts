import { Color } from 'cc';

/** 设计基准分辨率：iPhone 13 逻辑分辨率 390×844（竖屏 390:844） */
export const DESIGN_SIZE = { width: 390, height: 844 };

/** 配色变量（取自 AGENT.md §2.1，开发/出图沿用） */
export const COLORS = {
  ink: new Color(0x5a, 0x3e, 0x2b),
  ink2: new Color(0x9a, 0x7e, 0x63),
  cream: new Color(0xff, 0xf3, 0xd9),
  cream2: new Color(0xff, 0xe9, 0xbd),
  line: new Color(0xf3, 0xd9, 0xa4),
  wood: new Color(0xb5, 0x76, 0x3a),
  wood2: new Color(0x8f, 0x5a, 0x28),
  woodLight: new Color(0xd2, 0xa1, 0x66),
  blue: new Color(0x3f, 0xa9, 0xf5),
  blueDark: new Color(0x2b, 0x86, 0xcc),
  orange: new Color(0xff, 0xa6, 0x2b),
  orangeLight: new Color(0xff, 0xc2, 0x4b),
  orangeDark: new Color(0xd9, 0x82, 0x1a),
  purple: new Color(0x9b, 0x6b, 0xe8),
  purpleDark: new Color(0x7a, 0x4c, 0xc0),
  brown: new Color(0x5b, 0x3a, 0x22),
  green: new Color(0x3e, 0xcf, 0xb0),
  greenDark: new Color(0x2b, 0xa8, 0x8d),
  red: new Color(0xff, 0x5a, 0x5a),
  capsule: new Color(0x3e, 0x5a, 0x86),
  white: new Color(0xff, 0xff, 0xff),
  locked: new Color(0xb0, 0xb0, 0xb0),
  lockedDark: new Color(0x8a, 0x8a, 0x8a),
  lockedText: new Color(0x8a, 0x8a, 0x8a),
  navy: new Color(0x22, 0x38, 0x4f),
  silver: new Color(0xc9, 0xc9, 0xc9),
};

/** 数值配置（默认起步值，后续改本表即可调，不改逻辑代码） */
export const BALANCE = {
  /** 体力上限 */
  energyMax: 3,
  /** 开局体力 */
  energyStart: 3,
  /** 初始金币 */
  coinStart: 1250,
  /** 每关限时（秒） */
  timeLimit: 30,
  /** 最后 N 秒变红 + 滴答 */
  warnSeconds: 5,
  /** 通关基础金币 */
  coinReward: 100,
  /** 技能初始持有数量：消字 / 填字 / 加时 */
  skillStart: { erase: 3, fill: 5, time: 2 },
  /** 消字移除干扰字数量 */
  eraseCount: 3,
  /** 加时秒数 */
  timeAdd: 10,
  /** 体力自然恢复：每多少分钟 +1（一期可仅做展示） */
  energyRecoverMinutes: 30,
  /** 体力不足弹窗：文案与发奖共用此值 */
  energyDialogRecoverByShare: 1,
  energyDialogRecoverByAd: 1,
  /** 失败分享/广告恢复体力 */
  recoverByShare: 3,
  recoverByAd: 3,
  /** 技能用尽后看激励视频成功，补给的技能次数 */
  skillAdReward: 1,
};

/**
 * 激励视频广告位 ID（双端分别配置）。
 * 正式 ID 待用户提供：
 * - 微信：mp 后台 → 流量主 → 广告位管理，创建「激励视频」广告位后把 adUnitId 填入 wechat；
 * - 抖音：开放平台小游戏后台 → 广告组件 → 广告位管理，创建激励视频后把广告位 ID 填入 douyin。
 * 留空字符串时，开发/预览环境走兜底：模拟发奖 + console.warn + toast 提示，保证链路可回归；
 * 真机上未配置广告位时同样走兜底，不会崩溃。
 */
export const AD_UNITS = {
  wechat: '',
  douyin: '',
} as const;

/** 素材资源名（对应 resources/ui、resources/audio 下文件，不含扩展名） */
export const RES = {
  ui: {
    barFill: 'ui/bar-fill',
    plank: 'ui/plank',
    coin: 'ui/icon-coin',
    heart: 'ui/icon-heart',
    timer: 'ui/icon-timer',
    lock: 'ui/icon-lock',
    gear: 'ui/icon-gear',
    book: 'ui/icon-book',
    back: 'ui/icon-back',
    share: 'ui/icon-share',
    ad: 'ui/icon-ad',
    music: 'ui/icon-music',
    sound: 'ui/icon-sound',
    vibrate: 'ui/icon-vibrate',
    doc: 'ui/icon-doc',
    service: 'ui/icon-service',
    trash: 'ui/icon-trash',
    // 设置行彩色 chip 内的白色 glyph 变体（派生自同名彩色源，tools/make-white-icons.py）
    musicWhite: 'ui/icon-music-white',
    soundWhite: 'ui/icon-sound-white',
    vibrateWhite: 'ui/icon-vibrate-white',
    docWhite: 'ui/icon-doc-white',
    serviceWhite: 'ui/icon-service-white',
    trashWhite: 'ui/icon-trash-white',
    crown: 'ui/icon-crown',
    skillErase: 'ui/skill-erase',
    skillFill: 'ui/skill-fill',
    skillTime: 'ui/skill-time',
    heroCheer: 'ui/hero-cheer',
    heroCheerBust: 'ui/hero-cheer-bust',
    heroSad: 'ui/hero-sad',
    logoTitle: 'ui/logo-title',
    cellDone: 'ui/cell-done',
    cellCurrent: 'ui/cell-current',
    cellLocked: 'ui/cell-locked',
    keyCap: 'ui/key-cap',
    capsule: 'ui/capsule',
    qpill: 'ui/qpill',
    cardBlue: 'ui/card-blue',
    cardOrange: 'ui/card-orange',
    cardPurple: 'ui/card-purple',
    meme01: 'ui/meme-01',
    bgSplash: 'ui/bg-splash',
    bgHome: 'ui/bg-home',
    bgLevels: 'ui/bg-levels',
    bgGame: 'ui/bg-game',
    bgSettings: 'ui/bg-settings',
    artStart: 'ui/art-start',
    artSignLevels: 'ui/art-sign-levels',
    artBanner: 'ui/art-banner-home',
    artFailTitle: 'ui/art-fail-title',
    artFailRetry: 'ui/art-fail-retry',
    artEnergyTitle: 'ui/art-energy-title',
    artEnergyAd: 'ui/art-energy-ad',
    artEnergyShare: 'ui/art-energy-share',
    artEnergyWait: 'ui/art-energy-wait',
    artWinTitle: 'ui/art-win-title',
    artWinNext: 'ui/art-win-next',
    artWinSkin: 'ui/art-win-skin',
    artDi: 'ui/art-di',
    artGuan: 'ui/art-guan',
    artNums: ['ui/art-num-0', 'ui/art-num-1', 'ui/art-num-2', 'ui/art-num-3', 'ui/art-num-4',
      'ui/art-num-5', 'ui/art-num-6', 'ui/art-num-7', 'ui/art-num-8', 'ui/art-num-9'],
  },
  audio: {
    bgmHome: 'audio/bgm-home',
    bgmGame: 'audio/bgm-game',
    click: 'audio/sfx-click',
    fill: 'audio/sfx-fill',
    undo: 'audio/sfx-undo',
    popup: 'audio/sfx-popup',
    correct: 'audio/sfx-correct',
    wrong: 'audio/sfx-wrong',
    tick: 'audio/sfx-tick',
    win: 'audio/sfx-win',
    fail: 'audio/sfx-fail',
    erase: 'audio/sfx-erase',
    skillFill: 'audio/sfx-skillfill',
    time: 'audio/sfx-time',
    coin: 'audio/sfx-coin',
    card: 'audio/sfx-card',
  },
} as const;
