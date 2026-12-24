import { defineConfig } from "tsdown";

export default defineConfig({
  entry: ["src/main.ts"],
  platform: "node",
  format: "esm",
  dts: false,
  outExtensions: () => ({ js: ".js" }),
  // Workspace packages are TypeScript sources: they go into the bundle
  deps: { alwaysBundle: [/^@adliya\//] },
  copy: [{ from: "../../packages/db/drizzle", to: "dist" }]
});
