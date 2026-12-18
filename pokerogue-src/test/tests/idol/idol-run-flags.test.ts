import { SpeciesId } from "#enums/species-id";
import type { Pokemon } from "#field/pokemon";
import {
  hasTrinityInParty,
  type IdolEnding,
  idolRunFlags,
  resetIdolRunFlags,
  resolveIdolEnding,
  restoreIdolRunFlags,
  serializeIdolRunFlags,
} from "#system/idol-run-flags";
import { beforeEach, describe, expect, it } from "vitest";

/**
 * 只构造 hasTrinityInParty 会读到的字段，避免起整个 battle scene。
 */
function fakeParty(speciesIds: SpeciesId[], fusionSpeciesId?: SpeciesId): readonly Pokemon[] {
  return speciesIds.map(sid => ({
    species: { speciesId: sid },
    fusionSpecies: fusionSpeciesId ? { speciesId: fusionSpeciesId } : null,
  })) as unknown as readonly Pokemon[];
}

const NO_TRINITY = fakeParty([SpeciesId.PIKACHU]);
const WITH_PIDOVE = fakeParty([SpeciesId.PIKACHU, SpeciesId.PIDOVE]);
const WITH_TRANQUILL = fakeParty([SpeciesId.TRANQUILL]);
const WITH_UNFEZANT = fakeParty([SpeciesId.UNFEZANT]);
const WITH_FUSION_TRINITY = fakeParty([SpeciesId.PIKACHU], SpeciesId.PIDOVE);

describe("idol-run-flags / hasTrinityInParty", () => {
  it("普通队伍返回 false", () => {
    expect(hasTrinityInParty(NO_TRINITY)).toBe(false);
  });

  it("豆豆鸽 / 咕咕鸽 / 高傲雉鸡 都算", () => {
    expect(hasTrinityInParty(WITH_PIDOVE)).toBe(true);
    expect(hasTrinityInParty(WITH_TRANQUILL)).toBe(true);
    expect(hasTrinityInParty(WITH_UNFEZANT)).toBe(true);
  });

  it("融合物种也算", () => {
    expect(hasTrinityInParty(WITH_FUSION_TRINITY)).toBe(true);
  });

  it("空队伍返回 false", () => {
    expect(hasTrinityInParty([])).toBe(false);
  });
});

describe("idol-run-flags / resolveIdolEnding", () => {
  beforeEach(() => {
    resetIdolRunFlags();
  });

  it("两个节点都没走时返回 null", () => {
    expect(resolveIdolEnding(WITH_PIDOVE)).toBeNull();
  });

  it("只走了灯织节点也返回 null", () => {
    idolRunFlags.techIChoice = "correct";
    expect(resolveIdolEnding(WITH_PIDOVE)).toBeNull();
  });

  it("只走了巡节点也返回 null", () => {
    idolRunFlags.junChoice = "correct";
    expect(resolveIdolEnding(WITH_PIDOVE)).toBeNull();
  });

  /** 六种结局的完整判定表 */
  const cases: ReadonlyArray<[string, "correct" | "wrong", "correct" | "wrong", readonly Pokemon[], IdolEnding]> = [
    ["两个都对 + 有豆豆鸽", "correct", "correct", WITH_PIDOVE, "true"],
    ["两个都对 + 有进化型", "correct", "correct", WITH_UNFEZANT, "true"],
    ["两个都对 + 没有", "correct", "correct", NO_TRINITY, "fake1"],
    ["灯织对巡错 + 没有", "correct", "wrong", NO_TRINITY, "fake2"],
    ["灯织错巡对 + 没有", "wrong", "correct", NO_TRINITY, "fake2"],
    ["两个都错 + 没有", "wrong", "wrong", NO_TRINITY, "fake2"],
    ["灯织对巡错 + 有", "correct", "wrong", WITH_PIDOVE, "fake3"],
    ["灯织错巡对 + 有", "wrong", "correct", WITH_PIDOVE, "fake4"],
    ["两个都错 + 有", "wrong", "wrong", WITH_PIDOVE, "fake5"],
  ];

  for (const [name, techI, jun, party, expected] of cases) {
    it(name, () => {
      idolRunFlags.techIChoice = techI;
      idolRunFlags.junChoice = jun;
      expect(resolveIdolEnding(party)).toBe(expected);
    });
  }
});

describe("idol-run-flags / 存读档往返", () => {
  beforeEach(() => {
    resetIdolRunFlags();
  });

  it("序列化后再恢复，值不变", () => {
    idolRunFlags.techIChoice = "correct";
    idolRunFlags.junChoice = "wrong";

    const snapshot = serializeIdolRunFlags();
    resetIdolRunFlags();
    expect(idolRunFlags.techIChoice).toBeNull();

    restoreIdolRunFlags(snapshot);
    expect(idolRunFlags.techIChoice).toBe("correct");
    expect(idolRunFlags.junChoice).toBe("wrong");
  });

  it("传 undefined 时清空", () => {
    idolRunFlags.techIChoice = "correct";
    restoreIdolRunFlags(undefined);
    expect(idolRunFlags.techIChoice).toBeNull();
    expect(idolRunFlags.junChoice).toBeNull();
  });

  it("旧存档没有该字段时不炸", () => {
    restoreIdolRunFlags(null);
    expect(idolRunFlags.techIChoice).toBeNull();
    expect(resolveIdolEnding(NO_TRINITY)).toBeNull();
  });

  it("serialize 返回的是拷贝，改副本不影响原对象", () => {
    idolRunFlags.techIChoice = "correct";
    const snapshot = serializeIdolRunFlags();
    snapshot.techIChoice = "wrong";
    expect(idolRunFlags.techIChoice).toBe("correct");
  });
});
