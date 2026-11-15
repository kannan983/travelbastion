// Offline MRT/LRT route estimates from the OSM station graph in stations.json.
import data from './stations.json' with { type: 'json' }

export const { stations, lines } = data

export function dist(a, b) {
  const r = Math.PI / 180
  const h =
    Math.sin(((b.lat - a.lat) * r) / 2) ** 2 +
    Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(h))
}

// Rough timings (minutes). ponytail: flat per-stop averages, not timetables; Google Maps has the real ones.
const WALK_MIN_PER_KM = 1.25 * (1000 / 80) // 80 m/min, +25% for street detours vs straight line
const STOP_MIN = { BPLRT: 1.5, SKLRT: 1.5, PGLRT: 1.5 }
const STOP_MIN_MRT = 2.2
const WAIT_MIN = 3
const TRANSFER_MIN = 5
const MAX_WALK_KM = 2 // beyond this from a station: "no MRT nearby"
const PREFER_WALK_MIN = 5 // walk unless the train saves more than this

export const walkMin = (km) => km * WALK_MIN_PER_KM

const adj = stations.map(() => [])
for (const [a, b, line] of data.edges) {
  adj[a].push([b, line])
  adj[b].push([a, line])
}

export const label = (s) => `${s.name} ${s.codes.join('/')}`
export const lineOf = (s) => {
  const l = adj[stations.indexOf(s)][0]?.[1]
  return l ? lines[l] : null
}

export function nearest(pt, k = 1) {
  return stations
    .map((s, i) => ({ i, s, km: dist(pt, s) }))
    .sort((a, b) => a.km - b.km)
    .slice(0, k)
}

// Dijkstra over (station, line) states so line changes can be charged. Depends only on the
// start point, so it's cached: one search serves every destination from that start.
let cached = { key: '', result: null }
function search(from) {
  const ck = `${from.lat.toFixed(4)},${from.lng.toFixed(4)}`
  if (cached.key === ck) return cached.result
  const best = new Map()
  const prev = new Map()
  const open = new Set()
  for (const o of nearest(from, 3).filter((e) => e.km <= MAX_WALK_KM)) {
    best.set(`${o.i}|`, walkMin(o.km) + WAIT_MIN)
    open.add(`${o.i}|`)
  }
  // ponytail: linear-scan min instead of a heap; ~1.7k states, a few ms
  while (open.size) {
    let key
    for (const k of open) if (key === undefined || best.get(k) < best.get(key)) key = k
    open.delete(key)
    const [u, cur] = key.split('|')
    for (const [v, line] of adj[+u]) {
      const nk = `${v}|${line}`
      const cost = best.get(key) + (STOP_MIN[line] ?? STOP_MIN_MRT) + (cur && cur !== line ? TRANSFER_MIN : 0)
      if (cost < (best.get(nk) ?? Infinity)) {
        best.set(nk, cost)
        prev.set(nk, key)
        open.add(nk)
      }
    }
  }
  cached = { key: ck, result: { best, prev } }
  return cached.result
}

// Station code -> line colour, for sign-style chips (NE8 purple, CC2 orange…).
const PREFIX = { NS: 'NSL', EW: 'EWL', CG: 'CGL', NE: 'NEL', CC: 'CCL', CE: 'CCL', DT: 'DTL', TE: 'TEL',
  BP: 'BPLRT', SE: 'SKLRT', SW: 'SKLRT', STC: 'SKLRT', PE: 'PGLRT', PW: 'PGLRT', PTC: 'PGLRT' }
export const codeColour = (code) => lines[PREFIX[code.replace(/\d+$/, '')]]?.colour ?? '#748477'

/**
 * Estimate a trip from `from` to `to` ({lat,lng}).
 * Returns { mode: 'walk' | 'train' | 'far', min, ... } — see fields below.
 */
export function route(from, to) {
  const direct = dist(from, to)
  const walk = { mode: 'walk', km: direct, min: walkMin(direct) }
  const ends = nearest(to, 3).filter((e) => e.km <= MAX_WALK_KM)
  if (!ends.length) {
    const n = nearest(to)[0]
    return direct <= MAX_WALK_KM ? walk : { mode: 'far', station: n.s, km: n.km, min: null }
  }

  const { best, prev } = search(from)
  let bestEnd = null
  for (const e of ends) {
    for (const [key, cost] of best) {
      if (+key.split('|')[0] !== e.i) continue
      const total = cost + walkMin(e.km)
      if (!bestEnd || total < bestEnd.total) bestEnd = { key, total, km: e.km }
    }
  }
  if (!bestEnd) return walk

  // Walk back the chain into legs of consecutive stops on one line.
  const chain = []
  for (let k = bestEnd.key; k; k = prev.get(k)) chain.unshift(k)
  const legs = []
  for (let j = 1; j < chain.length; j++) {
    const [i, line] = chain[j].split('|')
    const last = legs.at(-1)
    if (last?.line === line) last.path.push(stations[+i])
    else legs.push({ line, info: lines[line], path: [stations[+chain[j - 1].split('|')[0]], stations[+i]] })
  }
  const start = stations[+chain[0].split('|')[0]]
  const train = {
    mode: 'train',
    min: bestEnd.total,
    start: { station: start, km: dist(from, start) },
    end: { station: stations[+bestEnd.key.split('|')[0]], km: bestEnd.km },
    legs: legs.map((l) => ({ ...l, from: l.path[0], to: l.path.at(-1), stops: l.path.length - 1 })),
  }
  // No ride needed, or the train barely beats walking: walking is simpler.
  if (!train.legs.length || walk.min <= train.min + PREFER_WALK_MIN) return walk
  return { ...train, walkMin: walk.min }
}

/** Map line segments for a route() result: walk legs dashed, rides in line colour. */
export function routeSegments(r, from, to) {
  if (r.mode === 'walk') return [{ coords: [from, to], walk: true }]
  if (r.mode !== 'train') return []
  return [
    { coords: [from, r.start.station], walk: true },
    ...r.legs.map((l) => ({ coords: l.path, colour: l.info.colour })),
    { coords: [r.end.station, to], walk: true },
  ]
}
