import { AbilityId } from "#enums/ability-id";
import { Button } from "#enums/buttons";
import { MoveId } from "#enums/move-id";
import { SpeciesId } from "#enums/species-id";
import { UiMode } from "#enums/ui-mode";
import { GameManager } from "#test/framework/game-manager";
import Phaser from "phaser";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

/**
 * 概要页在技能页按 ACTION 会弹出「更换技能位置 / 取消」的选项框，
 * 关闭选项框后必须能继续操作。这条回归测试盯的就是退出后的状态。
 */
describe("UI - Summary move swap", () => {
  let phaserGame: Phaser.Game;
  let game: GameManager;

  beforeAll(() => {
    phaserGame = new Phaser.Game({ type: Phaser.HEADLESS });
  });

  beforeEach(() => {
    game = new GameManager(phaserGame);
    game.override
      .moveset([MoveId.SPLASH, MoveId.TACKLE, MoveId.GROWL, MoveId.DEFENSE_CURL])
      .ability(AbilityId.BALL_FETCH)
      .battleStyle("single")
      .startingLevel(20)
      .enemySpecies(SpeciesId.MAGIKARP)
      .enemyMoveset(MoveId.SPLASH);
  });

  it("closes the swap dialog and stays usable", async () => {
    await game.classicMode.startBattle(SpeciesId.PIKACHU);
    const scene = game.scene as any;
    const ui = scene.ui;
    const mon = scene.getPlayerParty()[0];

    ui.setOverlayMode(UiMode.SUMMARY, mon, 0, 0, undefined, true);
    await new Promise(r => setTimeout(r, 400));
    expect(ui.mode).toBe(UiMode.SUMMARY);

    const summary: any = ui.getHandler();

    /* 切到技能页 */
    summary.setCursor(2);
    await new Promise(r => setTimeout(r, 300));

    /* 进入技能选择状态，再按 ACTION 弹出选项框 */
    summary.showMoveSelect();
    await new Promise(r => setTimeout(r, 200));
    ui.processInput(Button.ACTION);
    await new Promise(r => setTimeout(r, 400));

    console.log("[swap] dialog opened:", JSON.stringify({
      mode: ui._mode, handler: ui.getHandler()?.constructor?.name, chain: ui._modeChain?.length,
    }));
    expect(ui.mode).toBe(UiMode.OPTION_SELECT);

    /* 选「取消」退出选项框 */
    const menu: any = ui.getHandler();
    menu.processInput(Button.CANCEL);
    await new Promise(r => setTimeout(r, 900));

    const after = {
      mode: ui._mode,
      handler: ui.getHandler()?.constructor?.name,
      overlayActive: ui.overlayActive,
    };
    console.log("[swap] after close:", JSON.stringify(after));

    expect(after.mode).toBe(UiMode.SUMMARY);
    expect(after.overlayActive).toBe(false);

    /* 关键：还能不能操作 */
    const ok = ui.processInput(Button.LEFT);
    console.log("[swap] still usable:", ok);
    expect(ok).toBe(true);
  }, 60000);
});
