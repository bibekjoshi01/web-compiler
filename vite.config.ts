import { createHash } from 'node:crypto'
import { createReadStream, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import basicSsl from '@vitejs/plugin-basic-ssl'
import react from '@vitejs/plugin-react'

const runtime = {
  'pyodide.mjs': 'text/javascript',
  'pyodide.asm.mjs': 'text/javascript',
  'pyodide.asm.wasm': 'application/wasm',
  'python_stdlib.zip': 'application/zip',
  'pyodide-lock.json': 'application/json',
}
const { version } = JSON.parse(readFileSync(new URL('./node_modules/pyodide/package.json', import.meta.url), 'utf8')) as { version: string }
const folder = `pyodide/${version}` // Versioned, so browsers can cache it for good.
const source = (name: string) => fileURLToPath(new URL(`./node_modules/pyodide/${name}`, import.meta.url))

/** Serves the Python runtime from our own site at /pyodide/<version>/. */
const pyodide = (): Plugin => ({
  name: 'pyodide-runtime',
  config: () => ({ define: { __PYODIDE_PATH__: JSON.stringify(`${folder}/`) } }),
  configureServer(server) {
    // Vite leaves `server.headers` off "not modified" replies, and Safari then blocks the worker.
    server.middlewares.use((_req, res, next) => {
      for (const [name, value] of Object.entries(headers)) res.setHeader(name, value)
      next()
    })
    server.middlewares.use(`/${folder}/`, (req, res, next) => {
      const name = (req.url ?? '').slice(1).split('?')[0] as keyof typeof runtime
      if (!Object.hasOwn(runtime, name)) return next()
      res.setHeader('Content-Type', runtime[name])
      createReadStream(source(name)).pipe(res)
    })
  },
  generateBundle() {
    for (const name of Object.keys(runtime)) this.emitFile({ type: 'asset', fileName: `${folder}/${name}`, source: readFileSync(source(name)) })
  },
})

/** Publishes src/app/serviceWorker.js as /sw.js, with the list of files to keep for offline use. */
const offline = (): Plugin => ({
  name: 'offline',
  apply: 'build',
  generateBundle: {
    order: 'post',
    handler(_options, bundle) {
      const files = ['./', 'favicon.svg', ...Object.keys(bundle).filter((name) => /^(assets|pyodide)\//.test(name)).sort()]
      const values = { VERSION: createHash('sha256').update(files.join()).digest('hex').slice(0, 12), FILES: files, PYODIDE: version }
      let code = readFileSync(new URL('./src/app/serviceWorker.js', import.meta.url), 'utf8')
      for (const [name, value] of Object.entries(values)) code = code.replace(`__${name}__`, JSON.stringify(value))
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: code })
    },
  },
})

// input() and Stop need SharedArrayBuffer, which browsers only allow with these headers.
// Production hosts must send them too: see public/_headers.
const headers = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
}

export default defineConfig(({ mode }) => ({
  // Browsers only run Python on https pages, or on localhost. `npm run share` makes its own certificate.
  plugins: [react(), pyodide(), offline(), mode === 'share' && basicSsl()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  worker: { format: 'es' },
  server: { headers },
  preview: { headers },
}))
