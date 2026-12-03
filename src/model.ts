// Downloads the 3D model when the 3D layer starts (after the page has painted, so it doesn't compete
// with fonts and CSS), reporting progress so the hero can show a percentage on slow connections.
// No three.js here: this stays in the small main bundle.
export const MODEL_PATH = '/models/mallo-one.glb'

let progress = 0
const listeners = new Set<(p: number) => void>()
const set = (p: number) => {
  progress = Math.min(1, p)
  listeners.forEach((fn) => fn(progress))
}
export const onModelProgress = (fn: (p: number) => void) => {
  listeners.add(fn)
  fn(progress)
  return () => void listeners.delete(fn)
}

let pending: Promise<string> | null = null
/** Starts the download once; resolves to a URL the loader can read instantly (a blob of the file). */
export const loadModel = () => (pending ??= download())
const download = async (): Promise<string> => {
  try {
    const res = await fetch(MODEL_PATH)
    if (!res.ok) throw new Error(String(res.status))
    const total = Number(res.headers.get('content-length')) || 0
    if (!res.body || !total) {
      const blob = await res.blob()
      set(1)
      return URL.createObjectURL(blob)
    }
    const reader = res.body.getReader()
    const chunks: BlobPart[] = []
    let got = 0
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      chunks.push(value)
      got += value.length
      set(Math.min(0.99, got / total))
    }
    set(1)
    return URL.createObjectURL(new Blob(chunks, { type: 'model/gltf-binary' }))
  } catch {
    set(1)
    return MODEL_PATH // let the 3D loader try the file directly
  }
}

/** Fired by the 3D scene when the product has landed (or appeared, with reduced motion). */
export const LANDED = 'mallo:landed'
/** Fired when the product first appears on screen (start of the drop). */
export const MODEL_IN = 'mallo:model-in'
