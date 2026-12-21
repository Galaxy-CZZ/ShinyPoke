import { availableReserves, choosePair, profileFor, type Choice } from "#app/ai/coordinate-doubles";
import { Command } from "#enums/command";
import { TrainerType } from "#enums/trainer-type";
import { defaultSettings } from "#system/default-settings";
import { expect, it } from "vitest";

function option(hits: number[], value = 0, collateral = 0, guarding = false): Choice {
  return { hits, value, collateral, guarding, action: { move: 1, targets: [], useMode: 1 } };
}

it("cannot switch both slots to the same reserve", () => {
  const first = { command: Command.POKEMON, cursor: 4 };
  expect(availableReserves([[4, 8], [2, 3]], first)).toEqual([[2, 3]]);
  expect(availableReserves([[4, 8]], first)).toEqual([]);
  expect(availableReserves([[4, 8]], { command: Command.FIGHT, cursor: 4 })).toEqual([[4, 8]]);
});

it("defaults to disabled and profiles late-game idol double battles (waves 82-100)", () => {
  expect(defaultSettings.general.hardBattles).toBe(false);
  expect(profileFor(82, TrainerType.IDOL_KOITO)).toBeDefined();
  expect(profileFor(84, TrainerType.IDOL_MADOKA)).toBeDefined();
  expect(profileFor(86, TrainerType.IDOL_TORU)).toBeDefined();
  expect(profileFor(88, TrainerType.IDOL_HINANA)).toBeDefined();
  expect(profileFor(93, TrainerType.IDOL_KOGANE)).toBeDefined();
  expect(profileFor(98, TrainerType.IDOL_MEGURU)).toBeDefined();
  expect(profileFor(100, TrainerType.IDOL_MANO)).toBeDefined();
  expect(profileFor(5, TrainerType.IDOL_MANO)).toBeUndefined();
  expect(profileFor(75, TrainerType.IDOL_MEGURU)).toBeUndefined();
  expect(profileFor(100, TrainerType.IDOL_HIORI)).toBeUndefined();
  expect(profileFor(100, undefined)).toBeUndefined();
});
it("focuses two attacks when neither can KO on its own", () => {
  const hit = option([0.6, 0]);
  expect(choosePair([hit], [option([0, 0.8]), hit], 1.1)?.[1]).toBe(hit);
});
it("splits two independent knockouts", () => {
  const hit = option([1, 0]);
  const other = option([0, 1]);
  expect(choosePair([hit], [hit, other], 1.1)?.[1]).toBe(other);
});
it("pairs spread damage with Protect, or avoids striking a vulnerable partner", () => {
  const quake = option([0.8, 0.8], 0, 1);
  const safe = option([0.5, 0]);
  const partner = option([0, 0.6]);
  const guard = option([0, 0], 0.2, 0, true);
  expect(choosePair([quake, safe], [partner, guard], 1.1)).toEqual([quake, guard]);
  expect(choosePair([quake, safe], [partner], 1.1)).toEqual([safe, partner]);
  expect(choosePair([guard], [guard], 1.1)).toBeUndefined();
});
it("keeps original decisions if a partner has no alternative", () => {
  expect(choosePair([], [option([1, 0])], 1.1)).toBeUndefined();
});
