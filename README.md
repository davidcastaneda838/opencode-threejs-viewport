# opencode-threejs-viewport

An [OpenCode](https://opencode.ai) plugin that gives agents **eyes for 3D**.

The agent writes Three.js scene code, the plugin renders it live in the OpenCode Desktop app in an isolated view, and the agent receives a screenshot of the result back as tool output — closing the visual feedback loop. Right now, an agent writing Three.js is completely blind; this fixes that.

## How it works

```
agent ── threejs_preview(code) ──▶ server part ── RPC event ──▶ GUI window
                                                                  │
                                    Ipc submit ──▶ main process ──▶ isolated WebContentsView
                                                                    (sandboxed Chromium, no Node)
                                                                  │
agent ◀── screenshot file + errors ── embed.capture() ◀────────────┘
```

- **Server part** — registers the `threejs_preview` tool
- **RPC contract** — `submit` / `ready` / `error` / `captured`
- **GUI part** — side panel with the live viewport, an embed manager in the main process, and a *Run in preview* action on ` ```threejs ` code blocks

Scene code runs in an isolated Electron `WebContentsView`, so a crash only kills the preview — never the app.

## Status

Milestone 2 complete:

- **Isolated viewer** — scene code evaluates in a sandboxed Electron `WebContentsView` (no Node access), managed by the GUI main process. A crash only kills the preview.
- **Feedback loop** — `threejs_preview` → RPC `scene` event → window submits to the viewer → `embed.capture()` screenshot → forwarded back to the tool as a JPEG file the agent can see. Falls back gracefully when the Desktop app or the panel isn't available.
- Remaining: `CodeBlock` renderer for ` ```threejs ` blocks, `ctx.client` read-at-call-site, hardening.

## Development

```bash
npm run build     # viewer IIFE (three inlined), then the gui-experimental bundle
npm run watch     # rebuild on change; GUI hot-reloads in every desktop window
npm run typecheck
```

Load as a local plugin from `.opencode/plugins/threejs-viewport/`, or add the directory to `plugins` in your global `opencode.json(c)` (the Desktop app reads only `opencode.json(c)`, not `cli.json`).
