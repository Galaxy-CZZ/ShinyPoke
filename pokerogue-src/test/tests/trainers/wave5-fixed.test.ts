import { globalScene } from "#app/global-scene";
import { IDOL_TRAINER_TYPES } from "#data/trainers/trainer-config";
import { classicFixedBattles } from "#data/trainers/fixed-battle-configs";
import { ClassicFixedBossWaves } from "#enums/fixed-boss-waves";
import { SpeciesId } from "#enums/species-id";
import { TrainerType } from "#enums/trainer-type";
import { GameManager } from "#test/framework/game-manager";
import Phaser from "phaser";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

describe("Wave 5 fixed battle", () => {
  let phaserGame: Phaser.Game;
  let game: GameManager;

  beforeAll(() => {
    phaserGame = new Phaser.Game({ type: Phaser.HEADLESS });
  });

  beforeEach(() => {
    game = new GameManager(phaserGame);
  });

  it("uses an idol trainer instead of a youngster", async () => {
    await game.classicMode.startBattle(SpeciesId.PIKACHU);
    const config = classicFixedBattles[ClassicFixedBossWaves.TOWN_YOUNGSTER];
    expect(config, "wave 5 fixed config").toBeTruthy();

    const idolSet = new Set(IDOL_TRAINER_TYPES);
    // 抽 10 次，每次都必须落在偶像集合里
    for (let i = 0; i < 10; i++) {
      const trainer = config.getTrainer();
      expect(
        idolSet.has(trainer.config.trainerType),
        `got ${TrainerType[trainer.config.trainerType]}`,
      ).toBe(true);
    }
  }, 60000);

  it("never yields the old youngster / lass", async () => {
    await game.classicMode.startBattle(SpeciesId.PIKACHU);
    const config = classicFixedBattles[ClassicFixedBossWaves.TOWN_YOUNGSTER];
    for (let i = 0; i < 20; i++) {
      const trainer = config.getTrainer();
      expect(trainer.config.trainerType).not.toBe(TrainerType.YOUNGSTER);
    }
  }, 60000);
});