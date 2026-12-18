const { build } = require("../package.json");
module.exports = {
  ...build,
  appId: "com.yg.shinypoke.test",
  productName: "ShinyPoke-Test",
  extraMetadata: { shinyTestEdition: true },
  directories: { ...build.directories, output: "electron-test-dist" },
  extraResources: build.extraResources.map(entry => ({
    ...entry, filter: [...entry.filter, "!*.lnk", "!*.vbs", "!*.ps1", "!server.js"],
  })),
};
