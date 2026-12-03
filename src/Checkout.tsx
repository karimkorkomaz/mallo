import { useEffect, useMemo, useRef, useState } from 'react'
import { store } from './store'
import { COLOURWAYS } from './colourways'

// Pre-order checkout, designed as a ticket that prints itself as you choose.
// Concept only: it never asks for payment or personal details and sends nothing anywhere.

const PRICE = 349
const ENGRAVE_PRICE = 15
const DELIVERY = [
  { id: 'standard', name: 'Standard', detail: '5–7 days', price: 0 },
  { id: 'express', name: 'Express', detail: 'Next day, mostly', price: 12 },
  { id: 'bike', name: 'Bike courier', detail: 'Carbon-neutral, slow & soft', price: 0 },
] as const
const SHIPS = 'Spring 2027'
const HOLD_MS = 1300

const eur = (n: number) => `€${n}`
const chipBg = (sw: readonly string[]) => `conic-gradient(${sw[0]} 0 50%, ${sw[1]} 0 80%, ${sw[2]} 0)`
const isLight = (hex: string) => {
  const n = parseInt(hex.slice(1), 16)
  return ((n >> 16) & 255) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114 > 160
}

type Props = { open: boolean; onClose: () => void; colourway: number; pick: (i: number) => void }

export function Checkout({ open, onClose, colourway, pick }: Props) {
  const [engraving, setEngraving] = useState('')
  const [delivery, setDelivery] = useState<(typeof DELIVERY)[number]['id']>('standard')
  const [done, setDone] = useState(false)
  const [orderNo, setOrderNo] = useState('')
  const panel = useRef<HTMLDivElement>(null)
  const closeBtn = useRef<HTMLButtonElement>(null)

  const cw = COLOURWAYS[colourway]
  const del = DELIVERY.find((d) => d.id === delivery)!
  const word = engraving.trim()
  const total = PRICE + (word ? ENGRAVE_PRICE : 0) + del.price

  // Open/close: drive the 3D pose, freeze page scroll, keyboard + focus handling
  useEffect(() => {
    store.checkout = open ? 1 : 0
    document.documentElement.classList.toggle('checkout-open', open)
    if (!open) return
    const prev = document.activeElement as HTMLElement | null
    closeBtn.current?.focus({ preventScroll: true })
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      // Keep Tab inside the dialog
      if (e.key === 'Tab' && panel.current) {
        const f = panel.current.querySelectorAll<HTMLElement>('button, input, [href], [tabindex]:not([tabindex="-1"])')
        const first = f[0], last = f[f.length - 1]
        if (e.shiftKey && document.activeElement === first) (e.preventDefault(), last.focus())
        else if (!e.shiftKey && document.activeElement === last) (e.preventDefault(), first.focus())
      }
    }
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('keydown', key)
      prev?.focus({ preventScroll: true })
    }
  }, [open, onClose])

  // Fresh ticket each time it opens after a completed order
  useEffect(() => {
    if (open && done) return
    if (!open && done) {
      const t = setTimeout(() => setDone(false), 600)
      return () => clearTimeout(t)
    }
  }, [open, done])

  const complete = () => {
    setOrderNo(`MAL-${String(Math.floor(1000 + Math.random() * 9000))}`)
    setDone(true)
    store.hop = 1
  }

  return (
    // inert while closed: nothing inside can be focused or reached by screen readers
    <div className={`checkout ${open ? 'open' : ''} ${done ? 'done' : ''}`} inert={!open}>
      <div className="checkout-bg" style={{ background: cw.bg }} />
      {/* Product side: the 3D canvas shows through here */}
      <div className="checkout-stage" aria-hidden="true">
        <p className="stage-label mono">
          Mallo One · {cw.name}
          {word && <> · “{word}”</>}
        </p>
      </div>

      <div
        className="ticket"
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="checkout-title"
        data-lenis-prevent
      >
        <button className="ticket-close mono" ref={closeBtn} onClick={onClose}>
          Close
        </button>

        {!done ? (
          <>
            <header className="ticket-head">
              <p className="mono">Pre-order ticket · ships {SHIPS}</p>
              <h2 id="checkout-title">
                Make it <span className="lime-ink">yours</span>.
              </h2>
            </header>

            <section className="step">
              <h3 className="mono">01 Flavour</h3>
              <div className="flav" role="radiogroup" aria-label="Flavour">
                {COLOURWAYS.map((c, i) => (
                  <button
                    key={c.id}
                    role="radio"
                    aria-checked={i === colourway}
                    className={`flav-opt ${i === colourway ? 'on' : ''}`}
                    onClick={() => pick(i)}
                  >
                    <span className="chip" style={{ background: chipBg(c.swatch) }} />
                    {c.name}
                  </button>
                ))}
              </div>
              <p className="step-note">{cw.note}</p>
            </section>

            <section className="step engrave">
              <h3 className="mono">
                02 Engrave the cap <span className="opt">optional · +{eur(ENGRAVE_PRICE)}</span>
              </h3>
              <div className="engrave-row">
                <CapPreview text={word} cap={cw.mats.Cap} ring={cw.mats.Ring} />
                <label className="engrave-field">
                  <span className="sr-only">Engraving, up to 10 characters</span>
                  <input
                    value={engraving}
                    maxLength={10}
                    placeholder="Your word"
                    autoComplete="off"
                    spellCheck={false}
                    onChange={(e) => setEngraving(e.target.value.replace(/[^\p{L}\p{N} .&!♥-]/gu, ''))}
                  />
                  <span className="mono count">{engraving.length}/10</span>
                </label>
              </div>
            </section>

            <section className="step">
              <h3 className="mono">03 Delivery</h3>
              <div className="deliv" role="radiogroup" aria-label="Delivery">
                {DELIVERY.map((d) => (
                  <button
                    key={d.id}
                    role="radio"
                    aria-checked={d.id === delivery}
                    className={`deliv-opt ${d.id === delivery ? 'on' : ''}`}
                    onClick={() => setDelivery(d.id)}
                  >
                    <b>{d.name}</b>
                    <span>{d.detail}</span>
                    <em className="mono">{d.price ? `+${eur(d.price)}` : 'Free'}</em>
                  </button>
                ))}
              </div>
            </section>

            <Receipt colour={cw.name} word={word} delivery={del} total={total} />

            <HoldButton total={total} onComplete={complete} />
            <p className="ticket-fine">
              Concept project: Mallo is fictional, so this checkout takes no payment and sends nothing.
            </p>
          </>
        ) : (
          <Confirmed
            orderNo={orderNo}
            colour={cw.name}
            word={word}
            delivery={del}
            total={total}
            onClose={onClose}
          />
        )}
      </div>
      {done && <Confetti />}
    </div>
  )
}

function Receipt({ colour, word, delivery, total }: { colour: string; word: string; delivery: (typeof DELIVERY)[number]; total: number }) {
  return (
    <dl className="receipt">
      <div>
        <dt>Mallo One, {colour}</dt>
        <dd>{eur(PRICE)}</dd>
      </div>
      {word && (
        <div className="line-in">
          <dt>Engraving “{word}”</dt>
          <dd>{eur(ENGRAVE_PRICE)}</dd>
        </div>
      )}
      <div>
        <dt>{delivery.name} delivery</dt>
        <dd>{delivery.price ? eur(delivery.price) : 'Free'}</dd>
      </div>
      <div className="total">
        <dt>Total</dt>
        <dd key={total} className="tick">
          {eur(total)}
        </dd>
      </div>
    </dl>
  )
}

// Press and hold: the button fills with lime; let go early and it drains back.
function HoldButton({ total, onComplete }: { total: number; onComplete: () => void }) {
  const ref = useRef<HTMLButtonElement>(null)
  const [holding, setHolding] = useState(false)
  const state = useRef({ p: 0, raf: 0, last: 0, down: false })
  // Latest callback in a ref, so re-renders (e.g. 'Keep holding…') don't restart the listeners
  const doneRef = useRef(onComplete)
  doneRef.current = onComplete

  useEffect(() => {
    const s = state.current
    const el = ref.current!
    const tick = (now: number) => {
      const dt = s.last ? now - s.last : 16
      s.last = now
      s.p = Math.min(1, Math.max(0, s.p + (s.down ? dt / HOLD_MS : -dt / 400)))
      el.style.setProperty('--hold', s.p.toFixed(3))
      if (s.p >= 1) {
        s.down = false
        s.raf = 0
        doneRef.current()
        return
      }
      if (s.down || s.p > 0) s.raf = requestAnimationFrame(tick)
      else s.raf = 0
    }
    const start = () => {
      s.down = true
      setHolding(true)
      if (!s.raf) {
        s.last = 0
        s.raf = requestAnimationFrame(tick)
      }
    }
    const stop = () => {
      s.down = false
      setHolding(false)
      if (!s.raf && s.p > 0) {
        s.last = 0
        s.raf = requestAnimationFrame(tick)
      }
    }
    const keyDown = (e: KeyboardEvent) => {
      if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) (e.preventDefault(), start())
    }
    const keyUp = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter') (e.preventDefault(), stop())
    }
    el.addEventListener('pointerdown', start)
    window.addEventListener('pointerup', stop)
    el.addEventListener('pointerleave', stop)
    el.addEventListener('keydown', keyDown)
    el.addEventListener('keyup', keyUp)
    el.addEventListener('blur', stop)
    return () => {
      cancelAnimationFrame(s.raf)
      el.removeEventListener('pointerdown', start)
      window.removeEventListener('pointerup', stop)
      el.removeEventListener('pointerleave', stop)
      el.removeEventListener('keydown', keyDown)
      el.removeEventListener('keyup', keyUp)
      el.removeEventListener('blur', stop)
    }
  }, [])

  const label = holding ? 'Keep holding…' : `Hold to pre-order · ${eur(total)}`
  return (
    <button ref={ref} className={`hold ${holding ? 'holding' : ''}`} onContextMenu={(e) => e.preventDefault()}>
      <span className="hold-text">{label}</span>
      {/* Lime fill with its own violet copy of the label, revealed as you hold */}
      <span className="hold-fill" aria-hidden="true">
        <span className="hold-text">{label}</span>
      </span>
      <span className="sr-only"> (press and hold Enter or Space)</span>
    </button>
  )
}

function Confirmed(props: { orderNo: string; colour: string; word: string; delivery: (typeof DELIVERY)[number]; total: number; onClose: () => void }) {
  const { orderNo, colour, word, delivery, total, onClose } = props
  const back = useRef<HTMLButtonElement>(null)
  useEffect(() => back.current?.focus({ preventScroll: true }), [])
  return (
    <div className="confirmed" role="status">
      <header className="ticket-head">
        <p className="mono">Order {orderNo} · ships {SHIPS}</p>
        <h2 id="checkout-title">
          It’s <span className="lime-ink">yours</span>.<br />
          (Almost.)
        </h2>
      </header>
      <div className="stamp" aria-hidden="true">
        <span>Pre-ordered</span>
        <small className="mono">{orderNo}</small>
      </div>
      <Receipt colour={colour} word={word} delivery={delivery} total={total} />
      <p className="confirmed-note">
        This is a concept project. No order was placed and nothing was charged. Mallo One only exists on this page,
        but thanks for wanting a pair.
      </p>
      <button className="pill" ref={back} onClick={onClose}>
        Back to Mallo
      </button>
    </div>
  )
}

// The topo cap, as a flat preview with the engraving set in its centre
function CapPreview({ text, cap, ring }: { text: string; cap: string; ring: string }) {
  const ink = isLight(cap) ? '#2E1760' : '#FBF6F3'
  const size = text.length > 7 ? 11 : 13
  return (
    <svg className="cap-preview" viewBox="0 0 120 160" aria-hidden="true">
      <rect x="4" y="4" width="112" height="152" rx="42" fill={ring} />
      <rect x="10" y="10" width="100" height="140" rx="38" fill={cap} />
      {[1, 2, 3, 4].map((i) => (
        <rect
          key={i}
          x={10 + i * 9}
          y={10 + i * 12}
          width={100 - i * 18}
          height={140 - i * 24}
          rx={38 - i * 7}
          fill="none"
          stroke={ink}
          strokeOpacity={0.16}
        />
      ))}
      <text x="60" y="84" textAnchor="middle" fill={ink} fontSize={size} className={`engraved ${text ? '' : 'empty'}`}>
        {(text || 'your word').toUpperCase()}
      </text>
    </svg>
  )
}

// Marshmallow confetti: soft little pillows in the brand colours
function Confetti() {
  const bits = useMemo(
    () =>
      Array.from({ length: store.reduced ? 0 : 42 }, (_, i) => ({
        left: Math.random() * 100,
        delay: Math.random() * 0.5,
        dur: 1.8 + Math.random() * 1.4,
        rot: Math.random() * 360,
        drift: (Math.random() - 0.5) * 160,
        w: 10 + Math.random() * 10,
        color: ['#FF8AC4', '#9BE81E', '#FBF6F3', '#6A3FD6', '#FFD3E8'][i % 5],
      })),
    [],
  )
  return (
    <div className="confetti" aria-hidden="true">
      {bits.map((b, i) => (
        <i
          key={i}
          style={
            {
              left: `${b.left}%`,
              width: b.w,
              height: b.w * 0.75,
              background: b.color,
              animationDelay: `${b.delay}s`,
              animationDuration: `${b.dur}s`,
              '--rot': `${b.rot}deg`,
              '--drift': `${b.drift}px`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  )
}
