import { defineConfig } from "vite";
import { sharedConfig } from "./vite.config";

// The preview serves Vite's index directly. The release shell targets dist/.
export default defineConfig(async env => {
  const config = await sharedConfig(env);
  return {
    ...config,
    base: "",
    publicDir: false as const,
    define: { "import.meta.env.VITE_STARTER_PREVIEW": '"1"' },
    plugins:
      config.plugins?.filter(
        plugin =>
          !plugin || !("name" in plugin) || !["static-shell-plugin", "minify-public-json-files"].includes(plugin.name),
      ) ?? [],
    build: { ...config.build, outDir: "../output/ui-client", emptyOutDir: false },
  };
});
