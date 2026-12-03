import { useEffect, useRef } from 'react'
import { store } from './store'

// A dry-brush paint stroke, generated bristle by bristle so it reads as real paint
// (streaks, ragged edges, dry break-up at the tail), not a vector swoosh.
// Deterministic (seeded) so it looks the same on every visit; paints itself on once.

// Lime: the brand's brush colour
export const LIME = ['#9BE81E', '#8FDE14', '#A8F032', '#96E41A']

type Pt = readonly [number, number]
type Path = readonly [Pt, Pt, Pt, Pt]
type Props = {
  className: string
  /** Cubic Bézier in fractions of the canvas box: lands at [0], lifts at [3]. Can depend on the box size. */
  path: Path | ((w: number, h: number) => Path)
  /** Brush width in px for a given canvas size. */
  width: (w: number, h: number) => number
  ink?: string[]
  bristles?: number
  seed?: number
  duration?: number
  /**
   * Optional: a section to follow. The stroke is hidden until that section reaches the middle
   * of the viewport, then paints on (once), and fades out again while the section is off-screen.
   * Without it, the stroke paints on at load.
   */
  section?: string
  delay?: number
}

function mulberry32(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)))
  return t * t * (3 - 2 * t)
}

type Bristle = { o: number; size: number; alpha: number; ink: number; start: number; color: string; wob: number; phase: number }

export function BrushStroke({ className, path, width, ink = LIME, bristles: count = 130, seed = 7, duration = 1100, section, delay = 250 }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current!
    const ctx = canvas.getContext('2d')!
    const STEPS = 700
    let raf = 0
    let painted = false
    let started = false

    let P: Path = typeof path === 'function' ? path(1, 1) : path
    const bezier = (t: number, w: number, h: number) => {
      const u = 1 - t
      const a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t
      return [(a * P[0][0] + b * P[1][0] + c * P[2][0] + d * P[3][0]) * w, (a * P[0][1] + b * P[1][1] + c * P[2][1] + d * P[3][1]) * h]
    }

    const setup = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const w = canvas.clientWidth
      const h = canvas.clientHeight
      P = typeof path === 'function' ? path(w, h) : path
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, w, h)
      ctx.lineCap = 'round'

      const rand = mulberry32(seed)
      const W = width(w, h)
      const bs: Bristle[] = Array.from({ length: count }, () => {
        const edge = rand() * 2 - 1
        return {
          o: Math.sign(edge) * Math.pow(Math.abs(edge), 0.85), // across the brush, -1..1
          size: W * (0.012 + rand() * 0.03),
          alpha: 0.55 + rand() * 0.45,
          ink: 0.72 + rand() * 0.3, // where this bristle runs dry (fraction of the path)
          start: rand() * 0.012, // ragged, slightly uneven landing edge
          color: ink[Math.floor(rand() * ink.length)],
          wob: rand() * 2.2,
          phase: rand() * 10,
        }
      })

      const pts: { x: number; y: number; nx: number; ny: number }[] = []
      for (let i = 0; i <= STEPS; i++) {
        const t = i / STEPS
        const [x, y] = bezier(t, w, h)
        const [x2, y2] = bezier(Math.min(1, t + 0.001), w, h)
        const [x0, y0] = bezier(Math.max(0, t - 0.001), w, h)
        const dx = x2 - x0, dy = y2 - y0
        const len = Math.hypot(dx, dy) || 1
        pts.push({ x, y, nx: -dy / len, ny: dx / len })
      }
      const dryRand = mulberry32(seed + 92) // seed 7 → 99, keeps the hero stroke identical
      const dry = Array.from({ length: bs.length * (STEPS + 1) }, () => dryRand())

      // Draw path steps [from, to) for every bristle
      return (from: number, to: number) => {
        bs.forEach((b, bi) => {
          ctx.strokeStyle = b.color
          for (let i = Math.max(1, from); i < to; i++) {
            const t = i / STEPS
            if (t < b.start) continue
            // pressure: a real brush lands blunt (already ~70% wide), presses in, lifts at the end
            const pressure = (0.7 + 0.3 * smooth(0, 0.06, t)) * (1 - 0.3 * smooth(0.75, 1, t))
            // running out of ink: gaps appear past ~80% of this bristle's ink
            const dryness = smooth(b.ink * 0.78, b.ink, t)
            if (dry[bi * (STEPS + 1) + i] < dryness) continue
            const off = b.o * (W / 2) * pressure + Math.sin(t * 40 + b.phase) * b.wob
            const p0 = pts[i - 1], p1 = pts[i]
            ctx.globalAlpha = b.alpha * (1 - dryness * 0.5)
            ctx.lineWidth = b.size * (0.6 + pressure * 0.6)
            ctx.beginPath()
            ctx.moveTo(p0.x + p0.nx * off, p0.y + p0.ny * off)
            ctx.lineTo(p1.x + p1.nx * off, p1.y + p1.ny * off)
            ctx.stroke()
          }
        })
        ctx.globalAlpha = 1
      }
    }

    let draw = setup()

    const paint = () => {
      if (started) return
      started = true
      if (store.reduced) {
        draw(0, STEPS + 1)
        painted = true
        return
      }
      // One confident stroke: fast start, easing off as the brush lifts
      const t0 = performance.now() + delay
      let done = 0
      const tick = (now: number) => {
        const p = Math.min(1, Math.max(0, (now - t0) / duration))
        const target = Math.round((1 - Math.pow(1 - p, 3)) * STEPS) + 1
        if (target > done) {
          draw(done, target)
          done = target
        }
        if (p < 1) raf = requestAnimationFrame(tick)
        else painted = true
      }
      raf = requestAnimationFrame(tick)
    }

    let io: IntersectionObserver | undefined
    const target = section ? document.querySelector(section) : null
    if (target) {
      // Visible (and painted) only while the section crosses the middle of the viewport
      io = new IntersectionObserver(
        ([e]) => {
          canvas.classList.toggle('on', e.isIntersecting)
          if (e.isIntersecting) paint()
        },
        { rootMargin: '-45% 0px -45% 0px' },
      )
      io.observe(target)
    } else {
      paint()
    }

    // Redraw (complete, no animation) when the viewport changes size
    let resizeTimer = 0
    const onResize = () => {
      clearTimeout(resizeTimer)
      resizeTimer = window.setTimeout(() => {
        draw = setup()
        if (painted || started) {
          cancelAnimationFrame(raf)
          painted = true
          draw(0, STEPS + 1)
        }
      }, 150)
    }
    window.addEventListener('resize', onResize)
    return () => {
      cancelAnimationFrame(raf)
      clearTimeout(resizeTimer)
      io?.disconnect()
      window.removeEventListener('resize', onResize)
    }
  }, [path, width, ink, count, seed, duration, section, delay])

  return <canvas className={className} ref={ref} aria-hidden="true" />
}
