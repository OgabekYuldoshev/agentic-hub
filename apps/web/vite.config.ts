import { fileURLToPath, URL } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  build: {
    rolldownOptions: {
      output: {
        // They change far less often than app code, so they stay cached across deploys
        codeSplitting: {
          groups: [
            {
              name: "vendor-react",
              test: /node_modules[\\/](react|react-dom|scheduler|react-router)[\\/]/,
              priority: 2
            },
            { name: "vendor-data", test: /node_modules[\\/](@tanstack|@trpc|nuqs)[\\/]/, priority: 1 }
          ]
        }
      }
    }
  },
  server: {
    port: 5200,
    strictPort: true,
    // The same origin as behind a production reverse proxy: cookies work and no CORS is needed
    proxy: { "/api": { target: process.env.API_PROXY_TARGET ?? "http://localhost:4000", xfwd: true } }
  }
});
