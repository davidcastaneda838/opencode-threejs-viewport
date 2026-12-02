import { defineConfig } from "vite"

/**
 * Bundles the viewer page script as one self-contained IIFE (three.js inlined)
 * at `dist/viewer.iife.js`, which the GUI main entry inlines into the viewer
 * HTML. Runs before the GUI build:
 *
 *   npm run build   →   viewer build, then the gui-experimental bundle
 */
export default defineConfig({
  build: {
    outDir: "dist",
    emptyOutDir: true,
    lib: {
      entry: "src/viewer/viewer.ts",
      name: "ThreeViewer",
      formats: ["iife"],
      fileName: () => "viewer.iife.js",
    },
  },
})
