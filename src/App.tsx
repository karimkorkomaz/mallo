import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Lenis from 'lenis'
import { store } from './store'
import { COLOURWAYS } from './colourways'
import { Cursor } from './Cursor'
import { BrushStroke } from './BrushStroke'
import { CALLOUTS, isMobileLeft } from './callouts'
import { Checkout } from './Checkout'

// The 3D chunk loads after the page shell, so text paints immediately.
const Scene = lazy(() => import('./Scene'))
import { LANDED, MODEL_IN, onModelProgress } from './model'

gsap.registerPlugin(ScrollTrigger)
// iOS/Android: the address bar showing/hiding resizes the viewport mid-scroll. Without this,
// every scroll trigger recalculates at that moment and the product snaps to a new position.
ScrollTrigger.config({ ignoreMobileResize: true })

// Brush strokes (paths are fractions of each canvas box; defined once so effects don't re-run)
const HERO_STROKE_WIDE = [[0.03, 0.64], [0.3, 0.76], [0.6, 0.28], [0.98, 0.37]] as const
// Portrait: a flatter sweep through the wordmark (the wide path turns into a steep diagonal)
const HERO_STROKE_TALL = [[-0.02, 0.4], [0.3, 0.46], [0.62, 0.27], [1.02, 0.29]] as const
const HERO_STROKE = (w: number, h: number) => (w / h < 0.9 ? HERO_STROKE_TALL : HERO_STROKE_WIDE)
const heroWidth = (w: number, h: number) => (w / h < 0.9 ? Math.min(h * 0.12, w * 0.24) : Math.min(h * 0.25, w * 0.2))

// Story chapters shown in the nav: label + the section they track
const CHAPTERS = [
  { id: 'product', label: 'Product', sel: '.hero' },
  { id: 'inside', label: 'Inside', sel: '.explode' },
  { id: 'flavours', label: 'Flavours', sel: '.flavours' },
] as const

const chipBg = (sw: readonly string[]) => `conic-gradient(${sw[0]} 0 50%, ${sw[1]} 0 80%, ${sw[2]} 0)`

// Shared so nav links can use Lenis' smooth scroll
let lenisInstance: Lenis | null = null
const scrollToId = (id: string) => {
  const el = document.getElementById(id)
  if (!el) return
  if (lenisInstance) lenisInstance.scrollTo(el, { duration: 1.4 })
  else el.scrollIntoView({ behavior: store.reduced ? 'auto' : 'smooth' })
}

const VIOLET = '#2E1760'
const MALLOW = '#FBF6F3'

function Magnetic({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  const ref = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el || store.coarse || store.reduced) return
    const xTo = gsap.quickTo(el, 'x', { duration: 0.6, ease: 'elastic.out(1, 0.4)' })
    const yTo = gsap.quickTo(el, 'y', { duration: 0.6, ease: 'elastic.out(1, 0.4)' })
    const move = (e: PointerEvent) => {
      const b = el.getBoundingClientRect()
      xTo((e.clientX - (b.left + b.width / 2)) * 0.35)
      yTo((e.clientY - (b.top + b.height / 2)) * 0.35)
    }
    const leave = () => {
      xTo(0)
      yTo(0)
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerleave', leave)
    return () => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerleave', leave)
    }
  }, [])
  return (
    <button className="pill" ref={ref} onClick={onClick} aria-haspopup="dialog">
      {children}
    </button>
  )
}

// Slow connections only: if the product hasn't appeared after 3.5 s, show the download progress
// where the hero copy will appear. Fast loads never see it.
function LoadingNote() {
  const [pct, setPct] = useState<number | null>(null)
  useEffect(() => {
    let landed = false
    let unsub = () => {}
    const onLand = () => {
      landed = true
      unsub()
      setPct(null)
    }
    window.addEventListener(MODEL_IN, onLand, { once: true })
    const t = window.setTimeout(() => {
      if (!landed) unsub = onModelProgress(setPct)
    }, 3500)
    return () => {
      clearTimeout(t)
      unsub()
      window.removeEventListener(MODEL_IN, onLand)
    }
  }, [])
  return (
    <p className={`loading mono${pct === null ? '' : ' on'}`} role="status">
      {pct === null ? '' : `Loading ${Math.min(99, Math.round(pct * 100))}%`}
    </p>
  )
}

export default function App() {
  // The 3D layer (three.js + model, the heaviest part) starts once the page has painted and the
  // fonts are in, so the first screen appears fast; the product's entrance drop covers the wait.
  const [show3d, setShow3d] = useState(false)
  useEffect(() => {
    let done = false
    const go = () => {
      if (!done) {
        done = true
        setShow3d(true)
      }
    }
    document.fonts.ready.then(() => {
      if ('requestIdleCallback' in window) requestIdleCallback(go, { timeout: 1000 })
      else setTimeout(go, 200)
    })
    const t = setTimeout(go, 2500)
    return () => clearTimeout(t)
  }, [])
  const [colourway, setColourway] = useState(0)
  const cwRef = useRef(0)

  useEffect(() => {
    const root = document.documentElement

    let lenis: Lenis | null = null
    const tick = (t: number) => lenis?.raf(t * 1000)
    if (!store.reduced) {
      lenis = new Lenis({ lerp: 0.085 })
      lenisInstance = lenis
      lenis.on('scroll', ScrollTrigger.update)
      gsap.ticker.add(tick)
      gsap.ticker.lagSmoothing(0)
    }

    const onMove = (e: PointerEvent) => {
      store.px = e.clientX
      store.py = e.clientY
      store.pointerX = (e.clientX / window.innerWidth) * 2 - 1
      store.pointerY = (e.clientY / window.innerHeight) * 2 - 1
    }
    window.addEventListener('pointermove', onMove)

    // Nav: hide while scrolling down, back on the first scroll up; page progress for the mobile bar
    const nav = document.querySelector<HTMLElement>('.nav')!
    const bar = document.querySelector<HTMLElement>('.nav-progress')!
    let lastY = window.scrollY
    const onScroll = () => {
      const y = window.scrollY
      if (y < 80 || y < lastY - 4) nav.classList.remove('nav--hidden')
      else if (y > lastY + 4) nav.classList.add('nav--hidden')
      lastY = y
      const max = document.documentElement.scrollHeight - window.innerHeight
      bar.style.setProperty('--page', (max > 0 ? y / max : 0).toFixed(4)) // on the bar itself, not :root
    }
    window.addEventListener('scroll', onScroll, { passive: true })

    const mood = (bg: string, fg: string) =>
      gsap.to(root, { '--bg': bg, '--fg': fg, duration: store.reduced ? 0 : 0.9, ease: 'power2.inOut', overwrite: 'auto' })

    const ctx = gsap.context(() => {
      ScrollTrigger.create({ trigger: '.hero', start: 'top top', end: 'bottom top', onUpdate: (s) => (store.hero = s.progress) })
      ScrollTrigger.create({ trigger: '.explode', start: 'top top', end: 'bottom bottom', onUpdate: (s) => (store.explode = s.progress) })
      ScrollTrigger.create({ trigger: '.flavours', start: 'top bottom', end: 'top 15%', onUpdate: (s) => (store.colour = s.progress) })
      ScrollTrigger.create({ trigger: '.finale', start: 'top bottom', end: 'top 20%', onUpdate: (s) => (store.finale = s.progress) })

      // Page mood: marshmallow → galactic violet for the teardown → the chosen flavour.
      // Two independent triggers, each owning one boundary, so fast scrolling can't skip a change.
      ScrollTrigger.create({
        trigger: '.explode',
        start: 'top 55%',
        onEnter: () => mood(VIOLET, MALLOW),
        onLeaveBack: () => mood(MALLOW, VIOLET),
      })
      ScrollTrigger.create({
        trigger: '.flavours',
        start: 'top 65%',
        onEnter: () => mood(COLOURWAYS[cwRef.current].bg, COLOURWAYS[cwRef.current].fg),
        onLeaveBack: () => mood(VIOLET, MALLOW),
      })

      // Chapter indicator: active label + a progress line filling under it
      CHAPTERS.forEach((c, i) => {
        const el = document.querySelector<HTMLElement>(`.chapter[data-ch="${c.id}"]`)!
        const last = i === CHAPTERS.length - 1
        ScrollTrigger.create({
          trigger: c.sel,
          start: 'top center',
          ...(last ? { endTrigger: 'footer', end: 'bottom bottom' } : { end: 'bottom center' }),
          onUpdate: (s) => el.style.setProperty('--p', s.progress.toFixed(3)),
          onToggle: (s) => {
            el.classList.toggle('on', s.isActive)
            if (s.isActive) el.setAttribute('aria-current', 'true')
            else el.removeAttribute('aria-current')
          },
        })
      })

      gsap.to('.wordmark', {
        yPercent: -30,
        ease: 'none',
        scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true },
      })

      if (!store.reduced) {
        gsap.from('.wordmark span', {
          yPercent: 115,
          scaleY: 1.5,
          transformOrigin: '50% 100%',
          duration: 1.8,
          ease: 'elastic.out(1, 0.5)',
          stagger: 0.07,
          delay: 0.15,
        })
        // Copy, hint and nav wait for the product to land, then arrive in order
        const reveal = gsap.from('.hero-foot > *, .nav > *', { autoAlpha: 0, y: 14, duration: 1, ease: 'power3.out', stagger: 0.06, paused: true })
        const play = () => reveal.play()
        window.addEventListener(LANDED, play, { once: true })
        gsap.delayedCall(8, play) // never leave the page without its nav if the model fails
        gsap.utils.toArray<HTMLElement>('[data-rise]').forEach((el) =>
          gsap.from(el, {
            yPercent: 40,
            autoAlpha: 0,
            duration: 1.1,
            ease: 'power3.out',
            scrollTrigger: { trigger: el, start: 'top 85%' },
          }),
        )
      }
    })

    document.fonts.ready.then(() => ScrollTrigger.refresh())

    return () => {
      ctx.revert()
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('scroll', onScroll)
      if (lenis) {
        gsap.ticker.remove(tick)
        lenis.destroy()
        lenisInstance = null
      }
    }
  }, [])

  const pick = (i: number) => {
    if (i === cwRef.current) return
    cwRef.current = i
    setColourway(i)
    store.hop = 1
    const c = COLOURWAYS[i]
    // Page mood follows the flavour only from the flavours section on (the checkout has its own backdrop)
    if (store.colour > 0.3) gsap.to(document.documentElement, { '--bg': c.bg, '--fg': c.fg, duration: store.reduced ? 0 : 0.9, ease: 'power2.inOut' })
  }

  const cw = COLOURWAYS[colourway]

  // Pre-order checkout (a sheet over the page; #checkout opens it directly)
  const [checkout, setCheckout] = useState(() => location.hash === '#checkout')
  const openCheckout = useCallback(() => setCheckout(true), [])
  const closeCheckout = useCallback(() => setCheckout(false), [])
  useEffect(() => {
    if (checkout) lenisInstance?.stop()
    else lenisInstance?.start()
    const url = location.pathname + location.search + (checkout ? '#checkout' : '')
    if (url !== location.pathname + location.search + location.hash) history.replaceState(null, '', url)
  }, [checkout])

  return (
    <>
      <Cursor />

      {/* Behind the canvas: the giant wordmark the product floats in front of */}
      <div className="backdrop" aria-hidden="true">
        <BrushStroke className="brush" path={HERO_STROKE} width={heroWidth} />
        <div className="wordmark">
          {'mallo'.split('').map((l, i) => (
            <span key={i}>{l}</span>
          ))}
        </div>
      </div>

      {/* Mobile: callout labels stacked along the screen edges, leader lines drawn to the parts.
          Positions are written every frame by Headphones (projected from the 3D anchors). */}
      <div className="mcallouts" aria-hidden="true">
        <svg className="mlines">
          {CALLOUTS.map((c) => (
            <g key={c.node}>
              <line className="mline" data-node={c.node} />
              <circle className="mdot" data-node={c.node} r="3.5" />
            </g>
          ))}
        </svg>
        {CALLOUTS.map((c) => (
          <div key={c.node} className={`mlabel ${isMobileLeft(c.node) ? 'l' : 'r'}`} data-node={c.node}>
            <b>{c.title}</b>
            <span className="mono">{c.detail}</span>
          </div>
        ))}
      </div>

      <Suspense fallback={null}>
        {show3d && <Scene colourway={colourway} />}
      </Suspense>

      <div className="nav-progress" aria-hidden="true" />
      <header className="nav">
        <a
          className="logo"
          href="#product"
          onClick={(e) => {
            e.preventDefault()
            scrollToId('product')
          }}
        >
          mallo
        </a>
        <nav className="chapters mono" aria-label="Sections">
          {CHAPTERS.map((c, i) => (
            <a
              key={c.id}
              className="chapter"
              data-ch={c.id}
              href={`#${c.id}`}
              onClick={(e) => {
                e.preventDefault()
                scrollToId(c.id)
              }}
            >
              <span className="chapter-n">0{i + 1}</span> {c.label}
            </a>
          ))}
        </nav>
        <Magnetic onClick={openCheckout}>
          {/* Follows the flavour you pick; re-keyed so it spins in on every change */}
          <span key={cw.id} className="pill-chip" style={{ background: chipBg(cw.swatch) }} aria-hidden="true" />
          Pre-order · €349
        </Magnetic>
      </header>

      <main>
        <section className="hero" id="product">
          <LoadingNote />
          <div className="hero-foot">
            {/* The page's real heading: visible, and what search engines read first */}
            <h1 className="hero-copy">
              <b>Mallo One.</b> Wireless headphones that feel as soft as they sound.
            </h1>
            <p className="hint mono">
              {store.coarse ? 'swipe to spin · scroll to take apart' : 'drag to spin · scroll to take apart'}
            </p>
          </div>
        </section>

        <section className="explode" id="inside">
          <div className="sticky">
            <h2 className="explode-title" data-rise>
              Over-ear headphones,
              <br />
              <span className="lime">built</span> in layers.
            </h2>
            <p className="explode-copy" data-rise>
              A <span className="lime">40 mm</span> driver tuned warm, <span className="lime">knit cushions</span> over slow-recovery foam, <span className="lime">polished</span> steel rails and an <span className="lime">anodised</span> topo cap.
            </p>
          </div>
        </section>

        <section className="flavours" id="flavours">
          <div className="flavours-inner">
            <h2 data-rise>
              Pick a<br />
              flavour.
            </h2>
            <div className="swatches" role="radiogroup" aria-label="Colourway">
              {COLOURWAYS.map((c, i) => (
                <button
                  key={c.id}
                  role="radio"
                  aria-checked={i === colourway}
                  className={`swatch ${i === colourway ? 'on' : ''}`}
                  onClick={() => pick(i)}
                >
                  <span className="chip" style={{ background: chipBg(c.swatch) }} />
                  <span className="swatch-name">{c.name}</span>
                </button>
              ))}
            </div>
            <p className="flavour-note" aria-live="polite">{cw.note}</p>
          </div>
        </section>

        <section className="finale">
          <p className="finale-line" data-rise>Sound, in <span className="lime">layers</span>.</p>
          <Magnetic onClick={openCheckout}>Pre-order · €349</Magnetic>
        </section>
      </main>

      <Checkout open={checkout} onClose={closeCheckout} colourway={colourway} pick={pick} />

      <footer className="mono">
        Concept project, 2026. Mallo is a fictional brand; nothing here is for sale.
      </footer>
    </>
  )
}
