import { globalScene, initGlobalScene } from "#app/global-scene";
import type { Pokemon } from "#field/pokemon";
import { IdolRecruitPhase } from "#phases/idol-recruit-phase";
import { expect, it, vi } from "vitest";

it("waits for the recruited player's back sprite before leaving recruitment", async () => {
  const previous = globalScene;
  const pending = Promise.withResolvers<void>();
  const loadAssets = vi.fn(() => pending.promise);
  const setMode = vi.fn(() => Promise.resolve());
  const foe = {
    getMaxHp: () => 30,
    resetSummonData: vi.fn(),
    updateInfo: vi.fn(),
    addToParty: () => ({ loadAssets }),
  } as unknown as Pokemon;
  try {
    initGlobalScene({ ui: { setMode }, updateModifiers: vi.fn() } as unknown as typeof globalScene);
    const phase = Object.create(IdolRecruitPhase.prototype) as IdolRecruitPhase;
    Object.assign(phase, { finishAndEnd: vi.fn() });
    const done = phase["addFoeToParty"](foe);
    expect(loadAssets).toHaveBeenCalledOnce();
    expect(setMode).not.toHaveBeenCalled();
    pending.resolve();
    await done;
    expect(setMode).toHaveBeenCalledOnce();
  } finally {
    initGlobalScene(previous);
  }
});
