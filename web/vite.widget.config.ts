import { defineConfig } from "vite";

// Builds the embeddable widget as a single classic script (IIFE) next to the site build.
// Run after the site build: it must not empty the output directory.
export default defineConfig({
  build: {
    outDir: "dist",
    emptyOutDir: false,
    lib: {
      entry: "web/widget.ts",
      formats: ["iife"],
      name: "SlotwiseWidget",
      fileName: () => "slotwise-widget.js",
    },
  },
});
