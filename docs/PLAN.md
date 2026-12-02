# Plan: `opencode-threejs-viewport`

A plugin that gives OpenCode agents **eyes for 3D**: the agent writes Three.js scene code, the plugin renders it live in the OpenCode Desktop app, and the agent receives a screenshot of the result back as tool output so it can iterate visually.

## Problem

An agent writing Three.js / React Three Fiber code today is completely blind. It cannot see lighting, camera framing, material colors, or runtime errors that only appear on-screen. The only existing option (`threejs-devtools-mcp`) is an external MCP server, not an integrated plugin.

## Design

One npm package, three parts (OpenCode v2 plugin architecture):

| Part | File | Role |
|---|---|---|
| **Server** | `src/index.ts` | Registers the `threejs_preview` tool: takes scene code from the agent, pushes it over RPC to the GUI, waits for render, returns captured screenshot + console/render errors. Kept minimal and robust (a failed server part means no GUI). |
| **RPC** | `src/rpc.ts` | `ThreeViewport` contract: `submit({ code })` method; `ready` / `error` / `captured` events. |
| **GUI** | `src/gui.tsx` (+ `src/gui/*`) | Desktop parts: side panel with live viewport, code-block action, main-process embed manager. |

### Rendering architecture: isolated `WebContentsView`

The scene renders in an **isolated Electron `WebContentsView`**, not a canvas in the app window:

- The plugin runs untrusted, agent-generated code — a crash or runaway loop must not take down the whole desktop app. A crash only kills the preview view.
- This is the documented pattern: main process creates the view (`ctx.embeds.create(view, window)`), the panel renders `ctx.embeds.View id={...}`.
- `embed.capture()` returns a JPEG still — exactly the API needed for the agent feedback loop.
- `WebGPURenderer` falls back to WebGL 2 automatically; the view is real Chromium, so both renderer paths work.

Viewer page: a small bundled Three.js host page served from a local URL spun up by the main process. It accepts scene code over IPC, evaluates it in a sandboxed scope with `three` provided, reports console errors and render readiness, handles resize and disposal.

### Feedback loop

1. Agent calls `threejs_preview(code)`.
2. Server part submits over RPC → GUI main process loads code into the `WebContentsView`.
3. Viewer reports `ready` or `error` (console + evaluation errors).
4. `embed.capture()` → JPEG saved to disk → tool output includes the image for the agent.
5. Agent iterates.

### UI contributions (window setup)

- **Panel** (`region: "side"`): embed view, error banner, refresh/rerun. Drag-out-able, per-session.
- **ComposerPill**: "preview active" status.
- **CodeBlock** renderer: ` ```threejs ` fenced blocks get a *Run in preview* action instead of raw code.

### Stretch goals

- Feed capture frames through the `Browser` contract so the agent can drive interaction too.
- Read-only scene-tree introspection (the `threejs-devtools-mcp` idea, native).
- R3F / JSX scene support.

## Implementation steps

1. **Scaffold** — local plugin under `.opencode/plugins/threejs-viewport/` (auto-loads); `package.json` with `.`, `./rpc`, `./gui-experimental` exports; Vite config using the `@opencode/plugin/gui/vite` preset building `dist/gui-experimental.cjs`.
2. **Viewer page** — Three.js host page: code evaluation sandbox, error reporting, readiness signal, resize/disposal lifecycle.
3. **RPC + server tool** — `threejs_preview(code)` → submit → await `ready`/`error` → capture → save JPEG → return image + error text.
4. **Panel UI** — Panel with embed view, error banner, rerun; ComposerPill status.
5. **CodeBlock renderer** — Run-in-preview action for ` ```threejs ` blocks.
6. **Hardening** — disposal lifecycle, evaluation timeouts, reload behavior (`vite build --watch` hot-reloads GUI parts), plugin id collision checks against reserved app ids.
7. **MVP cut** — steps 1–3 only (agent writes code, sees render) if scope needs trimming.

## Known constraints

- `gui-experimental` API is explicitly experimental — pin to the target OpenCode version; expect churn.
- GUI parts load only from plugins in **global** `opencode.json(c)` (Desktop reads `opencode.json`, not `cli.json`).
- A plugin whose server part fails to load gets **no GUI**.
- Reserved plugin ids / nesting rules can prevent GUI load — check `Settings > Extensions > Plugins` when debugging.
- `./gui-experimental` must be one prebuilt CommonJS file; the Vite preset enforces single-chunk output and fails on un-shareable `@opencode/*` imports.

## References

- OpenCode plugin docs: https://opencode.ai/docs/build/plugins (server, gui, rpc subpages)
- GUI SDK: `@opencode/plugin/gui`, embeds reference under "Embedded web views"
- Source research: Gemini report on Three.js + OpenCode integration (its conclusion that canvas mounting is undocumented is outdated — current GUI API supports it)
