import { randomUUID } from "node:crypto"
import { mkdir, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { Plugin } from "@opencode/plugin"
import { ThreeViewport } from "./rpc"

interface RenderResult {
  requestID: string
  ok: boolean
  error: string | null
  jpeg: string | null
}

const TIMEOUT_MS = 30_000

export default Plugin.define({
  id: "threejs-viewport",
  async setup(ctx) {
    // The latest scene code submitted by the tool, replayed to the GUI on load.
    let latest: { code: string } | undefined
    // Tool calls awaiting the GUI's evaluation result, by request ID.
    const pending = new Map<string, (result: RenderResult) => void>()

    const registration = await ctx.rpc.register(ThreeViewport, {
      current: async () => ({ code: latest?.code ?? null }),
      result: async (input) => {
        const { requestID, ok, error, jpeg } = input as RenderResult
        const resolve = pending.get(requestID)
        if (!resolve) return {}
        pending.delete(requestID)
        resolve({ requestID, ok, error, jpeg })
        return {}
      },
    })

    await ctx.tool.transform((editor) => {
      editor.add({
        name: "threejs_preview",
        description:
          "Render Three.js scene code live in the OpenCode Desktop 3D viewport panel and get a screenshot of the result back. " +
          "Provide complete scene-setup code (no imports) that populates the given `scene` using the provided `THREE` module namespace. " +
          "The scene renders every frame; set `scene.userData.tick = (dt, t) => { ... }` to animate. " +
          "Screenshots require the viewport panel to be open in the Desktop app.",
        input: {
          type: "object",
          properties: {
            code: {
              type: "string",
              description:
                "JavaScript that populates `scene` with meshes, lights and cameras using `THREE` (already imported). No import statements.",
            },
          },
          required: ["code"],
          additionalProperties: false,
        },
        execute: async (input, context) => {
          const { code } = input as { code: string }
          latest = { code }

          const requestID = randomUUID()
          const result = new Promise<RenderResult>((resolve) => pending.set(requestID, resolve))

          await registration.events.emit("scene", { code, requestID })

          const settled = await Promise.race([
            result,
            new Promise<null>((resolve) => setTimeout(() => resolve(null), TIMEOUT_MS)),
            new Promise<null>((resolve) => {
              if (context.signal.aborted) resolve(null)
              else context.signal.addEventListener("abort", () => resolve(null), { once: true })
            }),
          ])

          pending.delete(requestID)

          if (!settled) {
            return {
              content:
                context.signal.aborted
                  ? "Scene submission was stopped."
                  : "No viewport client responded within 30s. The OpenCode Desktop app may not be running, " +
                    "or no window has the plugin's GUI loaded. The scene code is stored and will render when a viewport opens.",
            }
          }

          if (!settled.ok) {
            return {
              content: `Scene failed to render:\n${settled.error ?? "unknown error"}\n\nFix the error and call threejs_preview again.`,
            }
          }

          if (!settled.jpeg) {
            return {
              content:
                "Scene rendered in the 3D viewport panel, but no screenshot could be captured. " +
                "The panel may be closed or hidden — ask the user to open the 3D viewport panel for a live view, " +
                "or call threejs_preview again with the panel open.",
            }
          }

          const directory = join(tmpdir(), "opencode-threejs-viewport")
          await mkdir(directory, { recursive: true })
          const file = join(directory, `${requestID}.jpg`)
          await writeFile(file, Buffer.from(settled.jpeg, "base64"))

          return {
            content: [
              {
                type: "text",
                text: "Scene rendered in the 3D viewport panel. The screenshot of the render is attached — review it and iterate on the scene.",
              },
              {
                type: "file",
                uri: pathToFileURL(file).href,
                mime: "image/jpeg",
                name: "viewport.jpg",
              },
            ],
          }
        },
      })
    })

    return () => registration.dispose()
  },
})
