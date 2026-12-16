<script lang="ts">
  import type { RconSession } from "../lib/rcon-session.svelte";
  import Sparkline from "./Sparkline.svelte";

  let { session }: { session: RconSession } = $props();

  const REFRESH_OPTIONS = [
    { label: "5s", value: 5 },
    { label: "10s", value: 10 },
    { label: "15s", value: 15 },
    { label: "30s", value: 30 },
    { label: "Off", value: 0 },
  ];

  const status = $derived(session.status);
</script>

{#snippet item(label: string, value: string | undefined, valueClass = "")}
  <div class="status-item">
    <span class="status-item-label">{label}</span>
    <span class={["status-item-value", valueClass]}>{value || "—"}</span>
  </div>
{/snippet}

<div class="server-status">
  <div class="server-status-header">
    <div class="server-status-title">
      <span class="server-status-icon">&#9673;</span>
      Server Status
    </div>
    <div class="server-status-controls">
      <button
        class="btn btn-refresh"
        title="Refresh now"
        aria-label="Refresh now"
        onclick={session.refresh}
      >
        &#8635;
      </button>
      <div class="refresh-selector">
        {#each REFRESH_OPTIONS as { label, value } (value)}
          <button
            class={["refresh-option", { active: value === session.refreshInterval }]}
            title={value > 0 ? `Auto-refresh every ${label}` : "Disable auto-refresh"}
            onclick={() => session.setRefreshInterval(value)}
          >
            {label}
          </button>
        {/each}
      </div>
      {#if session.refreshInterval > 0}
        <span class="refresh-indicator">&#8635; Auto {session.refreshInterval}s</span>
      {/if}
    </div>
  </div>

  {#if !status}
    <div class="server-status-empty">
      <span class="server-status-empty-icon">&#8987;</span>
      Waiting for server data...
    </div>
  {:else}
    <div class="server-status-body">
      <div class="server-status-grid">
        {@render item("Server", status.hostname || "Unknown", "hostname")}
        {@render item("Map", status.map, "map")}
        <div class="status-item">
          <span class="status-item-label">Players</span>
          <span class="status-item-value">
            <span class="player-count">{status.players ?? "—"}</span>
            <span class="player-separator">/</span>
            <span class="player-max">{status.maxPlayers ?? "—"}</span>{#if status.bots}<span
                class="player-bots"
              >
                {` (+${status.bots} bots)`}
              </span>{/if}
          </span>
        </div>
        {@render item("Version", status.version)}
        {@render item("FPS", status.fps ? status.fps.toFixed(1) : undefined, "fps-value")}
        {@render item("CPU", status.cpu ? `${status.cpu.toFixed(1)}%` : undefined)}
        {@render item(
          "VAC",
          status.secure ? "✓ Secure" : "✗ Insecure",
          `status-tag ${status.secure ? "tag-ok" : "tag-warn"}`,
        )}
        {@render item("Type", status.type)}
      </div>

      <div class="server-status-sparklines">
        <Sparkline data={session.fpsHistory} label="FPS" color="var(--success)" />
        <Sparkline data={session.playerCountHistory} label="Players" color="var(--accent)" />
      </div>
    </div>
  {/if}
</div>
