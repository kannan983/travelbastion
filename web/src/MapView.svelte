<script module>
  import * as maplibregl from 'maplibre-gl'
  import 'maplibre-gl/dist/maplibre-gl.css'
  import { PMTiles, Protocol, FileSource } from 'pmtiles'
  import { layers, namedFlavor } from '@protomaps/basemaps'
  import { MAP_CACHE, MAP_URL, workerUrl } from './lib.js'

  maplibregl.setWorkerUrl(workerUrl)

  // One-time setup shared by every map: tiles from the offline cache if saved, else the server.
  async function setup() {
    const protocol = new Protocol()
    maplibregl.addProtocol('pmtiles', protocol.tile)
    // Fonts and sprites go through the main thread so the cache is always consulted (works offline).
    maplibregl.addProtocol('local', async (params) => {
      const path = params.url.replace('local://', '/')
      const res = (await caches.match(path)) || (await fetch(path))
      if (!res.ok) throw new Error(`${res.status} ${path}`)
      return { data: params.type === 'json' ? await res.json() : await res.arrayBuffer() }
    })
    const saved = await caches.open(MAP_CACHE).then((c) => c.match(MAP_URL))
    const p = saved
      ? new PMTiles(new FileSource(new File([await saved.blob()], 'singapore.pmtiles')))
      : new PMTiles(location.origin + MAP_URL)
    protocol.add(p)
    return 'pmtiles://' + p.source.getKey()
  }
  let ready
  export const resetMapSource = () => (ready = undefined) // call after saving offline
</script>

<script>
  let { places = [], home, focus = null, onselect = () => {} } = $props()

  let el
  let map
  let markers = []

  function pin(color, label, size = 16) {
    const d = document.createElement('button')
    d.className = 'pin'
    d.setAttribute('aria-label', label)
    d.style.cssText = `width:${size}px;height:${size}px;background:${color}`
    return d
  }

  function draw() {
    if (!map) return
    markers.forEach((m) => m.remove())
    markers = []

    const h = pin('#1c1917', home.name, 20)
    h.classList.add('home')
    markers.push(new maplibregl.Marker({ element: h }).setLngLat([home.lng, home.lat])
      .setPopup(new maplibregl.Popup({ offset: 12, closeButton: false }).setText(`Home · ${home.name}`)).addTo(map))

    for (const p of places) {
      const m = pin(p.visited ? '#a8a29e' : '#0f766e', p.name, focus ? 22 : 16)
      m.addEventListener('click', (e) => {
        e.stopPropagation()
        onselect(p)
      })
      markers.push(new maplibregl.Marker({ element: m }).setLngLat([p.lng, p.lat]).addTo(map))
    }

    const line = {
      type: 'Feature',
      geometry: { type: 'LineString', coordinates: focus ? [[home.lng, home.lat], [focus.lng, focus.lat]] : [] },
    }
    if (map.getSource('route')) map.getSource('route').setData(line)
    else {
      map.addSource('route', { type: 'geojson', data: line })
      map.addLayer({ id: 'route', type: 'line', source: 'route', paint: { 'line-color': '#0f766e', 'line-width': 3, 'line-dasharray': [2, 1.5] } })
    }

    const pts = [[home.lng, home.lat], ...places.map((p) => [p.lng, p.lat])]
    const b = pts.reduce((b, c) => b.extend(c), new maplibregl.LngLatBounds(pts[0], pts[0]))
    // Full-screen map: keep pins clear of the legend (top) and tab bar (bottom).
    map.fitBounds(b, { padding: focus ? 48 : { top: 70, bottom: 150, left: 40, right: 56 }, maxZoom: 15, duration: 0 })
  }

  $effect(() => {
    let dead = false
    ;(ready ??= setup()).then((url) => {
      if (dead) return
      map = new maplibregl.Map({
        container: el,
        attributionControl: { compact: true },
        style: {
          version: 8,
          glyphs: 'local://map/fonts/{fontstack}/{range}.pbf',
          sprite: 'local://map/sprites/light',
          sources: { protomaps: { type: 'vector', url, attribution: '© OpenStreetMap · Protomaps' } },
          layers: layers('protomaps', namedFlavor('light'), { lang: 'en' }),
        },
        maxBounds: [[103.5, 1.1], [104.2, 1.55]],
      })
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right')
      map.addControl(new maplibregl.GeolocateControl({ positionOptions: { enableHighAccuracy: true }, trackUserLocation: true }), 'top-right')
      map.on('load', draw)
    })
    return () => {
      dead = true
      map?.remove()
      map = undefined
    }
  })

  // Redraw markers when places/focus change after load.
  $effect(() => {
    places, focus
    if (map?.loaded()) draw()
  })
</script>

<div class="map" bind:this={el}></div>

<style>
  .map { width: 100%; height: 100%; min-height: 240px; border-radius: inherit; }
  .map :global(.pin) {
    border: 3px solid #fff; border-radius: 50%; padding: 0; cursor: pointer;
    box-shadow: 0 1px 4px rgb(0 0 0 / .35);
  }
  .map :global(.pin.home) { border-radius: 6px; }
</style>
