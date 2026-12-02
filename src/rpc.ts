import { Rpc } from "@opencode/plugin/rpc"

/**
 * Typed contract between the server part (implements) and the GUI parts and
 * other clients (call).
 *
 * - `current` — the GUI fetches the latest scene code when it loads, so a
 *   viewport opened after the tool ran still shows the scene.
 * - `scene` — emitted by the server part every time the `threejs_preview` tool
 *   runs; live subscribers (the desktop viewport panel) pick it up instantly.
 */
export const ThreeViewport = Rpc.define({
  id: "threejs-viewport",
  methods: {
    current: {
      input: { type: "object", properties: {}, additionalProperties: false },
      output: {
        type: "object",
        properties: { code: { type: ["string", "null"] } },
        required: ["code"],
        additionalProperties: false,
      },
    },
  },
  events: {
    scene: {
      schema: {
        type: "object",
        properties: { code: { type: "string" } },
        required: ["code"],
        additionalProperties: false,
      },
    },
  },
})
