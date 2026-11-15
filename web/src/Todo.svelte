<script>
  import { api } from './lib.js'

  let items = $state([])
  let text = $state('')
  let error = $state('')

  const open = $derived(items.filter((i) => !i.done))
  const done = $derived(items.filter((i) => i.done))

  api('/api/items?kind=todo').then((r) => (items = r)).catch((e) => (error = e.message))

  async function add(e) {
    e.preventDefault()
    const title = text.trim()
    if (!title) return
    try {
      items = [await api('/api/items', 'POST', { kind: 'todo', title }), ...items]
      text = ''
    } catch (e) {
      error = e.message
    }
  }

  async function toggle(it) {
    it.done = !it.done
    try {
      await api(`/api/items/${it.id}`, 'PUT', it)
    } catch (e) {
      it.done = !it.done
      error = e.message
    }
  }

  async function remove(it) {
    try {
      await api(`/api/items/${it.id}`, 'DELETE')
      items = items.filter((x) => x.id !== it.id)
    } catch (e) {
      error = e.message
    }
  }
</script>

<div class="page">
  <h2>To-do</h2>
  <p class="sub">Things to buy, book or get done.</p>

  {#if error}<button class="error" onclick={() => (error = '')}>{error} <span aria-hidden="true">×</span></button>{/if}

  <form class="row" onsubmit={add}>
    <input class="field" bind:value={text} placeholder="e.g. Top up EZ-Link, buy kaya toast" />
    <button class="btn" disabled={!text.trim()}>Add</button>
  </form>

  {#if !items.length}
    <p class="empty">Nothing on the list.</p>
  {/if}

  {#each [[open, ''], [done, `Done · ${done.length}`]] as [list, heading]}
    {#if list.length}
      {#if heading}<h3>{heading}</h3>{/if}
      <ul class="card">
        {#each list as it (it.id)}
          <li class:done={it.done}>
            <label>
              <input type="checkbox" checked={it.done} onchange={() => toggle(it)} />
              <span>{it.title}</span>
            </label>
            <button class="icon-btn" onclick={() => remove(it)} aria-label="Delete {it.title}">×</button>
          </li>
        {/each}
      </ul>
    {/if}
  {/each}
</div>

<style>
  .page { max-width: 640px; margin: 0 auto; }
  h2 { margin-bottom: .2rem; }
  .sub { margin: 0 0 1rem; color: var(--muted); }
  form { margin-bottom: 1rem; }
  ul { list-style: none; margin: 0; padding: .25rem 0; }
  li { display: flex; align-items: center; gap: .5rem; padding: 0 .5rem 0 1rem; min-height: 52px; }
  li + li { border-top: 1px solid var(--line); }
  label { flex: 1; display: flex; align-items: center; gap: .75rem; cursor: pointer; padding: .6rem 0; }
  label input { width: 22px; height: 22px; flex: none; accent-color: var(--accent); margin: 0; }
  li.done span { color: var(--faint); text-decoration: line-through; }
</style>
