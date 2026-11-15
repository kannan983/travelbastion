<script>
  import { api, today } from './lib.js'

  let { kind } = $props() // 'note' | 'memory'
  const memory = $derived(kind === 'memory')

  let items = $state([])
  let tripStart = $state('')
  let editing = $state(null) // item being edited, or a new draft
  let error = $state('')

  $effect(() => {
    api(`/api/items?kind=${kind}`).then((r) => (items = r)).catch((e) => (error = e.message))
    if (memory) api('/api/settings').then((s) => (tripStart = s.trip_start || '')).catch(() => {})
  })

  // Memories grouped by day, newest first (server already orders by date desc).
  const groups = $derived.by(() => {
    const g = new Map()
    for (const it of items) g.set(it.date, [...(g.get(it.date) || []), it])
    return [...g]
  })

  function dayLabel(d) {
    const date = new Date(d + 'T00:00')
    const label = date.toLocaleDateString('en-SG', { weekday: 'short', day: 'numeric', month: 'short' })
    if (!tripStart) return label
    const n = Math.round((date - new Date(tripStart + 'T00:00')) / 864e5) + 1
    return n >= 1 ? `Day ${n} · ${label}` : label
  }

  const blank = () => ({ kind, title: '', body: '', date: memory ? today() : '' })

  async function save(e) {
    e.preventDefault()
    const it = editing
    if (!it.body.trim() && !it.title.trim()) return
    try {
      if (it.id) {
        await api(`/api/items/${it.id}`, 'PUT', it)
        items = items.map((x) => (x.id === it.id ? it : x))
      } else {
        items = [await api('/api/items', 'POST', it), ...items]
      }
      if (memory) items.sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
      editing = null
    } catch (e) {
      error = e.message
    }
  }

  async function remove() {
    if (!confirm(memory ? 'Delete this memory?' : 'Delete this note?')) return
    try {
      await api(`/api/items/${editing.id}`, 'DELETE')
      items = items.filter((x) => x.id !== editing.id)
      editing = null
    } catch (e) {
      error = e.message
    }
  }
</script>

<div class="page">
  <div class="head">
    <div>
      <h2>{memory ? 'Memories' : 'Notes'}</h2>
      <p class="sub">{memory ? 'A line or two about each day.' : 'Anything worth keeping.'}</p>
    </div>
    <button class="btn" onclick={() => (editing = blank())}>{memory ? '+ Memory' : '+ Note'}</button>
  </div>

  {#if error}<button class="error" onclick={() => (error = '')}>{error} <span aria-hidden="true">×</span></button>{/if}

  {#if !items.length}
    <p class="empty">{memory ? 'No memories yet. How was today?' : 'No notes yet.'}</p>
  {:else if memory}
    {#each groups as [date, list] (date)}
      <h3>{dayLabel(date)}</h3>
      {#each list as it (it.id)}
        <button class="card entry" onclick={() => (editing = { ...it })}>
          <p class="body">{it.body}</p>
        </button>
      {/each}
    {/each}
  {:else}
    <div class="grid">
      {#each items as it (it.id)}
        <button class="card entry" onclick={() => (editing = { ...it })}>
          {#if it.title}<strong>{it.title}</strong>{/if}
          <p class="body clamp">{it.body}</p>
        </button>
      {/each}
    </div>
  {/if}
</div>

<svelte:window onkeydown={(e) => editing && e.key === 'Escape' && (editing = null)} />

{#if editing}
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="backdrop" onclick={(e) => e.target === e.currentTarget && (editing = null)}>
    <div class="sheet" role="dialog" aria-modal="true" aria-label={memory ? 'Memory' : 'Note'}>
    <form onsubmit={save}>
      <div class="sheet-head">
        <h2>{editing.id ? 'Edit' : 'New'} {memory ? 'memory' : 'note'}</h2>
        <button type="button" class="icon-btn" onclick={() => (editing = null)} aria-label="Close">×</button>
      </div>
      {#if memory}
        <label class="lbl" for="j-date">Date</label>
        <input id="j-date" class="field" type="date" bind:value={editing.date} required />
      {:else}
        <label class="lbl" for="j-title">Title</label>
        <input id="j-title" class="field" bind:value={editing.title} placeholder="Title" />
      {/if}
      <label class="lbl" for="j-body">{memory ? 'What happened' : 'Note'}</label>
      <textarea id="j-body" class="field" bind:value={editing.body} rows="8"
        placeholder={memory ? 'Chilli crab at East Coast, sunset at Marina Barrage…' : 'Write anything…'}></textarea>
      <div class="row foot">
        {#if editing.id}<button type="button" class="btn danger" onclick={remove}>Delete</button>{/if}
        <span class="spacer"></span>
        <button type="button" class="btn ghost" onclick={() => (editing = null)}>Cancel</button>
        <button class="btn">Save</button>
      </div>
    </form>
    </div>
  </div>
{/if}

<style>
  .page { max-width: 760px; margin: 0 auto; }
  .head { display: flex; justify-content: space-between; align-items: start; gap: 1rem; margin-bottom: 1rem; }
  h2 { margin-bottom: .2rem; }
  .sub { margin: 0; color: var(--muted); }
  .grid { display: grid; gap: .6rem; grid-template-columns: minmax(0, 1fr); }
  @media (min-width: 640px) { .grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  .entry {
    display: block; width: 100%; text-align: left; padding: .9rem 1rem; cursor: pointer; margin-bottom: .6rem;
  }
  .grid .entry { margin: 0; }
  .body { margin: .2rem 0 0; white-space: pre-wrap; line-height: 1.5; color: #44403c; }
  .clamp { overflow: hidden; display: -webkit-box; -webkit-line-clamp: 4; -webkit-box-orient: vertical; }
  .sheet-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: .5rem; }
  .sheet-head h2 { margin: 0; }
  .lbl { display: block; font-size: .8rem; font-weight: 600; color: var(--muted); margin: .9rem 0 .35rem; }
  .foot { margin-top: 1rem; }
  .spacer { flex: 1; }
</style>
