import type { Pokemon } from "#field/pokemon";
import { SpeciesId } from "#enums/species-id";

/**
 * 一周目里影响结局的剧情选择。
 *
 * 目前只有两处：
 *   - 25 层灯织的选项（问「为什么不直接告诉我」）
 *   - 75 层巡的选项（问「想不想回去」）
 *
 * 除了结局，路加的剧情、真乃的对话、灯织最后的提示也都会读这里的值，
 * 所以做成一个独立的单例，谁需要谁 import，不用层层传参。
 */
export type IdolChoice = "correct" | "wrong";

/** 六种结局 */
export type IdolEnding =
  | "true" // 两个选项都对 + 队伍有豆豆鸽系
  | "fake1" // 两个选项都对 + 没有豆豆鸽系
  | "fake2" // 有选项错 + 没有豆豆鸽系
  | "fake3" // 灯织对、巡错 + 有豆豆鸽系
  | "fake4" // 灯织错、巡对 + 有豆豆鸽系
  | "fake5"; // 两个都错 + 有豆豆鸽系

export interface IdolRunFlagsData {
  /** 25 层灯织的选项；null 表示还没遇到 */
  techIChoice?: IdolChoice | null;
  /** 75 层巡的选项；null 表示还没遇到 */
  junChoice?: IdolChoice | null;
}

/** 当前这一局的进度标记。存档时由 GameData 序列化，读档时恢复。 */
export const idolRunFlags: IdolRunFlagsData = {
  techIChoice: null,
  junChoice: null,
};

/**
 * 测试用：从 URL 读取剧情标记，方便直接跳到 100 层验证六种结局。
 *
 *   ?techI=correct|wrong   25 层灯织的选项
 *   ?jun=correct|wrong     75 层巡的选项
 *   ?trinity=1             开局额外塞一只豆豆鸽进队伍
 *
 * 只在模块加载时读一次；`resetIdolRunFlags()` 会把它当作新局的初始值，
 * 所以开新局时仍然生效，不会被打回 null。
 */
interface TestFlags {
  techI: IdolChoice | null;
  jun: IdolChoice | null;
  trinity: boolean;
}

function readTestFlags(): TestFlags {
  const out: TestFlags = { techI: null, jun: null, trinity: false };
  try {
    const p = new URLSearchParams(window.location.search);
    const t = p.get("techI");
    if (t === "correct" || t === "wrong") {
      out.techI = t;
    }
    const j = p.get("jun");
    if (j === "correct" || j === "wrong") {
      out.jun = j;
    }
    out.trinity = p.get("trinity") === "1";
  } catch {
    /* 没有 window（测试环境）时忽略 */
  }
  return out;
}

/** URL 里带的初始剧情标记 */
export const testFlags: Readonly<TestFlags> = readTestFlags();

/** 100 层战前对白。融合副体也计入，同时带多只时优先使用进化型剧情。 */
export function getTrinityStage(party: readonly Pokemon[]): "none" | "pidove" | "evolved" {
  let pidove = false;
  for (const p of party) {
    for (const id of [p.species.speciesId, p.fusionSpecies?.speciesId]) {
      if (id === SpeciesId.TRANQUILL || id === SpeciesId.UNFEZANT) {
        return "evolved";
      }
      if (id === SpeciesId.PIDOVE) {
        pidove = true;
      }
    }
  }
  return pidove ? "pidove" : "none";
}

export function hasTrinityInParty(party: readonly Pokemon[]): boolean {
  return getTrinityStage(party) !== "none";
}

/**
 * 根据两项选择和队伍构成算出结局。
 *
 * 还没走完 25/75 两个节点时返回 null。
 *
 *     灯织  巡   豆豆鸽系   结局
 *      对   对    有      true
 *      对   对    无      fake1
 *      有错  -     无      fake2
 *      对   错    有      fake3
 *      错   对    有      fake4
 *      错   错    有      fake5
 */
export function resolveIdolEnding(party: readonly Pokemon[]): IdolEnding | null {
  const techI = idolRunFlags.techIChoice ?? null;
  const jun = idolRunFlags.junChoice ?? null;
  if (techI == null || jun == null) {
    return null;
  }

  const hasTrinity = hasTrinityInParty(party);
  const techIOk = techI === "correct";
  const junOk = jun === "correct";

  if (!hasTrinity) {
    /* 没有豆豆鸽系：两个都对是假结局 1，只要有一个错就统一走假结局 2 */
    return techIOk && junOk ? "fake1" : "fake2";
  }

  if (techIOk && junOk) {
    return "true";
  }
  if (techIOk) {
    return "fake3";
  }
  if (junOk) {
    return "fake4";
  }
  return "fake5";
}

/** 开新局时清空 */
export function resetIdolRunFlags(): void {
  idolRunFlags.techIChoice = testFlags.techI;
  idolRunFlags.junChoice = testFlags.jun;
}

/** 读档时整体覆盖 */
export function restoreIdolRunFlags(data?: IdolRunFlagsData | null): void {
  idolRunFlags.techIChoice = data?.techIChoice ?? null;
  idolRunFlags.junChoice = data?.junChoice ?? null;
}

/** 存档时导出一份拷贝 */
export function serializeIdolRunFlags(): IdolRunFlagsData {
  return {
    techIChoice: idolRunFlags.techIChoice ?? null,
    junChoice: idolRunFlags.junChoice ?? null,
  };
}
