<script>
  import { api } from './lib.js'
  import Places from './Places.svelte'
  import PlaceSheet from './PlaceSheet.svelte'
  import MapTab from './MapTab.svelte'
  import Todo from './Todo.svelte'
  import Journal from './Journal.svelte'
  import About from './About.svelte'

  const TABS = [
    ['places', 'Places', 'M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z M12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z'],
    ['map', 'Map', 'M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2z M9 4v14 M15 6v14'],
    ['todo', 'To-do', 'M9 6h11 M9 12h11 M9 18h11 M4 6l1 1 2-2 M4 12l1 1 2-2 M4 18l1 1 2-2'],
    ['notes', 'Notes', 'M6 3h9l4 4v14H6z M14 3v5h5 M9 13h7 M9 17h5'],
    ['memories', 'Memories', 'M12 20s-8-4.7-8-10.5A4.5 4.5 0 0 1 12 6.6a4.5 4.5 0 0 1 8 2.9C20 15.3 12 20 12 20z'],
    ['about', 'About', 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 11v5 M12 8h.01'],
  ]

  const fromHash = () => (TABS.some(([k]) => k === location.hash.slice(1)) ? location.hash.slice(1) : 'places')
  let tab = $state(fromHash())
  let places = $state([])
  let selectedId = $state(null)
  let error = $state('')

  const selected = $derived(places.find((p) => p.id === selectedId))

  function go(key) {
    tab = key
    history.replaceState(null, '', '#' + key)
    scrollTo(0, 0)
  }

  async function load() {
    try {
      places = await api('/api/places')
    } catch (e) {
      error = e.message
    }
  }

  async function toggle(p) {
    p.visited = !p.visited
    try {
      await api(`/api/places/${p.id}`, 'PATCH', { visited: p.visited })
    } catch (e) {
      p.visited = !p.visited
      error = e.message
    }
  }

  async function remove(p) {
    if (!confirm(`Remove ${p.name}?`)) return
    try {
      await api(`/api/places/${p.id}`, 'DELETE')
      places = places.filter((x) => x.id !== p.id)
      selectedId = null
    } catch (e) {
      error = e.message
    }
  }

  load()
</script>

<svelte:window onhashchange={() => (tab = fromHash())} />

<div class="shell" class:full={tab === 'map'}>
  <main>
    {#if error}
      <button class="error" onclick={() => (error = '')}>{error} <span aria-hidden="true">×</span></button>
    {/if}

    {#if tab === 'places'}
      <Places bind:places onselect={(p) => (selectedId = p.id)} {toggle} onerror={(m) => (error = m)} />
    {:else if tab === 'map'}
      <MapTab {places} onselect={(p) => (selectedId = p.id)} />
    {:else if tab === 'todo'}
      <Todo />
    {:else if tab === 'notes'}
      <Journal kind="note" />
    {:else if tab === 'memories'}
      <Journal kind="memory" />
    {:else}
      <About {places} />
    {/if}
  </main>

  <nav aria-label="Sections">
    {#each TABS as [key, label, d]}
      <button class:active={tab === key} aria-current={tab === key ? 'page' : undefined} onclick={() => go(key)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path {d} /></svg>
        <span>{label}</span>
      </button>
    {/each}
  </nav>
</div>

{#if selected}
  <PlaceSheet place={selected} onclose={() => (selectedId = null)} {toggle} {remove} />
{/if}

<style>
  main {
    max-width: 1100px;
    margin: 0 auto;
    padding: max(1.25rem, env(safe-area-inset-top)) 1rem calc(var(--nav-h) + 1.5rem + env(safe-area-inset-bottom));
  }
  .full main { max-width: none; padding: 0; }

  nav {
    position: fixed; left: 0; right: 0; bottom: 0; z-index: 40;
    display: flex; justify-content: space-around;
    background: rgb(255 255 255 / .92); backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
    border-top: 1px solid var(--line);
    padding-bottom: env(safe-area-inset-bottom);
  }
  nav button {
    flex: 1; height: var(--nav-h); border: 0; background: none; cursor: pointer; color: var(--faint);
    display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; font-size: .68rem; font-weight: 500;
  }
  nav button.active { color: var(--accent); }
  nav svg { width: 24px; height: 24px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }

  /* Laptop/tablet landscape: same bar, centered and floating. */
  @media (min-width: 900px) {
    nav {
      left: 50%; right: auto; bottom: 1rem; transform: translateX(-50%);
      border: 1px solid var(--line); border-radius: 18px; padding: 0 .5rem; box-shadow: 0 6px 24px rgb(0 0 0 / .08);
    }
    nav button { flex: none; width: 84px; font-size: .75rem; }
  }
</style>
