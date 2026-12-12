import { defineConfig } from "vite";

// Rollup resolves inputs against the working directory; `npm run build` runs from the repo root.
export default defineConfig({
  build: {
    rollupOptions: {
      input: { main: "web/index.html", host: "web/host.html", embed: "web/embed.html" },
    },
  },
});
