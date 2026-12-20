# Windows 发布打包

运行 `node scripts/build-windows-pair.cjs`。先完成网页构建并同步 battle/release，脚本会检查入口与 dist 一致性。

默认将游戏资源收入 resources/app.asar 的 game 目录。Electron 直接读取归档，不在首次启动时释放资源。存档仍在原 userData 目录。

脚本同时生成正式版、测试版目录和两个 ZIP，并验证 ZIP 完整性。Python 3 用于 ZIP 打包。发布时上传生成的 ZIP，保留全部运行库。

不要把资源改回 extraResources 的散文件目录。需要调整资源时重新构建归档。

当前归档包已验证正式版开局及存读档、测试版读档到结局返回标题。旧版本作为回退保留。
