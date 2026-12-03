// The *small* viewport height (100svh): the visible area with the mobile browser's toolbars shown.
// It doesn't change when the toolbars slide away, so it's a stable reference for framing.
// On desktop it equals the window height.
let cached = 0
let probe: HTMLDivElement | null = null

export function svh() {
  if (!cached) {
    if (!probe) {
      probe = document.createElement('div')
      probe.style.cssText = 'position:fixed;top:0;left:0;width:0;height:100vh;height:100svh;visibility:hidden;pointer-events:none'
      document.body.appendChild(probe)
      window.addEventListener('resize', () => (cached = 0))
    }
    cached = probe.offsetHeight || window.innerHeight
  }
  return cached
}
