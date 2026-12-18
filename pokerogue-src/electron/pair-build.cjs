const test = process.env.SHINY_EDITION === "test";
const base = test ? require("./test-build.cjs") : require("../package.json").build;
module.exports = {
  ...base,
  directories: { ...base.directories, output: process.env.SHINY_OUTPUT },
  extraResources: [
    {
      from: "../battle/release", to: "release",
      filter: ["**/*", "!assets/**/*", "!**/*.map", "!*.lnk", "!*.vbs", "!*.ps1", "!server.js"],
    },
    { from: "dist/assets", to: "release/assets", filter: ["**/*", "!**/*.map"] },
  ],
};
