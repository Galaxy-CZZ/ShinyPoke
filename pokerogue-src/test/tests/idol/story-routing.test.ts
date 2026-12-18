import { globalScene, initGlobalScene } from "#app/global-scene";
import { IDOL_ENDINGS } from "#data/idol-endings";
import { IDOL_CHOICES } from "#data/trainers/idol-choice-scripts";
import { getActiveIntro, getActiveOutro } from "#data/trainers/idol-battle-variants";
import { SpeciesId } from "#enums/species-id";
import type { Pokemon } from "#field/pokemon";
import { resolveIdolEnding, restoreIdolRunFlags, serializeIdolRunFlags } from "#system/idol-run-flags";
import { afterEach, expect, it } from "vitest";

afterEach(() => restoreIdolRunFlags(null));

it("selects the wave 100 script by species, including fusion and mixed parties", () => {
  const previous = globalScene;
  const mon = (speciesId: SpeciesId, fusion?: SpeciesId) => ({
    species: { speciesId },
    fusionSpecies: fusion ? { speciesId: fusion } : null,
  });
  const intro = (...party: ReturnType<typeof mon>[]) => {
    initGlobalScene({ getPlayerParty: () => party } as unknown as typeof globalScene);
    return getActiveIntro(100)?.map(([, line]) => line).join("\n");
  };
  try {
    expect(intro(mon(SpeciesId.PIKACHU))).toContain("我在途中把她放走了");
    expect(intro(mon(SpeciesId.PIDOVE))).toContain("P酱从口袋里探出头来");
    expect(intro(mon(SpeciesId.PIKACHU, SpeciesId.PIDOVE))).toContain("P酱从口袋里探出头来");
    for (const evolved of [SpeciesId.TRANQUILL, SpeciesId.UNFEZANT]) {
      expect(intro(mon(evolved))).toContain("她刚进化的时候");
      expect(intro(mon(SpeciesId.PIDOVE), mon(SpeciesId.PIKACHU, evolved))).toContain("她刚进化的时候");
    }
  } finally {
    initGlobalScene(previous);
  }
});

it("changes portraits only on the real-world entrances after Mano has left", () => {
  for (const [key, actor] of [["true", "叶月"], ["fake2", "真乃"]] as const) {
    const { lines, realWorldFrom } = IDOL_ENDINGS[key];
    const exit = lines.findIndex(([, , cue]) => typeof cue === "object" && cue.hide?.includes("真乃"));
    expect(exit).toBeGreaterThan(0);
    expect(realWorldFrom).toBeGreaterThan(exit);
    expect(lines[realWorldFrom!][2]).toEqual({ show: [actor] });
  }
});

it("preserves the order of ending stage directions, including the silent return in ending 5", () => {
  const cues = (key: keyof typeof IDOL_ENDINGS) => IDOL_ENDINGS[key].lines
    .filter(line => line[2]).map(([speaker, , cue]) => [speaker, cue]);
  expect(cues("fake3")).toEqual([
    ["我", { show: ["真乃"] }],
    ["", { hide: ["真乃"] }], ["甜花", { show: ["甜花"] }],
    ["", { hide: ["甜花"] }], ["夏叶", { show: ["夏叶"] }],
  ]);
  expect(cues("fake5")).toEqual([["我", { show: ["真乃"] }], ["", { hide: ["真乃"] }], ["", { show: ["真乃"] }]]);
  expect(cues("true").slice(1)).toEqual([
    ["", { hide: ["真乃", "我"] }], ["叶月", { show: ["叶月"] }],
    ["", { show: ["我"] }], ["", { hide: ["叶月", "我"] }],
  ]);
  expect(cues("fake2").slice(1)).toEqual([["", { hide: ["真乃", "我"] }], ["真乃", { show: ["真乃"] }]]);
  expect(cues("fake1").at(-1)).toEqual(["", { hide: ["我"] }]);
});

it("shows silent Hazuki with Nichika, and introduces voices before the reveal", () => {
  expect(getActiveOutro(20)?.[0][2]?.show).toEqual(["叶月", "日花"]);
  for (const [wave, actor] of [[15, "冬优子"], [93, "恋钟"]] as const) {
    const script = getActiveIntro(wave)!;
    const first = script.findIndex(([speaker]) => speaker === actor);
    expect(script[first][2]?.offscreen).toEqual([actor]);
    expect(script[first + 1][2]?.show).toEqual([actor]);
  }
});

it("keeps the Meguru question and both replies before battle", () => {
  expect(getActiveIntro(75)?.at(-1)?.[1]).toContain("还想早点回去吗");
  expect(IDOL_CHOICES[75]).toMatchObject({ timing: "before", target: "jun" });
  const [stay, leave] = IDOL_CHOICES[75].options;
  expect(stay.correct).toBe(false);
  expect(leave.correct).toBe(true);
  expect(stay.followUp?.[0][1]).toContain("很喜欢这里");
  expect(leave.followUp?.[0][1]).toContain("制作人风格");
});

for (const [techIChoice, junChoice, first, ending, withoutBird] of [
  ["correct", "correct", "……和那天一样呢。", "true", "fake1"],
  ["correct", "wrong", "……制作人，这段时间，过得还开心吗？", "fake3", "fake2"],
  ["wrong", "correct", "…………", "fake4", "fake2"],
  ["wrong", "wrong", "……旅行运，大吉。", "fake5", "fake2"],
] as const) {
  it("restores and routes " + techIChoice + "/" + junChoice, () => {
    restoreIdolRunFlags(null);
    const common = getActiveIntro(99)!;
    expect(common.length).toBeGreaterThan(0);
    restoreIdolRunFlags({ techIChoice, junChoice });
    const saved = serializeIdolRunFlags();
    restoreIdolRunFlags(null);
    restoreIdolRunFlags(JSON.parse(JSON.stringify(saved)));
    const lines = getActiveIntro(99)!;
    expect(lines.slice(0, common.length)).toEqual(common);
    expect(lines[common.length][1]).toBe(first);
    expect(getActiveIntro(98)?.length).toBeGreaterThan(30);
    expect(getActiveOutro(99)?.length).toBeGreaterThan(0);
    expect(resolveIdolEnding([])).toBe(withoutBird);
    for (const speciesId of [SpeciesId.PIDOVE, SpeciesId.TRANQUILL, SpeciesId.UNFEZANT]) {
      expect(resolveIdolEnding([{ species: { speciesId } } as Pokemon])).toBe(ending);
    }
  });
}

it("uses the completed fourth ending", () => {
  expect(IDOL_ENDINGS.fake4.title).toBe("千万可能");
  expect(IDOL_ENDINGS.fake4.lines.at(-1)?.[1]).toContain("度过了余生");
});

it("keeps Mano's entrance and Hiori's exit in the regular 99 outro", () => {
  const lines = getActiveOutro(99)!;
  expect(lines.find(([name]) => name === "真乃")?.[2]?.show).toEqual(["真乃"]);
  expect(lines.at(-1)?.[2]?.hide).toEqual(["灯织"]);
});

it("removes Hiori after the producer agrees, before the epilogue", () => {
  const lines = IDOL_ENDINGS.fake4.lines;
  const i = lines.findIndex(([name, text]) => name === "我" && text.endsWith("好吧。"));
  expect(i).toBeGreaterThan(0);
  expect(lines[i][2]).toEqual({ hide: ["灯织"] });
  expect(lines[i + 1][0]).toBe("");
  expect(lines.slice(i + 1).every(([name]) => name !== "灯织")).toBe(true);
});

it("assigns Shadow Rider to Hiori at wave 99", async () => {
  const { IDOL_BATTLE_LINEUPS } = await import("#data/trainers/idol-battle-lineup");
  const { AbilityId } = await import("#enums/ability-id");
  expect(IDOL_BATTLE_LINEUPS[99].extra?.find(x => x.species === SpeciesId.CALYREX))
    .toMatchObject({ formKey: "shadow", ability: AbilityId.AS_ONE_SPECTRIER });
});
