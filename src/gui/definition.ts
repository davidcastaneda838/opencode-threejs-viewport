import { Plugin } from "@opencode/plugin/gui"

export const definition = Plugin.define({
  i18n: {
    en: {
      "command.open": "Open 3D viewport",
      "group.view": "Viewport",
      "panel.title": "3D Viewport",
      "viewport.error": "Scene error",
      "viewport.hint": "drag to orbit · scroll to zoom",
      "viewport.starting": "Starting isolated viewer…",
      "viewport.rendering": "rendering scene…",
      "viewport.empty": "Waiting for scene code — run threejs_preview or send a ```threejs block.",
    },
  },
})
