<script>
  import { api, HOME, dist, fmtKm, directions } from './lib.js'
  import { route, nearest, walkMin } from './transit.js'
  import Codes from './Codes.svelte'

  let { places = $bindable(), onselect, toggle, onerror } = $props()

  let filter = $state('todo')
  let sort = $state('home') // 'home' | 'me' | 'added'
  let me = $state(null)
  let input = $state('')
  let adding = $state(false)

  const visitedCount = $derived(places.filter((p) => p.visited).length)
  const shown = $derived.by(() => {
    const origin = sort === 'me' && me ? me : HOME
    const list = places
      .filter((p) => (filter === 'all' ? true : filter === 'done' ? p.visited : !p.visited))
      .map((p) => ({ p, home: dist(HOME, p), km: dist(origin, p), trip: route(origin, p), near: nearest(p)[0] }))
    if (sort !== 'added') list.sort((a, b) => a.km - b.km)
    return list
  })

  async function add(e) {
    e.preventDefault()
    const links = input.split(/\s+/).filter((s) => s.startsWith('https://'))
    if (!links.length) return
    adding = true
    const failed = []
    for (const url of links) {
      try {
        const p = await api('/api/places', 'POST', { url })
        places = [...places.filter((x) => x.id !== p.id), p]
      } catch (err) {
        failed.push(url)
        onerror(err.message)
      }
    }
    input = failed.join('\n')
    adding = false
  }

  function nearMe() {
    if (sort === 'me') return (sort = 'home')
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        me = { lat: pos.coords.latitude, lng: pos.coords.longitude }
        sort = 'me'
      },
      () => onerror('Location permission denied'),
      { enableHighAccuracy: true, timeout: 10000 }
    )
  }
</script>

<header>
  <div>
    <p class="eyebrow">TravelBastion</p>
    <h1>Singapore</h1>
  </div>
  <div class="score">
    <strong>{visitedCount}</strong><span>/ {places.length}</span>
    <small>visited</small>
  </div>
</header>

<div class="bar"><div style="width: {places.length ? (visitedCount / places.length) * 100 : 0}%"></div></div>

<form onsubmit={add} class="row">
  <textarea class="field" bind:value={input} rows="1" placeholder="Paste Google Maps link(s)…"
    autocomplete="off" autocapitalize="off" spellcheck="false"></textarea>
  <button class="btn" disabled={adding || !input.trim()}>{adding ? 'Adding…' : 'Add'}</button>
</form>

<div class="controls">
  <div class="seg" role="tablist">
    {#each [['todo', 'To go'], ['done', 'Visited'], ['all', 'All']] as [key, label]}
      <button role="tab" aria-selected={filter === key} class:active={filter === key} onclick={() => (filter = key)}>{label}</button>
    {/each}
  </div>
  <button class="chip" class:active={sort === 'me'} onclick={nearMe}>
    {sort === 'me' ? 'Nearest to me ✓' : 'Nearest to me'}
  </button>
</div>
<p class="hint">Sorted by distance from {sort === 'me' ? 'your location' : HOME.name} · times are offline MRT estimates</p>

{#if sort === 'me' && me}
  {@const st = nearest(me)[0]}
  <div class="near-me card">
    <span>Nearest MRT to you</span>
    <strong><Codes station={st.s} /> {st.s.name}</strong>
    <span>{fmtKm(st.km)} · ~{Math.max(1, Math.round(walkMin(st.km)))} min walk</span>
  </div>
{/if}

{#if shown.length}
  <ul>
    {#each shown as { p, home, km, trip, near } (p.id)}
      <li class="card" class:visited={p.visited}>
        <label class="check">
          <input type="checkbox" checked={p.visited} onchange={() => toggle(p)} />
          <span class="sr">Visited</span>
        </label>
        <button class="info" onclick={() => onselect(p)}>
          <span class="name">{p.name}</span>
          <span class="km">
            {sort === 'me' && me ? `${fmtKm(km)} from you` : fmtKm(home)}
            · {trip.mode === 'train' ? `~${Math.round(trip.min)} min by MRT` : trip.mode === 'walk' ? `~${Math.max(1, Math.round(trip.min))} min walk` : 'no MRT nearby'}
          </span>
          <span class="station"><Codes station={near.s} /> {near.s.name} · {fmtKm(near.km)}</span>
        </button>
        <a class="btn soft go" href={directions(p)} target="_blank" rel="noopener">Go</a>
      </li>
    {/each}
  </ul>
{:else}
  <p class="empty">
    {filter === 'done' ? 'Nothing visited yet. Get out there.' : filter === 'todo' && places.length ? 'All done!' : 'No places yet — paste a Google Maps link above.'}
  </p>
{/if}

<style>
  header { display: flex; justify-content: space-between; align-items: end; }
  .eyebrow { margin: 0; font-size: .75rem; letter-spacing: .12em; text-transform: uppercase; color: var(--accent); font-weight: 600; }
  h1 { margin: .1rem 0 0; font-size: 2rem; letter-spacing: -.02em; }
  .score { text-align: right; line-height: 1; }
  .score strong { font-size: 1.75rem; color: var(--accent); }
  .score span { color: var(--muted); margin-left: .2rem; }
  .score small { display: block; color: var(--muted); font-size: .75rem; margin-top: .2rem; }
  .bar { height: 6px; background: #e7e5e0; border-radius: 99px; margin: 1rem 0 1.25rem; overflow: hidden; }
  .bar div { height: 100%; background: var(--accent); border-radius: 99px; transition: width .4s ease; }

  textarea { resize: none; field-sizing: content; min-height: 0; max-height: 8rem; }
  form .btn { align-self: stretch; padding: 0 1.25rem; }

  .controls { display: flex; justify-content: space-between; align-items: center; gap: .5rem; margin: 1.25rem 0 .25rem; flex-wrap: wrap; }
  .seg { display: flex; background: #ebe9e3; border-radius: 12px; padding: 3px; }
  .seg button, .chip { border: 0; background: none; font-size: .9rem; padding: .5rem .9rem; border-radius: 9px; color: #57534e; cursor: pointer; }
  .seg button.active { background: #fff; color: var(--ink); font-weight: 600; box-shadow: 0 1px 2px rgb(0 0 0 / .08); }
  .chip { border: 1px solid #e0ddd6; background: #fff; }
  .chip.active { background: var(--accent-soft); border-color: #99f6e4; color: var(--accent-ink); font-weight: 600; }
  .hint { margin: .25rem 0 .75rem; font-size: .8rem; color: var(--muted); }

  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: .6rem; grid-template-columns: minmax(0, 1fr); }
  @media (min-width: 640px) { ul { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  @media (min-width: 1000px) { ul { grid-template-columns: repeat(3, minmax(0, 1fr)); } }

  li { display: flex; align-items: center; gap: .75rem; padding: .5rem .6rem .5rem .9rem; min-height: 68px; }
  li.visited { background: #fafaf8; }
  li.visited .name { color: var(--faint); text-decoration: line-through; }
  .check { display: grid; place-items: center; cursor: pointer; }
  .check input { width: 22px; height: 22px; accent-color: var(--accent); margin: 0; cursor: pointer; }
  .info {
    flex: 1; min-width: 0; border: 0; background: none; padding: .25rem 0; text-align: left; cursor: pointer;
    display: flex; flex-direction: column; gap: .2rem;
  }
  .name { font-weight: 600; line-height: 1.3; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
  .km { font-size: .8rem; color: var(--accent); }
  .station { font-size: .78rem; color: var(--muted); }
  .near-me { display: flex; flex-wrap: wrap; align-items: center; gap: .3rem .75rem; padding: .7rem 1rem; margin-bottom: .75rem; font-size: .9rem; }
  .near-me span { color: var(--muted); }
  .go { flex: none; padding: .55rem 1rem; font-size: .9rem; }
</style>
