import { Plugin } from "@opencode/plugin"
import { ThreeViewport } from "./rpc"

export default Plugin.define({
  id: "threejs-viewport",
  async setup(ctx) {
    // The latest scene code submitted by the tool, replayed to the GUI on load.
    let latest: { code: string } | undefined

    const registration = await ctx.rpc.register(ThreeViewport, {
      current: async () => ({ code: latest?.code ?? null }),
    })

    await ctx.tool.transform((editor) => {
      editor.add({
        name: "threejs_preview",
        description:
          "Render Three.js scene code live in the OpenCode Desktop 3D viewport panel. " +
          "Provide complete scene-setup code (no imports) that populates the given `scene` using the provided `THREE` module namespace. " +
          "The scene renders every frame; set `scene.userData.tick = (dt, t) => { ... }` to animate.",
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
        execute: async (input) => {
          const { code } = input as { code: string }
          latest = { code }
          await registration.events.emit("scene", { code })
          return {
            content:
              "Scene submitted to the 3D viewport panel in OpenCode Desktop. " +
              "Screenshot feedback is not wired up yet in this milestone — if you need to see the render, ask the user to look at the panel and describe it.",
          }
        },
      })
    })

    return () => registration.dispose()
  },
})
