import { Rpc } from "@opencode/plugin/rpc"

/**
 * Typed contract between the server part (implements) and the GUI parts and
 * other clients (call).
 *
 * - `current` — the GUI fetches the latest scene code when it loads, so a
 *   viewport opened after the tool ran still shows the scene.
 * - `result` — the GUI reports an evaluation outcome back to the server part,
 *   resolving the `threejs_preview` tool call that awaits it. `jpeg` is a
 *   base64-encoded screenshot of the render, or null when none could be
 *   captured (panel closed or hidden).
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
    result: {
      input: {
        type: "object",
        properties: {
          requestID: { type: "string" },
          ok: { type: "boolean" },
          error: { type: ["string", "null"] },
          jpeg: { type: ["string", "null"] },
        },
        required: ["requestID", "ok", "error", "jpeg"],
        additionalProperties: false,
      },
      output: { type: "object", properties: {}, additionalProperties: false },
    },
  },
  events: {
    scene: {
      schema: {
        type: "object",
        properties: { code: { type: "string" }, requestID: { type: "string" } },
        required: ["code", "requestID"],
        additionalProperties: false,
      },
    },
  },
})
