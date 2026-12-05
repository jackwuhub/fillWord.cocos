import { BALANCE } from '../config/GameConfig';
import { bus, EV } from './EventBus';
import { platform } from '../platform/PlatformBridge';

export interface SkillBag {
  erase: number;
  fill: number;
  time: number;
}

export interface Settings {
  bgm: boolean;
  sfx: boolean;
  vibrate: boolean;
}

interface SaveData {
  coins: number;
  energy: number;
  energyRecoveryAt?: number;
  unlockedLevel: number;
  skills: SkillBag;
  settings: Settings;
}

const SAVE_KEY = 'save';

class GameState {
  coins = BALANCE.coinStart;
  energy = BALANCE.energyStart;
  /** 体力耗尽后单次自然恢复的截止时间；未计时为 0。 */
  energyRecoveryAt = 0;
  /** 已解锁到的最高关卡号 */
  unlockedLevel = 1;
  /** 当前进行中的关卡号 */
  currentLevel = 1;
  skills: SkillBag = { ...BALANCE.skillStart };
  settings: Settings = { bgm: true, sfx: true, vibrate: true };

  load(): void {
    const fallback = {
      coins: BALANCE.coinStart,
      energy: BALANCE.energyStart,
      unlockedLevel: 1,
      skills: { ...BALANCE.skillStart },
      settings: { bgm: true, sfx: true, vibrate: true },
    };
    const data = platform.load<SaveData>(SAVE_KEY, fallback);
    // 旧存档 / 损坏字段兜底：数值为 null/undefined/NaN 时回退默认值，避免 energy=null 污染扣体力判定
    const num = (v: unknown, def: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : def);
    this.coins = num(data.coins, fallback.coins);
    this.energy = num(data.energy, fallback.energy);
    this.energyRecoveryAt = num(data.energyRecoveryAt, 0);
    this.applyNaturalRecovery();
    this.unlockedLevel = num(data.unlockedLevel, fallback.unlockedLevel);
    const savedSkills: Partial<SkillBag> = data.skills ?? {};
    this.skills = {
      erase: num(savedSkills.erase, fallback.skills.erase),
      fill: num(savedSkills.fill, fallback.skills.fill),
      time: num(savedSkills.time, fallback.skills.time),
    };
    const savedSettings: Partial<Settings> = data.settings ?? {};
    this.settings = {
      bgm: savedSettings.bgm ?? true,
      sfx: savedSettings.sfx ?? true,
      vibrate: savedSettings.vibrate ?? true,
    };
  }

  save(): void {
    platform.save(SAVE_KEY, {
      coins: this.coins,
      energy: this.energy,
      energyRecoveryAt: this.energyRecoveryAt,
      unlockedLevel: this.unlockedLevel,
      skills: this.skills,
      settings: this.settings,
    } as SaveData);
  }

  // ---------- 金币 ----------
  addCoins(n: number): void {
    this.coins += n;
    bus.emit(EV.COIN_CHANGED, this.coins);
    this.save();
  }

  // ---------- 体力 ----------
  consumeEnergy(): boolean {
    if (this.energy <= 0) return false;
    this.applyNaturalRecovery();
    this.energy -= 1;
    if (this.energy <= 0 && this.energyRecoveryAt <= 0) this.energyRecoveryAt = Date.now() + BALANCE.energyRecoverMinutes * 60_000;
    bus.emit(EV.ENERGY_CHANGED, this.energy);
    this.save();
    return true;
  }

  /** 广告/分享获得的体力；自然恢复只在体力耗尽时单次补 1。 */
  addEnergy(n: number): void {
    if (!Number.isFinite(n) || n <= 0) return;
    this.applyNaturalRecovery();
    this.energy += n;
    if (this.energy > 0) this.energyRecoveryAt = 0;
    bus.emit(EV.ENERGY_CHANGED, this.energy);
    this.save();
  }

  /** 依据绝对时间戳结算自然恢复，后台/离线经过时间同样计入。 */
  applyNaturalRecovery(now = Date.now()): void {
    if (this.energy > 0) { this.energyRecoveryAt = 0; return; }
    if (this.energyRecoveryAt > 0 && now >= this.energyRecoveryAt) {
      this.energy = 1;
      this.energyRecoveryAt = 0;
      this.save();
      bus.emit(EV.ENERGY_CHANGED, this.energy);
    }
  }

  // ---------- 技能 ----------
  useSkill(kind: keyof SkillBag): boolean {
    if (this.skills[kind] <= 0) return false;
    this.skills[kind] -= 1;
    bus.emit(EV.SKILL_CHANGED, { ...this.skills });
    this.save();
    return true;
  }

  addSkill(kind: keyof SkillBag, n: number): void {
    this.skills[kind] += n;
    bus.emit(EV.SKILL_CHANGED, { ...this.skills });
    this.save();
  }

  /** 原子兑换：金币足够时扣除固定价格并为技能 +1。 */
  exchangeSkill(kind: keyof SkillBag): boolean {
    const price = BALANCE.skillExchangePrice[kind];
    if (!Number.isFinite(price) || price <= 0 || this.coins < price) return false;
    this.coins -= price;
    this.skills[kind] += 1;
    bus.emit(EV.COIN_CHANGED, this.coins);
    bus.emit(EV.SKILL_CHANGED, { ...this.skills });
    this.save();
    return true;
  }

  // ---------- 进度 ----------
  setCurrentLevel(level: number): void {
    this.currentLevel = level;
  }

  completeLevel(level: number): void {
    if (level >= this.unlockedLevel) this.unlockedLevel = level + 1;
    bus.emit(EV.PROGRESS_CHANGED, this.unlockedLevel);
    this.save();
  }

  isUnlocked(level: number): boolean {
    return level <= this.unlockedLevel;
  }

  /** 首通判定：unlockedLevel 指向首个尚未通关的关卡，level >= 它即此前未通关过 */
  isFirstClear(level: number): boolean {
    return level >= this.unlockedLevel;
  }

  // ---------- 设置 ----------
  setSetting<K extends keyof Settings>(key: K, value: boolean): void {
    this.settings[key] = value;
    bus.emit(EV.SETTING_CHANGED, { ...this.settings });
    this.save();
  }
}

export const state = new GameState();
