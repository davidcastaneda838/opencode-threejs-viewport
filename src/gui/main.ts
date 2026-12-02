import { mkdir, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { WebContentsView } from "electron"
import { Plugin } from "@opencode/plugin/gui/main"
import type { Embed } from "@opencode/plugin/gui/main"
import { Viewer } from "./contract"
import viewerBundle from "../../dist/viewer.iife.js?raw"

const HTML = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  html, body { margin: 0; height: 100%; overflow: hidden; background: #15151b; }
  canvas { display: block; width: 100vw; height: 100vh; }
</style>
</head>
<body>
<canvas id="scene"></canvas>
<script>${viewerBundle}</script>
</body>
</html>`

interface Entry {
  view: WebContentsView
  embed: Embed
  loaded: Promise<void>
  queue: Promise<unknown>
}

function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error(message)), ms)),
  ])
}

export const main: Plugin.MainSetup = (ctx) => {
  ctx.log.write("info", "threejs-viewport: main process started")

  let htmlDir = ""

  interface State {
    html: string
    entries: Map<number, Entry>
  }
  const state: State = { html: "", entries: new Map() }

  const writeViewer = async (): Promise<string> => {
    htmlDir = join(tmpdir(), "opencode-threejs-viewport")
    const file = join(htmlDir, "viewer.html")
    await mkdir(htmlDir, { recursive: true })
    await writeFile(file, HTML)
    return file
  }

  const ensure = (windowID: number): Entry => {
    const existing = state.entries.get(windowID)
    if (existing) return existing
    const window = ctx.windows.get(windowID)
    if (!window) throw new Error(`window ${windowID} is not open`)
    const view = new WebContentsView({
      webPreferences: {
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
      },
    })
    const embed = ctx.embeds.create(view, window)
    embed.show(true)
    const entry: Entry = {
      view,
      embed,
      loaded: view.webContents.loadFile(state.html).catch((error) => {
        ctx.log.write("error", "threejs-viewport: viewer page failed to load", { error: String(error) })
      }),
      queue: Promise.resolve(),
    }
    state.entries.set(windowID, entry)
    return entry
  }

  void writeViewer().then((html) => {
    state.html = html
  })

  const removeWindow = (windowID: number): void => {
    const entry = state.entries.get(windowID)
    if (!entry) return
    state.entries.delete(windowID)
    entry.embed.dispose()
    entry.view.webContents.close()
  }

  const offClose = ctx.windows.on("close", (window) => removeWindow(window.id))

  ctx.provide(Viewer, {
    embed: async (_input, caller) => {
      const entry = ensure(caller.window)
      return { id: entry.embed.id }
    },
    submit: async (input, caller) => {
      const entry = ensure(caller.window)
      const run = entry.queue.then(async (): Promise<{ ok: boolean; error?: string }> => {
        await entry.loaded
        try {
          const expression = `window.__evaluate(${JSON.stringify(input.code)})`
          const result = await withTimeout(
            entry.view.webContents.executeJavaScript(expression, true),
            15_000,
            "Scene evaluation timed out after 15s (possible infinite loop in the scene code).",
          )
          return result as { ok: boolean; error?: string }
        } catch (error) {
          return { ok: false, error: error instanceof Error ? error.message : String(error) }
        }
      })
      entry.queue = run.catch(() => {})
      return run
    },
  })

  return async () => {
    offClose()
    state.entries.forEach((entry) => {
      entry.embed.dispose()
      entry.view.webContents.close()
    })
    state.entries.clear()
    if (htmlDir) await rm(htmlDir, { recursive: true, force: true })
  }
}
