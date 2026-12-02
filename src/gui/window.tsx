import * as THREE from "three"
import { OrbitControls } from "three/addons/controls/OrbitControls.js"
import { createComputed, createSignal, on, onCleanup, onMount, Show } from "solid-js"
import { Command, Panel, type Plugin } from "@opencode/plugin/gui"
import type { definition } from "./definition"
import { ThreeViewport } from "../rpc"

/**
 * Builds a scene from agent code. The code receives the `THREE` namespace and
 * a fresh `scene`, and may register `scene.userData.tick = (dt, t) => {}` for
 * per-frame animation.
 *
 * TODO(milestone 2): this evaluation moves into the isolated WebContentsView
 * viewer page so agent code can never damage the app window.
 */
function applyScene(source: string, scene: THREE.Scene, onError: (message: string | null) => void): void {
  try {
    const fn = new Function("THREE", "scene", `"use strict";\n${source}`)
    fn(THREE, scene)
    onError(null)
  } catch (error) {
    onError(error instanceof Error ? `${error.name}: ${error.message}` : String(error))
  }
}

/** Default scene shown before any code arrives: a slowly tumbling cube. */
function buildDemoScene(scene: THREE.Scene): void {
  scene.background = new THREE.Color(0x15151b)
  scene.add(new THREE.AmbientLight(0xffffff, 0.7))
  const key = new THREE.DirectionalLight(0xffffff, 2.4)
  key.position.set(3, 5, 2)
  scene.add(key)

  const cube = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0x7c6cff, roughness: 0.35, metalness: 0.15 }),
  )
  cube.rotation.set(0.5, 0.7, 0)
  scene.add(cube)

  const grid = new THREE.GridHelper(8, 16, 0x3a3a46, 0x24242c)
  grid.position.y = -1
  scene.add(grid)

  scene.userData.tick = (_dt: number, t: number) => {
    cube.rotation.y = t * 0.6
    cube.rotation.x = 0.4 + t * 0.25
  }
}

function disposeScene(scene: THREE.Scene): void {
  scene.traverse((object) => {
    const mesh = object as THREE.Mesh
    if (mesh.geometry) mesh.geometry.dispose()
    const material = (mesh as { material?: THREE.Material | THREE.Material[] }).material
    if (Array.isArray(material)) material.forEach((m) => m.dispose())
    else material?.dispose()
  })
}

export const setup: Plugin.Setup<typeof definition> = (ctx) => {
  const [code, setCode] = createSignal<string | null>(null)
  const [error, setError] = createSignal<string | null>(null)

  // TODO: read `ctx.client` at the call site instead (it changes on server restarts).
  const view = ctx.client.rpc(ThreeViewport)
  void view
    .current({})
    .then((state) => {
      const latest = (state as { code: string | null }).code
      if (latest) setCode(latest)
    })
    .catch(() => {})
  const unsubscribe = view.events.on("scene", (event) => {
    setCode((event.data as { code: string }).code)
  })
  onCleanup(unsubscribe)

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
    render: () => <Viewport code={code()} error={error()} onError={setError} />,
  })

  function Viewport(props: {
    code: string | null
    error: string | null
    onError: (message: string | null) => void
  }) {
    let container!: HTMLDivElement
    let canvas!: HTMLCanvasElement

    onMount(() => {
      const renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))

      const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
      camera.position.set(3.2, 2.4, 4.2)

      const controls = new OrbitControls(camera, canvas)
      controls.enableDamping = true

      let scene = new THREE.Scene()
      let running = true

      const resize = () => {
        const width = container.clientWidth || 1
        const height = container.clientHeight || 1
        renderer.setSize(width, height, false)
        camera.aspect = width / height
        camera.updateProjectionMatrix()
      }
      const observer = new ResizeObserver(resize)
      observer.observe(container)
      resize()

      const clock = new THREE.Clock()
      const loop = () => {
        if (!running) return
        requestAnimationFrame(loop)
        controls.update()
        const tick = scene.userData.tick as ((dt: number, t: number) => void) | undefined
        tick?.(clock.getDelta(), clock.elapsedTime)
        renderer.render(scene, camera)
      }
      loop()

      // Rebuild the scene whenever new code arrives (initial value included).
      createComputed(
        on(
          () => props.code,
          (source) => {
            disposeScene(scene)
            scene = new THREE.Scene()
            if (source === null) {
              buildDemoScene(scene)
              props.onError(null)
            } else {
              applyScene(source, scene, props.onError)
            }
          },
        ),
      )

      onCleanup(() => {
        running = false
        observer.disconnect()
        controls.dispose()
        disposeScene(scene)
        renderer.dispose()
      })
    })

    return (
      <div
        style={{
          display: "flex",
          "flex-direction": "column",
          height: "100%",
          "min-height": "260px",
          gap: "6px",
        }}
      >
        <Show when={props.error}>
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
          ref={container}
          style={{
            flex: "1",
            "min-height": "0",
            position: "relative",
            "border-radius": "8px",
            overflow: "hidden",
            background: "#15151b",
          }}
        >
          <canvas ref={canvas} style={{ width: "100%", height: "100%", display: "block" }} />
          <Show when={code() === null}>
            <div
              style={{
                position: "absolute",
                inset: "auto 0 8px 0",
                "text-align": "center",
                "font-size": "11px",
                opacity: 0.55,
                "pointer-events": "none",
              }}
            >
              {ctx.t("viewport.empty")}
            </div>
          </Show>
        </div>
        <div style={{ "font-size": "11px", opacity: 0.55 }}>
          {`three r${THREE.REVISION} · ${ctx.t("viewport.hint")}`}
        </div>
      </div>
    )
  }
}
