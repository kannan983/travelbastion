import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'

export { workerUrl }
export const HOME = { name: 'Farrer Park MRT', lat: 1.3124743, lng: 103.8541424 }

export async function api(path, method = 'GET', body) {
  const res = await fetch(path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  }).catch(() => null)
  if (!res) throw new Error('Offline — connect Tailscale to save changes')
  if (!res.ok) throw new Error((await res.text()).trim() || res.statusText)
  return res.status === 204 ? null : res.json()
}

export function dist(a, b) {
  const r = Math.PI / 180
  const h =
    Math.sin(((b.lat - a.lat) * r) / 2) ** 2 +
    Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(h))
}

export const fmtKm = (km) => (km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(1)} km`)

export const directions = (to, from) =>
  `https://www.google.com/maps/dir/?api=1&destination=${to.lat},${to.lng}&travelmode=transit` +
  (from ? `&origin=${from.lat},${from.lng}` : '')

export const today = () => new Date().toLocaleDateString('en-CA') // YYYY-MM-DD, local time

// Offline map: the whole .pmtiles file plus fonts/sprites live in this cache once saved.
export const MAP_CACHE = 'bastion-map'
export const MAP_URL = '/map/singapore.pmtiles'
const MAP_ASSETS = [
  workerUrl,
  ...['light.json', 'light.png', 'light@2x.json', 'light@2x.png'].map((f) => `/map/sprites/${f}`),
  ...['Noto Sans Regular', 'Noto Sans Medium', 'Noto Sans Italic'].flatMap((font) =>
    ['0-255', '256-511', '512-767', '768-1023', '8192-8447'].map((r) => `/map/fonts/${encodeURIComponent(font)}/${r}.pbf`)
  ),
]

export async function mapSaved() {
  return !!(await caches.open(MAP_CACHE).then((c) => c.match(MAP_URL)))
}

export async function saveMap() {
  const cache = await caches.open(MAP_CACHE)
  await cache.addAll([MAP_URL, ...MAP_ASSETS])
  await navigator.storage?.persist?.()
}
