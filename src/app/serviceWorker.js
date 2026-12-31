// Keeps the app and Python in the browser, so that both work without internet.
// vite.config.ts fills in the names in capitals and publishes this file as /sw.js.

const VERSION = __VERSION__
const FILES = __FILES__ // Everything in the build, relative to this file.
const PYODIDE = __PYODIDE__

const APP = `app-${VERSION}`
const PACKAGES = 'packages'
const home = new URL('./', self.location).href
const inCache = (request) => caches.match(request, { ignoreVary: true })

async function saveApp() {
  const cache = await caches.open(APP)
  await Promise.all(FILES.map(async (file) => {
    const url = new URL(file, home).href
    // Names in these folders change with their content, so a copy from the last version is still right.
    const kept = /^(assets|pyodide)\//.test(file) && await inCache(url)
    const reply = kept || await fetch(url)
    if (!reply.ok) throw new Error(`${url}: ${reply.status}`)
    await cache.put(url, reply)
  }))
}

async function removeOld() {
  for (const name of await caches.keys()) if (name.startsWith('app-') && name !== APP) await caches.delete(name)
  const packages = await caches.open(PACKAGES)
  for (const request of await packages.keys())
    if (request.url.includes('/pyodide/v') && !request.url.includes(`/pyodide/v${PYODIDE}/`)) await packages.delete(request)
}

async function fetchAndKeep(request, cacheName) {
  const reply = await fetch(request)
  if (reply.ok) {
    const copy = reply.clone()
    // Storage may be full. The page still gets its reply.
    caches.open(cacheName).then((cache) => cache.put(request, copy)).catch(() => {})
  }
  return reply
}
const cacheFirst = async (request, cacheName) => await inCache(request) ?? fetchAndKeep(request, cacheName)

/** The newest page when online, or the saved one when offline or on a very slow connection. */
async function page() {
  const saved = await inCache(home)
  const fresh = fetch(home)
  if (!saved) return fresh
  const slow = new Promise((resolve) => setTimeout(resolve, 3000, saved))
  return Promise.race([fresh.then((reply) => (reply.ok ? reply : saved), () => saved), slow])
}

self.addEventListener('install', (event) => event.waitUntil(saveApp()))
self.addEventListener('activate', (event) => event.waitUntil(removeOld().then(() => self.clients.claim())))
self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET' || request.headers.has('range')) return
  const { origin, hostname, pathname, href } = new URL(request.url)
  if (origin === self.location.origin) {
    if (request.mode === 'navigate' && href.split(/[?#]/)[0] === home) event.respondWith(page())
    else if (/\/(assets|pyodide)\//.test(pathname) || pathname.endsWith('/favicon.svg')) event.respondWith(cacheFirst(request, APP))
  } else if ((hostname === 'cdn.jsdelivr.net' && pathname.startsWith('/pyodide/')) || hostname === 'files.pythonhosted.org') {
    event.respondWith(cacheFirst(request, PACKAGES))
  } else if (hostname === 'pypi.org') {
    event.respondWith(fetchAndKeep(request, PACKAGES).catch(async (error) => {
      const saved = await inCache(request)
      if (saved) return saved
      throw error
    }))
  }
})
