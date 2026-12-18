/**
 * 偶像战剧本的运行时覆盖层。
 *
 * 剧本本体在 `idol-battle-scripts.ts`（由 `battle/_gen_story_all.py` 生成，编译进包里）。
 * 这里额外支持一份运行时 JSON：`data/idol-scripts.json`，格式和内置表一致：
 *
 *     { "8": { "intro": [["甘奈", "台词"], ...], "outro": [...] } }
 *
 * 加载时机在 `loading-scene` 的 preload，通过 Phaser 的 cache 读取。
 * 任何环节失败（文件缺失、格式不对、网络错误）都不会影响内置剧本 ——
 * 覆盖表为空时就完全走内置表。
 */
import type { IdolBattleScript } from "#data/trainers/idol-battle-scripts";

/** 波次 → 覆盖后的剧本；只在 JSON 成功加载且结构合法时才填充 */
const runtimeScripts = new Map<number, IdolBattleScript>();

/** 是否已经尝试过从 cache 里取，避免每帧重复查 */
let initialized = false;

function normalizeLines(raw: unknown): readonly (readonly [string, string, unknown?])[] | undefined {
  if (!Array.isArray(raw)) {
    return undefined;
  }
  const out: (readonly [string, string, unknown?])[] = [];
  for (const row of raw) {
    if (!Array.isArray(row) || row.length < 2) {
      continue;
    }
    const speaker = typeof row[0] === "string" ? row[0] : "";
    const text = typeof row[1] === "string" ? row[1] : "";
    const stage = row[2] !== undefined && typeof row[2] === "object" ? row[2] : undefined;
    out.push(stage ? [speaker, text, stage] : [speaker, text]);
  }
  return out.length > 0 ? out : undefined;
}

/**
 * 从 Phaser 的 json cache 里读取覆盖表。幂等，失败就保持空表。
 * @param cached - `globalScene.cache.json.get("idol-scripts")` 的返回值
 */
export function installRuntimeScripts(cached: unknown): void {
  if (initialized) {
    return;
  }
  initialized = true;

  if (!cached || typeof cached !== "object") {
    return;
  }

  for (const [key, value] of Object.entries(cached as Record<string, unknown>)) {
    const wave = Number(key);
    if (!Number.isFinite(wave) || !value || typeof value !== "object") {
      continue;
    }
    const entry = value as { intro?: unknown; outro?: unknown };
    const intro = normalizeLines(entry.intro);
    const outro = normalizeLines(entry.outro);
    if (!intro && !outro) {
      continue;
    }
    const entryOut: { intro?: readonly (readonly [string, string, unknown?])[]; outro?: readonly (readonly [string, string, unknown?])[] } = {};
    if (intro) {
      entryOut.intro = intro;
    }
    if (outro) {
      entryOut.outro = outro;
    }
    runtimeScripts.set(wave, entryOut as IdolBattleScript);
  }

  if (runtimeScripts.size > 0) {
    console.info("[idol-scripts] 运行时剧本已载入", runtimeScripts.size, "层");
  }
}

/** 取覆盖层里的剧本；没有就返回 undefined，调用方继续走内置表 */
export function getRuntimeScript(waveIndex: number): IdolBattleScript | undefined {
  if (!initialized) {
    return undefined;
  }
  return runtimeScripts.get(waveIndex);
}
