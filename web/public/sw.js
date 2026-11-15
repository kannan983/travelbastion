// Network first, fall back to cache: always fresh on the tailnet, still readable offline.
const CACHE = 'bastion-v4'
const KEEP = [CACHE, 'bastion-map'] // bastion-map holds the offline map saved by the app

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) =>
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => !KEEP.includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  )
)

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return
  // The map archive is read with range requests; the app stores its own full copy.
  if (new URL(e.request.url).pathname.endsWith('.pmtiles')) return
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        // 5xx = app container down behind `tailscale serve` (it answers 502): treat like offline.
        if (res.status >= 500) return fromCache(e.request, res)
        if (res.ok) {
          const copy = res.clone()
          // Every page load is the same SPA shell; store it under '/' so any URL works offline.
          caches.open(CACHE).then((c) => c.put(e.request.mode === 'navigate' ? '/' : e.request, copy))
        }
        return res
      })
      .catch(() => fromCache(e.request, Response.error()))
  )
})

async function fromCache(req, fallback) {
  const hit = await caches.match(req.mode === 'navigate' ? '/' : req)
  // Page loads get the cached shell; other requests only their own cached copy, never HTML.
  return hit || fallback
}
