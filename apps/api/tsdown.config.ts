import { defineConfig } from "tsdown";

export default defineConfig({
  // The parser runs in a thread of its own, so it is a file of its own
  entry: { main: "src/main.ts", "parse.worker": "src/modules/knowledge/parsing/parse.worker.ts" },
  platform: "node",
  format: "esm",
  dts: false,
  outExtensions: () => ({ js: ".js" }),
  // Workspace packages are TypeScript sources: they go into the bundle
  deps: { alwaysBundle: [/^@agentic-hub\//] },
  copy: [{ from: "../../packages/db/drizzle", to: "dist" }]
});
