import { onCleanup, createSignal, Show } from "solid-js"
import { Command, Panel, type Plugin } from "@opencode/plugin/gui"
import type { definition } from "./definition"
import { Viewer } from "./contract"
import { ThreeViewport } from "../rpc"

/** Chunked base64 (spread would overflow the stack on large JPEGs). */
function toBase64(bytes: Uint8Array): string {
  let binary = ""
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

export const setup: Plugin.Setup<typeof definition> = (ctx) => {
  const isDesktop = ctx.app.platform === "desktop"
  const [embedID, setEmbedID] = createSignal<string | null>(null)
  const [error, setError] = createSignal<string | null>(null)
  const [rendering, setRendering] = createSignal(false)

  // --- Driver: server RPC events -> isolated viewer -> screenshot -> server ---

  if (isDesktop) {
    // TODO: read `ctx.client` at each call site (it changes on server restarts).
    const viewer = ctx.main(Viewer)
    const scene = ctx.client.rpc(ThreeViewport)

    void viewer
      .embed()
      .then((embed) => setEmbedID(embed.id))
      .catch(() => {})

    const run = async (code: string): Promise<void> => {
      setRendering(true)
      try {
        const requestID = crypto.randomUUID()
        const result = await viewer.submit({ code })
        let jpeg: string | null = null
        if (result.ok) {
          const id = embedID()
          const image = id ? await ctx.embeds.capture(id) : undefined
          jpeg = image ? toBase64(image) : null
        }
        setError(result.error ?? null)
        await scene.result({
          requestID,
          ok: result.ok,
          error: result.error ?? null,
          jpeg,
        })
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : String(cause))
      } finally {
        setRendering(false)
      }
    }

    void scene
      .current({})
      .then((state) => {
        const latest = (state as { code: string | null }).code
        if (latest) void run(latest)
      })
      .catch(() => {})

    const unsubscribe = scene.events.on("scene", (event) => {
      void run((event.data as { code: string }).code)
    })
    onCleanup(unsubscribe)
  }

  // --- UI ---

  ctx.add(Command, {
    id: "open",
    title: ctx.t("command.open"),
    group: ctx.t("group.view"),
    run: () => {
      const session = ctx.sessions.current()
      if (session) ctx.layout.open(`${ctx.id}:main`, session)
    },
  })

  const tab = {
    id: "main",
    get title() {
      return ctx.t("panel.title")
    },
    closable: "compact" as const,
    fallback: true,
  }

  ctx.add(Panel, {
    id: "main",
    region: "side",
    list: (input) => (input.open.includes("main") ? [tab] : []),
    render: () => (
      <div
        style={{
          display: "flex",
          "flex-direction": "column",
          height: "100%",
          "min-height": "260px",
          gap: "6px",
        }}
      >
        <Show when={error()}>
          {(message) => (
            <div
              style={{
                padding: "6px 8px",
                "border-radius": "6px",
                background: "rgba(200, 60, 60, 0.18)",
                "font-size": "11px",
                "white-space": "pre-wrap",
                "max-height": "96px",
                overflow: "auto",
              }}
            >
              {`${ctx.t("viewport.error")}: ${message()}`}
            </div>
          )}
        </Show>
        <div
          style={{
            flex: "1",
            "min-height": "0",
            position: "relative",
            "border-radius": "8px",
            overflow: "hidden",
            background: "#15151b",
          }}
        >
          <Show
            when={isDesktop}
            fallback={
              <div style={{ "font-size": "12px", opacity: 0.6, padding: "16px" }}>
                The 3D viewport is available in the OpenCode Desktop app.
              </div>
            }
          >
            <ctx.embeds.View id={embedID() ?? undefined} visible>
              <Show when={!embedID()}>
                <div
                  style={{
                    position: "absolute",
                    inset: 0,
                    display: "flex",
                    "align-items": "center",
                    "justify-content": "center",
                    "font-size": "12px",
                    opacity: 0.6,
                    "pointer-events": "none",
                  }}
                >
                  {ctx.t("viewport.starting")}
                </div>
              </Show>
            </ctx.embeds.View>
          </Show>
        </div>
        <div style={{ "font-size": "11px", opacity: 0.55 }}>
          {rendering() ? ctx.t("viewport.rendering") : ctx.t("viewport.hint")}
        </div>
      </div>
    ),
  })
}
