import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { existsSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'

// Every folder in demos/ with an index.html becomes its own page: /demos/<slug>/
const demos = existsSync('demos')
  ? readdirSync('demos').filter((d) => existsSync(`demos/${d}/index.html`))
  : []

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    // three.js chunks are lazy and large by nature.
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      input: {
        main: resolve('index.html'),
        ...Object.fromEntries(demos.map((d) => [`demo-${d}`, resolve('demos', d, 'index.html')])),
      },
    },
  },
})
