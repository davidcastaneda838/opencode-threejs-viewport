import { defineConfig } from "vite"
import { gui } from "@opencode/plugin/gui/vite"

export default defineConfig({
  plugins: [gui()],
  build: {
    // dist/ also holds the viewer IIFE built by vite.viewer.config.ts.
    emptyOutDir: false,
  },
})
