import { AbilityId } from "#enums/ability-id";
import { Button } from "#enums/buttons";
import { MoveId } from "#enums/move-id";
import { SpeciesId } from "#enums/species-id";
import { UiMode } from "#enums/ui-mode";
import { GameManager } from "#test/framework/game-manager";
import Phaser from "phaser";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

describe("UI - Battle Items", () => {
  let phaserGame: Phaser.Game;
  let game: GameManager;

  beforeAll(() => {
    phaserGame = new Phaser.Game({ type: Phaser.HEADLESS });
  });

  beforeEach(() => {
    game = new GameManager(phaserGame);
    game.override
      .moveset([MoveId.SPLASH])
      .ability(AbilityId.BALL_FETCH)
      .battleStyle("single")
      .startingLevel(50)
      .enemySpecies(SpeciesId.MAGIKARP)
      .enemyMoveset(MoveId.SPLASH);
  });

  /** 往背包里塞道具（模拟从奖励里拿到） */
  const giveItems = (charges: Record<string, number>) => {
    const gd: any = game.scene.gameData;
    gd.itemCharges = { ...charges };
  };

  it("shows nothing when the bag is empty", async () => {
    await game.classicMode.startBattle(SpeciesId.PIKACHU);
    const ui = game.scene.ui;
    await ui.setModeWithoutClear(UiMode.BALL);
    const handler = ui.getHandler() as any;

    expect(handler.ownedItems.length).toBe(0);
    // 只有「取消」一项
    expect(handler.totalEntries).toBe(1);
  }, 60000);

  it("only lists items with charges left", async () => {
    await game.classicMode.startBattle(SpeciesId.PIKACHU);
    giveItems({ POTION: 2, REVIVE: 1 });
    const ui = game.scene.ui;
    await ui.setModeWithoutClear(UiMode.BALL);
    const handler = ui.getHandler() as any;

    expect(handler.ownedItems.length).toBe(2);
    expect(handler.totalEntries).toBe(3);
    expect(handler.ownedItems.map((i: any) => i.key)).toEqual(["POTION", "REVIVE"]);
  }, 60000);

  it("drops an item from the list once it runs out", async () => {
    await game.classicMode.startBattle(SpeciesId.PIKACHU);
    giveItems({ POTION: 1, REVIVE: 1 });
    const ui = game.scene.ui;
    await ui.setModeWithoutClear(UiMode.BALL);
    const handler = ui.getHandler() as any;
    expect(handler.ownedItems.length).toBe(2);

    handler.getCharges().POTION = 0;
    expect(handler.ownedItems.length).toBe(1);
    expect(handler.ownedItems[0].key).toBe("REVIVE");
  }, 60000);

  it("cancels back to the command menu", async () => {
    await game.classicMode.startBattle(SpeciesId.PIKACHU);
    giveItems({ POTION: 1 });
    const ui = game.scene.ui;
    await ui.setModeWithoutClear(UiMode.BALL);
    const handler = ui.getHandler() as any;
    expect(handler.processInput(Button.CANCEL)).toBe(true);
    await new Promise(r => setTimeout(r, 100));
    expect((ui as any)._mode).toBe(UiMode.COMMAND);
    expect(handler.container.visible).toBe(false);
  }, 60000);

  it("using an item opens the target list", async () => {
    await game.classicMode.startBattle(SpeciesId.PIKACHU);
    giveItems({ POTION: 2 });
    const ui = game.scene.ui;
    await ui.setModeWithoutClear(UiMode.BALL);
    const handler = ui.getHandler() as any;
    expect(handler.processInput(Button.ACTION)).toBe(true);
    await new Promise(r => setTimeout(r, 100));
    expect((ui as any)._mode).toBe(UiMode.OPTION_SELECT);
  }, 60000);

  it("heals, consumes a charge, and skips the player's turn", async () => {
    await game.classicMode.startBattle(SpeciesId.PIKACHU);
    giveItems({ POTION: 2 });
    const ui = game.scene.ui;
    const party = game.scene.getPlayerParty();
    const target = party[0];
    target.hp = Math.max(1, Math.floor(target.getMaxHp() * 0.3));
    const hpBefore = target.hp;
    const turnBefore = game.scene.currentBattle.turn;

    await ui.setModeWithoutClear(UiMode.BALL);
    const handler = ui.getHandler() as any;
    const before = handler.getCharges().POTION;

    handler.processInput(Button.ACTION);
    await new Promise(r => setTimeout(r, 100));
    expect((ui as any)._mode).toBe(UiMode.OPTION_SELECT);

    (ui.getHandler() as any).processInput(Button.ACTION);
    await new Promise(r => setTimeout(r, 400));

    expect(target.hp).toBeGreaterThan(hpBefore);
    expect(handler.getCharges().POTION).toBe(before - 1);
    expect(handler.container.visible).toBe(false);

    const phaseName = game.scene.phaseManager.getCurrentPhase()?.phaseName ?? "";
    expect(game.scene.currentBattle.turn > turnBefore || phaseName !== "CommandPhase").toBe(true);
  }, 60000);

  it("never refills charges on its own", async () => {
    await game.classicMode.startBattle(SpeciesId.PIKACHU);
    giveItems({ POTION: 1 });
    const ui = game.scene.ui;
    await ui.setModeWithoutClear(UiMode.BALL);
    const handler = ui.getHandler() as any;

    expect(handler.getCharges().POTION).toBe(1);
    // 连开两次界面不应改变次数
    await ui.setModeWithoutClear(UiMode.BALL);
    expect(handler.getCharges().POTION).toBe(1);
  }, 60000);
});