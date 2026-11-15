<script>
  import MapView from './MapView.svelte'
  import { HOME, dist, fmtKm, directions } from './lib.js'

  let { place, onclose, toggle, remove } = $props()
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && onclose()} />

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="backdrop" onclick={(e) => e.target === e.currentTarget && onclose()}>
  <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="place-title">
    <div class="top">
      <div>
        <h2 id="place-title">{place.name}</h2>
        <p class="meta">{fmtKm(dist(HOME, place))} from {HOME.name} (straight line)</p>
      </div>
      <button class="icon-btn" onclick={onclose} aria-label="Close">×</button>
    </div>

    <div class="mapbox card">
      <MapView places={[place]} home={HOME} focus={place} />
    </div>

    <div class="actions">
      <a class="btn" href={directions(place, HOME)} target="_blank" rel="noopener">Route from home</a>
      <a class="btn soft" href={directions(place)} target="_blank" rel="noopener">Route from here</a>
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
  .meta { margin: .3rem 0 1rem; color: var(--accent); font-size: .9rem; }
  .mapbox { height: 300px; overflow: hidden; }
  @media (min-width: 700px) { .mapbox { height: 360px; } }
  .actions { display: grid; gap: .5rem; margin-top: 1rem; grid-template-columns: 1fr 1fr; }
  .actions .ghost { grid-column: 1 / -1; }
  .foot { justify-content: space-between; margin-top: 1.25rem; }
  .visit { display: flex; align-items: center; gap: .6rem; font-weight: 600; cursor: pointer; }
  .visit input { width: 22px; height: 22px; accent-color: var(--accent); margin: 0; }
</style>
