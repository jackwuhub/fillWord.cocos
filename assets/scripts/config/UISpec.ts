/**
 * 自动生成文件，请勿手改。
 * 源：agents/design/ui-spec.json（version 2.4.6）
 * 重新生成：node tools/gen-ui-spec.mjs
 * 规范：任何界面改动先改 agents/design/ui-spec.json，再生成本文件，最后改页面代码。
 */

export interface SpecBlock {
  x: number; y: number; w: number; h: number;
  text?: string; font?: number; color?: string; asset?: string; radius?: number; chip?: string;
  minFillRatio?: number;
  fillHeightRatio?: number;
  track?: string; trackAlpha?: number; fill?: string;
  icon?: { asset?: string; glyph?: string; size?: number };
  rightIcon?: { asset?: string; glyph?: string; size?: number };
  gap?: number;
  padding?: number;
  anchor?: "top" | "bottom" | "middle";
}

export const SPEC_BASE = { width: 390, height: 844 } as const;

export const QA_STYLE = {"runtimeLayout":{"menuBottomGap":8,"description":"微信右上系统胶囊底边以下留白；页面标题牌置于安全区下方，顶部控件按实测菜单坐标排布。","headerResourceGap":10},"settings":{"chip":46,"padL":13,"icon":30,"chipRadius":14,"linkWidth":86,"linkHeight":34,"knobInset":4,"knobDiameter":"h-11","material":"紧凑木牌，与关卡标题牌同尺寸、同一行居中","titleWidth":138,"titleHeight":52},"home":{"hero":"纵向主视觉框 232×340；主视觉及挑战/背包/设置组较基准整体上移 36px，标题区按安全带适配与顶部资源胶囊留出可视间隔。"},"backpack":{"coinIconInset":14,"coinRightInset":21},"game":{"questionPartGap":8,"questionInset":12,"segmentPad":0,"minQuestionFont":16,"resourceTimerGap":10,"memeGap":6,"description":"资源、计时、梗图和题干按实际安全区连续排布；梗图在计时与题干之间居中并保持最小间距；题干按引擎实测文本宽度与空格槽作为连续元素统一留缝、整组居中；问号标签在槽位中心对齐","timeSkillFeedback":{"duration":1.5,"dim":"rgba(29,33,41,0.58)","timerGlowPadding":7,"timerGlowColor":"#FFD45A","candidateBadgeWidth":138,"candidateBadgeHeight":48,"description":"成功使用加时卡后暂停交互与倒计时 1.5 秒；灰化全页并将原计时行提至遮罩上方，金色框固定亮在进度条位置。紫色技能卡先在技能卡原位做一次 Q 弹，再沿弧线加速旋转飞向计时条；候选字网格上方显示时钟图标与 +10秒。结束后移除效果并恢复倒计时。","cardWidth":64,"cardHeight":82,"cardIconSize":38,"cardIconY":8,"cardNameFont":13,"cardNameY":-28,"cardStartOffsetX":0,"cardStartOffsetY":8,"cardDrawDelay":0.08,"cardBounceLift":14,"cardBouncePeakScaleX":0.92,"cardBouncePeakScaleY":1.2,"cardBounceSquashScaleX":1.12,"cardBounceSquashScaleY":0.86,"cardBounceSettleScaleX":0.97,"cardBounceSettleScaleY":1.07,"cardBounceUpDuration":0.14,"cardBounceDownDuration":0.1,"cardBounceSettleDuration":0.12,"cardBounceReturnDuration":0.08,"cardFlightDuration":0.72,"cardArcHeight":64,"cardArcOffsetX":0,"cardArrivalScale":0.3,"cardRotation":540,"badgeStartScale":0.75,"badgeOvershootScale":1.08,"badgePopDuration":0.24,"badgeSettleDuration":0.18},"eraseSkillFeedback":{"dim":"rgba(29,33,41,0.58)","description":"成功使用消字卡后暂停倒计时与输入并灰化全页；所有将被消除的错误候选字同时以金色框突出，随后从技能卡位置同时飞出多张小蓝色消字卡，各自撞击对应目标，全部撞击完成后统一移除候选并恢复对局。","highlightPadding":6,"highlightColor":"#FFD45A","focusInDuration":0.08,"cardWidth":42,"cardHeight":54,"cardIconSize":21,"cardIconY":5,"cardNameFont":10,"cardNameY":-15,"cardFlightDuration":0.24,"cardArcHeight":24,"cardRotation":400,"cardArrivalScale":0.78,"impactDuration":0.14},"fillSkillFeedback":{"dim":"rgba(29,33,41,0.58)","description":"成功使用填字卡后暂停倒计时与输入并灰化全页；金色描边同时突出匹配的候选字和对应空格，候选字形从候选按钮位置沿弧线飞入该空格。飞入后提交答案并继续判题。","highlightPadding":6,"highlightColor":"#FFD45A","focusInDuration":0.12,"flightDuration":0.56,"arcHeight":54,"arrivalScale":0.82,"settleDuration":0.1}},"resourcePill":{"padL":10,"gap":5,"padR":10,"description":"资源胶囊端帽式排布：图标贴左端帽位（左缘与胶囊左缘齐平、高度≈胶囊高+2 允许微超圆角边界，与右端加号镜像），数字紧随 gap 左对齐；宽度按内容自适应、右侧胶囊扩宽固定右边界；右端加号等控件以 reserveRight 预留宽度"},"failRewardButton":{"iconInset":17,"textGap":5,"padR":10,"rewardIcon":15,"rewardGap":4,"titleY":10,"rewardY":-12,"description":"失败弹窗双按钮共用图标和两行文字排版，按实际文字宽居中"},"levels":{"lockedIcon":32},"typography":{"cacheMode":"NONE","keyInk":"#1D3550","questionInk":"#5A2614","outlineWidth":0,"measurement":"引擎Label实测，测量节点不得使用共享CHAR图集"}} as const;

export const SPEC = {
  /** 启动页（splash） */
  splash: {
    bg: { x: 0, y: 0, w: 390, h: 844, asset: "bg-game" },
    logo: { x: 34, y: 161, w: 322, h: 181, asset: "logo-title" },
    sub: { x: 59.3, y: 340.5, w: 271.5, h: 30, text: "看梗图 · 猜梗词 · 限时闯关", font: 20, color: "#FFD45A" },
    loadingTrack: { x: 62, y: 389, w: 267, h: 21, color: "rgba(91,58,34,0.86)", radius: 10 },
    loadingFill: { x: 65, y: 392, w: 260, h: 14, color: "#FFD45A", radius: 10 },
  },
  /** 主页（home） */
  home: {
    bg: { x: 0, y: 0, w: 390, h: 844, asset: "bg-home" },
    coinPill: { x: 10, y: 44, w: 103, h: 32, text: "0", font: 21, icon: { asset: "icon-coin", size: 34 } },
    energyPill: { x: 129, y: 44, w: 101, h: 32, text: "5", font: 21, icon: { asset: "icon-heart", size: 34 } },
    energyAdd: { x: 90, y: 66, w: 29, h: 28, text: "+" },
    btnSettings: { x: 267, y: 691, w: 44, h: 44, icon: { glyph: "gear", size: 24 } },
    btnBank: { x: 79, y: 691, w: 176, h: 44, text: "背包", font: 20 },
    logo: { x: 34, y: 52, w: 324, h: 143, asset: "logo-title" },
    banner: { x: 83, y: 187, w: 231, h: 48, text: "你有多懂互联网？", font: 25, asset: "art-banner-home", radius: 14 },
    hero: { x: 75, y: 246, w: 232, h: 340, asset: "ui/hero-cheer" },
    sticker1: { x: 24, y: 271, w: 116, h: 55, text: "鸡你太美", font: 22, color: "#5A3E2B" },
    sticker2: { x: 278, y: 413, w: 104, h: 52, text: "华强买瓜", font: 22, color: "#5A3E2B" },
    sticker3: { x: 19, y: 538, w: 84, h: 55, text: "栓Q", font: 22, color: "#3FA9F5" },
    sticker4: { x: 239, y: 512, w: 132, h: 61, text: "我信你个鬼", font: 22, color: "#5A3E2B" },
    btnStart: { x: 79, y: 608, w: 232, h: 71, text: "开始挑战", font: 34, icon: {  } },
    slogan: { x: 42.2, y: 783, w: 305.6, h: 28, text: "收集网络热梗 · 成为真正的梗王", font: 22, color: "#FFD45A" },
    coinValue: { x: 52, y: 28, w: 59, h: 26, font: 19 },
    energyValue: { x: 51, y: 65, w: 37, h: 28, font: 20 },
  },
  /** 技能背包弹窗（backpack） */
  backpack: {
    mask: { x: 0, y: 0, w: 390, h: 844, color: "rgba(40,40,40,.6)" },
    dialog: { x: 18, y: 142, w: 354, h: 560, color: "#FFF3D9", radius: 26 },
    close: { x: 324, y: 128, w: 44, h: 44, text: "✕" },
    title: { x: 80, y: 158, w: 230, h: 48, text: "技能背包", font: 25 },
    coins: { x: 45, y: 216, w: 300, h: 38, text: "金币：0", font: 18, icon: { asset: "icon-coin", size: 24 }, gap: 7 },
    hint: { x: 44, y: 263, w: 302, h: 22, text: "点击技能卡查看详情", font: 14, color: "#9A7E63" },
    list: { x: 34, y: 292, w: 322, h: 372 },
    skillRow: { x: 0, y: 0, w: 298, h: 82, color: "#FFFFFF", radius: 18, gap: 12 },
    skillBadge: { x: 14, y: 14, w: 54, h: 54, radius: 16 },
    skillIcon: { x: 23, y: 22, w: 38, h: 38 },
    skillName: { x: 82, y: 14, w: 170, h: 26, font: 18 },
    skillCount: { x: 82, y: 46, w: 160, h: 22, font: 15 },
    skillArrow: { x: 260, y: 23, w: 24, h: 36, text: "›", font: 30, color: "#3E5A86" },
    detailMask: { x: 0, y: 0, w: 390, h: 844, color: "rgba(40,40,40,.32)" },
    detailDialog: { x: 32, y: 198, w: 326, h: 448, color: "#FFF3D9", radius: 26 },
    detailClose: { x: 300, y: 184, w: 44, h: 44, text: "✕" },
    detailTitle: { x: 90, y: 258, w: 210, h: 46, text: "技能详情", font: 23 },
    detailIcon: { x: 163, y: 314, w: 64, h: 64 },
    detailDescription: { x: 54, y: 389, w: 282, h: 56, text: "技能功能说明", font: 16, color: "#5A3E2B" },
    detailCount: { x: 54, y: 454, w: 282, h: 26, text: "当前持有：0 次", font: 15, color: "#9A7E63" },
    detailExchange: { x: 48, y: 494, w: 294, h: 48, text: "金币兑换 100金币", font: 17 },
    detailAd: { x: 48, y: 552, w: 294, h: 48, text: "看广告获取 +1", font: 17, icon: { asset: "icon-ad", size: 22 } },
  },
  /** 关卡选择页（levels） */
  levels: {
    bg: { x: 0, y: 0, w: 390, h: 844, asset: "bg-game" },
    btnBack: { x: 15, y: 33.5, w: 52, h: 53, icon: { asset: "icon-back", size: 30 } },
    sign: { x: 126, y: 0, w: 138, h: 52, text: "选择关卡", font: 34, asset: "art-sign-levels", anchor: "top" },
    progress: { x: 65, y: 134, w: 260, h: 34, text: "闯关完成度 0%", font: 16, minFillRatio: 0.1, fillHeightRatio: 0.6, track: "#FFF3D9", trackAlpha: 245, fill: "#FFA62B" },
    levelGrid: { x: 25, y: 212, w: 340, h: 304 },
    levelCellDone: { x: 0, y: 0, w: 62, h: 68, text: "#FFF", font: 36 },
    levelCellCurrent: { x: 0, y: 0, w: 62, h: 68, font: 36 },
    levelCellLocked: { x: 0, y: 0, w: 62, h: 68, text: "#A99C86", font: 36, icon: { asset: "icon-lock", size: 32 } },
    pagePrev: { x: 118, y: 622, w: 40, h: 40, icon: { asset: "icon-back", size: 22 } },
    pageLabel: { x: 171.7, y: 629, w: 30.6, h: 26, text: "1/2", font: 16 },
    pageNext: { x: 222, y: 622, w: 40, h: 40, icon: { asset: "icon-back", size: 22 } },
  },
  /** 答题页（game） */
  game: {
    bg: { x: 0, y: 0, w: 390, h: 844, asset: "bg-game" },
    btnBack: { x: 10, y: 24.5, w: 55, h: 55, icon: { asset: "icon-back", size: 28 }, anchor: "top" },
    sign: { x: 133, y: 0, w: 124, h: 50, text: "第 N 关", font: 40, anchor: "top" },
    coinPill: { x: 105, y: 64, w: 84, h: 26, text: "0", font: 16, icon: { asset: "icon-coin", size: 29 }, anchor: "top" },
    energyPill: { x: 201, y: 64, w: 84, h: 26, text: "5", font: 16, icon: { asset: "icon-heart", size: 29 }, anchor: "top" },
    timerIcon: { x: 30, y: 120, w: 36, h: 39, asset: "icon-timer", anchor: "top" },
    timerBar: { x: 76, y: 129, w: 212, h: 23, asset: "bar-fill", anchor: "top" },
    timerFill: { x: 76, y: 129, w: 212, h: 23, asset: "bar-fill", anchor: "top" },
    timerNum: { x: 300, y: 126, w: 54, h: 29, text: "08秒", font: 16, anchor: "top" },
    wrongPenalty: { x: 76, y: 106, w: 212, h: 20, text: "-10s", font: 16, color: "#FF5A5A" },
    memeFrame: { x: 78, y: 156, w: 234, h: 234, asset: "meme-01", radius: 22 },
    questionPill: { x: 25, y: 396, w: 340, h: 51, font: 31, color: "#FFE9BD", radius: 20 },
    slot: { x: 0, y: 0, w: 40, h: 37 },
    key: { x: 0, y: 0, w: 82, h: 56, text: "候选字钮（16 个）", font: 36, color: "#1D3550", radius: 16 },
    keyGrid: { x: 18, y: 454, w: 352, h: 239, gap: 10 },
    skillBar: { x: 19, y: 700, w: 352, h: 132, gap: 10 },
    skillErase: { x: 19, y: 700, w: 108, h: 132, text: "消字 ×3", font: 30, color: "蓝渐变", asset: "skill-erase" },
    skillFill: { x: 141, y: 700, w: 108, h: 132, text: "填字 ×5", font: 30, color: "橙渐变", asset: "skill-fill" },
    skillTime: { x: 263, y: 700, w: 108, h: 132, text: "加时 ×2", font: 30, color: "紫渐变", asset: "skill-time" },
    signNumber: { x: 178, y: 29, w: 31, h: 39, font: 36 },
    coinValue: { x: 330, y: 27, w: 45, h: 26, font: 16 },
    energyValue: { x: 330, y: 58, w: 45, h: 26, font: 16 },
    skillIcon: { x: 34, y: 12, w: 40, h: 40 },
    skillName: { x: 9, y: 58, w: 90, h: 26, font: 18 },
    skillCount: { x: 35, y: 96, w: 38, h: 22, font: 16 },
    memeContent: { x: 90, y: 168, w: 210, h: 210, radius: 16 },
    quitMask: { x: 0, y: 0, w: 390, h: 844, color: "rgba(29,33,41,.62)" },
    quitDialog: { x: 50, y: 330, w: 290, h: 158, color: "#FFF3D9", radius: 22 },
    quitTitle: { x: 65, y: 344, w: 260, h: 45, text: "退出本局？", font: 27, color: "#5A3E2B" },
    quitHint: { x: 65, y: 395, w: 260, h: 29, text: "本局答题进度将清空", font: 17, color: "#9A7E63" },
    quitBtnCancel: { x: 70, y: 432, w: 119, h: 44, text: "继续答题", font: 19, color: "#3FA9F5" },
    quitBtnQuit: { x: 201, y: 432, w: 119, h: 44, text: "退出对局", font: 19, color: "#FFA62B" },
  },
  /** 通关弹窗（win） */
  win: {
    mask: { x: 0, y: 0, w: 390, h: 844, color: "rgba(40,40,40,0.6)" },
    dialog: { x: 15, y: 153, w: 362, h: 480 },
    close: { x: 332, y: 152, w: 46, h: 48, text: "✕" },
    hero: { x: 68, y: 150, w: 251, h: 182, asset: "hero-cheer" },
    banner: { x: 64, y: 317, w: 263, h: 82, text: "恭喜过关！", font: 40, asset: "ui/plank" },
    reward: { x: 104, y: 419, w: 182, h: 55, text: "+100", font: 42, color: "#FFC24B", icon: { asset: "icon-coin", size: 30 }, gap: 12 },
    tip: { x: 65, y: 487, w: 260, h: 22, text: "收集金币可以兑换梗指南", font: 16, color: "#9A7E63" },
    noReward: { x: 90, y: 429, w: 210, h: 30, text: "非首次通关，无奖励", font: 20, color: "#9A7E63" },
    btnNext: { x: 49, y: 526, w: 141, h: 59, text: "下一关", font: 24 },
    btnShop: { x: 201, y: 526, w: 141, h: 59, text: "梗指南", font: 20 },
  },
  /** 梗图资料弹窗（meme-info） */
  memeInfo: {
    mask: { x: 0, y: 0, w: 390, h: 844, color: "rgba(40,40,40,0.6)" },
    dialog: { x: 18, y: 136, w: 354, h: 572 },
    close: { x: 324, y: 124, w: 46, h: 48, text: "✕" },
    answer: { x: 45, y: 182, w: 300, h: 52, text: "正确答案", font: 24, color: "#FFF3D9" },
    memeImage: { x: 132, y: 249, w: 126, h: 126, radius: 10 },
    contentScroll: { x: 42, y: 382, w: 306, h: 300, gap: 14, padding: 8 },
    explanationHeading: { x: 0, y: 0, w: 286, h: 22, text: "梗解释", font: 16, color: "#8F5A28", gap: 6 },
    explanationText: { x: 0, y: 0, w: 286, h: 24, text: "梗解释待补充", font: 15, color: "#5A3E2B" },
  },
  /** 失败弹窗（fail） */
  fail: {
    mask: { x: 0, y: 0, w: 390, h: 844, color: "rgba(40,40,40,0.6)" },
    dialog: { x: 18, y: 210, w: 354, h: 489 },
    close: { x: 324, y: 209, w: 48, h: 48, text: "✕" },
    hero: { x: 110, y: 243, w: 175, h: 138, asset: "hero-sad" },
    banner: { x: 64, y: 370, w: 260, h: 81, text: "挑战失败", font: 44, asset: "ui/plank" },
    hint: { x: 74, y: 454, w: 241, h: 30, text: "时间到，未填入正确词语", font: 20, color: "#5A3E2B", icon: { asset: "icon-timer", size: 24 }, gap: 6 },
    btnRetry: { x: 84, y: 492, w: 223, h: 57, text: "再来一次", font: 32, icon: { glyph: "refresh", size: 30 } },
    energyPill: { x: 144, y: 552, w: 99, h: 33, text: "❤️ 0", font: 18, icon: { asset: "icon-heart", size: 18 }, gap: 8 },
    btnShare: { x: 54, y: 591, w: 140, h: 64, text: "分享好友 +1心", font: 20, icon: { asset: "icon-share", size: 24 } },
    btnAd: { x: 199, y: 591, w: 138, h: 64, text: "看广告 +1心", font: 20, icon: { asset: "icon-ad", size: 24 } },
    energyValue: { x: 182, y: 554, w: 40, h: 27, font: 17 },
  },
  /** 体力不足弹窗（energy） */
  energy: {
    mask: { x: 0, y: 0, w: 390, h: 844, color: "rgba(40,40,40,0.6)" },
    dialog: { x: 24, y: 171, w: 345, h: 400 },
    heart: { x: 40, y: 184, w: 107, h: 87, asset: "icon-heart" },
    banner: { x: 90, y: 256, w: 213, h: 70, text: "体力不足", font: 30, asset: "ui/plank" },
    close: { x: 319, y: 170, w: 47, h: 47, text: "✕" },
    desc: { x: 55, y: 333, w: 280, h: 42, text: "每开始一局消耗 1 点体力，\n看广告或分享恢复。", font: 14, color: "#5A3E2B" },
    btnAd: { x: 67, y: 388, w: 257, h: 62, text: "看广告 +1 体力", font: 20, icon: { asset: "icon-ad", size: 26 }, rightIcon: { glyph: "play", size: 22 } },
    btnShare: { x: 67, y: 460, w: 257, h: 60, text: "分享好友 +1 体力", font: 20, color: "#83C83A", icon: { asset: "icon-share", size: 26 }, rightIcon: { glyph: "share", size: 22 } },
    note: { x: 118, y: 530, w: 154, h: 24, text: "冒险路上，伙伴很重要！", font: 15, color: "#8F5A28" },
  },
  /** 技能补给弹窗（skillad） */
  skillad: {
    mask: { x: 0, y: 0, w: 390, h: 844, color: "rgba(40,40,40,0.6)" },
    dialog: { x: 24, y: 227, w: 342, h: 280 },
    close: { x: 319, y: 247, w: 47, h: 47, text: "✕" },
    banner: { x: 84, y: 276, w: 222, h: 64, text: "技能补给", font: 30, asset: "ui/plank" },
    desc: { x: 45, y: 356, w: 300, h: 44, text: "看广告可获得 +1 次消字", font: 18, color: "#5A3E2B" },
    btnAd: { x: 67, y: 418, w: 257, h: 62, text: "看广告 +1 次", font: 20, icon: { asset: "icon-ad", size: 26 }, rightIcon: { glyph: "play", size: 22 } },
  },
  /** 设置页（settings） */
  settings: {
    bg: { x: 0, y: 0, w: 390, h: 844, asset: "bg-home" },
    btnBack: { x: 12, y: 30, w: 56, h: 58, icon: { asset: "icon-back", size: 24 } },
    sign: { x: 126, y: 0, w: 138, h: 52, text: "设置", font: 34, anchor: "top" },
    listCard: { x: 22, y: 180, w: 347, h: 340, color: "#FFFFFF", radius: 22 },
    rowBgm: { x: 26, y: 200, w: 336, h: 73, text: "背景音乐", font: 17, chip: "#48A9F5", icon: { asset: "icon-music-white", size: 24 } },
    rowSfx: { x: 26, y: 273, w: 336, h: 73, text: "音效", font: 17, chip: "#F56F68", icon: { asset: "icon-sound-white", size: 24 } },
    rowVibrate: { x: 26, y: 346, w: 336, h: 73, text: "震动反馈", font: 17, chip: "#F8D58B", icon: { asset: "icon-vibrate-white", size: 24 } },
    rowService: { x: 26, y: 419, w: 336, h: 73, text: "联系客服", font: 17, chip: "#A2DD5C", icon: { asset: "icon-service-white", size: 24 } },
    switchBgm: { x: 280, y: 213, w: 70, h: 47 },
    switchSfx: { x: 280, y: 286, w: 70, h: 47 },
    switchVibrate: { x: 280, y: 359, w: 70, h: 47 },
  },
  /** 网络加载失败弹窗（load-error） */
  loadError: {
    mask: { x: 0, y: 0, w: 390, h: 844 },
    dialog: { x: 35, y: 302, w: 320, h: 240 },
    title: { x: 55, y: 329, w: 280, h: 42, text: "加载失败", font: 28 },
    message: { x: 56, y: 373, w: 278, h: 60, text: "本关图片加载失败，已返还 1 点体力。", font: 16 },
    returnLevels: { x: 85, y: 461, w: 220, h: 54, text: "返回关卡选择", font: 20 },
  },
} as const;

export type ScreenId = keyof typeof SPEC;
