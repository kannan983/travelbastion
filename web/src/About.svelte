<script>
  import { api, HOME, today, mapSaved, saveMap } from './lib.js'
  import { resetMapSource } from './MapView.svelte'

  let { places } = $props()

  const FIELDS = [
    ['trip_start', 'Arrived', 'date'],
    ['trip_end', 'Leaving', 'date'],
    ['stay', 'Staying at', 'text'],
    ['stay_address', 'Address', 'text'],
  ]

  let trip = $state({})
  let draft = $state(null)
  let error = $state('')
  let saved = $state(null)
  let saving = $state(false)
  let usage = $state('')
  let online = $state(false)

  api('/api/settings')
    .then((s) => {
      trip = s
      online = true
    })
    .catch(() => {})
  mapSaved().then((s) => (saved = s))
  navigator.storage?.estimate?.().then((e) => (usage = `${(e.usage / 1e6).toFixed(1)} MB`))

  const dayInfo = $derived.by(() => {
    if (!trip.trip_start) return ''
    const start = new Date(trip.trip_start + 'T00:00')
    const now = new Date(today() + 'T00:00')
    const n = Math.round((now - start) / 864e5) + 1
    const total = trip.trip_end ? Math.round((new Date(trip.trip_end + 'T00:00') - start) / 864e5) + 1 : 0
    if (n < 1) return `Starts in ${1 - n} day${n === 0 ? '' : 's'}`
    if (total && n > total) return 'Trip finished'
    return total ? `Day ${n} of ${total}` : `Day ${n}`
  })

  const fmtDate = (d) => (d ? new Date(d + 'T00:00').toLocaleDateString('en-SG', { day: 'numeric', month: 'short', year: 'numeric' }) : '—')

  async function saveTrip(e) {
    e.preventDefault()
    try {
      await api('/api/settings', 'PUT', draft)
      trip = { ...draft }
      draft = null
    } catch (e) {
      error = e.message
    }
  }

  async function downloadMap() {
    saving = true
    try {
      await saveMap()
      resetMapSource()
      saved = true
      navigator.storage?.estimate?.().then((e) => (usage = `${(e.usage / 1e6).toFixed(1)} MB`))
    } catch (e) {
      error = 'Could not save the map — is Tailscale on?'
    }
    saving = false
  }
</script>

<div class="page">
  <h2>About</h2>

  {#if error}<button class="error" onclick={() => (error = '')}>{error} <span aria-hidden="true">×</span></button>{/if}

  <h3>Trip</h3>
  {#if draft}
    <form class="card pad" onsubmit={saveTrip}>
      {#each FIELDS as [key, label, type]}
        <label class="lbl" for="t-{key}">{label}</label>
        <input id="t-{key}" class="field" {type} bind:value={draft[key]} />
      {/each}
      <div class="row foot">
        <button type="button" class="btn ghost" onclick={() => (draft = null)}>Cancel</button>
        <button class="btn">Save</button>
      </div>
    </form>
  {:else}
    <div class="card pad">
      {#if dayInfo}<p class="day">{dayInfo}</p>{/if}
      <dl>
        <dt>Arrived</dt><dd>{fmtDate(trip.trip_start)}</dd>
        <dt>Leaving</dt><dd>{fmtDate(trip.trip_end)}</dd>
        <dt>Staying at</dt><dd>{trip.stay || HOME.name}</dd>
        {#if trip.stay_address}<dt>Address</dt><dd>{trip.stay_address}</dd>{/if}
        <dt>Places</dt><dd>{places.filter((p) => p.visited).length} of {places.length} visited</dd>
      </dl>
      <button class="btn soft" onclick={() => (draft = { stay: HOME.name, ...trip })}>Edit trip</button>
    </div>
  {/if}

  <h3>Emergency</h3>
  <div class="card nums">
    <a href="tel:999"><strong>999</strong><span>Police</span></a>
    <a href="tel:995"><strong>995</strong><span>Ambulance &amp; fire</span></a>
    <a href="tel:1777"><strong>1777</strong><span>Non-emergency ambulance</span></a>
  </div>

  <h3>Good to know</h3>
  <ul class="card tips">
    <li><strong>MRT &amp; buses</strong> Tap a contactless Visa/Mastercard or your phone at the gates, or use an EZ-Link card.</li>
    <li><strong>On the train</strong> No eating or drinking on MRT and buses — fines apply. No durians either.</li>
    <li><strong>Tipping</strong> Not expected. Restaurants usually add a service charge plus GST.</li>
    <li><strong>Hawker centres</strong> A tissue packet on a table means the seat is taken ("chope").</li>
    <li><strong>Weather</strong> Hot and humid; sudden afternoon showers — carry an umbrella.</li>
    <li><strong>Basics</strong> Tap water is safe. Plugs are Type G (UK style), 230 V. Time zone SGT, UTC+8.</li>
  </ul>

  <h3>App</h3>
  <div class="card pad">
    <dl>
      <dt>Server</dt><dd>{online ? 'Connected' : 'Offline — showing saved data'}</dd>
      <dt>Offline map</dt>
      <dd>
        {#if saved === null}…{:else if saved}Saved{:else}
          <button class="btn small" onclick={downloadMap} disabled={saving}>{saving ? 'Saving…' : 'Save (27 MB)'}</button>
        {/if}
      </dd>
      {#if usage}<dt>Storage used</dt><dd>{usage}</dd>{/if}
      <dt>Version</dt><dd>2.0</dd>
    </dl>
    <p class="help">
      Add places by pasting Google Maps links on the Places tab. Everything you've opened stays readable offline;
      changes need Tailscale on and the laptop awake. Train times are offline estimates (about 2 min a stop, 5 min a change); use Google Maps for live times and buses. Map and station data © OpenStreetMap contributors, via Protomaps.
    </p>
  </div>
</div>

<style>
  .page { max-width: 640px; margin: 0 auto; }
  h3:first-of-type { margin-top: .5rem; }
  .pad { padding: 1rem; }
  .day { margin: 0 0 .75rem; font-size: 1.4rem; font-weight: 700; color: var(--accent); }
  dl { display: grid; grid-template-columns: auto 1fr; gap: .55rem 1rem; margin: 0 0 1rem; }
  dt { color: var(--muted); }
  dd { margin: 0; font-weight: 500; text-align: right; }
  .lbl { display: block; font-size: .8rem; font-weight: 600; color: var(--muted); margin: .75rem 0 .35rem; }
  .lbl:first-child { margin-top: 0; }
  .foot { justify-content: flex-end; margin-top: 1rem; }
  .nums { display: grid; grid-template-columns: repeat(3, 1fr); overflow: hidden; }
  .nums a { display: flex; flex-direction: column; align-items: center; gap: .2rem; padding: .9rem .5rem; text-decoration: none; color: inherit; text-align: center; }
  .nums a + a { border-left: 1px solid var(--line); }
  .nums strong { font-size: 1.4rem; color: var(--danger); }
  .nums span { font-size: .75rem; color: var(--muted); }
  .tips { list-style: none; margin: 0; padding: 0; }
  .tips li { padding: .8rem 1rem; line-height: 1.45; color: #44403c; }
  .tips li + li { border-top: 1px solid var(--line); }
  .tips strong { display: block; color: var(--ink); font-size: .9rem; margin-bottom: .1rem; }
  .small { padding: .35rem .8rem; font-size: .85rem; }
  .help { margin: 0; font-size: .85rem; color: var(--muted); line-height: 1.5; }
</style>
