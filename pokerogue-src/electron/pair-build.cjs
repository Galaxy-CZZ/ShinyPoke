const test = process.env.SHINY_EDITION === "test";
const base = test ? require("./test-build.cjs") : require("../package.json").build;
module.exports = {
  ...base,
  directories: { ...base.directories, output: process.env.SHINY_OUTPUT },
  extraResources: [],
};
