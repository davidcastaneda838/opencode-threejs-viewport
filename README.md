# opencode-threejs-viewport

An [OpenCode](https://opencode.ai) plugin that gives agents **eyes for 3D**.

The agent writes Three.js scene code, the plugin renders it live in the OpenCode Desktop app in an isolated view, and the agent receives a screenshot of the result back as tool output — closing the visual feedback loop. Right now, an agent writing Three.js is completely blind; this fixes that.

## How it works

```
agent ── threejs_preview(code) ──▶ server part ── RPC ──▶ GUI (main process)
                                                            │
                                            isolated WebContentsView renders the scene
                                                            │
agent ◀── screenshot + console errors ── embed.capture() ───┘
```

- **Server part** — registers the `threejs_preview` tool
- **RPC contract** — `submit` / `ready` / `error` / `captured`
- **GUI part** — side panel with the live viewport, an embed manager in the main process, and a *Run in preview* action on ` ```threejs ` code blocks

Scene code runs in an isolated Electron `WebContentsView`, so a crash only kills the preview — never the app.

## Status

🚧 In design — see [PLAN.md](docs/PLAN.md).

## Development

```bash
bun install
vite build --watch   # rebuilds the GUI bundle; hot-reloads in every desktop window
```

Load as a local plugin from `.opencode/plugins/threejs-viewport/`, or add the directory to `plugins` in your global `opencode.json(c)`.
