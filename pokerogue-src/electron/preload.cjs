// SPDX-License-Identifier: AGPL-3.0-only
/**
 * 渲染进程与主进程之间的桥。
 *
 * 只暴露三个方法，不开放 node 能力：
 *   window.desktopSave.read()   -> Promise<Record<string, string>>
 *   window.desktopSave.write(d) -> Promise<boolean>
 *   window.desktopSave.path()   -> Promise<string>
 *
 * 浏览器环境里 window.desktopSave 是 undefined，游戏会自动退回 localStorage。
 */
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("desktopSave", {
  read: () => ipcRenderer.invoke("save:read"),
  write: (data) => ipcRenderer.invoke("save:write", data),
  path: () => ipcRenderer.invoke("save:path"),
});
