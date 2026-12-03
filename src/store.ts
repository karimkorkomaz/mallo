// Mutable state shared between the DOM (GSAP, Lenis, pointer) and the 3D scene.
// Written on events, read every frame: no React re-renders involved.
export const store = {
  hero: 0, // 0 → 1 as the hero scrolls out
  explode: 0, // 0 → 1 across the exploded-view section
  colour: 0, // 0 → 1 as the flavours section scrolls in
  finale: 0, // 0 → 1 as the closing section scrolls in
  pointerX: 0, // -1 → 1
  pointerY: 0, // -1 → 1
  px: -100, // pointer, CSS px (off-screen until the first move)
  py: -100,
  hovering: false, // pointer over the product
  dragging: false,
  touchArmed: false, // phone: finger down on the product, direction not decided yet
  touchX: 0,
  touchY: 0,
  spinDelta: 0, // accumulated drag since last frame (radians)
  hop: 0,
  checkout: 0, // 1 while the pre-order checkout is open // set to 1 to make the product hop
  reduced: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  coarse: window.matchMedia('(pointer: coarse)').matches, // touch device
}
