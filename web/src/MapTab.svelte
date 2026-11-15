<script>
  import MapView, { resetMapSource } from './MapView.svelte'
  import { HOME, mapSaved, saveMap } from './lib.js'

  let { places, onselect } = $props()

  let saved = $state(true)
  let saving = $state(false)
  let key = $state(0)
  let failed = $state(false)
  mapSaved().then((s) => (saved = s))

  async function save() {
    saving = true
    failed = false
    try {
      await saveMap()
      saved = true
      resetMapSource()
      key++ // remount so tiles come from the offline copy
    } catch {
      failed = true
    }
    saving = false
  }
</script>

<div class="wrap">
  {#key key}
    <MapView {places} home={HOME} {onselect} />
  {/key}

  <div class="legend card">
    <span><i class="dot"></i> To go</span>
    <span><i class="dot grey"></i> Visited</span>
    <span><i class="dot home"></i> Home</span>
    <span><i class="dot mrt"></i> MRT</span>
  </div>

  {#if !saved}
    <div class="offline card">
      <span>{failed ? 'Save failed — is Tailscale on?' : "Map isn't saved for offline use yet."}</span>
      <button class="btn" onclick={save} disabled={saving}>{saving ? 'Saving…' : 'Save offline (27 MB)'}</button>
    </div>
  {/if}
</div>

<style>
  .wrap { position: relative; height: 100dvh; }
  .wrap > :global(.map) { position: absolute; inset: 0; border-radius: 0; }
  .legend {
    position: absolute; top: max(.75rem, env(safe-area-inset-top)); left: .75rem; z-index: 2;
    display: flex; gap: .8rem; padding: .45rem .8rem; font-size: .8rem; box-shadow: 0 2px 8px rgb(0 0 0 / .08);
  }
  .legend span { display: flex; align-items: center; gap: .35rem; }
  .dot { width: 11px; height: 11px; border-radius: 50%; background: var(--accent); display: inline-block; border: 2px solid #fff; box-shadow: 0 0 0 1px rgb(0 0 0 / .1); }
  .dot.grey { background: var(--faint); }
  .dot.home { background: var(--ink); border-radius: 3px; }
  .dot.mrt { width: 8px; height: 8px; border-width: 1.5px; background: conic-gradient(#dc241f 0 25%, #009645 0 50%, #9016b2 0 75%, #fa9e0d 0); }
  .offline {
    position: absolute; left: .75rem; right: .75rem; z-index: 2;
    bottom: calc(var(--nav-h) + .75rem + env(safe-area-inset-bottom));
    display: flex; align-items: center; justify-content: space-between; gap: .75rem; padding: .6rem .6rem .6rem 1rem;
    font-size: .9rem; box-shadow: 0 4px 16px rgb(0 0 0 / .1);
  }
  @media (min-width: 900px) { .offline { left: 50%; right: auto; transform: translateX(-50%); bottom: 6rem; } }
</style>
