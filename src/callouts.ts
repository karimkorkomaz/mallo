// Kept out of Headphones.tsx so the page shell can render the mobile labels without loading three.js.
// Technical callouts pinned to real parts. Offsets are in each part's local space (metres, Y-up).
export const CALLOUTS: { node: string; title: string; detail: string; offset: [number, number, number]; side: 'l' | 'r' }[] = [
  { node: 'Cup_Cap_R', title: 'Topo cap', detail: '5 anodised layers', offset: [0.004, -0.034, 0], side: 'r' },
  { node: 'Dial_R', title: 'Volume dial', detail: 'knurled · 60 teeth', offset: [0, 0.036, 0], side: 'r' },
  { node: 'Driver_Cone_R', title: '40 mm driver', detail: 'tuned warm', offset: [0, -0.068, 0], side: 'r' },
  { node: 'Cushion_L', title: 'Knit cushions', detail: 'pleated · slow foam', offset: [0, -0.072, 0], side: 'l' },
  { node: 'Slider_L', title: 'Steel slider', detail: '6 click stops', offset: [0, 0, 0], side: 'l' },
  { node: 'Rail_Back', title: 'Twin rails', detail: 'polished steel', offset: [0, 0.206, -0.0115], side: 'r' },
]

// Mobile: labels stacked along the screen edges, never inside the row of cups (where the product is
// widest): each side has labels above that row and below it, listed top to bottom.
export const MOBILE_SIDES: Record<'l' | 'r', { above: string[]; below: string[] }> = {
  l: { above: ['Rail_Back', 'Slider_L'], below: ['Cushion_L'] },
  r: { above: ['Dial_R'], below: ['Cup_Cap_R', 'Driver_Cone_R'] },
}
export const isMobileLeft = (node: string) => [...MOBILE_SIDES.l.above, ...MOBILE_SIDES.l.below].includes(node)
