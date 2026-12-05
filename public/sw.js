// Bump this when publishing new app-shell assets so installed copies refresh their cache.
const CACHE_NAME = 'our-little-universe-shell-v6'
const STATIC_URLS = ['/', '/manifest.webmanifest', '/app-icon.svg', '/favicon.svg']

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME)
    const page = await fetch('/index.html', { cache: 'reload' })
    if (!page.ok) throw new Error(`Could not cache the app shell: ${page.status}`)
    const html = await page.clone().text()
    await cache.put('/index.html', page.clone())
    await cache.put('/', page.clone())
    const assets = Array.from(html.matchAll(/(?:src|href)=["']([^"']+)["']/g), (match) => match[1])
      .filter((url) => url.startsWith('/assets/'))
    await cache.addAll([...new Set([...STATIC_URLS, ...assets])])
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const cacheNames = await caches.keys()
    await Promise.all(cacheNames
      .filter((name) => name.startsWith('our-little-universe-shell-') && name !== CACHE_NAME)
      .map((name) => caches.delete(name)))
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(async () => (
      await caches.match('/index.html', { ignoreVary: true }) ?? Response.error()
    )))
    return
  }

  if (!url.pathname.startsWith('/assets/') && !url.pathname.startsWith('/manifest.') && url.pathname !== '/app-icon.svg' && url.pathname !== '/favicon.svg') return
  event.respondWith((async () => {
    const cached = await caches.match(request, { ignoreVary: true })
    if (cached) return cached
    const response = await fetch(request)
    if (response.ok) {
      const cache = await caches.open(CACHE_NAME)
      await cache.put(request, response.clone())
    }
    return response
  })())
})
