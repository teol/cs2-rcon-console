<script lang="ts">
  import type { RconSession } from "../lib/rcon-session.svelte";
  import Icon from "./Icon.svelte";
  import Sparkline from "./Sparkline.svelte";

  let { session }: { session: RconSession } = $props();

  const REFRESH_OPTIONS = [
    { value: 5, label: "Every 5 s" },
    { value: 10, label: "Every 10 s" },
    { value: 15, label: "Every 15 s" },
    { value: 30, label: "Every 30 s" },
    { value: 60, label: "Every minute" },
    { value: 0, label: "Only on demand" },
  ];

  const fps = $derived(session.fpsHistory.at(-1));
  const cpu = $derived(session.cpuHistory.at(-1));
</script>

<section class="health" aria-labelledby="healthTitle">
  <div class="head">
    <h2 class="title" id="healthTitle">Server health</h2>
    <button class="icon-btn" title="Refresh now" aria-label="Refresh now" onclick={session.refresh}>
      <Icon name="refresh" />
    </button>
  </div>

  <div class="metric">
    <span class="name">Server FPS</span>
    <Sparkline data={session.fpsHistory} color="var(--info)" />
    <span class="value">{fps === undefined ? "–" : fps.toFixed(1)}</span>
  </div>
  <div class="metric">
    <span class="name">CPU</span>
    <Sparkline data={session.cpuHistory} color="var(--accent)" />
    <span class="value">{cpu === undefined ? "–" : `${cpu.toFixed(0)}%`}</span>
  </div>

  <div class="refresh">
    <label for="refreshInterval">Refresh</label>
    <select
      id="refreshInterval"
      class="field"
      value={session.refreshInterval}
      onchange={(event) => session.setRefreshInterval(Number(event.currentTarget.value))}
    >
      {#each REFRESH_OPTIONS as { value, label } (value)}
        <option {value}>{label}</option>
      {/each}
    </select>
  </div>
</section>

<style>
  .health {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 12px 16px 16px;
    border-top: 1px solid var(--line);
    flex: none;
  }

  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .title {
    font-size: 15px;
  }

  .metric {
    display: grid;
    grid-template-columns: 76px minmax(0, 1fr) 52px;
    align-items: center;
    gap: 10px;
  }

  .name,
  .refresh label {
    font-size: 13px;
    color: var(--text-muted);
  }

  .value {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }

  .refresh {
    display: grid;
    grid-template-columns: 76px minmax(0, 1fr);
    align-items: center;
    gap: 10px;
  }

  .refresh .field {
    height: 30px;
    padding: 0 6px;
  }
</style>
