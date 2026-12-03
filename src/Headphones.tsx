import { Fragment, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { createPortal, useFrame, useThree } from '@react-three/fiber'
import { ContactShadows, Html, useAnimations, useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import gsap from 'gsap'
import { store } from './store'
import { COLOURWAYS } from './colourways'
import { CALLOUTS, MOBILE_SIDES } from './callouts'
import { svh } from './viewport'

import { LANDED, MODEL_IN } from './model'
const { damp, lerp, smoothstep } = THREE.MathUtils
const TAU = Math.PI * 2

type GLTFResult = {
  scene: THREE.Group
  animations: THREE.AnimationClip[]
  nodes: Record<string, THREE.Object3D>
  materials: Record<string, THREE.MeshPhysicalMaterial>
}


// Underdamped spring step: the jelly in "candy physics".
function spring(s: { x: number; v: number }, target: number, k: number, c: number, dt: number) {
  const f = k * (target - s.x) - c * s.v
  s.v += f * dt
  s.x += s.v * dt
}

export function Headphones({ url, colourway, lite = false }: { url: string; colourway: number; lite?: boolean }) {
  const outer = useRef<THREE.Group>(null!)
  const body = useRef<THREE.Group>(null!)
  const shadow = useRef<THREE.Group>(null!)
  const { scene, animations, nodes, materials } = useGLTF(url) as unknown as GLTFResult
  const { actions, mixer } = useAnimations(animations, scene)
  const width = useThree((s) => s.size.width)
  const height = useThree((s) => s.size.height)
  const root = document.documentElement
  // Callouts live in the fixed 3D layer, not the scrolling page, so they stay locked to their parts
  const calloutLayer = useMemo(() => ({ current: document.querySelector<HTMLElement>('.canvas-wrap')! }), [])
  const anchor = useMemo(() => new THREE.Vector3(), [])
  const lastCallouts = useRef('')
  const entrance = useRef<'pending' | 'dropping' | 'done'>('pending')

  const phys = useMemo(
    () => ({
      scroll: { hero: 0, explode: 0, colour: 0, finale: 0 },
      tiltX: { x: 0, v: 0 },
      tiltY: { x: 0, v: 0 },
      spin: { x: 0, v: 0 },
      squish: { x: 1, v: 0 },
      hop: { y: 0, v: 0 },
      sway: 0,
      co: 0, // checkout pose, damped
      turntable: 0,
    }),
    [],
  )

  // Every part casts and receives shadows; textures stay sharp at grazing angles.
  // Baked AO arrives as vertex colours (COLOR_0), which GLTFLoader multiplies into each material.
  const gl = useThree((s) => s.gl)

  // Compile every shader in the background (KHR_parallel_shader_compile) before the product is
  // drawn, instead of in one long main-thread freeze on the first frame. Hidden until then; the
  // entrance drop starts once it's ready.
  const sceneRoot = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera)
  const compiled = useRef(false)
  useLayoutEffect(() => {
    let live = true
    // Then upload the textures to the GPU one per frame (all at once is another long freeze)
    const textures = new Set<THREE.Texture>()
    scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined
      if (!m) return
      for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap'] as const)
        if (m[k]) textures.add(m[k]!)
    })
    const queue = [...textures]
    const reveal = () => {
      if (!live) return
      compiled.current = true
      outer.current.visible = true
    }
    const uploadNext = () => {
      if (!live) return
      const t = queue.shift()
      if (!t) return reveal()
      gl.initTexture(t)
      requestAnimationFrame(uploadNext)
    }
    const done = () => requestAnimationFrame(uploadNext)
    gl.compileAsync(sceneRoot, camera).then(done, done)
    outer.current.visible = false // after the call: compile only walks visible objects
    return () => {
      live = false
    }
  }, [gl, sceneRoot, camera, scene])
  useEffect(() => {
    const aniso = gl.capabilities.getMaxAnisotropy()
    scene.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      mesh.castShadow = true
      mesh.receiveShadow = true
      const m = mesh.material as THREE.MeshPhysicalMaterial
      for (const t of [m.map, m.normalMap, m.roughnessMap]) if (t) t.anisotropy = aniso
      // Make the knit read at hero size (otherwise the cushions look like smooth rubber)
      if (m.name === 'Fabric' && m.normalMap) m.normalScale.set(2.2, 2.2)
    })
  }, [scene, gl])

  // All explode clips held paused and scrubbed together.
  useEffect(() => {
    for (const a of Object.values(actions)) {
      if (!a) continue
      a.setLoop(THREE.LoopOnce, 1)
      a.clampWhenFinished = true
      a.play()
      a.paused = true
    }
  }, [actions])

  // Colourway: tween material colours.
  const first = useRef(true)
  useEffect(() => {
    const cw = COLOURWAYS[colourway]
    for (const [name, hex] of Object.entries(cw.mats)) {
      const m = materials[name]
      if (!m) continue
      const c = new THREE.Color(hex)
      if (first.current || store.reduced) m.color.copy(c)
      else gsap.to(m.color, { r: c.r, g: c.g, b: c.b, duration: 0.8, ease: 'power2.inOut', delay: 0.12 })
    }
    first.current = false
  }, [colourway, materials])

  // Release a drag anywhere on the page.
  useEffect(() => {
    let lastX = 0
    const down = (e: PointerEvent) => (lastX = e.clientX)
    const move = (e: PointerEvent) => {
      // Phones: a finger on the product spins it only if the swipe is clearly sideways;
      // anything more vertical is left to the browser as a normal page scroll.
      if (store.touchArmed && !store.dragging) {
        const dx = e.clientX - store.touchX, dy = e.clientY - store.touchY
        if (Math.hypot(dx, dy) < 8) return
        store.touchArmed = false
        if (Math.abs(dx) > Math.abs(dy) * 1.2) {
          store.dragging = true
          lastX = e.clientX
          root.classList.add('is-dragging')
        }
        return
      }
      if (!store.dragging) return
      store.spinDelta += (e.clientX - lastX) * 0.012
      lastX = e.clientX
    }
    const up = () => {
      store.touchArmed = false
      store.dragging = false
      root.classList.remove('is-dragging')
    }
    window.addEventListener('pointerdown', down)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up) // browser took over the touch for scrolling
    return () => {
      window.removeEventListener('pointercancel', up)
      window.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
  }, [root])

  // Mobile edge labels: project each callout's anchor to screen space, stack the labels down the
  // left/right edges in a fixed order (no reshuffling while the product sways), and draw the leader
  // line from the label to the part.
  type EdgeEl = { label: HTMLElement; line: SVGLineElement; dot: SVGCircleElement; side: 'l' | 'r'; zone: 'above' | 'below'; i: number; w: number; h: number }
  const edgeEls = useRef<EdgeEl[] | null>(null)
  const layoutEdgeLabels = (camera: THREE.Camera) => {
    if (!edgeEls.current) {
      const list: EdgeEl[] = []
      for (const side of ['l', 'r'] as const)
        for (const zone of ['above', 'below'] as const)
          MOBILE_SIDES[side][zone].forEach((name) => {
            const i = CALLOUTS.findIndex((c) => c.node === name)
            const label = document.querySelector<HTMLElement>(`.mlabel[data-node="${name}"]`)
            const line = document.querySelector<SVGLineElement>(`.mline[data-node="${name}"]`)
            const dot = document.querySelector<SVGCircleElement>(`.mdot[data-node="${name}"]`)
            // Sizes are measured once (reading them every frame forces a layout per label per frame)
            if (label && line && dot && i >= 0) list.push({ label, line, dot, side, zone, i, w: label.offsetWidth, h: label.offsetHeight })
          })
      if (!list.length) return
      edgeEls.current = list
    }
    outer.current.updateMatrixWorld(true)
    camera.updateMatrixWorld()
    const W = width, H = height
    const toScreen = (v: THREE.Vector3) => {
      v.project(camera)
      return [((v.x + 1) / 2) * W, ((1 - v.y) / 2) * H] as const
    }
    // The row of cups on screen (top/bottom of both inner shells)
    let rowTop = Infinity, rowBottom = -Infinity
    for (const n of ['Cup_Shell_Inner_R', 'Cup_Shell_Inner_L']) {
      const node = nodes[n]
      if (!node) continue
      for (const dy of [0.062, -0.062]) {
        const [, sy] = toScreen(node.localToWorld(anchor.set(0, dy, 0)))
        rowTop = Math.min(rowTop, sy)
        rowBottom = Math.max(rowBottom, sy)
      }
    }
    // Band for labels: under the section heading, above the bottom of the always-visible area
    const heading = document.querySelector('.explode-title')?.getBoundingClientRect().bottom ?? H * 0.34
    const gap = 46, clear = 26, pad = 16
    const minY = heading + 24, maxY = Math.min(H, svh()) - 30
    const place = (e: EdgeEl, y: number) => {
      const c = CALLOUTS[e.i]
      const [ax, ay] = toScreen(nodes[c.node].localToWorld(anchor.set(...c.offset)))
      const edgeX = e.side === 'l' ? pad + e.w + 6 : W - pad - e.w - 6
      e.label.style.transform = `translate3d(0, ${(y - e.h / 2).toFixed(1)}px, 0)`
      e.line.setAttribute('x1', edgeX.toFixed(1))
      e.line.setAttribute('y1', y.toFixed(1))
      e.line.setAttribute('x2', ax.toFixed(1))
      e.line.setAttribute('y2', ay.toFixed(1))
      e.dot.setAttribute('cx', ax.toFixed(1))
      e.dot.setAttribute('cy', ay.toFixed(1))
      return ay
    }
    const anchorY = (e: EdgeEl) => {
      const c = CALLOUTS[e.i]
      return toScreen(nodes[c.node].localToWorld(anchor.set(...c.offset)))[1]
    }
    for (const side of ['l', 'r'] as const) {
      const els = edgeEls.current.filter((e) => e.side === side)
      // Above the row: stack upward from just above it, each label as close to its part as allowed
      const above = els.filter((e) => e.zone === 'above')
      let limit = rowTop - clear
      for (let k = above.length - 1; k >= 0; k--) {
        const y = Math.max(minY, Math.min(anchorY(above[k]), limit))
        place(above[k], y)
        limit = y - gap
      }
      // Below the row: stack downward from just below it
      let floor = rowBottom + clear
      for (const e of els.filter((e) => e.zone === 'below')) {
        const y = Math.min(maxY, Math.max(anchorY(e), floor))
        place(e, y)
        floor = y + gap
      }
    }
  }

  useFrame((state, delta) => {
    const dt = Math.min(delta, 1 / 30)
    const r = store.reduced
    const s = phys.scroll
    s.hero = r ? store.hero : damp(s.hero, store.hero, 7, dt)
    s.explode = r ? store.explode : damp(s.explode, store.explode, 6, dt)
    s.colour = r ? store.colour : damp(s.colour, store.colour, 6, dt)
    s.finale = r ? store.finale : damp(s.finale, store.finale, 6, dt)
    const mobile = width < 768
    if (!compiled.current) return

    // Entrance: on the first frame the model is ready, drop it in from above the screen onto
    // the hero (a squashy marshmallow landing). Skipped if the page opened scrolled down.
    if (entrance.current === 'pending') {
      root.classList.add('model-in')
      window.dispatchEvent(new Event(MODEL_IN))
      if (!r && store.hero < 0.05) {
        entrance.current = 'dropping'
        phys.hop.y = 0.5
        phys.hop.v = 0
        phys.spin.v = 3.5 // a little turn on the way down
      } else {
        entrance.current = 'done'
        window.dispatchEvent(new Event(LANDED))
      }
    }

    // Poses: hero (big, centred) → teardown (three-quarter view) → flavours (right of the swatches)
    // Teardown: held at ~45° so the layers fan out diagonally with depth; once fully detached,
    // it turns slowly toward a straighter angle so the callouts sit cleanly.
    const turn = smoothstep(s.explode, 0.52, 0.82)
    const swing = lerp(-0.8, -0.3, turn)
    let x = lerp(0, 0, s.hero)
    // Mobile (portrait): smaller, and the teardown sits below the heading
    let y = lerp(mobile ? 0.03 : -0.012, mobile ? -0.04 : 0.006, s.hero)
    let rotY = lerp(-0.42, swing, s.hero)
    let rotX = lerp(0.16, lerp(0.24, 0.1, turn), s.hero) // looking slightly down on it at 45°
    // Fully detached: a slow back-and-forth turn by itself (±25°), so every layer is seen from
    // more than one side while the pinned callouts stay readable. The clock only runs while the
    // turn is active, so it always starts from rest instead of jumping mid-swing.
    const showcase = r ? 0 : smoothstep(s.explode, 0.8, 0.92) * (1 - smoothstep(s.colour, 0, 0.3))
    phys.sway += dt * showcase
    rotY += Math.sin(phys.sway * 0.75) * 0.44 * showcase * s.hero
    let scale = lerp(mobile ? 0.68 : 1.28, mobile ? 0.42 : 1.06, s.hero)
    x = lerp(x, mobile ? 0 : 0.13, s.colour)
    y = lerp(y, mobile ? 0.118 : 0, s.colour)
    rotY = lerp(rotY, -0.55, s.colour)
    rotX = lerp(rotX, 0.12, s.colour)
    scale = lerp(scale, mobile ? 0.44 : 1.1, s.colour)
    // Finale: the product drifts up and settles above the closing line, slowly turning.
    x = lerp(x, 0, s.finale)
    y = lerp(y, mobile ? 0.048 : 0.108, s.finale)
    rotY = lerp(rotY, -0.35 + Math.sin(state.clock.elapsedTime * 0.4) * 0.25, s.finale)
    scale = lerp(scale, mobile ? 0.57 : 0.55, s.finale)
    // Checkout: the product steps beside the ticket (above it on phones) and turns slowly on its
    // own, over its soft shadow. Overrides every scroll pose, so it works from wherever the sheet was opened.
    phys.co = r ? store.checkout : damp(phys.co, store.checkout, 5, dt)
    const co = phys.co
    if (!r) phys.turntable += dt * smoothstep(co, 0.6, 1)
    x = lerp(x, mobile ? 0 : -0.21, co)
    y = lerp(y, mobile ? 0.172 : 0.012, co)
    rotY = lerp(rotY, -0.45 + phys.turntable * 0.35, co)
    rotX = lerp(rotX, 0.14, co)
    scale = lerp(scale, mobile ? 0.36 : 0.92, co)

    // Hop (colour change): a little jump, a full spin and a squishy landing.
    if (store.hop) {
      store.hop = 0
      if (!r) {
        phys.hop.v = 0.42
        phys.spin.v += 11
      }
    }
    if (phys.hop.y > 0 || phys.hop.v > 0) {
      phys.hop.v -= 3.2 * dt
      phys.hop.y += phys.hop.v * dt
      if (phys.hop.y <= 0) {
        phys.hop.y = 0
        // Capped so the big entrance drop squashes without flattening
        phys.squish.v -= Math.min(Math.abs(phys.hop.v) * 6, 4.5)
        if (entrance.current === 'dropping') {
          entrance.current = 'done'
          window.dispatchEvent(new Event(LANDED))
        }
        phys.hop.v = Math.abs(phys.hop.v) > 0.12 ? -phys.hop.v * 0.3 : 0
      }
    }

    // Drag to spin, with inertia, then a spring back to rest (nearest full turn).
    if (store.dragging) {
      phys.spin.v = store.spinDelta / dt
      phys.spin.x += store.spinDelta
    } else {
      const rest = Math.round(phys.spin.x / TAU) * TAU
      if (r) phys.spin.x = rest
      else spring(phys.spin, rest, 9, 4.2, dt)
    }
    store.spinDelta = 0

    // Cursor tilt and press squish: underdamped springs for a jelly feel.
    const press = store.dragging ? 0.94 : 1
    if (r) {
      phys.tiltX.x = 0
      phys.tiltY.x = 0
      phys.squish.x = 1
    } else {
      spring(phys.tiltY, store.pointerX * 0.28, 45, 9, dt)
      spring(phys.tiltX, store.pointerY * 0.12, 45, 9, dt)
      spring(phys.squish, press, 320, 11, dt)
    }

    const float = r ? 0 : Math.sin(state.clock.elapsedTime * 0.9) * 0.003
    outer.current.position.set(x, y + phys.hop.y + float, 0)
    outer.current.rotation.set(rotX + phys.tiltX.x, rotY + phys.tiltY.x + phys.spin.x, 0)
    const q = phys.squish.x
    const side = 1 + (1 - q) * 0.55
    body.current.scale.set(scale * side, scale * q, scale * side)
    shadow.current.position.x = x
    // Phones: the product moves a lot between poses, so the shadow follows it (desktop: fixed floor)
    shadow.current.position.y = lerp(mobile ? y - 0.147 * scale : -0.2, y - 0.147 * scale, co)
    // Contact shadow only where the product is centred (hero + teardown)
    shadow.current.visible = (s.colour < 0.35 && s.finale < 0.5) || co > 0.5
    // Shrinks while the product is in the air, grows back as it lands
    shadow.current.scale.setScalar(lerp(1, 0.25, Math.min(1, phys.hop.y * 5)))

    // Explode: open across the section, close again as the flavours section arrives.
    const open = smoothstep(s.explode, 0.04, 0.55) * (1 - smoothstep(s.colour, 0, 0.55)) * (1 - smoothstep(co, 0, 0.6))
    for (const a of Object.values(actions)) if (a) a.time = open * a.getClip().duration
    mixer.update(0)

    // Zoom: a straight, centred dolly in while the layers detach at 45°,
    // easing back out during the turn so the full layout and callouts fit.
    const zoom = r ? 0 : smoothstep(s.explode, 0.03, 0.45) * (1 - smoothstep(s.explode, 0.55, 0.8)) * (1 - co)
    state.camera.position.set(0, lerp(0, mobile ? -0.03 : -0.022, zoom), lerp(0.95, mobile ? 0.84 : 0.66, zoom))
    if (mobile) layoutEdgeLabels(state.camera)

    // Callouts once fully open and the turn has settled
    const settle = smoothstep(s.explode, 0.68, 0.84)
    // Only touch the root style when the value actually changes: a custom property on :root
    // restyles the whole page, which is a big cost per frame on phones.
    const callouts = (Math.round(smoothstep(open, 0.7, 0.95) * settle * 100) / 100).toFixed(2)
    if (callouts !== lastCallouts.current) {
      lastCallouts.current = callouts
      root.style.setProperty('--callouts', callouts)
    }
  })

  return (
    <>
      <group ref={outer}>
        <group
          ref={body}
          onPointerOver={() => (store.hovering = true)}
          onPointerOut={() => (store.hovering = false)}
          onPointerDown={(e) => {
            if (store.coarse) {
              // Hero only: further down, touches just scroll
              if (store.hero > 0.15) return
              store.touchArmed = true
              store.touchX = e.nativeEvent.clientX
              store.touchY = e.nativeEvent.clientY
              return
            }
            e.stopPropagation()
            store.dragging = true
            root.classList.add('is-dragging')
          }}
        >
          {/* glTF origin sits at the cup centres; lift so the pivot is the product's middle */}
          <primitive object={scene} position={[0, -0.08, 0]} />
        </group>
      </group>

      {/* Desktop: labels beside the parts. Phones use the edge labels instead (not mounted here). */}
      {width >= 768 && CALLOUTS.map((c, n) =>
        nodes[c.node] ? (
          <Fragment key={c.node}>
            {createPortal(
              <Html position={c.offset} zIndexRange={[4, 0]} wrapperClass="callout-wrap" portal={calloutLayer}>
                <div className={`callout ${c.side}`}>
                  <i />
                  <em className="callout-n">{n + 1}</em>
                  <b>{c.title}</b>
                  <span>{c.detail}</span>
                </div>
              </Html>,
              nodes[c.node],
            )}
          </Fragment>
        ) : null,
      )}

      <group ref={shadow} position={[0, -0.2, 0]}>
        <ContactShadows frames={Infinity} resolution={lite ? 256 : 512} scale={0.7} blur={2.6} far={0.35} opacity={0.42} color="#2E1760" />
      </group>
    </>
  )
}

