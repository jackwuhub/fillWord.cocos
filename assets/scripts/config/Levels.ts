/**
 * 关卡配置薄加载器（手写代码，非生成数据）。
 * 运行时唯一数据源：resources/data/levels.json（自包含，含 16 候选字与 reward）。
 * 由 GameBootstrap 预加载 JsonAsset 后调用 setLevelsFromJson 灌入；
 * 对外只暴露 getLevel / totalLevels / LevelConfig，调用方无需改动。
 */

export interface LevelConfig {
  level: number;
  category: string;
  memeImage: string;
  meme: string;
  hint: string;
  answer: string;
  candidates: string[];
  timeLimit: number;
  difficulty: number;
  reward: number;
}

interface LevelDoc {
  defaults?: Partial<Pick<LevelConfig, 'timeLimit' | 'difficulty' | 'reward' | 'memeImage'>>;
  levels?: unknown[];
}

let LEVELS: LevelConfig[] = [];

/** 由 Bootstrap 预加载 JSON 后灌入；字段缺省按 defaults 兜底 */
export function setLevelsFromJson(json: unknown): void {
  const doc = (json ?? {}) as LevelDoc;
  const d = doc.defaults ?? {};
  const rawList = Array.isArray(doc.levels) ? doc.levels : [];
  LEVELS = rawList.map((raw, i) => {
    const r = (raw ?? {}) as Partial<LevelConfig>;
    const num = (v: unknown, def: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : def);
    return {
      level: num(r.level, i + 1),
      category: typeof r.category === 'string' && r.category ? r.category : '网络热梗',
      memeImage: r.memeImage ?? d.memeImage ?? 'ui/meme-01',
      meme: r.meme ?? '',
      hint: r.hint ?? '',
      answer: r.answer ?? '',
      candidates: Array.isArray(r.candidates) ? r.candidates.map(String) : [],
      timeLimit: num(r.timeLimit, d.timeLimit ?? 30),
      difficulty: num(r.difficulty, d.difficulty ?? 1),
      reward: num(r.reward, d.reward ?? 50),
    };
  });
}

export function getLevel(level: number): LevelConfig | null {
  return LEVELS.find((l) => l.level === level) ?? null;
}

export function totalLevels(): number {
  return LEVELS.length;
}
