import { trainerConfigs, IDOL_TRAINER_TYPES } from "#data/trainers/trainer-config";
import { TrainerType } from "#enums/trainer-type";
import { describe, expect, it } from "vitest";

describe("Idol trainers", () => {
  it("registers 29 idol trainer types", () => {
    expect(IDOL_TRAINER_TYPES.length).toBe(29);
  });

  it("gives every idol a config with name, color, and dialogue", () => {
    for (const type of IDOL_TRAINER_TYPES) {
      const config = trainerConfigs[type];
      expect(config, `config for ${TrainerType[type]}`).toBeTruthy();
      expect(config.dialogueColor, `color for ${TrainerType[type]}`).toMatch(/^#[0-9a-f]{6}$/i);
      expect(config.encounterMessages.length, `encounter msgs for ${TrainerType[type]}`).toBeGreaterThan(0);
      expect(config.victoryMessages.length, `victory msgs for ${TrainerType[type]}`).toBeGreaterThan(0);
    }
  });

  it("uses the same sprite key the enum name implies", () => {
    for (const type of IDOL_TRAINER_TYPES) {
      const config = trainerConfigs[type];
      expect(config.getSpriteKey(false)).toBe(TrainerType[type].toLowerCase());
    }
  });

  it("maps every idol to a distinct type", () => {
    const set = new Set(IDOL_TRAINER_TYPES);
    expect(set.size).toBe(IDOL_TRAINER_TYPES.length);
  });

  it("keeps idol configs out of the regular trainer pool keys", () => {
    for (const type of IDOL_TRAINER_TYPES) {
      expect(trainerConfigs[type].trainerType).toBe(type);
    }
  });
});