/**
 * 桌面版（Electron）的存档落盘层。
 *
 * 浏览器里没有 `window.desktopSave`，所有方法都是空操作，
 * 调用方仍然走原来的 localStorage —— 行为完全不变。
 *
 * Electron 里：
 * - 启动时把磁盘上的存档读进内存 Map
 * - `get()` 优先查内存，其次 localStorage
 * - `set()` 同时写 localStorage 和磁盘（写磁盘是异步的，不阻塞游戏）
 *
 * 只处理存档相关的 key（`data_*` 和 `sessionData_*`），
 * 教程、按键映射、对局历史这些不进磁盘，避免文件过大。
 */

type SaveBridge = {
  read: () => Promise<Record<string, string>>;
  write: (data: Record<string, string>) => Promise<boolean>;
  path: () => Promise<string>;
};

declare global {
  interface Window {
    desktopSave?: SaveBridge;
  }
}

/** 内存镜像：key -> 加密后的字符串 */
const memory = new Map<string, string>();

let bridge: SaveBridge | undefined;
let loading: Promise<void> | undefined;
let writeTimer: ReturnType<typeof setTimeout> | null = null;

/** 只有存档 key 才走磁盘 */
function isSaveKey(key: string): boolean {
  return key.startsWith("data_") || /^sessionData[1-4]?_/.test(key);
}

function scheduleFlush(onSuccess?: (ok: boolean) => void): void {
  if (!bridge) {
    onSuccess?.(false);
    return;
  }
  if (writeTimer) {
    clearTimeout(writeTimer);
  }
  // 合并 200ms 内的多次写入，避免频繁落盘
  writeTimer = setTimeout(() => {
    writeTimer = null;
    const payload: Record<string, string> = {};
    for (const [k, v] of memory) {
      payload[k] = v;
    }
    void bridge!
      .write(payload)
      .then(ok => onSuccess?.(ok))
      .catch(() => onSuccess?.(false));
  }, 200);
}

/** 自动存档时一次提交系统和对局，避免只备份其中一项。 */
export async function saveDesktopSession(systemKey: string, system: string, slotKey: string, session: string): Promise<void> {
  if (!bridge) {
    localStorage.setItem(systemKey, system);
    localStorage.setItem(slotKey, session);
    return;
  }

  const local = new Map([[systemKey, system], [slotKey, session]]);
  let localOk = true;
  for (const [key, value] of local) {
    memory.set(key, value);
    try {
      localStorage.setItem(key, value);
    } catch {
      localOk = false;
    }
  }
  // 立即发送完整快照。旧的延迟任务执行时也只会读取最新的 memory。
  const ok = await bridge.write(Object.fromEntries(memory)).catch(() => false);
  if (!ok && !localOk) throw new Error("无法保存对局到磁盘或本地缓存");
  if (!ok) console.warn("[desktop-save] 对局仅保存在本地缓存");
}

/** 启动时调用一次，把磁盘存档读进内存 */
export function initDesktopSave(): Promise<void> {
  return (loading ??= loadDesktopSave());
}

async function loadDesktopSave(): Promise<void> {

  bridge = typeof window !== "undefined" ? window.desktopSave : undefined;
  if (!bridge) {
    return;
  }

  try {
    const disk = await bridge.read();
    for (const [k, v] of Object.entries(disk)) {
      if (isSaveKey(k) && typeof v === "string") {
        memory.set(k, v);
        // 磁盘比 localStorage 可靠，反过来补齐 localStorage
        try {
          localStorage.setItem(k, v);
        } catch {
          /* 配额满了就跳过 */
        }
      }
    }
    console.info("[desktop-save] 已从磁盘载入存档", memory.size, "项");
  } catch (e) {
    console.warn("[desktop-save] 载入磁盘存档失败，使用 localStorage", e);
  }
}

/** 是否是桌面版 */
export function isDesktopBuild(): boolean {
  return bridge != null;
}

/** 存档路径，给设置页显示用 */
export async function getDesktopSavePath(): Promise<string | null> {
  if (!bridge) {
    return null;
  }
  try {
    return await bridge.path();
  } catch {
    return null;
  }
}

/**
 * 读存档。桌面版优先内存，其次 localStorage。
 * 非存档 key 直接返回 null，调用方继续用自己的逻辑。
 */
export function desktopGetItem(key: string): string | null {
  if (!isSaveKey(key)) {
    return null;
  }
  return memory.get(key) ?? null;
}

/**
 * 写存档。桌面版会同时写内存、localStorage 和磁盘。
 * @param onFlushed - 磁盘写入完成后的回调，用于 UI 显示保存状态
 */
export function desktopSetItem(key: string, value: string, onFlushed?: (ok: boolean) => void): boolean {
  if (!isSaveKey(key)) {
    return false;
  }
  memory.set(key, value);
  try {
    localStorage.setItem(key, value);
  } catch {
    /* 忽略配额错误，磁盘那份还在 */
  }
  scheduleFlush(onFlushed);
  return true;
}

/** 删存档，三处一起删 */
export function desktopRemoveItem(key: string, onFlushed?: (ok: boolean) => void): boolean {
  if (!isSaveKey(key)) {
    return false;
  }
  memory.delete(key);
  try {
    localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
  scheduleFlush(onFlushed);
  return true;
}
