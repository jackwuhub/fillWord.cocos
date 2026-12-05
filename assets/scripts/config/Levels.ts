/** 关卡数据加载器。关卡内容只从配置的网络 JSON 加载，不再打入小游戏包。 */
import { CDN_BASE_URL } from './GameConfig';

export interface LevelConfig {
  level: number;
  category: string;
  memeImage: string;
  meme: string;
  /** 通关后展示的梗解释，对应关卡 JSON 的 source 字段。 */
  source: string;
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

/** 加载并归一化网络题库；关卡图片路径统一相对 CDN_BASE_URL 拼接。 */
export async function loadRemoteLevels(jsonUrl: string): Promise<boolean> {
  if (!jsonUrl.trim()) return false;
  try {
    const result = await requestJson(jsonUrl);
    if (!result || typeof result !== 'object' || !Array.isArray((result as LevelDoc).levels)) {
      throw new Error('题库 JSON 必须包含 levels 数组');
    }
    const doc = result as LevelDoc;
    const rawLevels = doc.levels ?? [];
    if (rawLevels.length === 0) throw new Error('题库没有关卡');
    const normalized = rawLevels.map((raw, index) => {
      if (!raw || typeof raw !== 'object') throw new Error(`第 ${index + 1} 关配置无效`);
      const level = { ...(raw as Record<string, unknown>) };
      if (typeof level.hint !== 'string' || typeof level.answer !== 'string' || !Array.isArray(level.candidates)) {
        throw new Error(`第 ${index + 1} 关缺少 hint、answer 或 candidates`);
      }
      const image = typeof level.memeImage === 'string' && level.memeImage ? level.memeImage : `image/${index + 1}.png`;
      level.memeImage = resolveCdnAssetUrl(image);
      return level;
    });
    setLevelsFromJson({ ...doc, levels: normalized });
    return true;
  } catch (error) {
    console.error('[Boot] remote levels load failed:', error);
    return false;
  }
}

function resolveCdnAssetUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  return CDN_BASE_URL.replace(/\/+$/, '') + '/' + path.replace(/^\/+/, '');
}

function requestJson(url: string): Promise<unknown> {
  const g = globalThis as Record<string, unknown>;
  const wx = g.wx as { request?: (opts: Record<string, unknown>) => void } | undefined;
  const tt = g.tt as { request?: (opts: Record<string, unknown>) => void } | undefined;
  const api = wx?.request ?? tt?.request;
  if (api) {
    return new Promise((resolve, reject) => {
      api({
        url, method: 'GET', dataType: 'json', timeout: 15000,
        success: (response: unknown) => {
          const r = response as { statusCode?: number; data?: unknown };
          if (typeof r.statusCode === 'number' && (r.statusCode < 200 || r.statusCode >= 300)) {
            reject(new Error(`HTTP ${r.statusCode}: ${url}`));
          } else resolve(r.data);
        },
        fail: reject,
      });
    });
  }
  if (typeof fetch === 'function') {
    return fetch(url).then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}: ${url}`);
      return response.json();
    });
  }
  return Promise.reject(new Error('当前平台不支持网络请求'));
}

function setLevelsFromJson(json: unknown): void {
  const doc = (json ?? {}) as LevelDoc;
  const defaults = doc.defaults ?? {};
  const rawLevels = Array.isArray(doc.levels) ? doc.levels : [];
  LEVELS = rawLevels.map((raw, index) => {
    const row = (raw ?? {}) as Partial<LevelConfig>;
    const numberOr = (value: unknown, fallback: number): number =>
      typeof value === 'number' && Number.isFinite(value) ? value : fallback;
    return {
      level: numberOr(row.level, index + 1),
      category: typeof row.category === 'string' && row.category ? row.category : '网络梗',
      memeImage: row.memeImage ?? defaults.memeImage ?? '',
      meme: row.meme ?? '',
      source: typeof row.source === 'string' ? row.source : '',
      hint: row.hint ?? '',
      answer: row.answer ?? '',
      candidates: Array.isArray(row.candidates) ? row.candidates.map(String) : [],
      timeLimit: numberOr(row.timeLimit, defaults.timeLimit ?? 45),
      difficulty: numberOr(row.difficulty, defaults.difficulty ?? 1),
      reward: numberOr(row.reward, defaults.reward ?? 50),
    };
  });
}

export function getLevel(level: number): LevelConfig | null {
  return LEVELS.find((item) => item.level === level) ?? null;
}

export function totalLevels(): number {
  return LEVELS.length;
}
