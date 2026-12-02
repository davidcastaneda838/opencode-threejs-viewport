import * as THREE from "three"
import { OrbitControls } from "three/addons/controls/OrbitControls.js"

/**
 * The viewer page script, bundled as a self-contained IIFE (three.js inlined)
 * and loaded inside the plugin's isolated WebContentsView. The page has no
 * Node access (sandbox: true, contextIsolation: true, nodeIntegration: false),
 * so agent-generated scene code can never touch the app or the plugin.
 *
 * The main process drives it with `window.__evaluate(code)` via
 * `webContents.executeJavaScript`, and listens for console errors itself.
 */

const canvas = document.getElementById("scene") as HTMLCanvasElement

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))

const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
camera.position.set(3.2, 2.4, 4.2)

const controls = new OrbitControls(camera, canvas)
controls.enableDamping = true

function resize(): void {
  const width = window.innerWidth || 640
  const height = window.innerHeight || 480
  renderer.setSize(width, height, false)
  camera.aspect = width / height
  camera.updateProjectionMatrix()
}
window.addEventListener("resize", resize)
resize()

let scene = new THREE.Scene()

function disposeAll(target: THREE.Scene): void {
  target.traverse((object) => {
    const mesh = object as THREE.Mesh
    if (mesh.geometry) mesh.geometry.dispose()
    const material = (mesh as { material?: THREE.Material | THREE.Material[] }).material
    if (Array.isArray(material)) material.forEach((m) => m.dispose())
    else material?.dispose()
  })
}

/** Default scene before any code arrives: a slowly tumbling cube. */
function buildDemo(target: THREE.Scene): void {
  target.background = new THREE.Color(0x15151b)
  target.add(new THREE.AmbientLight(0xffffff, 0.7))
  const key = new THREE.DirectionalLight(0xffffff, 2.4)
  key.position.set(3, 5, 2)
  target.add(key)

  const cube = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0x7c6cff, roughness: 0.35, metalness: 0.15 }),
  )
  cube.rotation.set(0.5, 0.7, 0)
  target.add(cube)

  const grid = new THREE.GridHelper(8, 16, 0x3a3a46, 0x24242c)
  grid.position.y = -1
  target.add(grid)

  target.userData.tick = (_dt: number, t: number) => {
    cube.rotation.y = t * 0.6
    cube.rotation.x = 0.4 + t * 0.25
  }
}

buildDemo(scene)

const clock = new THREE.Clock()
const loop = (): void => {
  requestAnimationFrame(loop)
  controls.update()
  const tick = scene.userData.tick as ((dt: number, t: number) => void) | undefined
  try {
    tick?.(clock.getDelta(), clock.elapsedTime)
    renderer.render(scene, camera)
  } catch (error) {
    console.error(error instanceof Error ? error.stack ?? error.message : String(error))
  }
}
loop()

/**
 * Replaces the scene with one built from agent code. The code receives the
 * `THREE` namespace and a fresh `scene`; `scene.userData.tick = (dt, t) => {}`
 * animates per frame.
 */
window.__evaluate = (code: string): { ok: boolean; error?: string } => {
  try {
    disposeAll(scene)
    scene = new THREE.Scene()
    const fn = new Function("THREE", "scene", `"use strict";\n${code}`)
    fn(THREE, scene)
    renderer.render(scene, camera)
    return { ok: true }
  } catch (error) {
    scene.userData.tick = undefined
    return {
      ok: false,
      error: error instanceof Error ? `${error.name}: ${error.message}` : String(error),
    }
  }
}

declare global {
  interface Window {
    __evaluate: (code: string) => { ok: boolean; error?: string }
  }
}
