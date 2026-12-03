import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

// Preload the two fonts the first screen needs (wordmark/heading and small labels), so the hero text
// doesn't wait for the CSS to be parsed before the font downloads start.
const preloadFonts = (): Plugin => ({
  name: 'preload-fonts',
  transformIndexHtml: {
    order: 'post',
    handler(html, ctx) {
      if (!ctx.bundle) return html
      const fonts = Object.keys(ctx.bundle).filter((f) =>
        /bricolage-grotesque-latin-wdth-normal.*\.woff2$|dm-mono-latin-500-normal.*\.woff2$/.test(f),
      )
      return {
        html,
        tags: fonts.map((f) => ({
          tag: 'link',
          attrs: { rel: 'preload', href: '/' + f, as: 'font', type: 'font/woff2', crossorigin: '' },
          injectTo: 'head' as const,
        })),
      }
    },
  },
})

export default defineConfig({
  plugins: [react(), preloadFonts()],
})
