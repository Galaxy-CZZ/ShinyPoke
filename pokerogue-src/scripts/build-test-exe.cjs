const fs = require("node:fs");
const { spawnSync } = require("node:child_process");
process.chdir(require("node:path").join(__dirname, ".."));
const original = fs.readFileSync("package.json", "utf8");
const normalized = original.replace(/("version":\s*"\d+\.\d+\.\d+)\.\d+"/, '$1"');
delete process.env.ELECTRON_RUN_AS_NODE;
try {
  fs.writeFileSync("package.json", normalized);
  const result = spawnSync(process.execPath, ["node_modules/electron-builder/cli.js", "--win", "--x64", "--dir", "--config", "electron/test-build.cjs"], { stdio: "inherit" });
  process.exitCode = result.status ?? 1;
} finally {
  fs.writeFileSync("package.json", original);
}
