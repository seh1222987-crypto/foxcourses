// Only the public, static document. No URL parameters, SDK, avatars or API calls.
const base = new URL('./', self.location.href)
const cacheName = 'foxcourses-page-v1'
function download(cache) {
  return fetch(base.href, {cache, credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer'})
}

async function store(page) {
  if (page.status !== 200 || !page.headers.get('Content-Type')?.includes('text/html')) return false
  // Don't replace a good copy with a partial transfer or a hosting error page.
  const html = await page.clone().text()
  if (!html.includes('<title>Фоксфорд · Подбор курса') || !html.trimEnd().endsWith('</html>')) return false
  const cache = await caches.open(cacheName)
  await cache.put(base.href, page)
  return true
}

self.addEventListener('install', event => {
  // Reuse the initial navigation from the HTTP cache when available.
  event.waitUntil(download('force-cache').then(store))
})

self.addEventListener('fetch', event => {
  const request = event.request
  if (request.mode !== 'navigate' || request.method !== 'GET' || request.cache === 'reload') return
  const url = new URL(request.url)
  if (url.origin !== base.origin || ![base.pathname, base.pathname + 'index.html'].includes(url.pathname)) return

  // Keep the address bar (including startapp/UTM) intact. Only fetch the canonical HTML.
  const network = download('no-cache')
  const updated = network.then(page => store(page.clone())).catch(() => false)
  event.waitUntil(updated)
  event.respondWith((async () => {
    const saved = await caches.match(base.href, {cacheName}).catch(() => null)
    if (!saved) return network // Stream immediately on a cache miss.
    // Prefer a new deployment, but bound the wait for a slow or offline host.
    return Promise.race([
      updated.then(ok => ok ? network : saved),
      new Promise(resolve => setTimeout(() => resolve(saved), 250))
    ])
  })())
})
