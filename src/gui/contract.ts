import { Schema } from "effect"
import { Ipc } from "@opencode/plugin/gui"

/**
 * Typed bridge between the plugin's main process and its windows.
 * Main creates the isolated viewer WebContentsView per window; the window
 * asks for its embed id and submits scene code for evaluation.
 */
export const Viewer = Ipc.define({
  id: "threejs-viewport.viewer",
  methods: {
    /** The embed id the window passes to `ctx.embeds.View`. */
    embed: { output: Schema.Struct({ id: Schema.String }) },
    /** Evaluates scene code in the isolated viewer. */
    submit: {
      input: Schema.Struct({ code: Schema.String }),
      output: Schema.Struct({
        ok: Schema.Boolean,
        error: Schema.optional(Schema.String),
      }),
    },
  },
})
