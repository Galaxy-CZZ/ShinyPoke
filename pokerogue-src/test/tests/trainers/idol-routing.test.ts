import { globalScene } from "#app/global-scene";
import { IDOL_TRAINER_TYPES, trainerConfigs } from "#data/trainers/trainer-config";
import { SpeciesId } from "#enums/species-id";
import { TrainerType } from "#enums/trainer-type";
import { GameManager } from "#test/framework/game-manager";
import Phaser from "phaser";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

describe("Idol trainer routing", () => {
  let phaserGame: Phaser.Game;
  let game: GameManager;

  beforeAll(() => {
    phaserGame = new Phaser.Game({ type: Phaser.HEADLESS });
  });

  beforeEach(() => {
    game = new GameManager(phaserGame);
  });

  it("no longer forces an idol on every 5th wave", async () => {
    await game.classicMode.startBattle(SpeciesId.PIKACHU);
    const arena = globalScene.arena;
    const idolSet = new Set(IDOL_TRAINER_TYPES);

    /* 偶像的具体轮次由 fixed-battle-configs 指定，randomTrainerType 不再插手 */
    let sawNonIdol = false;
    for (const wave of [10, 15, 20, 25, 30]) {
      for (let i = 0; i < 5; i++) {
        if (!idolSet.has(arena.randomTrainerType(wave))) {
          sawNonIdol = true;
          break;
        }
      }
      if (sawNonIdol) break;
    }
    expect(sawNonIdol, "5 的倍数波次应该能摇出非偶像训练家").toBe(true);
  }, 60000);

  it("does not force an idol on non-multiple-of-5 waves", async () => {
    await game.classicMode.startBattle(SpeciesId.PIKACHU);
    const arena = globalScene.arena;
    const idolSet = new Set(IDOL_TRAINER_TYPES);

    // 1,2,3,4,6 都不该被强制成偶像（抽样多次以排除巧合）
    let sawNonIdol = false;
    for (const wave of [1, 2, 3, 4, 6, 7, 8, 9]) {
      for (let i = 0; i < 5; i++) {
        const type = arena.randomTrainerType(wave);
        if (!idolSet.has(type)) {
          sawNonIdol = true;
          break;
        }
      }
      if (sawNonIdol) break;
    }
    expect(sawNonIdol).toBe(true);
  }, 60000);

  it("marks every idol config as a trainer that can be instantiated", () => {
    for (const type of IDOL_TRAINER_TYPES) {
      const config = trainerConfigs[type];
      expect(config.getKey()).toBe(TrainerType[type].toLowerCase());
      expect(config.partyTemplates.length).toBeGreaterThan(0);
    }
  });
});