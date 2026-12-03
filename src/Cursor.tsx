import { useEffect, useRef } from 'react'
import { store } from './store'

// A small violet dot that swells into a "drag" pill over the product.
export function Cursor() {
  const el = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (store.coarse) return
    let x = store.px
    let y = store.py
    let raf = 0
    const loop = () => {
      const k = store.reduced ? 1 : 0.22
      x += (store.px - x) * k
      y += (store.py - y) * k
      const node = el.current
      if (node) {
        node.style.transform = `translate3d(${x}px, ${y}px, 0)`
        node.dataset.state = store.dragging ? 'drag' : store.hovering ? 'hover' : 'idle'
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    document.documentElement.classList.add('has-cursor')
    return () => {
      cancelAnimationFrame(raf)
      document.documentElement.classList.remove('has-cursor')
    }
  }, [])

  return (
    <div className="cursor" ref={el} aria-hidden="true">
      <span className="cursor-label">drag</span>
    </div>
  )
}
