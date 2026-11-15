<script>
  import { codeColour } from './transit.js'
  let { station } = $props()
</script>

<span class="codes">{#each station.codes as c}<span class="code" style="background:{codeColour(c)}">{c}</span>{/each}</span>

<style>
  .codes { display: inline-flex; gap: 2px; vertical-align: 1px; }
  .code {
    color: #fff; font-size: .68rem; font-weight: 700; line-height: 1; padding: .2rem .32rem; border-radius: 5px;
    letter-spacing: .02em;
  }
</style>
