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
  unlockedLevel: number;
  skills: SkillBag;
  settings: Settings;
}

const SAVE_KEY = 'save';

class GameState {
  coins = BALANCE.coinStart;
  energy = BALANCE.energyStart;
  /** 已解锁到的最高关卡号 */
  unlockedLevel = 1;
  /** 当前进行中的关卡号 */
  currentLevel = 1;
  skills: SkillBag = { ...BALANCE.skillStart };
  settings: Settings = { bgm: true, sfx: true, vibrate: true };

  load(): void {
    const data = platform.load<SaveData>(SAVE_KEY, {
      coins: BALANCE.coinStart,
      energy: BALANCE.energyStart,
      unlockedLevel: 1,
      skills: { ...BALANCE.skillStart },
      settings: { bgm: true, sfx: true, vibrate: true },
    });
    this.coins = data.coins;
    this.energy = data.energy;
    this.unlockedLevel = data.unlockedLevel;
    this.skills = { ...data.skills };
    this.settings = { ...data.settings };
  }

  save(): void {
    platform.save(SAVE_KEY, {
      coins: this.coins,
      energy: this.energy,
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
    this.energy -= 1;
    bus.emit(EV.ENERGY_CHANGED, this.energy);
    this.save();
    return true;
  }

  addEnergy(n: number): void {
    this.energy = Math.min(BALANCE.energyMax, this.energy + n);
    bus.emit(EV.ENERGY_CHANGED, this.energy);
    this.save();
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

  // ---------- 设置 ----------
  setSetting<K extends keyof Settings>(key: K, value: boolean): void {
    this.settings[key] = value;
    bus.emit(EV.SETTING_CHANGED, { ...this.settings });
    this.save();
  }
}

export const state = new GameState();
