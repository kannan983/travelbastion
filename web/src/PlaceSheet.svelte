<script>
  import MapView from './MapView.svelte'
  import Codes from './Codes.svelte'
  import { HOME, dist, fmtKm, directions } from './lib.js'
  import { route, routeSegments, nearest } from './transit.js'

  let { place, onclose, toggle, remove } = $props()

  let from = $state('home') // 'home' | 'me'
  let me = $state(null)
  let locError = $state('')

  const origin = $derived(from === 'me' && me ? me : HOME)
  const r = $derived(route(origin, place))
  const segs = $derived(routeSegments(r, origin, place))
  const near = $derived(nearest(place)[0])
  const mins = (m) => `${Math.max(1, Math.round(m))} min`

  function useMe() {
    from = 'me'
    if (me) return
    navigator.geolocation.getCurrentPosition(
      (pos) => (me = { lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => {
        locError = 'Location permission denied'
        from = 'home'
      },
      { enableHighAccuracy: true, timeout: 10000 }
    )
  }
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && onclose()} />

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="backdrop" onclick={(e) => e.target === e.currentTarget && onclose()}>
  <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="place-title">
    <div class="top">
      <div>
        <h2 id="place-title">{place.name}</h2>
        <p class="meta">
          {fmtKm(dist(HOME, place))} from {HOME.name}
          · Nearest MRT <Codes station={near.s} /> {near.s.name}, {fmtKm(near.km)}
        </p>
      </div>
      <button class="icon-btn" onclick={onclose} aria-label="Close">×</button>
    </div>

    <div class="mapbox card">
      <MapView places={[place]} home={HOME} focus={place} route={segs} origin={from === 'me' ? me : null} />
    </div>

    <section class="trip card">
      <div class="trip-head">
        <h3>Getting there</h3>
        <div class="seg" role="tablist">
          <button role="tab" aria-selected={from === 'home'} class:active={from === 'home'} onclick={() => (from = 'home')}>From home</button>
          <button role="tab" aria-selected={from === 'me'} class:active={from === 'me'} onclick={useMe}>From here</button>
        </div>
      </div>
      {#if locError}<p class="note">{locError}</p>{/if}
      {#if from === 'me' && !me && !locError}<p class="note">Finding your location…</p>{/if}

      {#if r.mode === 'far'}
        <p class="total">No MRT within walking distance</p>
        <p class="note">Nearest station is <Codes station={r.station} /> {r.station.name}, {fmtKm(r.km)} away. Use Google Maps for the bus, taxi or ferry part.</p>
      {:else if r.mode === 'walk'}
        <p class="total">~{mins(r.min)} walk <span>· {fmtKm(r.km)}</span></p>
        <p class="note">Close enough that walking beats the train.</p>
      {:else}
        <p class="total">~{mins(r.min)} by MRT{#if r.walkMin < 40}<span> · or ~{mins(r.walkMin)} walk</span>{/if}</p>
        <ol class="steps">
          {#if r.start.km > 0.05}
            <li class="walk">Walk {fmtKm(r.start.km)} to <Codes station={r.start.station} /> {r.start.station.name}</li>
          {/if}
          {#each r.legs as leg, i}
            {#if i > 0}<li class="change">Change at {leg.from.name}</li>{/if}
            <li class="ride" style="--c:{leg.info.colour}">
              <strong>{leg.info.name}{leg.line.endsWith('LRT') ? '' : ' line'}</strong>
              <span>{leg.from.name} → {leg.to.name} · {leg.stops} stop{leg.stops === 1 ? '' : 's'}</span>
            </li>
          {/each}
          <li class="walk">Walk {fmtKm(r.end.km)} from <Codes station={r.end.station} /> {r.end.station.name}</li>
        </ol>
      {/if}
      <p class="fine">Offline estimate from station data · use Google Maps for live times and buses.</p>
    </section>

    <div class="actions">
      <a class="btn" href={directions(place, HOME)} target="_blank" rel="noopener">Google route from home</a>
      <a class="btn soft" href={directions(place)} target="_blank" rel="noopener">Google route from here</a>
      <a class="btn ghost" href={place.url} target="_blank" rel="noopener">Open in Google Maps</a>
    </div>

    <div class="row foot">
      <label class="visit">
        <input type="checkbox" checked={place.visited} onchange={() => toggle(place)} />
        {place.visited ? 'Visited' : 'Mark as visited'}
      </label>
      <button class="btn danger" onclick={() => remove(place)}>Remove</button>
    </div>
  </div>
</div>

<style>
  .top { display: flex; justify-content: space-between; align-items: start; gap: .5rem; }
  h2 { margin: 0; }
  .meta { margin: .35rem 0 1rem; color: var(--muted); font-size: .88rem; line-height: 1.6; }
  .mapbox { height: 280px; overflow: hidden; }
  @media (min-width: 700px) { .mapbox { height: 340px; } }

  .trip { margin-top: 1rem; padding: 1rem; }
  .trip-head { display: flex; justify-content: space-between; align-items: center; gap: .5rem; flex-wrap: wrap; }
  .trip h3 { margin: 0; }
  .seg { display: flex; background: #ebe9e3; border-radius: 10px; padding: 3px; }
  .seg button { border: 0; background: none; font-size: .85rem; padding: .4rem .75rem; border-radius: 8px; color: #57534e; cursor: pointer; }
  .seg button.active { background: #fff; color: var(--ink); font-weight: 600; box-shadow: 0 1px 2px rgb(0 0 0 / .08); }
  .total { margin: .9rem 0 .2rem; font-size: 1.3rem; font-weight: 700; color: var(--accent); }
  .total span { font-size: .95rem; font-weight: 500; color: var(--muted); }
  .note { margin: .3rem 0; color: var(--muted); font-size: .9rem; line-height: 1.5; }
  .fine { margin: .8rem 0 0; font-size: .75rem; color: var(--faint); }

  .steps { list-style: none; margin: .75rem 0 0; padding: 0 0 0 .4rem; }
  .steps li { position: relative; padding: .45rem 0 .45rem 1.4rem; font-size: .92rem; line-height: 1.45; }
  .steps li::before { content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: 4px; border-radius: 4px; }
  .walk::before { background: repeating-linear-gradient(#a8a29e 0 4px, transparent 4px 8px); }
  .ride::before { background: var(--c); }
  .ride strong { display: block; }
  .ride span { color: var(--muted); font-size: .88rem; }
  .change { color: var(--muted); font-size: .85rem !important; font-style: italic; }
  .change::before { background: none; }

  .actions { display: grid; gap: .5rem; margin-top: 1rem; grid-template-columns: 1fr 1fr; }
  .actions .ghost { grid-column: 1 / -1; }
  .foot { justify-content: space-between; margin-top: 1.25rem; }
  .visit { display: flex; align-items: center; gap: .6rem; font-weight: 600; cursor: pointer; }
  .visit input { width: 22px; height: 22px; accent-color: var(--accent); margin: 0; }
</style>
