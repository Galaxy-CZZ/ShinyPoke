import { expect, it, vi } from "vitest";

it.each(["", "1", "2", "3", "4"])("restores sessionData%s from disk without local cache", async suffix => {
  const original = window.desktopSave;
  const system = "data_Test";
  const slot = `sessionData${suffix}_Test`;
  let disk: Record<string, string> = {};
  try {
    window.desktopSave = {
      path: async () => "test",
      read: async () => disk,
      write: async data => {
        disk = data;
        return true;
      },
    };
    vi.resetModules();
    const saves = await import("#system/desktop-save");
    await saves.initDesktopSave();
    await saves.saveDesktopSession(system, "profile", slot, "wave99");
    expect(disk).toEqual({ [system]: "profile", [slot]: "wave99" });
    localStorage.removeItem(system);
    localStorage.removeItem(slot);
    vi.resetModules();
    const restored = await import("#system/desktop-save");
    await restored.initDesktopSave();
    expect(restored.desktopGetItem(slot)).toBe("wave99");
    expect(localStorage.getItem(slot)).toBe("wave99");
  } finally {
    if (original) window.desktopSave = original;
    else delete window.desktopSave;
    localStorage.removeItem(system);
    localStorage.removeItem(slot);
    vi.resetModules();
  }
});
