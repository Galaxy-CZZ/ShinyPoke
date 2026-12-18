import { AbilityId } from "#enums/ability-id";
import { Button } from "#enums/buttons";
import { MoveId } from "#enums/move-id";
import { SpeciesId } from "#enums/species-id";
import { UiMode } from "#enums/ui-mode";
import { GameManager } from "#test/framework/game-manager";
import Phaser from "phaser";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

/**
 * 偶像收服界面的集成测试。
 *
 * 直接驱动 handler，不依赖浏览器渲染，因此能在几十毫秒内覆盖
 * 「概要 / 图鉴 / 选择 / 取消」四条路径。
 */
describe("UI - Idol Recruit", () => {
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
      .startingLevel(20)
      .enemySpecies(SpeciesId.MAGIKARP)
      .enemyMoveset(MoveId.SPLASH);
  });

  /** 打开收服界面，返回 handler */
  const openRecruit = async (picked: any[] = []) => {
    const scene = game.scene as any;
    const ui = scene.ui;
    const foes = scene.getEnemyParty().slice(0, 2);
    await ui.setMode(UiMode.IDOL_RECRUIT, foes, (foe: any) => picked.push(foe));
    return ui.getHandler() as any;
  };

  it("opens with the enemy party in a 2x3 grid", async () => {
    await game.classicMode.startBattle(SpeciesId.PIKACHU);
    const handler = await openRecruit();

    expect(handler.foes.length).toBeGreaterThan(0);
    expect(handler.container.visible).toBe(true);
    expect(handler.cursor).toBe(0);
  }, 60000);

  it("moves the cursor inside the grid", async () => {
    await game.classicMode.startBattle(SpeciesId.PIKACHU);
    const handler = await openRecruit();

    /* 敌方只有 1 只时，往右移应当被吃掉（边界），不会越界 */
    const count = handler.foes.length;
    if (count > 1) {
      expect(handler.processInput(Button.RIGHT)).toBe(true);
      expect(handler.cursor).toBe(1);
      expect(handler.processInput(Button.LEFT)).toBe(true);
      expect(handler.cursor).toBe(0);
    } else {
      expect(handler.processInput(Button.RIGHT)).toBe(false);
      expect(handler.cursor).toBe(0);
    }
  }, 60000);

  it("opens the action menu with four options on ACTION", async () => {
    await game.classicMode.startBattle(SpeciesId.PIKACHU);
    const scene = game.scene as any;
    const handler = await openRecruit();

    expect(handler.processInput(Button.ACTION)).toBe(true);
    await new Promise(r => setTimeout(r, 50));

    /* 菜单交给原生 OPTION_SELECT */
    expect(scene.ui.mode).toBe(UiMode.OPTION_SELECT);
    const menu: any = scene.ui.getHandler();
    expect(menu.options.length).toBe(4);
  }, 60000);

  it("returns to the grid when the menu is cancelled", async () => {
    await game.classicMode.startBattle(SpeciesId.PIKACHU);
    const scene = game.scene as any;
    const handler = await openRecruit();

    const foes = handler.foes;
    handler.processInput(Button.ACTION);
    await new Promise(r => setTimeout(r, 50));

    /* 菜单第四项是「取消」 */
    const menu: any = scene.ui.getHandler();
    menu.processInput(Button.DOWN);
    menu.processInput(Button.DOWN);
    menu.processInput(Button.DOWN);
    menu.processInput(Button.ACTION);
    await new Promise(r => setTimeout(r, 100));

    expect(scene.ui.mode).toBe(UiMode.IDOL_RECRUIT);
    const back: any = scene.ui.getHandler();
    expect(back.foes.length).toBe(foes.length);
    expect(back.container.visible).toBe(true);
  }, 60000);

  it("picks a pokemon and hands it back through the callback", async () => {
    await game.classicMode.startBattle(SpeciesId.PIKACHU);
    const scene = game.scene as any;
    const picked: any[] = [];
    const handler = await openRecruit(picked);

    const target = handler.foes[0];
    handler.processInput(Button.ACTION);
    await new Promise(r => setTimeout(r, 50));

    /* 菜单第一项是「选择」 */
    const menu: any = scene.ui.getHandler();
    menu.processInput(Button.ACTION);
    await new Promise(r => setTimeout(r, 150));

    expect(picked.length).toBe(1);
    expect(picked[0]).toBe(target);
    expect(handler.container.visible).toBe(false);
  }, 60000);

  it("does not crash when the summary screen is shown for an enemy pokemon", async () => {
    await game.classicMode.startBattle(SpeciesId.PIKACHU);
    const scene = game.scene as any;
    const handler = await openRecruit();

    /* 直接调用内部的 showSummary —— 这里曾经因为 getSprite() 返回空而抛异常 */
    expect(() => handler.showSummary(handler.foes[0])).not.toThrow();
    await new Promise(r => setTimeout(r, 150));
    expect(scene.ui.mode).toBe(UiMode.SUMMARY);
  }, 60000);

  it("stays usable after closing the summary screen (real input path)", async () => {
    await game.classicMode.startBattle(SpeciesId.PIKACHU);
    const scene = game.scene as any;
    const ui = scene.ui;
    const handler = await openRecruit();

    handler.showSummary(handler.foes[0]);
    await new Promise(r => setTimeout(r, 300));
    console.log("[diag] summary open:", JSON.stringify({
      mode: ui._mode, handler: ui.getHandler()?.constructor?.name,
      overlayActive: ui.overlayActive, chain: ui._modeChain?.length,
    }));
    expect(ui.mode).toBe(UiMode.SUMMARY);

    /* 真实路径：UI.processInput → 当前 handler 的 processInput */
    ui.processInput(Button.CANCEL);
    await new Promise(r => setTimeout(r, 900));

    const diag = {
      mode: ui._mode, handler: ui.getHandler()?.constructor?.name,
      overlayActive: ui.overlayActive, chain: ui._modeChain?.length,
      visible: (ui.getHandler() as any)?.container?.visible,
    };
    console.log("[diag] summary closed:", JSON.stringify(diag));

    expect(diag.mode).toBe(UiMode.IDOL_RECRUIT);
    expect(diag.overlayActive).toBe(false);
    expect(diag.visible).toBe(true);

    /* 真实路径下还能不能操作 */
    const ok = ui.processInput(Button.ACTION);
    console.log("[diag] action after return:", ok, "mode now", ui._mode);
    expect(ok).toBe(true);
  }, 60000);

  it("stays usable after closing the pokedex page (real input path)", async () => {
    await game.classicMode.startBattle(SpeciesId.PIKACHU);
    const scene = game.scene as any;
    const ui = scene.ui;
    const handler = await openRecruit();

    handler.showPokedex(handler.foes[0]);
    await new Promise(r => setTimeout(r, 400));
    console.log("[diag] dex open:", JSON.stringify({
      mode: ui._mode, handler: ui.getHandler()?.constructor?.name,
      overlayActive: ui.overlayActive, chain: ui._modeChain?.length,
    }));

    /* 图鉴是多级页面，最多按三次 X 才会真正退出 */
    for (let i = 0; i < 3; i++) {
      ui.processInput(Button.CANCEL);
      await new Promise(r => setTimeout(r, 700));
      const m = ui._mode;
      console.log("[diag] dex cancel#" + (i+1) + ": mode", m, "handler", ui.getHandler()?.constructor?.name);
      if (m === UiMode.IDOL_RECRUIT) break;
    }
    await new Promise(r => setTimeout(r, 600));

    const diag = {
      mode: ui._mode, handler: ui.getHandler()?.constructor?.name,
      overlayActive: ui.overlayActive, chain: ui._modeChain?.length,
      visible: (ui.getHandler() as any)?.container?.visible,
    };
    console.log("[diag] dex closed:", JSON.stringify(diag));

    expect(diag.mode).toBe(UiMode.IDOL_RECRUIT);
    expect(diag.overlayActive).toBe(false);
    expect(ui.processInput(Button.ACTION)).toBe(true);
  }, 60000);
});
