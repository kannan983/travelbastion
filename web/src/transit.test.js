// Run: node web/src/transit.test.js
import assert from 'node:assert/strict'
import { route, nearest } from './transit.js'

const home = { lat: 1.3124743, lng: 103.8541424 } // Farrer Park MRT
const merlion = { lat: 1.2867892, lng: 103.8545014 }
const ubin = { lat: 1.4125659, lng: 103.9577334 }
const changi = { lat: 1.3573, lng: 103.9886 } // Changi Airport MRT area
const simLim = { lat: 1.3030433, lng: 103.8529208 }

assert.equal(nearest(home)[0].s.name, 'Farrer Park')

const m = route(home, merlion)
assert.equal(m.mode, 'train')
assert.equal(m.start.station.name, 'Farrer Park')
assert.ok(m.min > 10 && m.min < 40, `Merlion ${m.min} min`)

const c = route(home, changi)
assert.equal(c.mode, 'train')
assert.equal(c.end.station.name, 'Changi Airport')
assert.ok(c.legs.length >= 2, 'Changi needs at least one change')

assert.equal(route(home, ubin).mode, 'far') // island: no MRT
assert.equal(route(home, simLim).mode, 'walk') // ~1.1 km, quicker on foot than via trains

const fmt = (r) => r.legs.map((l) => `${l.line} ${l.from.name}→${l.to.name} (${l.stops})`).join(' | ')
console.log(`Merlion  ~${Math.round(m.min)} min: ${fmt(m)}, walk ${Math.round(m.end.km * 1000)} m`)
console.log(`Changi   ~${Math.round(c.min)} min: ${fmt(c)}`)
console.log('ok')
