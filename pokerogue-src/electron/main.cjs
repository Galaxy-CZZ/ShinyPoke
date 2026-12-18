// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Electron 主进程。
 *
 * 作用：
 * 1. 用本地文件加载构建产物（`release/index.html`），不依赖浏览器
 * 2. 把存档额外写一份到磁盘，脱离 localStorage
 *
 * 存档文件位置：
 *   Windows: userData/saves/saves.json
 * 每次写入都会保留上一份为 saves.json.bak，避免写坏。
 */
const { app, BrowserWindow, ipcMain } = require("electron");
const path = require("node:path");
const fs = require("node:fs");

/*
 * 应用名。必须在任何 app.getPath("userData") 之前设置，
 * 否则存档目录会沿用 package.json 的 name。
 */
const testEdition = require("../package.json").shinyTestEdition === true;
app.setName(testEdition ? "ShinyPoke-Test" : "ShinyPoke");
const isolatedQA = process.argv.includes("--shiny-qa");
if (testEdition || isolatedQA) {
  const profile = isolatedQA
    ? fs.mkdtempSync(path.join(app.getPath("temp"), app.getName() + "-QA-"))
    : path.join(app.getPath("appData"), "ShinyPoke-Test");
  app.setPath("userData", profile);
  app.setPath("sessionData", profile);
}
if (testEdition) {
  if (!app.requestSingleInstanceLock()) app.quit();
  app.on("second-instance", () => {
    const win = BrowserWindow.getAllWindows()[0];
    if (win?.isMinimized()) win.restore();
    win?.focus();
  });
}

/**
 * 构建产物目录。
 * - 开发时：<workspace>/battle/release（pack-release.py 的输出）
 * - 打包后：<安装目录>/resources/release（electron-builder 的 extraResources）
 * 可用环境变量 POKEROGUE_ROOT 覆盖。
 */
const GAME_ROOT = process.env.POKEROGUE_ROOT
  ? path.resolve(process.env.POKEROGUE_ROOT)
  : app.isPackaged
    ? path.join(process.resourcesPath, "release")
    : path.join(__dirname, "..", "..", "battle", "release");

/** 存档目录 */
const saveDir = () => path.join(app.getPath("userData"), "saves");
const saveFile = () => path.join(saveDir(), "saves.json");
const backupFile = () => path.join(saveDir(), "saves.json.bak");

function readSaveDisk() {
  const file = saveFile();
  if (!fs.existsSync(file)) {
    return {};
  }
  try {
    const raw = fs.readFileSync(file, "utf-8");
    const parsed = JSON.parse(raw);
    return typeof parsed === "object" && parsed !== null ? parsed : {};
  } catch (e) {
    console.warn("[desktop-save] 读取存档文件失败", e);
    return {};
  }
}

function writeSaveDisk(data) {
  const dir = saveDir();
  fs.mkdirSync(dir, { recursive: true });

  const file = saveFile();
  const tmp = file + ".tmp";
  const text = JSON.stringify(data);

  // 先写临时文件再改名，避免中途崩溃留下半个文件
  fs.writeFileSync(tmp, text, "utf-8");

  if (fs.existsSync(file)) {
    try {
      fs.copyFileSync(file, backupFile());
    } catch {
      /* 备份失败不阻塞主流程 */
    }
  }

  fs.renameSync(tmp, file);
  return true;
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1366,
    height: 768,
    minWidth: 800,
    minHeight: 450,
    autoHideMenuBar: true,
    backgroundColor: "#1a1a2e",
    title: "ShinyPoke",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      // 允许 localStorage 持久化到 userData 目录
      partition: "persist:pokerogue",
    },
  });

  const indexFile = path.join(GAME_ROOT, "index.html");
  if (!fs.existsSync(indexFile)) {
    win.loadURL(
      "data:text/html;charset=utf-8," +
        encodeURIComponent(
          `<body style="font-family:sans-serif;padding:2em;background:#1a1a2e;color:#eee">
           <h2>找不到构建产物</h2>
           <p>期望路径：<code>${indexFile}</code></p>
           <p>请先执行 <code>pnpm build</code> 和 <code>python scripts/pack-release.py</code>。</p>
           </body>`,
        ),
    );
    return;
  }

  if (testEdition) {
    const launcher = path.join(__dirname, "launcher.html");
    const { pathToFileURL } = require("node:url");
    const launcherUrl = pathToFileURL(launcher).href;
    win.on("page-title-updated", event => event.preventDefault());
    win.setTitle("ShinyPoke · 测试版");
    win.webContents.on("will-navigate", (event, url) => {
      if (win.webContents.getURL() !== launcherUrl) return;
      event.preventDefault();
      const target = new URL(url);
      if (target.href.split("?")[0] !== launcherUrl) return;
      const params = target.searchParams;
      const wave = Number(params.get("wave"));
      if (!Number.isInteger(wave) || wave < 1 || wave > 100) return;
      const query = { wave: String(wave) };
      for (const key of ["test", "trinity"]) {
        if (params.get(key) === "1") query[key] = "1";
      }
      for (const key of ["techI", "jun"]) {
        if (["correct", "wrong"].includes(params.get(key))) query[key] = params.get(key);
      }
      win.loadFile(indexFile, { query });
    });
    win.loadFile(launcher);
  } else {
    win.loadFile(indexFile);
  }

  /*
   * 快捷键。
   *
   * 桌面版把菜单栏藏了（autoHideMenuBar），Chromium 自带的 F5 / Ctrl+R
   * 在这些情况下不一定能触发，所以直接拦按键自己处理：
   *
   *   F5 / Ctrl+R       重新加载，忽略缓存（资源加载失败时用这个）
   *   Ctrl+Shift+R      同上，习惯性按键也接住
   *   F12               开关 DevTools
   */
  win.webContents.on("before-input-event", (event, input) => {
    if (input.type !== "keyDown") {
      return;
    }
    const key = (input.key ?? "").toLowerCase();
    const ctrl = input.control || input.meta;

    if (input.key === "F12") {
      win.webContents.toggleDevTools();
      event.preventDefault();
      return;
    }

    /* 统一走 reloadIgnoringCache：这个版本最常见的问题是换过贴图/改过资源后
       旧缓存还在，普通 reload 有时仍然读到旧文件。 */
    if (input.key === "F5" || (ctrl && key === "r")) {
      win.webContents.reloadIgnoringCache();
      event.preventDefault();
    }
  });
}

// ── IPC：存档读写 ──
ipcMain.handle("save:read", () => readSaveDisk());
ipcMain.handle("save:write", (_event, data) => {
  try {
    writeSaveDisk(data);
    return true;
  } catch (e) {
    console.error("[desktop-save] 写入存档失败", e);
    return false;
  }
});
ipcMain.handle("save:path", () => saveFile());

app.whenReady().then(createWindow);

app.on("window-all-closed", () => {
  // Windows / Linux 关窗即退出
  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});
