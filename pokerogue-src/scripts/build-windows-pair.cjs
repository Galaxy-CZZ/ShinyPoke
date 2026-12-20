const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
process.chdir(path.join(__dirname, ".."));
const original = fs.readFileSync("package.json", "utf8");
const target = path.resolve("../battle", "Windows-" + new Date().toISOString().replace(/\D/g, "").slice(0, 14));
fs.mkdirSync(target);
console.log(target);
for (const file of ["index.html", "asset-manifest.json", ...fs.readdirSync("dist/assets").map(name => "assets/" + name)]) {
  if (!fs.readFileSync("dist/" + file).equals(fs.readFileSync("../battle/release/" + file))) {
    throw new Error("Please publish latest build first. File mismatch: " + file);
  }
}
delete process.env.ELECTRON_RUN_AS_NODE;
try {
  fs.writeFileSync("package.json", original.replace(/("version":\s*"\d+\.\d+\.\d+)\.\d+"/, '$1"'));
  for (const edition of ["formal", "test"]) {
    const output = path.join(target, edition);
    const result = spawnSync(process.execPath, ["node_modules/electron-builder/cli.js", "--win", "--x64", "--dir", "--config", "electron/pair-build.cjs"], {
      stdio: "inherit", env: { ...process.env, SHINY_EDITION: edition, SHINY_OUTPUT: output },
    });
    if (result.status !== 0) throw new Error("Build failed: " + edition);
    fs.renameSync(path.join(output, "win-unpacked"), path.join(target, edition === "formal" ? "ShinyPoke" : "ShinyPoke-Test"));
  }
} finally {
  fs.writeFileSync("package.json", original);
}

const zipped = spawnSync("python", ["scripts/zip-windows.py", target], { stdio: "inherit" });
if (zipped.status !== 0) throw new Error("ZIP packaging failed");
